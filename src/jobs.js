// Scheduled jobs: morning streak post, weekly report, reconciliation.

const { nowSeconds, addDays } = require("./time");
const { celebrationFor, upcoming } = require("./celebrate");
const { closedBy, COUNTS_SQL } = require("./closer");
const { topicFields } = require("./topic");
const { weeklyStats } = require("./report");
const messages = require("./messages");

const RECONCILE_DAYS = 3;
// A missed rating older than this is saved without a Slack post.
const LATE_POST_LIMIT = 6 * 60 * 60;

function createJobs({ db, intercom, slack, clock, ratings, queue, prefs, cx, log = console }) {
  const weekRows = db.prepare(
    `SELECT score, admin_id, admin_name, team_id, team_name FROM ratings WHERE rated_at >= ? AND rated_at < ? AND ${COUNTS_SQL}`,
  );
  const weekBotRows = db.prepare(
    "SELECT COUNT(*) AS count, AVG(score) AS average FROM ratings WHERE rated_at >= ? AND rated_at < ? AND closed_by = 'bot'",
  );
  // classify works from the conversation as Intercom has it now, which only
  // holds the latest rating, so it only looks at each conversation's latest rating.
  const LATEST = "rating_created_at = (SELECT MAX(rating_created_at) FROM ratings r2 WHERE r2.conversation_id = ratings.conversation_id)";
  const unclassified = db.prepare(`SELECT rating_key, conversation_id FROM ratings WHERE (closed_by IS NULL OR team_id IS NULL) AND ${LATEST}`);
  const allRatings = db.prepare(`SELECT rating_key, conversation_id FROM ratings WHERE ${LATEST}`);
  const setClassified = db.prepare(
    `UPDATE ratings SET closed_by = ?, team_id = ?, team_name = ?, category = ?, product_area = ?, outcome = ?
     WHERE rating_key = ?`,
  );
  const getRating = db.prepare(
    "SELECT score, remark, rating_created_at FROM ratings WHERE conversation_id = ? ORDER BY rating_created_at DESC, rowid DESC LIMIT 1",
  );

  const celebratedKeys = db.prepare("SELECT run_key FROM scheduled_runs WHERE job = 'celebration'");
  const markCelebrated = db.prepare("INSERT OR IGNORE INTO scheduled_runs (job, run_key) VALUES ('celebration', ?)");
  const streakRows = db.prepare(
    `SELECT score, admin_id, admin_name, admin_email FROM ratings WHERE rated_at >= ? AND rated_at < ? AND ${COUNTS_SQL}`,
  );
  const NO_END = Number.MAX_SAFE_INTEGER;

  // Agents who have left the company are never named in automated posts
  // (thanks, top agents, perfect years); their ratings still count. A current
  // teammate is in Intercom's teammate list with an inbox seat (bots like
  // Buddy have none).
  async function isCurrentTeammate(adminId) {
    const admin = await intercom.getAdmin(adminId).catch(() => null);
    return Boolean(admin) && admin.has_inbox_seat !== false;
  }
  async function currentOnly(agents, idOf) {
    const kept = [];
    for (const a of agents) if (await isCurrentTeammate(idOf(a))) kept.push(a);
    return kept;
  }

  // allAgents: thank every agent (a record), not only the top 5.
  // until: count only ratings before this time (a streak that is ending).
  async function streakStats(since, { allAgents = false, until = NO_END } = {}) {
    const rows = streakRows.all(clock.epochAt(addDays(since, 1), 0, 0), until);
    const agents = new Map();
    // Only real agents get thanks; ratings without one still count in the totals.
    for (const r of rows) {
      if (!r.admin_id) continue;
      const a = agents.get(r.admin_id) || { id: r.admin_id, name: r.admin_name || "Unknown agent", email: r.admin_email, count: 0 };
      a.count++;
      agents.set(r.admin_id, a);
    }
    const sorted = await currentOnly(
      [...agents.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
      (a) => a.id,
    );
    const top = allAgents ? sorted : sorted.slice(0, 5);
    for (const a of top) a.slackId = await slack.userIdByEmail(a.email);
    return {
      count: rows.length,
      fiveStar: rows.filter((r) => r.score === 5).length,
      fourStar: rows.filter((r) => r.score === 4).length,
      average: rows.length ? rows.reduce((sum, r) => sum + r.score, 0) / rows.length : 0,
      agents: top,
    };
  }

  // Positive ratings in a row (the ratings that count in the current streak),
  // and the tracker's next milestones.
  function milestoneState(streak, today, until = NO_END) {
    const ratingsInRow = streak.since ? streakRows.all(clock.epochAt(addDays(streak.since, 1), 0, 0), until).length : 0;
    const ratesPerDay = streak.current ? ratingsInRow / streak.current : 0;
    return { ratingsInRow, tracker: upcoming({ streak, ratingsInRow, ratesPerDay, today }) };
  }

  const SPECIAL = ["trophy", "first_place_medal", "tada", "confetti_ball", "fire"];
  const REACTIONS = { record: SPECIAL, special: SPECIAL, milestone: ["tada"] };
  const thanksEveryone = (kind) => kind === "record" || kind === "special";

  // remember: false for test runs, so the real post still celebrates.
  // forceCelebration: show the celebration even if it was used (preview).
  async function morning(today = clock.localDate(nowSeconds()), { remember = true, forceCelebration = false } = {}) {
    const streak = ratings.currentStreak(today);
    const { ratingsInRow, tracker } = milestoneState(streak, today);
    const celebrated = forceCelebration ? new Set() : new Set(celebratedKeys.all().map((r) => r.run_key));
    const due = celebrationFor({ streak, ratingsInRow, today, celebrated });
    const celebration = due
      ? { kind: due.kind, title: due.title, ...(await streakStats(streak.since, { allAgents: thanksEveryone(due.kind) })) }
      : null;

    const posted = await slack.post(messages.streakMessage(streak, celebration, tracker));
    if (due) {
      for (const name of REACTIONS[due.kind]) await slack.react(posted.ts, name, posted.channel);
      if (remember) for (const key of due.keys) markCelebrated.run(key);
    }
    const agents = await agentsPerfectYear(today, { remember });
    return { ...streak, ratingsInRow, celebration: due?.title || null, perfectAgents: agents?.length || 0 };
  }

  // Agents with a perfect calendar year: no 1–3 rating and at least 30
  // ratings that count, still teammates in Intercom. Celebrated in one post,
  // record-level, in the first morning post from 2 January (up to 31 January), only when the
  // team didn't have a perfect year (that post already thanks everyone).
  const AGENT_MIN_RATINGS = 30;
  const agentYearRows = db.prepare(`
    SELECT admin_id, MAX(admin_name) AS name, MAX(admin_email) AS email, COUNT(*) AS count, SUM(score <= 3) AS negative
    FROM ratings WHERE admin_id IS NOT NULL AND rated_at >= ? AND rated_at < ? AND ${COUNTS_SQL}
    GROUP BY admin_id`);
  const yearNegatives = db.prepare(`SELECT COUNT(*) AS n FROM ratings WHERE score <= 3 AND rated_at >= ? AND rated_at < ? AND ${COUNTS_SQL}`);

  async function agentsPerfectYear(today, { remember = true } = {}) {
    const year = Number(today.slice(0, 4)) - 1;
    const key = `agents:${year}`;
    // Only in January: a year isn't celebrated months later (also not 2025 at the first deploy).
    if (today < `${year + 1}-01-02` || today > `${year + 1}-01-31`) return null;
    const celebrated = new Set(celebratedKeys.all().map((r) => r.run_key));
    if (celebrated.has(key)) return null;
    const mark = () => { if (remember) markCelebrated.run(key); };

    const start = clock.epochAt(`${year}-01-01`, 0, 0);
    const end = clock.epochAt(`${year + 1}-01-01`, 0, 0);
    if (celebrated.has(`perfect:${year}`) || yearNegatives.get(start, end).n === 0) {
      mark(); // the team's perfect year post covers every agent
      return null;
    }
    const agents = [];
    for (const r of agentYearRows.all(start, end)) {
      if (r.negative > 0 || r.count < AGENT_MIN_RATINGS) continue;
      if (!(await isCurrentTeammate(r.admin_id))) continue; // left the company
      agents.push({ name: r.name || "Unknown agent", count: r.count, slackId: await slack.userIdByEmail(r.email) });
    }
    if (!agents.length) {
      mark();
      return null;
    }
    agents.sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
    const posted = await slack.post(messages.agentsPerfectYearMessage(year, agents));
    for (const name of SPECIAL) await slack.react(posted.ts, name, posted.channel);
    mark();
    return agents;
  }

  // Called just before a break post: posts the celebration the ending streak
  // still had pending (for example a Perfect Year on 1 January, or a milestone
  // reached since the last morning post), so it isn't lost. It looks as on a
  // morning, without the tracker: the break post right after says the rest.
  // streak: the ending streak; until: the time of the breaking rating.
  // The morning post switch covers celebrations, so it covers this one too.
  async function celebrateBeforeBreak({ streak, until, today }) {
    if (prefs && !prefs.get().morning) return null;
    const { ratingsInRow } = milestoneState(streak, today, until);
    const celebrated = new Set(celebratedKeys.all().map((r) => r.run_key));
    const due = celebrationFor({ streak, ratingsInRow, today, celebrated, atBreak: true });
    if (!due) return null;
    const stats = await streakStats(streak.since, { allAgents: thanksEveryone(due.kind), until });
    const posted = await slack.post(messages.streakMessage(streak, { kind: due.kind, title: due.title, ...stats }));
    for (const name of REACTIONS[due.kind]) await slack.react(posted.ts, name, posted.channel);
    for (const key of due.keys) markCelebrated.run(key);
    log.info(`Celebrated before the break: ${due.title}`);
    return due.title;
  }

  // friday: local date of the report. Covers Friday 14:00 a week ago to 14:00 on that day.
  // Default: the latest report time that has passed (Friday 14:00).
  function lastReportFriday(now = nowSeconds()) {
    const p = clock.parts(now);
    let friday = addDays(p.date, -((p.weekday - 5 + 7) % 7));
    if (now < clock.epochAt(friday, 14, 0)) friday = addDays(friday, -7);
    return friday;
  }

  // The weekly report message for start to end, and its numbers. The CX Score
  // is added when it is switched on in Settings.
  // withCx: false leaves it out (the Overview adds its own cached one).
  async function weekReport(start, end, { withCx = true } = {}) {
    const stats = weeklyStats(weekRows.all(start, end));
    stats.agents = await currentOnly(stats.agents, (a) => a.id);
    stats.bots = weekBotRows.get(start, end);
    if (withCx && prefs?.get().cxScore && cx) stats.cx = await cx.period(start, end);
    const label = (epoch) => {
      const p = clock.parts(epoch);
      return new Date(Date.UTC(p.year, p.month - 1, p.day)).toLocaleDateString("en-GB", {
        weekday: "short",
        day: "numeric",
        month: "short",
        timeZone: "UTC",
      }) + ` ${String(p.hour).padStart(2, "0")}:${String(p.minute).padStart(2, "0")}`;
    };
    return { stats, from: label(start), to: label(end), message: messages.weeklyMessage({ stats, from: label(start), to: label(end) }) };
  }

  async function weekly(friday = lastReportFriday()) {
    const { stats, message } = await weekReport(clock.epochAt(addDays(friday, -7), 14, 0), clock.epochAt(friday, 14, 0));
    await slack.post(message);
    return stats;
  }

  // Finds ratings the webhook missed or changes it did not report, and fills
  // in topics Intercom set after the post.
  async function reconcile({ days = RECONCILE_DAYS } = {}) {
    const now = nowSeconds();
    let found = 0;
    let topics = 0;
    for await (let conv of intercom.searchRated(now - days * 86400)) {
      if (conv.conversation_rating === undefined) conv = await intercom.getConversation(conv.id);
      const r = conv.conversation_rating;
      if (!r || r.rating == null) continue;
      const row = getRating.get(String(conv.id));
      if (queue.has(conv.id)) continue;
      const newRating = row && r.created_at != null && row.rating_created_at != null && r.created_at > row.rating_created_at;
      if (row && !newRating && row.score === Number(r.rating) && (row.remark || null) === (r.remark || null)) {
        if (await ratings.refreshTopic(conv)) topics++;
        continue;
      }
      found++;
      if (!row && (r.created_at || 0) < now - LATE_POST_LIMIT) {
        await ratings.processConversation(conv.id, { conversation: conv, post: false });
      } else {
        queue.enqueue(conv.id, now);
      }
    }
    if (found) log.info(`Reconcile: ${found} new or changed ratings`);
    if (topics) log.info(`Reconcile: topic added to ${topics} rating posts`);
    return found;
  }

  // Imports history without Slack posts, so the streak record starts correct.
  async function backfill({ days, onProgress = () => {} }) {
    let seen = 0;
    let saved = 0;
    for await (const conv of intercom.searchRated(nowSeconds() - days * 86400)) {
      const result = await ratings.processConversation(conv.id, {
        conversation: conv.conversation_rating === undefined ? null : conv,
        post: false,
      });
      seen++;
      if (result === "saved") saved++;
      if (seen % 50 === 0) onProgress({ seen, saved });
    }
    return saved;
  }

  // Fills in who closed each saved rating, its team inbox and its topic, where
  // the closer or team is missing.
  // recheckTeams: work out the team and topic again for every saved rating.
  async function classify({ onProgress = () => {}, recheckTeams = false } = {}) {
    const counts = { human: 0, bot: 0, unknown: 0, failed: 0 };
    const teams = {};
    const rows = recheckTeams ? allRatings.all() : unclassified.all();
    for (const [i, row] of rows.entries()) {
      try {
        const conv = await intercom.getConversation(row.conversation_id);
        const closer = closedBy(conv) ?? "unknown";
        const team = await ratings.teamFields(conv);
        const topic = topicFields(conv);
        setClassified.run(closer, team.team_id, team.team_name, topic.category, topic.product_area, topic.outcome,
          row.rating_key);
        counts[closer]++;
        const label = team.team_name || (team.team_id === "none" ? "No team" : `Team ${team.team_id}`);
        teams[label] = (teams[label] || 0) + 1;
      } catch (err) {
        counts.failed++;
        log.warn(`Classify ${row.conversation_id}: ${err.message}`);
      }
      if ((i + 1) % 50 === 0) onProgress({ checked: i + 1, total: rows.length, ...counts });
    }
    return { ...counts, teams };
  }

  return { morning, weekly, weekReport, streakStats, milestoneState, celebrateBeforeBreak, reconcile, backfill, classify, lastReportFriday };
}

module.exports = { createJobs };
