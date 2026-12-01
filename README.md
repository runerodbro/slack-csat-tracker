# slack-csat-tracker

Posts Intercom CSAT ratings to Slack, counts the streak of days with 100%
positive ratings, celebrates records, and sends a weekly report.

## What it does

### Rating posts

Each rating (1–5) is posted to Slack 5 minutes after it arrives, as a compact
list:

```
😃 Conversation rated
• Assignee: @Jane · Support Chat
• Customer: Name (email)
• Comment: "…"
• Topic: Bug / Troubleshooting › Aliases · Solved for the customer 🎉
```

The heading links to the conversation. The assignee is an @mention when the
email matches a Slack user, followed by the team inbox the conversation was
closed in. The comment and topic lines show only when there is something in
them. The post has 5 lines at most, because Slack folds longer posts behind
"Show more". A long comment or topic can still wrap and make Slack fold the
post; the comment comes before the topic, so its start stays visible.

- If the customer changes the rating within the 5 minutes, only the final
  rating is posted.
- If the rating changes later, the Slack message is updated.
- If the conversation is reopened, closed again and rated again, that is a new
  rating: it gets its own post, and both ratings count. The first post stays
  as it was.

### Streak

The streak is the number of days since the last day with a 1–3 rating. Days
with no ratings count. A 1–3 rating on Tuesday gives a streak of 1 on
Wednesday morning.

- **Morning post**, Monday to Friday at 08:30 Copenhagen time: "🔥 CSAT
  streak: 296 days of 100% positive ratings", with the record, the date the
  streak started and the milestone tracker.
- **New record:** when the current streak is longer than the record, the post
  is gold and says "🏆 New record: 297 days of 100% positive ratings", with the
  number of days past the old record.
- **Milestone tracker:** one line with the next three milestones, nearest
  first: "🎯 Next: 365 Days in 29 days · 2026 - A PERFECT YEAR in 53 days ·
  400 ratings in a row: 12 to go". The milestones are:
  - every 100 days and every full year (365, 730…);
  - every 100 positive ratings in a row (the ratings that count in the
    streak), shown as ratings to go;
  - beating the record (when the streak isn't one), and twice the old record
    (when it is);
  - a calendar year without a 1–3 rating ("2026 - A PERFECT YEAR").
- **Celebration** when a milestone is reached, in any streak: a large header
  ("🎉 400 days of 100% positive ratings!"), statistics for the streak, thanks
  with @mentions of the 5 agents with the most ratings, the tracker, and a 🎉
  reaction. Two milestones on the same morning share one celebration ("🎉 400
  days · 400 positive ratings in a row!"). A milestone reached on a weekend or
  between two morning posts is celebrated in the next one, and a calendar year
  in the first morning post from 2 January. If a 1–3 rating breaks the streak
  first, the pending celebration goes out just before "Streak has been
  broken" (a calendar year then also on 1 January), so no milestone is lost.
  The "Morning streak post" switch covers these celebrations too.
- **Extra special celebrations**, with @here, a hall of fame of the longest
  earlier streaks, thanks to every agent in the streak, and 🏆🥇🎉🎊🔥
  reactions:
  - the first record post of a streak: "🏆 NEW RECORD: 227 days of 100%
    positive ratings";
  - every full year: "🏆 PERFECT YEAR: 365 days of 100% positive ratings",
    then "🏆 2 PERFECT YEARS: 730 days…";
  - a calendar year: "🏆 2026 - A PERFECT YEAR: Exclusively positive
    ratings".
- **Agents' perfect year:** when the team didn't have a perfect calendar
  year, the agents who did are celebrated in one post, at the same level:
  "🏆 2026 - A PERFECT YEAR for 4 agents", with @mentions and their number of
  ratings. An agent needs at least 30 ratings in the year and no 1–3. It goes
  out in the first morning post from 2 January, and only in January; nothing
  is posted when no agent qualifies. When the team had a perfect year, its own
  post covers everyone.
- **Agents who have left** (no longer in Intercom's teammate list with an
  inbox seat) are never named in thanks, the weekly top agents or perfect
  years. Their ratings still count in every number, and rating posts still
  show who the conversation was assigned to.
- **Streak broken:** a 1–3 rating posts "Streak has been broken 😭" after the
  5-minute delay, with how long the streak lasted and whether it beat the
  record. Only the first 1–3 rating of a day posts this.
- **Late changes:** if a positive rating is changed to 1–3 later, the streak
  breaks then. If a 1–3 rating is changed to positive, the break post is
  updated to "restored" and the streak is calculated again.

### Weekly report

Friday at 14:00 Copenhagen time, for Friday 14:00 to Friday 14:00: number of
ratings, average, % positive, the distribution, and the top 5 agents by number
of ratings with their average and % positive, and the same split by team
inbox, sorted by number of ratings ("No team" last). Ratings without an agent
count in the totals, not in the agent list.

### CX Score

Switched on in Home tab → Settings (off by default), the weekly report and
the Overview also show Intercom's CX Score: the "CX Score rating" conversation
attribute (1–5) that Intercom gives every conversation, rated or not.

- It covers the conversations closed in the period in the team inboxes picked
  in Settings. Before anyone picks, those are Support: Chat, Support: Email,
  Horizon: Chat, Horizon: Email, Billing Support and Customer Success.
- Only conversations a teammate closed count, as for CSAT, including
  conversations Fin handed over to a teammate. Intercom's own "Teammate CX
  Score" leaves those out, so the two numbers can differ. Intercom lists bots
  such as a renamed Fin as teammates too, so a closer without an inbox seat
  counts as a bot. A conversation moved to another team after the close, such
  as an internal follow-up team, counts under the team it was closed in.
- The score is calculated as Intercom does it: the share of scored
  conversations rated 4 or 5. It shows with the number scored out of all
  counted conversations, in total and per team inbox ("Support Email: 80%
  positive · 12 of 61 scored"). Intercom only scores a closed chat or email
  conversation with at least two customer and two teammate or chatbot replies
  and enough to go on, so many short conversations, often emails, never get a
  score. A team with fewer than 5 scored conversations shows "too few for a
  score".
- The Overview reuses a result for up to 15 minutes and shows its time.
  Without one, the Overview appears at once with "CX Score: Loading…" and
  fills it in a few seconds later. If
  Intercom can't be reached, the weekly report still goes out, with a note.

### Human ratings only

A rating counts only when a human closed the conversation, because Intercom
asks for the rating at that close. The last close before the rating decides:

- Closed by a teammate: counts.
- Closed by Fin, a renamed AI agent, a chatbot or a workflow: saved, but no
  Slack post, and left out of the streak, record, celebration and weekly
  numbers. The weekly report shows these ratings on one separate line.
- No close found: counts as human.

### Team inbox

The team is the inbox the conversation was closed in: the last team it was
assigned to before the close. A move afterwards, such as a workflow that sends
negative ratings to an internal follow-up team, does not change it. Without a
team assignment in the history, the conversation's current team is used. In
Slack, colons in team names are shown as spaces ("Support: Chat" →
"Support Chat").

### Topic

The topic comes from the conversation attributes Category, Product Area and
Outcome, in this order: Category › Product Area · Outcome. An attribute
matches with or without a suffix in brackets, so "Category (Support)" and
"Product Area (Horizon)" count. If several match, the first filled one is
used. Values that are not set are left out.

If Intercom sets the attributes after the post went out, the hourly check
adds the topic to the post once.

### Missed ratings

Every hour the app asks Intercom for ratings from the last 3 days and
processes any that did not arrive.

### Home tab

Open the app in Slack to see its Home tab, with two buttons:

- **Overview**, for everyone: the streak, the record and when the streak
  started; this week so far (ratings, average, % positive, the split per
  score, per team inbox, and ratings closed by bots); the posting channel and
  the schedule. A dropdown sends a preview of any post to the app's Messages
  tab, with the same data as `/csat preview`.
- **Settings**: workspace admins and owners and the app admins can change
  them; everyone else sees them read-only.
  - **Posting channel.** Picking one works like `/csat here`: the app posts a
    confirmation there. If the bot is not in the channel, nothing changes.
  - **1–3 channel** (optional). Every 1–3 rating post and every "Streak has
    been broken" post also goes here, whatever the switches and filters say.
    A rating changed from 4–5 to 1–3 gets a new post here; a copy whose
    rating changes is updated, also when it becomes 4–5. The app posts a
    confirmation in the channel. It can't be the same channel as the posting
    channel.
  - **App admins** can change settings and use `/csat here`. They can also
    add or remove app admins.
  - **Posts**: switches for rating posts, the morning streak post (with
    records and celebrations), the weekly report and "Streak has been
    broken" posts. They apply to the posting channel. Ratings are always
    saved and counted, and the streak and record are always kept. A
    celebration on a day the morning post is off comes with the next morning
    post. A post switched on again inside its window (see Schedule) still
    goes out that day. CLI commands always post.
  - **CX Score**: the switch and the team inboxes it covers (see CX Score).
  - **Rating posts in the posting channel**: which scores get a post, and
    "only when the customer left a comment" for 4–5 and for 1–3. The filter
    looks at the rating as it is now: a rating that passes after a change,
    such as an added comment, is posted then. A post that already exists is
    always updated.

The Home tab is drawn again every time someone opens it, so the numbers are
current.

### `/csat` slash command

| Command | What it does |
|---|---|
| `/csat here` | Posts go to this channel from now on. Only workspace admins and owners, and the app admins. The bot must be in the channel; it posts a visible confirmation there. |
| `/csat status` | Shows the posting channel, who set it, the streak and the schedule. |
| `/csat preview` | Shows the streak post, with the list of previews under it. |
| `/csat preview <post>` | Shows any post, see below. Anyone can use it. |
| `/csat help` | Lists the commands. |

Previews show how each post looks, without waiting for it to happen. They use
real data: the latest rating of that kind, today's streak and this week's
numbers. Where there is no real example, they use made-up sample data. A
preview posts nothing to the channel and uses up no celebration.

| Post | Shows |
|---|---|
| `rating` | The latest 4–5 rating post |
| `negative` | The latest 1–3 rating post, one with a comment if there is one |
| `changed` | That rating as changed from 🤩 |
| `streak` | The morning streak post |
| `record` | The gold new record post: today's, or the day the streak beats the record |
| `celebration` | The record celebration with @here, the hall of fame and every agent |
| `milestone` | The celebration for the next day milestone |
| `break` | The latest streak break post |
| `restored` | That break post as restored |
| `weekly` | The weekly report for this week so far |

Replies are only visible to the person who typed the command. After a channel
change, updates to older messages still happen in the channel where those
messages are.

### Side bar colors

| Post | Color |
|---|---|
| Rating 4–5, normal streak post | Green |
| Rating 1–3, streak broken | Red |
| New record | Gold |
| Break restored | Gray |
| Weekly report, celebration | No side bar, so Slack never collapses them |

### Schedule

Each scheduled post goes out once per period, unless it is switched off in
Settings. If the app was not running at
the planned time, the post goes out when it starts again inside the window:

| Post | Window |
|---|---|
| Morning streak | Monday–Friday 08:30–11:00 |
| Weekly report | Friday 14:00–18:00 |

## Setup

Needs Node.js 22.13 or later. No npm packages.

### Intercom

A private app in the Developer Hub with these scopes: Read conversations, Read
admins, and Read one user and one company (or Read and list users and
companies). Subscribe the webhook to `conversation.rating.added`, with the URL
`<app URL>/webhooks/intercom`.

### Slack

An app with a bot token and these scopes:

| Scope | For |
|---|---|
| `chat:write` | Posting (required) |
| `users:read`, `users:read.email` | @mentions and the admin check for `/csat here` and Settings |
| `reactions:write` | The celebration reactions |
| `commands` | `/csat` |

Missing optional scopes are skipped quietly. Invite the bot to the channel.

For `/csat`, create the slash command with the Request URL
`<app URL>/slack/commands`, and set `SLACK_SIGNING_SECRET` (Basic Information
→ App Credentials → Signing Secret). Without it the command and the Home tab
are off.

For the Home tab:

| Slack app page | Setting |
|---|---|
| App Home | Turn on the Home Tab and the Messages Tab. |
| Event Subscriptions | Turn on, Request URL `<app URL>/slack/events`, bot event `app_home_opened`. |
| Interactivity & Shortcuts | Turn on, Request URL `<app URL>/slack/interactions`. |

### Settings

Copy `.env.example` to `.env` and fill it in.

| Setting | |
|---|---|
| `INTERCOM_ACCESS_TOKEN`, `INTERCOM_CLIENT_SECRET` | Required. From the Intercom app. |
| `SLACK_BOT_TOKEN` | Required. |
| `SLACK_CHANNEL_ID` | Required. The default channel; `/csat here` overrides it. |
| `DB_PATH` | Where the database file is saved. |
| `SLACK_SIGNING_SECRET` | Turns on `/csat`. |
| `SLACK_ADMIN_USER_IDS` | Slack user IDs who are always app admins, besides the ones picked in Settings. |
| `STREAK_START_DATE` | The first day the streak and record count from. Use it to skip periods without real CSAT data; otherwise a gap in the data looks like a long streak. |
| `TIMEZONE`, `POST_DELAY_SECONDS`, `INTERCOM_API_URL` | Optional. Defaults: Europe/Copenhagen, 300, US Intercom. |

### First run

1. `npm run db:init` creates the database.
2. `node --env-file=.env scripts/cli.js backfill 1095` imports 3 years of
   ratings without posting them, so the streak record is correct.
3. `npm start`

## Commands

```bash
node --env-file=.env scripts/cli.js <command>
```

| Command | What it does |
|---|---|
| `backfill [days]` | Imports ratings from the last N days (default 365) without Slack posts. Safe to run again. |
| `classify` | Fills in who closed each saved rating, its team inbox and its topic, where the closer or team is missing. Add `--recheck-teams` to work out every rating's team and topic again. Safe to run again. |
| `streak` | Prints the streak and record. No post. |
| `morning` | Posts the streak now. A test run does not use up a celebration. Add `--celebrate` to preview the celebration. |
| `weekly [YYYY-MM-DD]` | Posts the weekly report for the Friday given, by default the last one. |
| `reconcile` | Looks for missed ratings. |
| `post <conversation-id>` | Processes one conversation now. |

Add `--channel=C0123` to post in a test channel for that one run. Each command
prints the channel it posts to.

## Troubleshooting

| Problem | Cause and fix |
|---|---|
| `Intercom ... 401 token_unauthorized` | The Intercom app misses a scope. |
| `Slack ...: not_in_channel` | Invite the bot to the channel. |
| `/csat` says "dispatch_failed" | Slack can't reach the app. Check the Request URL and that the app runs. |
| "bad signature" in the log | `SLACK_SIGNING_SECRET` or `INTERCOM_CLIENT_SECRET` is wrong. |
| A streak or record looks too long | A period without CSAT data. Set `STREAK_START_DATE` after it. |

## Development

```bash
npm test
```

Tests use fake Intercom and Slack APIs and an in-memory database. GitHub
Actions runs them on Node 24 for every pull request.
