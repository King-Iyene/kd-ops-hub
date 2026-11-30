# My AI Village — Feature List (for the swap)

*Dated 2026-11-30. This covers my "village": a virtual office you can walk around, a crew of AI executive agents, an owner dashboard, and the automations that run them. (I have a separate ops-automation system too; it's not included here — this is just the village.) No secrets, names, or numbers below — roles only.*

---

## 1. The space (map, office, rooms, avatars, look and feel, sounds, animations)

### A walkable 2.5D virtual office
- **What it does:** A big headquarters you walk around as an avatar, Gather-Town style, drawn on a single canvas. It has private offices, open desk pods, meeting rooms, a lounge, a boardroom, an auditorium with a stage, a reception, plus a second building with a game room, library, wellness room and focus pods, and an outdoor park with a beach, pond and woods.
- **Why it's useful:** It makes a remote team feel like a place, not a list of names. I can see who's around and drop into a conversation by walking over.
- **How it's built:** A React web app with the whole world/physics in pure JavaScript modules (tiles, walls, pathfinding), no game engine. Lives inside the main web app.
- **Size to copy:** Large.
- **Depends on:** A web host; real-time presence needs something like Supabase Realtime.

### Deep avatar customization
- **What it does:** Build your character from dozens of options — ~27 hairstyles, 40 outfits (including many Nigerian and global garments), 33 hats, beards, glasses, shoes, skin tones, plus 33 full-body costumes (robot, astronaut, animals, etc.).
- **Why it's useful:** People actually enjoy being there and make it their own; it's a tiny bit of fun that keeps them logging in.
- **How it's built:** Layered avatar drawing in canvas; each layer is an index into an option list.
- **Size to copy:** Medium.
- **Depends on:** Nothing special.

### Accessibility avatars (wheelchair, crutches, walking stick)
- **What it does:** Avatars can use a wheelchair, crutches (with a drawn leg cast) or a walking stick, and move at a matching speed.
- **Why it's useful:** Everyone sees themselves represented; it's a real feature, not a sticker.
- **How it's built:** Extra avatar drawing + a speed modifier.
- **Size to copy:** Small.
- **Depends on:** Nothing special.

### Live weather, day-night and seasons tied to a real city
- **What it does:** The office sky changes with the real time of day and can mirror real weather for a chosen city — if it's actually raining there, it rains in the office. It also knows local seasons (e.g. harmattan vs. rainy season).
- **Why it's useful:** Makes the place feel alive and grounded in where we actually are.
- **How it's built:** Free keyless weather API (Open-Meteo) + a sky/particle renderer; time uses the local timezone.
- **Size to copy:** Medium.
- **Depends on:** A free weather API (no key needed).

### World clocks + "when is the client awake" overlap
- **What it does:** Wall clocks show several time zones, and a helper shows when a client region's working hours overlap with ours in the next couple of days.
- **Why it's useful:** Saves me doing timezone math before scheduling a call.
- **How it's built:** Small pure time helpers; no external service.
- **Size to copy:** Small.
- **Depends on:** Nothing.

### Proximity voice/video calls with meeting rooms
- **What it does:** Walk near someone and you're on a call; walk away and it drops. Meeting rooms keep sound inside, can be locked, and outsiders can "knock." You can share your screen.
- **Why it's useful:** Spontaneous "walk over and talk" instead of scheduling a Zoom for everything.
- **How it's built:** Peer-to-peer WebRTC, signalling over the real-time channel, STUN with a TURN fallback for strict networks.
- **Size to copy:** Large.
- **Depends on:** A real-time channel (Supabase) and, for some networks, a TURN relay (Cloudflare free tier).

### Call recording with consent
- **What it does:** Approved people can record a room; everyone gets a banner, a sound and a visible REC light, and each recording is logged. It composites the shared screen with camera thumbnails.
- **Why it's useful:** Keeps a record of important calls without doing it behind anyone's back.
- **How it's built:** Browser MediaRecorder + a canvas compositor.
- **Size to copy:** Medium.
- **Depends on:** The recorder's browser tab staying open.

### Town hall + daily huddle bell
- **What it does:** One person can speak to the whole office from a podium (everyone sees a LIVE banner and can mute). There's also a daily huddle: at a set morning time an agent "rings the bell."
- **Why it's useful:** One-to-many announcements without a separate tool, and a gentle daily rhythm.
- **How it's built:** Audio routing rules on top of the calls system; a scheduled check for the huddle.
- **Size to copy:** Medium.
- **Depends on:** The calls system above.

### Office life: reactions, statuses, pets, vehicles, games, boards
- **What it does:** Emoji reactions, custom statuses (busy / focusing / DND), roaming dogs and cats you can call, ride-able bikes/karts, playable table tennis and table football, embeddable web games, an events calendar, and wall boards for values/mission/notices/polls/tasks.
- **Why it's useful:** Makes the space sticky and human, and gives light structure (events, polls, task board) in one place.
- **How it's built:** Small self-contained modules; the mini-games are hand-written, the web games are embeds.
- **Size to copy:** Medium (each piece is small; there are many).
- **Depends on:** Nothing special.

### Custom sounds (no files downloaded)
- **What it does:** Reception chime, ring, "wave," and recording cues — all generated in the browser, and silenced by Focus/DND.
- **Why it's useful:** Audio cues without hosting sound files or slowing load.
- **How it's built:** WebAudio tones.
- **Size to copy:** Small.
- **Depends on:** Nothing.

### Guest visitors with no account
- **What it does:** A team member emails an outsider a private link; the guest opens it, waits to be let in (or walks straight in if trusted), and meets us in a private visitor room for a couple of hours. They can't see anything else.
- **Why it's useful:** Bring a client or partner "into the office" without giving them an account.
- **How it's built:** A small backend function issuing tokenised links + a public visitor route.
- **Size to copy:** Medium.
- **Depends on:** An email sender and a backend function host.

### Desktop app wrapper
- **What it does:** The whole ops site + the virtual office packaged as one desktop app; its sounds pause when it's hidden in the tray.
- **Why it's useful:** Feels like a real app, always one click away.
- **How it's built:** Electron wrapper around the web app.
- **Size to copy:** Medium.
- **Depends on:** A build/release pipeline for installers.

---

## 2. Agents (who they are, roles, how they're organised, models used, memory)

### A real org chart of executive agents
- **What it does:** Eight AI "executives" with job titles, departments and a reporting line (a Chief of Staff on top, heads of finance, operations, marketing, engineering, etc., and two who roll up under other heads). You talk to the Chief of Staff, who routes to the right specialist.
- **Why it's useful:** I deal with one "person" who co-ordinates the rest, instead of micromanaging eight bots.
- **How it's built:** Agent rows in the database (role, department, reports-to) + a seeded "operating charter."
- **Size to copy:** Medium.
- **Depends on:** A database.

### Model and thinking effort set per agent
- **What it does:** Each agent has its own model and "thinking effort" set from the dashboard (heavier models for the hard roles, lighter for routine ones). What the screen shows is what runs.
- **Why it's useful:** I spend tokens where they matter and keep cheap roles cheap.
- **How it's built:** Stored on the agent; the local runner reads it per task.
- **Size to copy:** Small.
- **Depends on:** Running your own agent runner (below).

### A shared "charter" under every agent
- **What it does:** Every agent carries one shared behaviour standard (push back when I'm wrong, read before acting, no silent changes to how they work, escalate tech issues to engineering, be brief) plus its own role instructions.
- **Why it's useful:** Consistent judgment and tone across the whole crew without repeating myself.
- **How it's built:** A shared instruction block appended to each agent + role-specific text.
- **Size to copy:** Small (writing it well is the work).
- **Depends on:** Nothing.

### Three-layer memory
- **What it does:** A shared "company brain" every agent reads first; each agent's own notes (lessons, rules, facts, preferences, mistakes); and a running self-summary. I can read and retire any of it, or "teach" an agent a fact.
- **Why it's useful:** They stop re-asking me the same things and get better over time.
- **How it's built:** Database tables; agents write notes through their gateway; I edit the brain directly.
- **Size to copy:** Medium.
- **Depends on:** A database.

---

## 3. Seeing the work (dashboards, live status, task boards, logs, token/cost tracking)

### "Crew HQ" — the owner dashboard
- **What it does:** One private dashboard with tabs: Today (morning briefing), Decisions (approvals), Work (boards), Agents, Meetings, Memory, Settings. It's owner-only.
- **Why it's useful:** Everything about the crew in one place, built around "what needs me right now."
- **How it's built:** A section of the web app, reading the agents' database under strict access rules.
- **Size to copy:** Large.
- **Depends on:** The database + the agent system.

### Live status, and agents who walk to me with red flags
- **What it does:** In the office I can see each agent's status (working / thinking / walking / in a meeting) as a coloured ring. When an agent needs me, its character literally walks to my avatar and shows a red "Needs you: …" bubble; when two agents are talking, a grey bubble shows it.
- **Why it's useful:** I can tell at a glance what's live and what's waiting on me without opening anything.
- **How it's built:** A local animation that reads each agent's public status and my pending items — it costs no tokens (it's just drawing).
- **Size to copy:** Medium.
- **Depends on:** The office + the agent status data.

### Work board + hand-offs feed
- **What it does:** A Kanban board (Planned / In progress / Waiting for you / Done) built from proposals, orders, meetings, ideas and hand-offs, plus a feed of agent-to-agent hand-offs that flags anything stuck for more than 30 minutes.
- **Why it's useful:** I see the whole pipeline and catch work that's silently stalled.
- **How it's built:** Pure functions that assemble the board from the underlying data.
- **Size to copy:** Medium.
- **Depends on:** The agent system.

### Request lineage / "flow" trail
- **What it does:** For any request I made, it shows the full hop-by-hop path — who asked whom, who picked it up, who answered, who got woken — with timestamps and whether it came back to me.
- **Why it's useful:** When something takes a while, I can see exactly where it is and who's sitting on it.
- **How it's built:** A pure reconstruction from the message log + the wake queue; history is never rewritten, so it's a true audit trail.
- **Size to copy:** Medium.
- **Depends on:** The agent messaging system.

### Token and cost tracking
- **What it does:** Per-agent token use (today / week / month), charts, and a cost estimate; plus a team-wide daily token budget.
- **Why it's useful:** I know what the crew is spending and on whom, and nothing runs away with my usage.
- **How it's built:** The runner reports usage after each run; the dashboard charts it.
- **Size to copy:** Medium.
- **Depends on:** The agent runner reporting usage.

---

## 4. Controlling the work (approve/decline, pause/resume, triggers, schedules, to-dos, hand-offs)

### Approve-before-anything-changes queue
- **What it does:** Agents can't change data, pay, or ship code by themselves — they file a **proposal** that waits for me. I work a single stack one at a time, with a plain "if you approve / if you reject" note; for a data change it also shows a **before/after table** (the field, its value now, and the value proposed). Risky ones need a second confirming click.
- **Why it's useful:** The whole thing is safe by design: the crew does the thinking, I keep the final say.
- **How it's built:** A proposals table + an owner-only "decide" function that applies approved changes deterministically.
- **Size to copy:** Large.
- **Depends on:** A database with server-side functions.

### Agents keep my ops records up to date (expenses, invoices, subscriptions)
- **What it does:** The agents don't just read — they do the data entry for me. They can propose adding or updating records in my **own app's database** (expense tracker, invoices, subscriptions, vendors, clients, budgets), filling in the exact fields. On my approval it's written straight in, in one go (and rolls back if anything fails). The dangerous stuff is simply **not writable** — they can't mark money as paid, or touch payroll runs, payment lines or recurring payment schedules. It also won't let the same thing be entered twice.
- **Why it's useful:** My finance and ops records stay current without me typing them in — an agent spots a new subscription or a missing expense, fills it out, and I just click yes.
- **How it's built:** A fixed allow-list of which tables and columns are writable + a server-side function that applies an approved change in a single transaction, with duplicate guards.
- **Size to copy:** Medium.
- **Depends on:** My own app/database where the records live.

### Orders you give, with a right to push back
- **What it does:** I can give an agent an order that *must* be answered. The agent can accept, mark done, or **challenge** it with evidence — then I can say "they're right, drop it," **veto** the challenge, or "do it anyway."
- **Why it's useful:** I get real pushback when I'm about to make a mistake, but I always hold the final veto.
- **How it's built:** An orders table + a challenge/response flow.
- **Size to copy:** Medium.
- **Depends on:** The agent system.

### Pause / resume any agent (on-off switch)
- **What it does:** One toggle pauses an agent — it's never woken and burns no tokens — and resuming wakes it once to catch up. Nothing queued is lost.
- **Why it's useful:** I can switch off a whole function (say, marketing) when I don't need it, and save spend, without deleting anything.
- **How it's built:** A "paused" flag enforced in the database where work is queued, so every path is covered at once.
- **Size to copy:** Small.
- **Depends on:** The agent system.

### Event-driven wakes (no pointless polling)
- **What it does:** Agents only run when something actually happens — I message one, an agent messages a colleague, or a scheduled report is due. Built-in limits stop any storm (one wake per person per few minutes, caps per hour, no deep chains).
- **Why it's useful:** Cheap and calm — nothing runs on a clock it doesn't need, and no runaway loops.
- **How it's built:** A wake queue in the database with triggers and rate limits.
- **Size to copy:** Medium.
- **Depends on:** A database with scheduled jobs.

### Scheduled reports and a daily inbox sweep
- **What it does:** The Chief of Staff produces a daily brief, a weekly report, and (newer) monthly and quarterly reports, each forced to cover every direct report. Once a day it also reads my new mail and tells me only what matters.
- **Why it's useful:** I get a tidy "here's what happened and what needs you" without asking.
- **How it's built:** Scheduled database scans that wake the right agent; mail is read-only.
- **Size to copy:** Medium.
- **Depends on:** Scheduled jobs + a mail connector (read-only).

### Trigger an agent routine from outside automation *(built, not enabled)*
- **What it does:** A routine can be fired from outside (e.g. an automation or a cloud schedule) using an API token, not only from my PC. **This is the same cloud path as the optional cloud runner below, and it uses the same API token — which I never set up, so it's currently OFF.**
- **Why it's useful:** The crew could be nudged by external events, not just by me being online.
- **How it's built:** A small cloud function that fires a Claude Code "routine" via an API token.
- **Size to copy:** Small.
- **Depends on:** A Claude routine API token (not created yet) — same add-on as the cloud runner in Hosting.

### Ideas board
- **What it does:** Agents file ideas when they spot repeated manual work; similar ideas merge and gather support; I approve / build / ship / reject them.
- **Why it's useful:** The crew suggests its own improvements instead of waiting to be told.
- **How it's built:** An ideas table with a simple lifecycle.
- **Size to copy:** Small.
- **Depends on:** The agent system.

---

## 5. Talking to the agents and the team (chat, team chat / Zoho Cliq, voice, who can see or use what)

### Chat with each agent, a team channel, and a voice inbox
- **What it does:** A 1:1 chat with any agent, a **team channel built into my dashboard** — a group-chat-style feed showing all agent-to-agent and agent-to-me messages, with @-mentions — and a messages inbox that can read new messages aloud and take dictation by mic. (This channel is *inside the app*; it's not Slack and not my real team chat — posting to my actual team tool, Zoho Cliq, is the separate feature below.)
- **Why it's useful:** I can talk to the crew the way I'd talk to a team, including hands-free, without leaving the dashboard.
- **How it's built:** Messages table + browser text-to-speech and speech-to-text.
- **Size to copy:** Medium.
- **Depends on:** The agent system; voice uses the browser only.

### Agents post to our team chat tool, within limits
- **What it does:** Agents can read a permitted team-chat channel and post follow-ups/announcements under a standing permission I grant (max posts a day, allowed kinds), signed as from the system. They can never post money/payroll/bank content, and urgent alerts to me never go there.
- **Why it's useful:** The crew can nudge the human team in the tool they already use, safely.
- **How it's built:** A backend bridge to the chat tool, with the limits enforced in the database and every post logged.
- **Size to copy:** Medium.
- **Depends on:** A team-chat tool with an API (I use Zoho Cliq).

### I choose who else can see and talk to the agents
- **What it does:** By default only I see the executives. I can name specific people as "viewers" who can see them and **ask questions** — but a question is not an order: viewers can't approve, change anything, read my briefings, or see private info. Everyone else sees an empty office.
- **Why it's useful:** I can show the village to a trusted colleague without handing over control.
- **How it's built:** A viewer list enforced in the database's access rules (not just hidden in the UI), with a separate question-only chat.
- **Size to copy:** Medium.
- **Depends on:** A database with row-level security.

---

## 6. Safety and guardrails (permissions, approvals before sends, blocked actions, testing rules)

### Agents can only read, talk, and propose — never act
- **What it does:** No agent can write finance data, pay, delete, or touch code/servers by itself. Its powers are columns it can't edit; clever prompts can't widen them.
- **Why it's useful:** The scary stuff is impossible by construction, not by good behaviour.
- **How it's built:** All agent actions go through one "gateway" where every operation re-checks that agent's permissions server-side.
- **Size to copy:** Large.
- **Depends on:** A database with server-side functions.

### Per-agent permission list + read scope
- **What it does:** Each agent has an explicit list of what it may propose (e.g. advice, data changes, file edits, infra go-aheads) and a separate list of what data it may read. A finance agent can't read engineering billing unless allowed, and so on.
- **Why it's useful:** Least privilege — each role sees and touches only its own area.
- **How it's built:** Allow-lists on each agent, checked on every call.
- **Size to copy:** Medium.
- **Depends on:** The gateway above.

### Read-only **external** connectors with a safety gate
- **What it does:** When an agent reaches my *outside* tools — Google Drive, mail, Zoho files — a gate lets through only read operations; any create/change/delete there needs my approval first and is then done by a one-off, single-purpose session. There's no "share" or "permanent delete" anywhere; trash is recoverable. *(Writing into my own app database — expenses, invoices, etc. — is a separate, also-approval-gated capability; see "Agents keep my ops records up to date" in Section 4.)*
- **Why it's useful:** Agents can learn from my real files and mail without ever quietly changing them.
- **How it's built:** A pre-action hook that fails closed (if it can't understand a call, it refuses).
- **Size to copy:** Medium.
- **Depends on:** Running your own agent runner with hooks.

### No double-spends (idempotency ledger)
- **What it does:** A hidden ledger makes sure the same payment, invoice or email is never proposed twice, even if an agent retries.
- **Why it's useful:** Stops the classic "charged them twice" automation disaster.
- **How it's built:** A unique key claimed when a proposal is made.
- **Size to copy:** Small.
- **Depends on:** A database.

### No keys or secrets live in the code
- **What it does:** Passwords, tokens and other secrets aren't written into the codebase. They sit **encrypted in a secret store (Supabase Vault)**, and the code just looks them up by name when it runs.
- **Why it's useful:** The code is safe to share or back up with nothing sensitive in it, secrets never end up in version history, and I can rotate a key without touching code.
- **How it's built:** Secrets stored in the database's Vault; functions read them by name at runtime.
- **Size to copy:** Small.
- **Depends on:** A secret store (Supabase Vault, or any equivalent).

### Nothing leaves under a human's name without approval
- **What it does:** Anything client-facing goes out under a person's name only after I approve it; the agents are an internal structure, not something shown to clients.
- **Why it's useful:** Protects the brand and avoids "an AI emailed my client" moments.
- **How it's built:** A rule in the charter + the approval gate.
- **Size to copy:** Small.
- **Depends on:** The approval system.

### A sandboxed "engineer" that can't go rogue
- **What it does:** When I approve a coding task, a one-off session does it in an isolated copy of the repo and can only: work on its own branch, run tests/lint, and open a pull request. It can't push to the main branch, force-push, merge, or read secret files.
- **Why it's useful:** I get real code changes as reviewable PRs, with zero chance of it shipping itself.
- **How it's built:** A locked-down Claude Code session with a strict allow-list hook.
- **Size to copy:** Large.
- **Depends on:** Claude Code + a git host (GitHub).

---

## 7. Self-improvement (reviews, audits, bug desk / "engineering team", learning from decisions)

### Learning from every decision
- **What it does:** When I reject a proposal, the reason is written into that agent's memory as a lesson, so it doesn't repeat the same ask. Corrections become standing facts.
- **Why it's useful:** The crew gets sharper the more I use it, instead of making the same mistakes.
- **How it's built:** The "decide" function writes a note on rejection.
- **Size to copy:** Small.
- **Depends on:** The memory + approval systems.

### Mistakes log + 3-strike accountability
- **What it does:** Managers (and I) can log a mistake against an agent; a failed approved change auto-logs one. At three mistakes in 30 days, the Chief of Staff is told and decides whether it's worth proposing a replacement.
- **Why it's useful:** Quality is tracked, and a consistently weak role can be swapped out on evidence, not vibes.
- **How it's built:** A mistakes table + a trigger that notifies the Chief of Staff.
- **Size to copy:** Medium.
- **Depends on:** The agent system.

### Hire / retire agents (with inheritance)
- **What it does:** Only the Chief of Staff can propose letting an agent go (needs the logged evidence) or hiring a replacement; on my approval the system switches the old one off, moves its reports up, and stands up the new one inheriting the same brief and permissions under a new name.
- **Why it's useful:** The "team" is editable like a real org, safely and on the record.
- **How it's built:** Database functions that carry out an approved hire/retire deterministically.
- **Size to copy:** Medium.
- **Depends on:** The agent system.

### A weekly engineering "improvement review" + bug desk
- **What it does:** The engineering agent reviews the systems it owns every week and brings a running list of upgrades, tech debt and risks (with a read on urgency and cost). Any agent escalates a technical snag straight to engineering. Approved fixes become pull requests.
- **Why it's useful:** The village keeps improving itself and has a single place for "something's broken."
- **How it's built:** A scheduled wake for the engineering agent + the sandboxed engineer above.
- **Size to copy:** Medium.
- **Depends on:** Claude Code + a git host.

### Agents hold their own meetings
- **What it does:** I can call a meeting, pick 2–8 agents and a chair; they then run it themselves over a few rounds and the chair writes structured minutes (summary, decisions, what needs me, action items). Action items become follow-ups. The meeting itself changes nothing — anything real still comes back as a proposal.
- **Why it's useful:** For a cross-department question, I get a reasoned, multi-view answer instead of eight separate replies.
- **How it's built:** A meetings table with rounds + the wake system.
- **Size to copy:** Medium.
- **Depends on:** The agent system.

---

## 8. Hosting and running (local vs online, accounts, plans, uptime)

### Two uptime stories: dashboard always on, agents run on my PC
- **What it does:** The office and dashboard are cloud-hosted, so they always load. The **agents only think and act while a small program (the "crew daemon") is running on my PC.** If my PC is off, the dashboard still works but the agents are idle; their queued work waits.
- **Why it's useful:** I can look at everything anytime, and I keep physical control over when the agents actually run (and spend).
- **How it's built:** Web app on a cloud host (Vercel) + database/functions (Supabase); a Node program on my PC that drives the agents.
- **Size to copy:** Large.
- **Depends on:** A cloud web host + a database/functions host + an always-on (or when-I-want-it) PC.

### Agents run on my own Claude login — no API keys, no per-token bill
- **What it does:** The daemon runs each agent as a short Claude Code session using my Claude login, so work is covered by my plan rather than metered API keys. Each agent gets only its own narrow access token.
- **Why it's useful:** Simpler and cheaper than wiring raw API keys, and each agent is sandboxed to its own permissions.
- **How it's built:** The local daemon shells out to the Claude Code CLI, one session per task.
- **Size to copy:** Medium.
- **Depends on:** A Claude subscription + Claude Code installed on the PC.

### Optional cloud runner (built-in, but OFF — I never set up the token)
- **What it does:** There's a second, backup way for the crew to run with my PC off: a cloud function that fires a scheduled Claude routine and pulls from the same waiting-work queue as the PC daemon (so the two never run the same job twice). **It only turns on if you give it an API token/secret, and I never set that up — so it's currently OFF, and the agents only run while my PC is on.** *(built, not enabled)*
- **Why it's useful:** An optional always-on fallback, if I ever want the crew to act without leaving a PC on.
- **How it's built:** A cloud function that fires a Claude routine, using an API token.
- **Size to copy:** Small.
- **Depends on:** A Claude routine API token (which I haven't created), so this is not currently enabled — it's an add-on to the PC daemon.

### Auto-deploy on merge
- **What it does:** Database changes and backend functions deploy automatically when I merge to the main branch (via CI).
- **Why it's useful:** I ship by merging; no manual dashboard steps.
- **How it's built:** GitHub Actions pipeline.
- **Size to copy:** Small.
- **Depends on:** A git host with CI (GitHub Actions).

---

## Top 5 I'm proudest of

1. **Agents run their own meetings** — I call a meeting, pick who attends and who chairs; the agents then debate it themselves over a few rounds, and the chair writes real minutes (decisions, what needs me, action items that become follow-ups). I get one reasoned, multi-department answer instead of eight separate replies — and the meeting itself changes nothing until I approve.
2. **A whole AI org run through one Chief of Staff** — I talk to a single agent; behind it is a real org chart (heads of finance, ops, marketing, engineering, etc.) that hands work off to each other, escalates, reports on a daily/weekly cadence, and even manages its own hire/fire on logged evidence. It behaves like a small company, not a pile of bots.
3. **Agents physically walk to my avatar with a red "Needs you" flag** — in the 2.5D office I can read the entire state of the business at a glance: who's working, who's talking to whom, and what's waiting on me pops up as a red bubble over my character. It costs zero tokens (it's just animation reading their status).
4. **A sandboxed "engineer" agent that ships real pull requests** — I approve a coding task and a locked-down session does it in an isolated copy of the repo, runs the tests, and opens a pull request for me to review. It physically *cannot* push to the main branch, force-push, merge, or read secret files. Real code changes, zero chance of it shipping itself.
5. **Nothing changes without my approval — and I can replay the whole path** — agents can only read, talk and *propose*; I approve one decision at a time (and for a data edit I see a before/after table of exactly what will change), and for any request I can see the full hop-by-hop trail (who asked whom, who picked it up, who's sitting on it, with timestamps). Safe by construction, and fully auditable.

---

## Known gaps (things the agents do NOT do yet that I've wanted)

- **The crew is tethered to my PC.** The agents only think and act while the program on my computer is running. A cloud version that would keep them going with the PC off is **built but switched off** (I never set up the token), so there's no true hands-off, 24/7 autonomy yet.
- **They can't close the loop on outbound actions.** The agents are great at reading, deciding and *preparing* — but they can't actually send an email, reply to a client, post freely outside one allow-listed team channel, or move money. Everything that leaves the building or spends money is drafted by them and then done by a human. So it's a brilliant back office, not something that acts on the outside world on its own.
- **No web access or live research.** Agents only see the data I've connected (my files, mail, and app database). They can't browse the internet or search for live outside information — prices, a company's details, news — so any research still comes from me.
- **I'm the only approver — nothing moves without me.** Every change needs my yes; there's no deputy who can approve on my behalf and no "auto-approve low-risk stuff" beyond one tiny trial. If I'm away, the work just piles up waiting.
- **I can't set up new recurring agent jobs myself.** The report and inbox rhythms (daily/weekly/monthly/quarterly, the mail sweep) are baked into the system. Adding a new "every Monday, do X" job means a code change, not a toggle on a settings page.
- **Memory is simple notes, not smart recall.** Each agent keeps a capped list of written notes plus a shared "brain" I edit by hand. There's no clever memory that automatically surfaces the single most relevant past lesson for the situation — an agent only remembers what it thought to write down or look up.
- **They can't fully self-organise.** Agents can hand work to each other, but they can't call their own meetings (only I convene those) and their chains are deliberately capped (no deep "A wakes B wakes C wakes D," only a few at a time), so they can't spin up a big self-directed task force.

---

*End of list. Happy to go deeper on any feature if your Claude wants the mechanics.*
