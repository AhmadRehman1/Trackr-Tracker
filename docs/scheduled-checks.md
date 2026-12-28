# The checks that run by themselves

Some jobs need judgement rather than code, so Claude does them on a schedule (the "Scheduled" list in the Claude app):

| When (London) | What | Its instructions |
|---|---|---|
| Monday and Thursday, 11:13 | Looks for programmes the job sites don't have | [firm-search.md](firm-search.md) |
| Monday, 08:37 | Settles dead links and closing dates that sites disagree on | [dead-link-check.md](dead-link-check.md) |
| Once at a time, every few weeks | Reminds Ahmad to read the Workday boards in Chrome, then adds what they found | [workday-refresh.md](workday-refresh.md) |

Everything else (the emails, the listings, the site-down alarm) runs on GitHub and Cloudflare, with no chat involved.

## How they start

When a schedule is made from a chat, as these were, the chats it opens don't have this project, and can't add it. That stopped the firm search ten times between 30 November and 28 December 2026, and half of the first Monday check. So each schedule wakes one chat, **"Trackr: starts the scheduled checks (keep this)"**, which has the project. It opens a new chat with the project attached, tells it which page above to follow, and stops. Each run is then a fresh chat that can read, push and open a pull request.

- **Don't archive or delete that chat.** If it goes, ask Claude in this project: "set the scheduled checks up again from docs/scheduled-checks.md".
- To change what a check does, change its page above. There's nothing to change in the schedule.
- To pause one, switch it off in the app's Scheduled list.
- **To run one now,** open that chat and say "start the firm search" or "start the dead-link check". Not from the Scheduled list: a run started by hand there can open a chat of its own, which has no project.
- The other way to do it is by hand: in the Scheduled list, open the check, press Edit and pick this repository. Its runs then have the project themselves, and its message can be just "Follow docs/firm-search.md from start to finish."

## Setting them up again

1. `create_session` with this repository as `source_url`, titled as above, and told: "You only start other chats. When a schedule wakes you, do exactly what its message says, and never the check itself."
2. `create_trigger` for each line of the table (the Workday one with `run_once_at`), with that chat as `persistent_session_id` and this message (the names and page from the table):

   > Start today's firm search. Call create_session once, with source_url https://github.com/AhmadRehman1/Trackr-Tracker, title "Trackr firm search, <day and month>", tags trackr and routine, and the prompt "Do today's firm search for Ahmad's Trackr. Follow docs/firm-search.md in the Trackr-Tracker folder from start to finish. You may push to claude/firm-search-<date> and claude/firm-search-log." Then check with get_session that the new chat has the repository. If it couldn't be made or has none, tell Ahmad by push notification that the search couldn't start, and why. Otherwise say what you started, and stop.
3. Run each once, and read what the new chat did: a schedule only says whether its message was delivered, not whether the work got done. `fire_trigger` wakes the starter only when it's given no `text`; with some, it opens a chat of its own that can't start others (found 28 December 2026). A `run_once_at` a few minutes ahead tests the real thing.
