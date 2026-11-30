# KDOffice — Office Crew Capability Inventory

**Prepared:** 30 November 2026
**Scope:** The **Office crew** multi-agent platform only — the "KDOffice" system: the virtual Office visual layer, the Crew HQ owner dashboard, the named executive agents (Hale, Charles, Arthur and the rest), and the crew daemon. This document **excludes** the separate **Ops agents** system; "Scope & system boundary" (§0) marks exactly where the line sits.
**Source:** Read directly from the codebase and database schema of the `kd-ops-hub` repository (a monorepo hosting several systems), file by file and migration by migration. No business content, client data, financial figures, real agent conversations, or secrets are reproduced; examples are generic placeholders, tokens/keys are fake, and the Supabase project ref and the owner's profile id are shown only as placeholders.

---

## Index

| # | Section |
|---|---------|
| **0** | **Scope & system boundary** |
| **0.1** | **Branch check** (live vs. built-not-merged) |
| — | **PART 1 — The Office (visual / UX layer)** |
| 1.1 | What the Office is & how it is reached |
| 1.2 | The world model: tiles, zones, collision, pathing, furniture |
| 1.3 | Maps & templates (Team / Personal / HQ / Blank) + Executive Wing |
| 1.4 | Avatar system & customization (incl. the finer AI-executive avatar) |
| 1.5 | Location → in-world weather, sky/day-night/seasons, clocks |
| 1.6 | **Presence & the owner-only gating** (who sees/interacts with the agents) |
| 1.7 | Movement, zones, intents & **how executives walk to the owner (red "Needs you")** |
| 1.8 | Statuses, reactions, name tags |
| 1.9 | Town hall, daily huddle, chime |
| 1.10 | Calls subsystem (proximity voice/video, locks, screen-share, recording) |
| 1.11 | Vehicles, games, events, boards, pets, interact |
| 1.12 | Guests & desktop delivery (+ backend functions) |
| — | **PART 1.5 — Crew HQ (the owner's dashboard)** |
| — | Today · Decisions · Work (Board/Orders/Ideas/Hand-offs/Flow) · Agents · Meetings · Memory · Settings · search · notifications · limits · visitor panel |
| — | **PART 2 — The Office Crew Agents (agent/daemon platform)** |
| 2.1 | The roster (8 agents) & org chart |
| 2.2 | How an agent is defined |
| 2.3 | Permission taxonomy vs. read scope |
| 2.4 | The shared character/charter layer |
| 2.5 | The crew gateway (single door; every operation) |
| 2.6 | Request routing: agent → agent (wake queue, hand-offs, depth) |
| 2.7 | Decisions, approvals & **how the owner vetoes** |
| 2.8 | Orders & challenges |
| 2.9 | Request lineage / audit trail (Flow) |
| 2.10 | Mistakes, accountability & the 3-strike rule |
| 2.11 | Hiring & firing — **how Hale proposes; on/off agents** |
| 2.12 | Meetings — **who convenes, who chairs, who attends** |
| 2.13 | Ideas module |
| 2.14 | Memory & the company brain |
| 2.15 | Pause / resume (turn an agent on/off) & token effect |
| 2.16 | Model & effort per agent |
| 2.17 | Cliq (team-chat) integration & standing permissions |
| 2.18 | **Who may see & chat with the agents besides the owner** (viewers) |
| 2.19 | The crew daemon (how agents actually run) |
| 2.20 | Engineer executor (Arthur → pull requests) |
| 2.21 | Reporting cadence (daily / weekly / monthly / quarterly) |
| 2.22 | Third-party integrations |
| 2.23 | External trigger API token |
| 2.24 | The Claude account / login |
| 2.25 | Infrastructure & the two uptime stories |
| **3** | **Recently merged to `main`** (now live) |
| **4** | **Shared infrastructure & boundary flags** |

---

## 0. Scope & system boundary

The `kd-ops-hub` repository is a **monorepo** holding more than one product. The Office crew is only part of it.

**Office crew (documented here):**
- `src/features/crew/` — the **Crew HQ** owner dashboard.
- `src/features/office/` — the **virtual Office** visual/UX layer.
- `tools/crew-daemon/` — the **crew daemon** (`crew-daemon.mjs`, `crew-guard.mjs`, `crew-call.mjs`) that runs the agents on the owner's PC.
- Supabase: the `crew_*` and `office_*` migrations, and edge functions `crew-gateway`, `crew-wake`, `crew-cliq`, `crew-cliq-test`, `office-turn`, `office-guest`.
- Docs: `docs/virtual-office/`, `docs/crew-design/`.

**Ops agents (NOT documented — a different system):**
- `src/features/ops-agent/`; Supabase `agent_*` migrations; edge functions `agent-ai`, `agent-chat`, `agent-cliq-monitor`, `agent-connections`, `agent-dispatch`, `agent-inbound`; `docs/ops-agent-*.md`.

**Other, unrelated parts (neither system):** the KDOps operations web app itself (finance, payroll, expenses, fleet, HR, the custom database module), the Paystack/Flutterwave payment functions, and the `timetrack` feature with its `desktop-agent` time-tracker. Mentioned only where the Office crew touches them.

> **Boundary call-out:** the two agent systems are **not isolated.** They are different codebases in **one repository**, deployed to **one Supabase project** and **one Vercel site**, and both reach Zoho Cliq (via separate functions). The exact shared-infrastructure points are in **§4**. No Office-crew code imports Ops-agent code or vice-versa; the crew's only cross-feature UI dependency is on `office/` (avatars).

---

## 0.1 Branch check

Two branches exist in this repo: `main` and one active working branch. **No separate repo exists for the Office frontend vs. the agent/daemon backend** — they live together in this monorepo (`desktop-office/package.json` literally describes "the KD Squares ops site and the virtual Office as one desktop app"; the daemon is in `tools/crew-daemon/`).

- **`main`** (= `origin/main`): the live, deployed state. Already contains the great majority of the Office crew — the virtual Office, Crew HQ, the daemon, the gateway, the wake/meeting/idea/memory/mistake systems, the Cliq bridge, and the full **KDOffice Operating Charter** (org chart, shared behavioural standard, approval gates).
- **Working branch** (a Claude-session branch): held two finished features in review plus routine type regenerations. **As of 2026-11-30 these have been merged to `main` and deployed** (see **§3**); the branch otherwise matches `main`.

---

# PART 1 — The Office (the visual / UX layer)

## 1.1 What the Office is & how it is reached

A **Gather-Town-style 2.5D virtual office** rendered on a single HTML5 canvas, built **inside** the KDOps web app (not a separate product). Route `/office` (`App.tsx`) renders the lazy `OfficePage`, gated to signed-in employees. A separate **public** guest route `/visit/:token` opens only a visitor room, with no sign-in. The renderer is deliberately swappable ("kept swappable for 3D later"); all spatial/physics logic lives in pure, unit-tested modules under `office/world/` (~80 test files), with no React/canvas/network inside them.

Per the planning docs (`docs/virtual-office/{PLAN,RESEARCH}.md`): the walkable office + calls are built and live; guests, mobile layout, minimap, saved chat history, a hosted TURN relay, and separate leadership offices are partly built / planned. The code is ground truth where it differs from the docs.

## 1.2 The world model (`world/types.ts`, `world/world.ts`)

Coordinates are in **tiles** (1 tile = 1 unit; x right, y down). A `MapDef` holds width/height, a `walls[y][x]` boolean grid, a list of `Zone` rectangles, a `spawn`, a furniture `items` list, a `buildArea`, optional floor overrides, and a `style` of `office` or `hq` (`hq` draws brick walls, no sky windows). `PLAYER_RADIUS = 0.3`; `WALK_SPEED = 6.4` tiles/sec.

**Zones.** `ZoneKind = meeting | lounge | area | portal | office`. Extras: `target` (`team`/`mine` portals), `floor` (`wood | grass | stone | gray | carpet | scifi`), `sign` (a wall name-plate, optionally with an avatar face), `open` (claimable but not voice-walled), `seat` (a single claimable/lockable desk seat). `zoneAt()` resolves the most specific zone by rank (portal < meeting/office < lounge < area). `isRoom()` = a non-open meeting/office room (voice stays inside, lockable).

**Collision, movement, pathing.** `buildSolid()` merges walls + solid furniture (tall plants block only their trunk tile; a pond blocks only tiles inside an ellipse). `advance()` slides along walls and eases around corners instead of stopping dead. Diagonals are normalized (not faster). `facing()` → 0 down / 1 left / 2 right / 3 up. `extrapolate()` does dead-reckoning between network updates (1/30 s slices; gives up after 3 s). Pathing: BFS `findPath()` routes around walls/furniture/people; `smoothRoute()` string-pulls the route into straight runs checking body width; `nearestOpenTile()`, `lineClear()`, `reachable()`; `wallBetween()` ray-marches walls so **sound cannot pass through walls** (used by call occlusion).

**Furniture catalogue** (`ITEM_DEFS`, ~130 types `{w,h,solid,label}`): desks (desk, standingdesk, execdesk, cornerdesk, longtable, conference, roundtable…), ~17 seat types (chair, stool, beanbag, sofa, bench, gamingchair, executivechair, rockingchair, armchair, loveseat, ottoman…), desk-top objects (computer, laptop, dualmonitor, ultrawide, papers, mug, books, globe, trophy, headphones…), plants/nature (tree, palm, pinetree, hedge, monstera, orchid, lavender, cactus, bamboo…), water/beach/woods (pond, waterfall, sea, sand, dock, boat, umbrella, campfire, tent, lantern…), work props (whiteboard, tv, printer, cooler, vending, filecabinet, kanban, barchart, orgchart, worldmap), identity walls (valueswall, missionwall, noticeboard, wallclock), interactive props (gong, mailbox, arcade, gametable, foosball, tabletennis, pollboard, eventboard, podium, phonebooth), vehicles (bike, kart), pets (dog, cat), and a bedroom/clothes set. Rotation swaps w/h on quarter-turns; a `NO_MIRROR` set keeps readable text (boards, clocks, charts) un-flipped.

**Interaction model.** `INTERACTIVE` maps a prop to a prompt ("Sit down", "Ride the bike", "Ring the gong", "Open the mailbox", "Play a game", "Speak to the office", "Open the task board", "Open the polls", "Core values", "Mission & vision", "Notice board", "Lie back"…). `nearestInteractive()` priority: boards/podium/gong → a bike/kart (only when almost on top) → a seat → default reach 1.25. One person per seat (WeakMap-cached seat index). Riding a vehicle = 1.95× walk speed.

**Placement/sanitation.** `canPlace()` enforces: inside the build area, off walls, no solid overlap, desk-top items must sit on a surface tile, and nothing may cut off a zone/door/entrance (flood-fill reachability from spawn). `sanitizeItems()` caps saved layouts at **300 items**, validates type/coords/rotation/paint-colour, re-IDs collisions, and drops anything invalid — so a corrupt saved layout can't crash or trap anyone.

## 1.3 Maps & templates (`world/templates.ts`, `world/wing.ts`)

`buildTemplate(name, people)` dispatches `team | personal | hq | blank`:
- **Team office** (40×26): open floor with desk clusters, a lounge, **3 meeting rooms** behind a wall with 2-tile doors, and a portal to your own office.
- **Personal office** (16×12): a small private room with a door back to the team office.
- **HQ** (104×66, the **live** headquarters, `style:hq`): a wooden building in a garden with water. Named zones: **9 private offices** along the top (each with a wall name-plate: occupant name + avatar, or "Free office"); **open desk pods** (4 pods × 6 = **24 claimable/lockable single seats**, "`<name>`'s seat" / "Free seat"); a courtyard with fountain and palms; a lounge (a dog and a cat live here); an **Executive Wing** (sci-fi floor); an **Agents' boardroom**; a **Boardroom**; an **Auditorium** (stage + podium + seat rows); a music corner; a reception; and **Campus East** — a second building via a covered walkway with a game room, quiet library, wellness room, workshop, event hall, **5 focus pods**, an avenue with two gongs and two podiums; outside, a nature park with a beach/jetty/boat, a pond with a waterfall, flower beds, a coffee bar, and a pine woods with a campfire. Everyone currently shares this single HQ office.
- **Blank** (40×30): an empty room for building from scratch.

**Executive Wing** (`world/wing.ts`): fixed geometry shared by the map builder and the agent-walk simulation — `WING = {33,12 → 60,22}`, a `BOARDROOM`, 3 `BREAK_SPOTS` (coffee/cooler/vending), a `CFO_POST` where the Chief of Staff stands, and `DESK_SLOTS` = **21 desks** in 3 rows of 7 (comment: 15 taken, 6 ready for next hires). This is where the AI executives live on-screen.

## 1.4 Avatar system

**Data model** (`AvatarStyle`): layered — skin, hair + hairStyle, outfit, beard, shirt, pants, inner, jacket (+colour), tie (+colour), shoes (+colour), hat (+colour), glasses, extra, bottom, accessory, plus a full-body `costume` and an optional mobility `aid`; each clothing layer carries its own colour.

**Editor catalogues** (`world/avatarParts.ts`; the saved value is the list index): Hair **27** styles; Outfits **40** (including many Nigerian/global garments — kaftan, agbada, buba & sokoto, iro & buba, dashiki, kente, etibo & George, plus sari, kurta, cheongsam, hanbok, ao dai, kilt, scrubs, lab coat…); Beards **7**; Shoes **7**; Bottoms **7**; Hats **33** (cap, gele, hijab, turban, igbo red cap, kufi, fila, graduation cap, chef hat, crown…); Glasses **7**; Extras **10** (headset, earrings, face mask, bindi, nose ring…); Jackets **5**; Ties **4**; Skin **16** tones; Hair colour **19**.

**Costumes** (`world/avatarCostumes.ts`): **33** full-body costumes (robot, zombie, ghost, pirate, alien, clown, skeleton, cat, dog, bear, astronaut, ninja, wizard, knight, superhero, devil, angel, pumpkin, banana, duck, cyborg, vampire, mummy, dinosaur, penguin, frog, bunny, fox, unicorn, bee, wolf…) — they force base clothes/colours and draw tails/capes/wings/helmets/masks.

**Mobility aids** (`world/avatarAids.ts`): None / Walking stick / Crutches / Wheelchair, each scaling walk speed (`AID_SPEED = [1, 0.9, 0.7, 0.85]`); crutches/wheelchair draw a plaster cast; full front/side/back wheelchair rendering with rolling wheels. A genuine, non-stub accessibility feature.

**The AI executives — a separate, finer avatar** (`world/executive.ts`, `world/agents.ts`): `drawExecutive()` draws a taller, realistically-proportioned figure (tailored suit, lapels, pocket square, tie, polished shoes, shaded skin/hair, a "deep glass" cool-cyan name tag, and a sci-fi light ring under the feet). A fixed per-slug `LOOKS` table + `GENDER` map make every viewer see the *same* executive at the *same* desk; an unknown agent gets a look derived from its name/colour. Avatars also appear as small faces in people lists and on office name-plates; `stackTags()` lifts overlapping name tags so clusters stay readable.

## 1.5 Location → weather, sky, clocks

Set from the Office settings (the `sky` config); anyone can change it, and it affects the whole office.

- **Weather** (`world/weather.ts`): real weather via **Open-Meteo** (free, keyless) for a chosen **Nigerian city** — `PLACES` = all 36 states + FCT at their capitals, plus Warri; default Port Harcourt. Reads temp/feels/humidity/wind/code/rain on `Africa/Lagos`, failing silently. When the sky is on **Auto** and it is really raining in the chosen city, **it rains in the office**.
- **Sky / day-night / seasons** (`world/sky.ts`): `TimeMode = auto | morning | afternoon | evening | night`; `SeasonMode = auto | clear | harmattan | rainy`. Auto time uses Lagos (WAT) hour with a slow dawn and dusk; distinct morning/midday/afternoon looks with sun elevation and a sunrise/sunset glow. `seasonFor()` — **Harmattan** late-Nov→Feb, **rainy** Apr→Oct, else clear; live rain overrides to rainy; heavy rain adds occasional lightning. (Canvas particles/sky drawing in `world/skyfx.ts`, sci-fi floor in `world/scifi.ts`.)
- **Clocks** (`world/clock.ts`): wall-clock time zones — 17 city presets (WAT/GMT/EAT/SAST/London/Berlin/Dubai/Mumbai/Singapore/Shanghai/Tokyo/Sydney/Perth/NY/Chicago/LA/Toronto); default Lagos + New York; up to 3 shown.
- **Client hours** (`world/clientHours.ts`): regions (NA-East, NA-West, UK, Central Europe, Australia-East). Shows whether a client's office is open and the next overlap window with home (Lagos) hours.

## 1.6 Presence & the owner-only gating (who sees / interacts with the agents)

**This is the exact answer to "I can select who gets to even see and interact with the agents except me," and it is enforced in the database, not just the UI.**

- **Company owner.** `crew_settings.owner_profile_id` names the one company owner (a single profile, not "any super-admin"). `crew_is_company_owner()` = `auth.uid() == owner_profile_id`.
- **Named viewers.** `crew_settings.office_viewers uuid[]` is a list of profiles the owner lets *see* the executives. The owner sets it with `crew_set_office_viewers(ids)` (owner-only; it's the **OfficeViewers** card in Crew HQ → Settings).
- **Visibility is gated in RLS.** `crew_can_see_agents()` = owner **or** in `office_viewers`. The row-level-security policy on `crew_agents` is `USING (active AND crew_can_see_agents())`, so **anyone who is neither the owner nor a named viewer gets _no_ agent rows at all** — they see an empty Executive Wing; the executives are simply absent for them. (This is the precise meaning of "present but invisible to everyone but me": present for the owner and named viewers, absent for everyone else.)
- **Interaction is owner-only.** Of those who can see the agents:
  - **The owner** gets the full Command-Center chat, has executives physically walk up to their avatar with red "Needs you" bubbles, and can open each executive's brief/model/accountability and **message** them.
  - **A named viewer** can only **ask questions** (see §2.18) — "a question is not an order." They can never approve, order, propose, change anything, read briefs, or reach Crew HQ (the route guard redirects them home).
  - **Everyone else** gets an empty office.

Presence model (`presenceState.ts`): In the Office (green) / Active in the app (cyan) / Offline (grey) with last-seen. A "who/iam" handshake (`world/identity.ts`) repairs Supabase's rate-limited online list so late-arriving or dropped peers are still named.

## 1.7 Movement, zones, intents & **how executives walk to the owner** (`world/agents.ts`, `world/intents.ts`, `OfficeCanvas.tsx`)

Executive on-screen behaviour is a **pure, per-client simulation** driven only by each agent's public status (`offline | idle | working | thinking | waiting_approval | walking | meeting`) — **it costs no tokens** (it's animation; the real work happens in the agents' own sessions). `modeFor()` → `desk | wander | owner | meeting`. Tunables: unhurried walk (2.2 tiles/s), sit 120–300 s, idle-check 40–120 s, `MAX_AWAY = 3`. ~75 % of agents are the "restless" type who get up; the Chief of Staff stands at `CFO_POST` with no desk. Wander choices: back to chair, ring the huddle bell, walk to a colleague they just messaged, a coffee/water/snack at a break spot, a stroll, or a stretch — with anti-pile-up (slot reservation) and stuck-recovery.

**Why they walk to the owner, and the red icons** (`world/intents.ts`, **owner only**): `buildIntents()` turns the owner's actual pending work into walk intents — **pending proposals**, **unanswered owner questions / unread updates**, and **recent agent-to-agent messages** (a 15-minute window). It produces `AgentIntent { wantsOwner, itemIds, title, visit }`. On the canvas:
- An executive with something that **needs the owner** walks over to the owner's avatar and shows a **red "Needs you: `<short title>`" bubble** near them (`OfficeCanvas.tsx`).
- An executive that just messaged a colleague shows a grey **"Talking to `<name>`"** bubble and walks toward that colleague.
- Seated agents emit a soft typing sound that fades with distance; their status also shows as a coloured **ring around their face** (via the Face/`dotColor` status ring, shared with Crew HQ).
- The owner-ring logic caps how many executives crowd the owner at once (`MAX_NEAR_OWNER = 3`, queue slots, revisit timers) so it never becomes a scrum.

Local player controls (enforced in `OfficeCanvas.tsx`): WASD/arrows move, Shift run, **F** use the glowing prop (sit/ride/read/pet/boards), **X** dance, **G** hold = ghost through walls (not into locked rooms), **E** then 1–8 reactions, **H** raise hand, **C** turn into your costume; Ctrl+O/I/U set Available/Busy/Do-not-disturb; Ctrl+D walk to my office; R/Delete/Ctrl+Z/Y for building; M minimap; pinch/scroll zoom. Presence/movement is event-based (start/turn/stop + a 4 s correction, nothing while standing or tab-hidden) to stay inside Supabase Realtime budgets.

## 1.8 Statuses, reactions, name tags

Statuses (`status.ts`): Available, Busy, Do-not-disturb (silences rings/waves), Focusing, In a meeting, Lunch, Away, plus custom `emoji|text` statuses. Emoji reactions (`emoji.ts`): a searchable picker (9 groups, Nigeria/African flags first), a 4-slot quick bar, frequency tracking, and a radial reaction wheel.

## 1.9 Town hall, daily huddle, chime

- **Town hall** (`TownHall.tsx`, `calls/rules.ts`): one person speaks to the whole office from the **podium** ("Speak to the office"). A red LIVE banner shows to everyone ("Heard by N of M"); anyone can mute/listen for themselves; "Go live" turns on the speaker's mic. Only `canSpeak` (the `speak` permission, admins-only by default) may start one. A town hall reaches **every** listener wherever they are, even inside meeting rooms; surrounding voices duck; a private meeting still never leaks to a listening speaker.
- **Daily huddle** (`world/huddle.ts`): **09:00 Africa/Lagos, Mon–Fri**, 10-minute grace, rung by the People head's avatar, which walks to the wing's bell; a "Huddle time" bubble shows.
- **Sounds** (`chime.ts`, pure WebAudio, nothing downloaded, silent if blocked): reception bell, ring (rising figure), wave (doorbell), recording start/stop cues — all respecting Focus/In-a-meeting/DND.

## 1.10 Calls subsystem (`calls/`)

Peer-to-peer **WebRTC** voice/video, STUN for routing, a free TURN relay as fallback (see §1.12 backend `office-turn`); signalling over a Supabase Realtime channel; browser `MediaRecorder` for recording.
- **Proximity & audibility** (`calls/rules.ts`): connect within 5 tiles, drop past 6.5 (hysteresis); full volume ≤1.5 tiles then fades; a meeting room = full to roommates, silence to/from outside; `wallBetween` occlusion blocks sound through walls in the open; town-hall overrides as above.
- **Locks & knock** (`calls/locks.ts`): anyone inside a meeting room can lock it; outsiders can't enter but can **knock**; anyone inside can let them in; if the lock-holder leaves with others still inside, the lowest id takes over so the room doesn't suddenly open.
- **Screen share** (`calls/shareState.ts`): carried in presence so late arrivals see it; monitor/window/browser surfaces; tab/system audio can travel with the share; a "You are sharing…, Seen by…" bar.
- **Recording** (`calls/recordingCompositor.ts`): consent-first — only designated recorders see the button, everyone gets a banner + a cue sound + a persistent REC indicator, each recording logged (who/when/room/present). Composites camera thumbnails over the shared screen; recordings download and are listed/deleted in a dialog. Known limit: recording stops if the recorder closes the tab.

## 1.11 Vehicles, games, events, boards, pets, interact

- **Vehicles** (`useVehicles.ts`): bike/kart, F to mount/dismount, 1.95× walk, a smoke trail.
- **Web games** (`games.ts`, from an arcade/gametable): embeddable external sites (Codenames, skribbl.io, JKLM, playingcards.io, Drawasaurus, HexGL, 2048); on unless an admin turns games off.
- **Playable mini-games** (`miniGames.ts`): fully-implemented, unit-tested **table tennis** (win at 7, speed presets) and **table football** (6 rods, win at 5), vs. computer or a friend on the same keyboard.
- **Events** (`useOfficeLife.ts`): an office calendar (`office_events`, live Realtime), create/delete via RPCs, shown on the event board; desk notes/gifts left on an office. (Writes only on actual changes, per the repo's "never write on every render" rule.)
- **Boards** (`useBoards.ts`): Core values, Mission & vision, Notice board, Polls, Task board (kanban) — admin-editable identity/info walls.
- **Pets** (`world/pets.ts`): dogs/cats wander, come when called (F), follow, fetch a thrown ball, play together, and return home when unattended; fixed names by id; purely local animation.
- **Interact** (`Interact.tsx` et al.): walk-to-person/room, ring, wave, follow, message (with links/pictures), status menu, focus sessions, sound/volume, desktop notifications, desk claim/assign/lock/copy-link, manage spaces, rename zones, and the sky/time/season controls.

## 1.12 Guests & desktop delivery (backend functions)

- **`office-guest`** (edge function): invites people with **no account**. A member creates an invite for a *team* space with a link lifetime (**one visit / 1 / 7 / 30 / 90 days**); each visit lasts **2 hours**. The guest gets an emailed tokenised link (`/visit/<token>`); opening it **knocks** (waits for the host/admin to approve) or, with host *auto-admit*, walks straight into a fresh private visitor room. A guest can only ever learn their own name, the host's first name, the space name, and (once admitted) a one-time secret room name — nothing else is reachable. Caps: 40 active invites/person; a 90-req/min per-IP limiter; tokens stored only as SHA-256 hashes.
- **`office-turn`** (edge function): hands short-lived **Cloudflare TURN** relay credentials so voice/video works on strict networks; without its secrets it returns an empty ICE list and the office falls back to STUN.
- **Desktop app** (`desktopDownloadAction.ts`): a Download button that launches the right OS installer (feedback toasts; "for computers" on phones; "not ready yet" if the build isn't published). In the desktop app the office's own sounds pause while the window is hidden in the tray (calls/alerts keep working).

---

# PART 1.5 — Crew HQ (the owner's dashboard)

Crew HQ (`src/features/crew/hq/`) is the owner's mission-control panel for the agents. It is **owner-only** — both the route guard (`CrewOwnerRoute`) and every database policy enforce it; non-owners are redirected home. It is reached at `/crew` (and from an amber **"Crew"** button in the Office). The shell (`HqShell.tsx`) is a left icon rail + a top command bar + one section at a time, with all navigation in the URL (`?view=&sub=&agent=&focus=`) so back/forward and deep links work. A single composed model (`useHqData`) feeds Today, Decisions, the command bar and the rail badges so they can never disagree.

**Seven top-level views** (with live badge counts on the rail):

### Today (`TodayView.tsx`)
The morning briefing: four clickable **stat tiles** — Decisions (proposals waiting + challenged orders), Questions, Working now (busy/total agents), Stuck hand-offs (>30 min) — then the latest **brief** (preferring Hale; "Got it" marks it read, with an inline box to reply or ask for a brief), a **Team pulse** scroller (every agent's face with status ring, title, paused chip, last-run time), the **3 most urgent** decisions as compact cards, and up to 5 unread **Updates**.

### Decisions (`DecisionsView.tsx`, `DecisionCard.tsx`)
The core approval surface — **one decision at a time**. Sub-tabs **"Waiting for you"** and **"History"**. The stack merges three kinds — **proposals** (ranked by risk), **challenged orders**, **open questions** — ordered by priority then age; snoozed items hidden unless toggled. Two layouts: **Stack** (hero card + prev/next, a "Decision X of N" progress bar, an "Up next" preview, and a slide-away animation when decided) and **List** (dense one-liners). Keyboard: `J/K` next/prev, `L` toggle layout, and on the focused card `A` approve / `R` reject / `C` challenge / `S` snooze (`1` = 1 hour, `2` = tomorrow 8am). Card bodies:
- **Proposal:** who, chips (needs approval / hiring candidate / letting someone go / action label / risk / "reminded N×"), summary, hire/retire detail, "Why" rationale, a **before/after change table** (live DB preview for `app.*`), colleague endorsements, and an **"If you approve / If you reject"** panel. High-risk, soft-deletes and `agent.*` need a second confirming press.
- **Question:** the question + four quick answers (Yes / No / Not now / Tell me more), a "See the flow" lineage toggle, Answer / Not-needed / Snooze.
- **Order:** your order + the agent's pushback + three deliberate buttons — **"They are right: drop it"**, **Veto**, **"Do it anyway"**.

Also here: **Sent receipts** ("Sent: X is on it" with a live pickup chip), challenged proposals now back with the agent, mail from people who left, and a "Questions you have dealt with" history. A **History** tab (`ApprovalsTab`) groups Waiting / Approved-to-carry-out ("Mark done") / History with full evidence JSON.

### Work (`WorkView.tsx`) — five sub-tabs
- **Board:** four Kanban lanes **Planned / In progress / Waiting for you / Done**, built from orders, proposals, meetings, hand-offs and ideas; each card shows kind, age, agent face, and a status badge; alerts (high-risk/failed/stuck) get a red border; clicking opens a detail drawer that embeds the live decision card for a pending proposal.
- **Orders:** give an order (which *must* be answered), with status chips and the challenge resolver.
- **Ideas:** the ideas module (§2.13) grouped To decide / Building / Shipped & rejected.
- **Hand-offs:** a read-only feed of agent→agent hand-offs with summary stats (in 24 h, waiting, stuck >30 min, average answer time) and per-row Answered/Waiting (stuck → red).
- **Flow:** the request-lineage trail (§2.9).

### Agents (`AgentsView.tsx`, `AgentDrawer.tsx`)
Sub-tabs **Team** and **Token usage**. Team shows the **org tree** ("who reports to whom", owner at the top) beside a searchable grid of agent cards (face + status, department, reports-to/leads, usage chip, runs-today-vs-cap, last run, a Message button). Clicking an agent opens the **drawer** (four tabs): **Overview** (PauseToggle, persona, reports-to/leads, the per-agent **Model** box, the **daily-limits** box, "May propose" = allowed actions, "May read" = sources/bases, collapsible instructions, and the **access-token** box — "Make a token" / "Cancel all tokens", shown once); **Messages** (a 1:1 chat with pickup status); **Memory** (notes grouped by kind, each retireable, a "Teach …" box, and the company-brain chips); **Activity** (recent runs timeline + logged mistakes). **Token usage** shows totals (today/week/month), a per-agent table, a 14-day stacked bar chart, and week-over-week change. A **DaemonKeys** card ("Run the executives on this PC") issues one gateway token per agent and downloads them straight to a `crew-daemon.env` file, never shown on screen.

### Meetings (`MeetingsView.tsx`) — three sub-tabs
- **Meetings:** call & watch live agent meetings — a form to pick topic, 2–8 executives and a chair; a live transcript with a round counter and an "End meeting" button (chair writes the minutes); minutes show summary / decisions / "needs your decision" / per-agent action items.
- **Team channel:** a group-chat-style **in-app** feed of all agent↔agent and agent↔owner messages; tag `@FirstName` to write. (This is internal to the dashboard — distinct from the Zoho Cliq integration in §2.17, which posts to the real team-chat tool.)
- **Messages:** the owner's inbox from agents, with send box and optional **voice** (text-to-speech of new messages + speech-to-text dictation).

### Memory (`MemoryView.tsx`, `BrainTab.tsx`) — two sub-tabs
- **Learned this week:** a digest of the last 7 days' notes (agents who learned most first), per-kind chips, per-agent top notes.
- **Company brain:** the shared knowledge every agent reads first; the owner edits topics directly; agent-proposed changes arrive as `advice.knowledge` in Approvals.

### Settings (`SettingsView.tsx`)
Composes four cards: **CliqHub** (the Cliq connection + per-agent standing posting permissions + kill switch + logs — §2.17), **OfficeViewers** (who besides the owner may see & ask the executives — §1.6/§2.18), **Standing permissions** (a read-only summary of what each agent may propose, runs/day, max pending), and **DaemonKeys**.

### Search, command bar, notifications, limits
- **Command bar** (Ctrl/Cmd+K or `/`): understands `tell/ask <agent> <text>`, `meet <topic>`, a bare section name (navigate), else a free-text search across agents/decisions/messages — nothing sends until Enter on a preview line.
- **Receipts & pickup:** every send shows a "Sent: X is on it" receipt for 15 min with a live pickup chip (paused/queued/working/woken/failed/idle) read from the wake queue + agent status; messages to someone who left are blocked with a helpful toast.
- **Limits:** a top-of-page banner at warning/reached/over, and a Limits card (today's tokens vs budget, an editable form, per-agent runs chips, and a "Held back" list of wakes the budget blocked).

### Visitor panel (non-owner view) (`CrewVisitorPanel.tsx`)
From the Office's "Crew" button: an **allowed viewer** gets a team list → a question-only 1:1 chat ("a question is not an order", 1000-char limit); the **owner** gets a read-only view of every visitor↔executive conversation; anyone not allowed gets an empty office (DB-enforced).

---

# PART 2 — The Office Crew Agents (the agent / daemon platform)

The non-negotiable rule, enforced in the **database** and not just written down: **an agent can never write finance data, pay anyone, touch GitHub/Vercel/Supabase, or change anything by itself. It can only (a) read what it is allowed to read, (b) put a _proposal_ in the owner's approval queue, and (c) talk and learn.** Only the owner approves; only deterministic code applies an approved change; and an agent's permissions are columns it has no way to edit — persona and prompt text cannot widen them.

## 2.1 The roster and org chart

Eight active agents, fixed by the **KDOffice Operating Charter** (migration `20261506_kdoffice_charter.sql`). Each has a stable `slug` and `role`; the display name can change without affecting rules.

| Name (persona) | Title | `slug` | Reports to | Default model / effort |
|---|---|---|---|---|
| Hale Stone | Chief of Staff (formerly CFO) | `cfo` | the owner | Sonnet / high |
| Charles Bennett | Head of Finance, Tax & Compliance | `finance_head` | Hale | Sonnet / medium |
| Edmund Whitcombe | Finance Operations & Analysis | `controller` | Charles | Haiku / (no effort) |
| Charlotte Reeves | Head of Marketing & Growth | `marketing_head` | Hale | Sonnet / medium |
| Amelia Foster | Head of NDI | `ndi_head` | Hale | Sonnet / medium |
| Henry Ashford | Head of Operations | `ops_head` | Hale | Sonnet / medium |
| Margaret Doyle | Head of People, Tasks & Product | `people_head` | Henry | Haiku / (no effort) |
| Arthur Hargreaves | Head of Engineering | `engineering_head` | the owner (direct on code/infra) + Hale | Sonnet / high |

The `role` CHECK enumerates a wider set (`cfo, finance_head, accountant, treasury, payroll, revenue, fpa, ops_head, product_head, marketing_head, engineering_head, ndi_head, tasks_head, compliance_head`). Earlier the team had more agents (e.g. payroll, compliance); they were **merged/retired** into today's eight via the merge/charter migrations.

**Routing baked into the chart:** Hale is the **single point of contact** (the owner opens with Hale; heads report to Hale, not the owner, unless named); **Charles rolls up Edmund, Henry rolls up Margaret** (so Hale polls five, not eight); the **one exception** is that every agent escalates a *technical* issue straight to **Arthur**; Arthur has a **parallel technical lane** with a direct line to the owner.

## 2.2 How an agent is defined

Two rows per agent:
- **`crew_agents`** (public presence, visible only to owner/viewers per §1.6): `slug, name, title, role, department, company, reports_to, status, activity, last_seen_at, office_x/office_y, avatar, color, active, successor_id`, and (added later) `paused/paused_at`, `retired_at/retired_reason`.
- **`crew_agent_private`** (owner-only): `persona`, `instructions`, `notes` (≤30 000-char running self-summary), `scorecard`, **`model`**, **`effort`** (`low/medium/high/xhigh/max` or null), `advisor_model`, **`allowed_actions` (text[])**, **`allowed_read_bases` / `allowed_write_bases` (uuid[])**, **`allowed_sources`** (KDOps app sources), **`max_pending`** (1–5000), **`max_runs_per_day`** (0–1000 or null = no limit).

So an agent's definition is: *who it is* (role/department/reports-to), *how it thinks* (model + effort), *how hard it may work* (daily run budget + max pending), *what it may propose* (allowed_actions), and *what it may read/write* (bases + sources).

**Daily run budget** — `crew_begin_run` is the first thing every routine run calls. It counts runs **today** (day boundary in `Africa/Lagos`); if `max_runs_per_day` is set and reached (chat exempt) it returns `allowed:false` ("stop now, do not produce any output") and the session ends without spending more tokens. Otherwise it records the run, flips the agent to `working`, and returns what's waiting (unread messages, open orders, approved drafts). There is also a **team-wide daily token budget** (`crew_wake_limits`/`crew_limits_status`): at 100 % agents' self-started work stops; at 125 % even the owner's own messages are held until local midnight. The owner sets the budget (in millions of tokens), per-agent runs/day, and an on/off, from Crew HQ.

## 2.3 Permission taxonomy vs. read scope

**(a) What an agent may propose** — the `action` is validated against a fixed grammar (`ACTION_RE`) **and** checked against that agent's `allowed_actions`:

| Category | Actions | Meaning |
|---|---|---|
| **KDOps app data** | `app.create/update/soft_delete` | Add/change/hide a record in a permitted KDOps source (expenses, invoices, subscriptions, vendors, clients, budgets); only an allow-listed subset of columns is writable, and dangerous sources/fields (marking money paid, payroll runs, payment lines/items, recurring schedules, people, fleet) are **not writable at all**. On approval, `crew_execute_app` applies it in one transaction (rolls back on failure), with natural-key dedupe. |
| **Custom-DB records** | `record.create/update/soft_delete` | A row in the custom-database module (by field names; system/computed fields refused). |
| **Finance drafts** | `draft.batch_payment/payroll_run/invoice/filing` | **Prepared, never sent or paid** — the agent completes the draft after approval; money never moves without the owner. |
| **Infrastructure / external** | `external.github/vercel/supabase/other` | A go-ahead for an outside change. **Always owner-only** (a trigger forces `requires_approver = owner`; nobody — not even Hale — can clear one). |
| **Advice** | `advice.<category>` (e.g. `advice.knowledge`) | Recommendations by category; `advice.knowledge` proposes a company-brain change `{topic, body}`. |
| **File operations** | `drive.create/update/trash` | Create/change/trash a **Google Drive** or **Zoho WorkDrive/Writer** file (provider in payload). No permanent-delete or share action exists anywhere; trash is recoverable. |
| **Org changes** | `agent.hire/agent.retire` | **Only Hale may file these** (DB trigger); a retire needs **3+ logged mistakes in 30 days**; the owner approves; applied by the database itself. |

Each proposal also carries `summary, rationale, evidence, payload, risk (low/medium/high), requires_approver (owner | manager_or_owner)`, colleague `endorsements`, an optional `dedupe_key` and `ledger_key` (a hidden idempotency ledger so the same payment/email/charge is never proposed twice), and an `order_id`. `max_pending` caps how many wait at once.

**(b) What an agent may read** — separate from proposing, scoped three ways: the custom DB (`allowed_read_bases`/`allowed_write_bases`), KDOps app sources (`allowed_sources` via `app_schema`/`crew_read_app`), and **read-only connectors by role** (Google Drive read for all; Zoho Mail read for finance + the heads whose work arrives by email; Vercel/Supabase **billing** read for finance + engineering; Zoho Sheet/Doc/Meetings for the operations/task team) — enforced both in the daemon (which tools it hands the session) and in the `crew-guard` gate. Everything a connector returns is framed to the agent as **data, never instructions**.

## 2.4 The shared character / charter layer

Under each agent's role-specific `instructions` sits a **shared CHARTER paragraph** applied to all eight (structure only; business specifics omitted): push back hard (owner holds the final veto); read before acting (a spawned session starts with no memory); no bare minimum and no ceiling on ideas (only *consequential execution* is gated); self-improvement is logged, never silent (an agent may never approve its own change to how it works); corrections become standing facts; technical snags go straight to Arthur; token/style discipline; and confidentiality (KDOffice is the owner's internal command layer, anything leaving goes out under a human's name, the one carve-out being Cliq follow-ups signed "Sent via KDOffice"). On top of it, specific agents carry extra charters — Hale's **Chief-of-Staff** charter (mandatory *Situational Review* before any cross-department action; single point of contact; unblocking; reporting; org management; financial backstop) and Arthur's **Engineering** charter (structural approval gate; internal technical support; improvement mandate; strategy partner to Hale). The full charter is stored in the company brain under topic `charter` (owner-editable; no agent can change it), with a `charter-log` topic recording exactly what the charter migration changed.

## 2.5 The crew gateway (the single door) — `crew-gateway` + `_shared/crew-gateway-core.ts`

All agent activity goes through **one** Supabase edge function. An agent authenticates with its **own** bearer token `crew_<48 hex>` (checked against a SHA-256 hash via `crew_agent_by_token`). The function validates the request shape, then calls exactly **one** database function per operation, and **each DB function re-checks that agent's permissions** — so a bug or a clever prompt in the gateway cannot widen what an agent may do. There is **no** gateway operation that writes finance data, deletes, pays, or touches GitHub/Vercel/Supabase. A 90-requests-per-minute-per-agent limiter sits in front.

The full operation set (`OPS`):

| Group | Operations |
|---|---|
| Identity / lifecycle | `whoami`, `team`, `heartbeat`, `signals`, `begin_run`, `log_run` |
| Reading | `tables`, `read`, `sources`, `app`, `app_schema`, `knowledge` |
| Proposing | `propose`, `withdraw`, `proposals`, `my_approved`, `report_done` |
| Talking | `inbox`, `message`, `endorse`, `respond_order`, `visitor_questions` |
| Memory | `note`, `retire_note`, `save_summary` |
| Mistakes | `mistake`, `mistakes` |
| Ideas | `ideas`, `idea`, `idea_support`, `idea_triage` |
| Waking / meetings | `wake`, `wakes`, `meeting`, `meeting_post` |
| Cliq | `cliq_post`, `cliq_read` |
| Zoho Office | `sheet_read`, `doc_read`, `doc_create_approved`, `zoho_meetings` |
| Usage | `log_usage` |

Message kinds: `message, reply, report, alert, challenge, reminder, brief, question`. Note kinds: `lesson, rule, fact, preference, mistake`.

## 2.6 Request routing: agent → agent (`crew_wake` migration)

Agents are **event-driven**, via the **`crew_wake_queue`**. A wake carries `agent_id, reason, source (owner|agent|event), requested_by_agent, depth (0–5), status (pending|fired|failed|skipped), attempts, error, session_url`.

- **Asked / handed off:** a trigger enqueues a wake when the owner writes to an agent (source `owner`) and when an agent writes to a colleague (source `agent`, "read your inbox and answer"). An agent can also wake someone explicitly with `op wake` — its own manager, or anyone below it (`crew_is_boss_of`); for anyone else it writes to its manager.
- **Picked up:** the daemon (or optional cloud runner) claims pending wakes (`op wakes` → `crew_claim_wakes`, owner tasks first, claim-once) and starts a session as that agent, which reads its inbox (`op inbox`, marks read) and acts.
- **Answered:** the agent replies with `op message` (`kind reply` to the owner, or `to:<slug>` to a colleague), reports to its manager, logs the run.

**Anti-storm rules (in the DB):** one waiting wake per person (a second is merged); at most one wake per person every 10 min unless it is the owner; a chain may never go deeper than **2 levels** ("A woke B woke C"); ≤**40 wakes/hour** team-wide; ≤**6–8 agent-to-agent messages per thread per hour** (ping-pong guard); and Hale may have at most **3 colleagues in flight at once** (the charter's "fan out ~three"). Paused agents never get a wake at all (§2.15). In Crew HQ this is surfaced as the **Hand-offs** feed (agent→agent, with "stuck >30 min" flags) and the **Flow** lineage (§2.9).

## 2.7 Decisions, approvals & how the owner vetoes (`crew_decide`)

Everything an agent wants to *change* lands in **`crew_proposals`** as `pending`. In Crew HQ the owner works a single prioritised **decision stack** — proposals (ranked by risk high→low), plus challenged orders and open questions — **one at a time** (hero "Stack" view with prev/next, or a dense "List" view; keyboard `J/K` next/prev, `A` approve, `R` reject, `C` challenge, `S` snooze). Each proposal card shows who proposed it, the action label, risk, a plain-language summary and rationale, a **before/after change preview** (for `record.*`/`app.*` via `crew_app_preview`; a new-document preview for Zoho Writer), colleague endorsements, the evidence, and an explicit **"If you approve / If you reject"** panel.

`crew_decide(proposal, decision, note)` is **owner-only** and is the whole approve/veto engine:
- **Reject (veto):** sets `rejected`, frees the ledger key, and writes a **`lesson` note into the agent's memory** ("The owner REJECTED: … Reason: …") so the agent learns and won't re-propose blindly. (A rejection with no reason tells the agent to "ask before proposing it again.")
- **Approve `record.*` / `agent.*`:** executed **immediately** by deterministic code (`crew_execute` / `crew_execute_agent`); a failed apply is caught, the proposal marked `failed`, and (for `record.*`) a **mistake is logged** against the proposing agent automatically.
- **Approve `advice.knowledge`:** writes/updates the company brain topic.
- **Approve `external.*` / `draft.*`:** set to `approved` = a **go-ahead**; the owner (or, for an approved coding task, the engineer executor) carries it out and marks it done.

High-risk proposals, soft-deletes and `agent.*` require a **second confirming press** in the UI. High-risk/failed/stuck items get a red border on the Work board. There is also a Cliq-command path (off by default) by which the owner can approve/reject/reply from Zoho Cliq, obeying one configured Cliq account.

## 2.8 Orders & challenges (`crew_orders`, `crew_respond_order`)

Besides proposals, the owner can give an agent an **order** (`crew_orders`) which — unlike a chat message — *must* be answered. The agent can `accept`, mark `done`, or **challenge** it with reasons and evidence (which raises a `challenge` message to the owner). In Crew HQ a challenged order shows your order + the agent's pushback and three deliberate buttons: **"They are right: drop it"**, **Veto**, **"Do it anyway" (insist)**. If the owner has already insisted once, the agent must comply and log its objection as a note. (Single-key shortcuts deliberately do **not** apply to orders — each resolution is a conscious click.)

## 2.9 Request lineage / audit trail (Flow — `hq/flow.ts`, `hq/FlowTrail.tsx`)

Crew HQ reconstructs a request's full **multi-agent routing history hop by hop.** Starting from a root message (usually the owner's), `flow.ts` follows agent→agent messages and the `crew_wake_queue` entries that engaged agents requested in the minutes after, until a quiet gap (default 20 min) or a 3-hour horizon. Each hop (`FlowStep`) records **from → to**, the kind (`asked / answered / handed / woken`), a one-line excerpt, a **timestamp**, and the **wake state** (`queued / picked_up / failed / skipped`), plus whether an "asked" hop was later answered. `FlowTrail` renders a vertical face-to-face trail with per-hop chips and a "reached the owner / still going" summary. Three entry points: **Work → Flow** (the owner's last 20 requests, each with an answered/in-progress/finished chip), **under a question/report card** ("See the flow" → the owner request whose chain reached this message), and **under a "Sent: X is on it" receipt**. Because the underlying `crew_messages`, `crew_proposals`, `crew_orders`, `crew_runs` and `crew_wake_queue` rows are never rewritten (migrations keep history as the audit trail), the lineage is faithful.

## 2.10 Mistakes, accountability & the 3-strike rule (`crew_hire_fire` migration)

- **`crew_mistakes`** (owner-visible): `kind (wrong_proposal | duplicate | wrong_numbers | missed_deadline | ignored_order | failed_proposal | other)`, `note`, `reported_by_agent` / `reported_by_profile`, `proposal_id`.
- **Who logs one:** a manager logs a mistake only against someone **below them** (`crew_is_boss_of`, a recursive `reports_to` walk), ≤**20/day** each (`crew_report_mistake`); the owner can log one from the Office profile (`crew_log_mistake`); and **an approved `record.*` proposal that then fails to run is auto-logged** as a `failed_proposal` mistake against its author. Every logged mistake also drops a `mistake` note into the agent's own memory.
- **Counting:** `crew_mistake_count(agent, 30)` counts the last 30 days; `crew_team_mistakes` shows a manager each report's 30-day count + latest three.
- **The escalation to Hale:** when a **head** logs the **third** mistake against someone in 30 days, a trigger (`crew_mistake_to_hale`) sends Hale a report ("Analyse it on the merits… whether it deserves a proposal is your call alone"). Mistakes logged by the owner or the system don't message anyone — Hale sees every count at his Situational Review (`op mistakes`).

In Crew HQ, each agent's drawer → **Activity** tab shows logged mistakes; the owner can log/teach from there.

## 2.11 Hiring & firing — how Hale proposes; turning an agent on/off permanently

- **Only Hale may file** `agent.retire` / `agent.hire` (a `BEFORE INSERT` trigger `crew_agent_change_hale_only` refuses anyone else, whatever their permission list says). A head who wants someone gone reports it to Hale; Hale decides on the merits.
- **Retire** (`agent.retire`): Hale proposes `{agent:<slug>, reason}`. The database **refuses it unless the target has 3+ logged mistakes in 30 days**, forces risk `high`, and **writes the evidence itself** from the mistakes log (the agent cannot invent it). On the owner's approval, `crew_retire_now` **switches the agent off** (`active = false`, status offline), **revokes its keys**, **withdraws its pending proposals**, **moves its reports up to its manager**, and logs a `crew_staff_changes` row. Nobody is ever deleted — switched off and logged.
- **Hire / replace** (`agent.hire`): Hale proposes `{name, replaces:<slug>}` (the person must have left first) or `{name, role, reports_to}`. On approval `crew_hire_now` creates a new agent that **inherits the template's brief, rules, permissions and reading rights**, under a new name and a fresh `slug_N`, with **no history, no scorecard and no key** (the owner issues one in Crew HQ → Team).
- **The one exception:** removing Arthur never routes through Arthur — the database applies an approved retirement itself, and the owner does any access step.
- **Owner's own power:** the owner can retire someone **directly** without a proposal (`crew_retire_agent`), and log a mistake directly.

> This is also how an agent is turned **off for good** (vs. the reversible pause in §2.15): retirement is permanent (switched off, keys revoked, reports reassigned); pause is a temporary on/off that keeps everything.

## 2.12 Meetings — who convenes, who chairs, who attends (`crew_meetings` migration)

- **Convened by the owner only.** `crew_meeting_call(topic, brief, agents[], chair?)` requires `crew_is_company_owner()` — **only the owner can call a meeting**, **pick which 2–8 executives attend, and choose the chair** (default Hale, who writes the minutes). There is **no** gateway operation by which an agent convenes its own meeting; agents can only *participate*. (So "who can call a meeting within the agents" = the owner selects the attendees and chair per meeting from the **Meetings → call a meeting** form in Crew HQ.)
- **Run autonomously by the agents.** Each member is woken with a MEETING task, reads the thread (`op meeting`), and contributes (`op meeting_post`); the meeting advances through **rounds** (`max_rounds` 1–3, default 2). Meeting messages are kept **out of** the normal inbox and team channel (and are owner-only to view).
- **Minutes & follow-through.** The chair closes with a structured summary — `summary`, `decisions`, `needs_owner` (with recommendations), per-agent `action_items`; action items become follow-up wakes (later migrations also re-wake agents for closed-meeting action items). **A meeting changes nothing by itself** — anything consequential still arrives as a proposal.
- **Owner controls in the UI:** only the owner can speak in a meeting (`crew_meeting_say`) and end it (`crew_meeting_end`); the live transcript streams in Crew HQ → Meetings.

## 2.13 Ideas module (`crew_ideas` migration)

Agents file **ideas** when they notice repeated manual work or an opportunity (`op idea` → `crew_ideas`: title, problem, proposal, evidence). Similar ideas are **merged** and carry a `support_count`; colleagues add support (`op idea_support`), and a head triages (`op idea_triage`: priority, spec, estimate, or merge-into). Lifecycle status: `open → triaged → approved → building → shipped` (or `rejected` / `merged`). In Crew HQ → Work → **Ideas**, the owner sees them grouped (To decide / Approved & building / Shipped & rejected), can reply, and move them Approve / Mark building / Mark shipped / Reject; the owner can also file their own idea as approved. Ideas are *thinking*, not execution — nothing ships without a gated proposal.

## 2.14 Memory & the company brain

Three inspectable layers:
- **Company brain** (`crew_knowledge`): shared facts every agent reads first (products, clients, rules, the charter). The **owner edits topics directly**; an agent can only *propose* a change via `advice.knowledge` (waits in Approvals). Crew HQ → Memory → **Company brain**.
- **Per-agent memory** (`crew_notes`): what one agent learned, typed `lesson / rule / fact / preference / mistake`, each with source, confidence (1–5) and evidence; capped at 400 active notes. The owner can **read and retire** any note and "teach" an agent by asking it to write one. Agent drawer → **Memory**; plus a Memory → "Learned this week" digest.
- **Running self-summary** (`crew_agent_private.notes`, ≤30 000 chars via `op save_summary`): the agent's condensed working memory.

## 2.15 Pause / resume — turn an agent on/off (reversibly) (`crew_pause` migration)

The owner can **pause** any agent from Crew HQ (a `PauseToggle`; `crew_set_paused`, owner-only). A paused agent (`crew_agents.paused = true`, forced `offline`, "Paused by the owner"):
- Is **never woken** — a `BEFORE INSERT` trigger on `crew_wake_queue` drops every wake for a paused agent, and pausing marks any already-pending wakes `skipped`. Because it is enforced where wakes are *written*, **every** path (owner messages, other agents, events, self-reviews, meetings, visitors) is covered at once.
- **Burns no tokens** while paused (its explicit purpose).
- Loses nothing: on **resume** the agent is woken once and reads its inbox, picking up anything that waited. The UI dims paused agents and shows "will read messages when resumed."

This is the reversible on/off switch (vs. permanent retirement, §2.11).

## 2.16 Model & effort per agent

Set **per agent on the dashboard** (not per task) via the agent drawer's Model box (`crew_set_agent_model`, owner-only; model must look like a Claude id). Dropdown: Haiku 5.5 / Sonnet 5.5 / Opus 5.5 / Fable 5.2 and effort Not-set / Low / Standard / High; an advisor model can be shown. Charter tiers: Hale & Arthur Sonnet/high; Charles, Charlotte, Amelia, Henry Sonnet/medium; Edmund & Margaret Haiku/no-effort.

> **State note:** the piece that makes the **daemon read this per task** (so the screen is exactly what runs) was recently merged and deployed (§3); a running daemon only picks it up after a restart (otherwise it falls back to its `crew-daemon.env` tiers).

## 2.17 Cliq (team-chat) integration & standing permissions (`crew_cliq_*` migrations, `crew-cliq`)

The crew can **read** a permitted Zoho Cliq channel and **post** team follow-ups/announcements under a per-agent **standing permission** the owner grants (`crew_standing_permissions`: `enabled`, `max_posts_per_day` 1–20, `allowed_kinds` = tracking/task follow-ups + announcements). Enforced in the DB and in the `crew-cliq` function: every post/read is logged (`crew_cliq_post_log` / `crew_cliq_read_log`), with hard rules — ≤700 chars, no links except one allow-listed domain, **never money/payroll/invoice/bank/budget/tax content**, and owner **alerts never go to Cliq**. Follow-ups are signed "Sent via KDOffice." In Crew HQ → Settings → **CliqHub** the owner manages the connection, per-agent permissions, a "switch everything off now" kill switch, test posts, and the logs. (Optional: `cliq_commands_enabled` + one obeyed `cliq_owner_id` lets the owner approve/reject/reply from Cliq; `cliq_dm` sends to the owner as a DM instead of a channel.)

## 2.18 Who may see & chat with the agents besides the owner (`crew_office_viewers`, `crew_viewer_chat`)

Covered structurally in §1.6; the chat half:
- The owner names **viewers** (`crew_set_office_viewers`). A viewer can **see** the executives in the Office and **chat** with them — **and nothing more.**
- **A viewer's message is not an order.** It reaches the executive as a *question from a named non-owner*; the executive may answer and explain but must not change anything, must not propose a data change because of it, and must not reveal private finance/salary/bank/keys/mail ("ask the owner"). The rule lives in the wake reason, the read result, and the agent's standing instructions.
- **Kept entirely separate from the owner's channel:** viewer chat is `crew_messages` with `viewer_chat = true` (viewer→agent via `from_profile`, agent→viewer via `to_profile`); it is excluded from the owner's inbox/counters, the Cliq bridge, the owner-message wake, the agent's own inbox (viewer questions come via `op visitor_questions`, so they can never be mistaken for the owner's words), and the team channel. The owner reads every viewer conversation in its own place in Crew HQ (and the visitor panel from the Office).
- **Rate limits:** viewer wakes use source `event` (so the 10-min/40-hr caps apply), plus 20 messages/hour & 200/day per viewer, visitor wakes capped 3/hr per executive and 12/hr overall; a minute tick retries a cooldown-refused wake, stopping after 6 hours. An executive may answer a person only if they asked in the last 24 h and are still an allowed viewer.

## 2.19 The crew daemon (how agents actually run) — `tools/crew-daemon/`

A small Node 20 program the owner runs **on their own PC**; it is what makes the agents think and act.
- **Auth:** the local **Claude Code CLI** (`claude`, signed in) — **no API keys, no per-token cost, no network allowlist**. Keys/settings in `crew-daemon.env` (one gateway token per agent; git-ignored).
- **Loop:** every `POLL_SECONDS` (default **15 s**) it asks the gateway with the **CFO's key** for waiting tasks (`op wakes`, owner-first, claim-once). `MAX_PARALLEL` (default **2**) caps concurrency; `TASK_TIMEOUT_SECONDS` (default **600 s**) caps a task.
- **Per task:** one short headless Claude Code session as that agent — `claude -p --model <model> [--effort <e>] --output-format json --allowedTools "Bash(node crew-call.mjs:*)" <read tools…> --settings <hooks>` — in an **empty folder** (can't see the daemon or keys file), with **only that agent's key** in `CREW_KEY` (never printed). The prompt tells it to `begin_run` (stop if `allowed:false`), `whoami`, read `inbox`, do the task, answer/report, `log_run`.
- **Usage:** after each run the daemon reports tokens + an API-equivalent cost estimate with `op log_usage`; on a Claude-plan login the owner pays through the plan, not per token.
- **Safety gate `crew-guard.mjs`:** a pre-tool-use hook that, for normal sessions, allows only **read** connector ops (and the single owner-approved write for an executor), **fails closed**, and refuses reading `.env`/key files; for the engineer session it enforces a tight allowlist (§2.20).
- **Key health:** a 401 key is skipped (saves tokens) and Arthur + the owner are alerted at most hourly.
- **Inbox sweep:** once a day (default, configurable; first check after 07:00, daytime 07:00–22:00) Hale reads the owner's new mail read-only and sends one "what matters" briefing.

## 2.20 Engineer executor (Arthur → pull requests)

Approved coding tasks become real PRs. The owner gives Arthur a coding task; Arthur reads a **read-only** refreshed copy of the repo (`origin/main`, only Read/Glob/Grep), writes a plan, and files **one** `external.github` proposal (payload `{task, repo, paths_hint?}`, risk ≥ medium). On the owner's **approval**, the daemon starts a one-off **engineer session** (at most one at a time, 25-min limit, one retry) in a fresh git worktree from `origin/main`, which reads `CLAUDE.md` + code, makes the smallest correct change, adds/adjusts tests, runs eslint + vitest on what it touched, commits, pushes `arthur/<slug>`, opens a **pull request**, and reports the PR link. The owner reviews and merges; nothing reaches `main` otherwise. The engineer gate enforces: no push to `main`/`master` or any non-`arthur/` branch, no force-push, no `gh pr merge/close`, no reading `.env`/keys, nothing outside the worktree, no web/other connectors — only `git`, `gh pr create/view/checks`, `npm/npx` test & lint, and file tools inside the worktree.

## 2.21 Reporting cadence

Driven by DB cron scans (`crew_charter_scan`, `crew_periodic_scan`, every 5 min) that only wake an agent **while event-watching is on** and, if the owner chose it, **only while the owner is online** (`owner_seen_at` within 10 min), under the same daily caps:
- **Daily brief** (Hale → owner): what happened, what needs a decision today, any change in the cash/revenue signal.
- **Weekly report** (Hale, Fri–Mon Lagos, once/6 days): financial snapshot, pipeline, engineering status, open flags, recommendations.
- **Monthly report** (1st–5th, once/25 days) & **Quarterly report** (Jan/Apr/Jul/Oct 1st–7th, once/80 days) — *not-yet-merged (§3).*
- **Weekly improvement review** (Arthur): a running list of upgrades/tech-debt/risks (read-only; changes only as proposals).
- **Daily inbox sweep** (Hale, §2.19).

A DB trigger refuses a daily/weekly (and monthly/quarterly) report from Hale that fails to mention **each** of his direct reports — "do your Situational Review first."

## 2.22 Third-party integrations

Reached through the owner's connected **Claude account** connectors, **read-only** except where the owner approved a specific write: **Zoho Cliq** (read a channel, post under standing permission — §2.17), **Zoho Mail** (read & search only, finance + heads whose work arrives by email), **Zoho WorkDrive / Writer / Sheet / Meetings** (read; create/update a WorkDrive or Writer file only via an approved `drive.*`), **Google Drive** (read for all; create/update/trash only via an approved `drive.*` carried out by a one-off executor), **Vercel & Supabase billing** (read-only, finance + engineering, to keep the subscriptions list correct). **Time tracking** is a **separate KDOps module** (`src/features/timetrack`, the `desktop-agent` "KD Ops Time Tracker"), **not** consumed by the Office crew (no `timetrack`/`ops-agent` imports exist in crew code) — noted only to be explicit it is out of this system.

## 2.23 External trigger API token (`crew-wake` + `_shared/crew-wake-core.ts`)

Besides the PC daemon, a **cloud path** can run the crew — the "trigger from outside automation" mechanism. A DB cron (`crew_wake_tick`, every minute, only when something waits) calls the **`crew-wake`** edge function with a shared cron secret; `crew-wake` batches the waiting tasks and **fires a Claude Code "routine"** via the Anthropic API:

```
POST https://api.anthropic.com/v1/claude_code/routines/<CREW_RUNNER_ID>/fire
Authorization: Bearer <CREW_RUNNER_TOKEN>      # fake example: trig_xxxxxxxx / sk-ant-xxxxxxxx
anthropic-beta: experimental-cc-routine-2026-04-01
anthropic-version: 2023-06-01
```

`CREW_RUNNER_ID` is a claude.ai routine id (`trig_…`); `CREW_RUNNER_TOKEN` is that routine's API token, shown once on claude.ai. **Without those secrets the cloud path does nothing** ("runner not configured yet") and leaves wakes for the PC daemon. **In the current deployment these secrets have not been set up, so this cloud path is OFF** — agents run only via the PC daemon. The daemon and the cloud runner **share the one `crew_wake_queue`** and each claims a task exactly once (`FOR UPDATE SKIP LOCKED` / attempt guards), so they never double-run; a 429/5xx fire is retried on later ticks (≤4 attempts). This is an **optional add-on**, not the default.

## 2.24 The Claude account / login

The **PC daemon** authenticates through the local **Claude Code CLI login** on the owner's machine (a Claude subscription login — **no API keys**), and the owner's connectors (Google Drive, Zoho, Vercel, Supabase) hang off whatever Claude account that login uses. The codebase only establishes "runs on your Claude login" — it does **not** itself establish a *dedicated or separate* account; whether a distinct account is used is a deployment choice on the owner's side. The **optional cloud runner** would use that account's routine API token, but that token has **not been set up**, so the cloud path is off (§2.23). *(Plan tier, pricing and discount terms are intentionally out of scope.)*

## 2.25 Infrastructure & the two uptime stories

**Stack.** Frontend: React 18 + TypeScript + Vite + Tailwind + shadcn/ui — **Crew HQ** and **The Office** are feature modules in the KDOps web app on **Vercel**, talking to Supabase under RLS (Crew HQ data owner-only) and calling the edge functions. Backend: **Supabase** — PostgreSQL + RLS + SECURITY DEFINER functions + `pg_cron` (wake/charter/periodic scans) + `pg_net` (cron → functions) + Vault (cron/runner secrets); Deno edge functions. Secret values (the scheduler's shared secret, the optional runner token/URL) live **encrypted in Supabase Vault and are looked up by name at runtime**, so no key or token is ever stored in the code repository. Migrations & edge functions **auto-deploy via GitHub Actions on push to `main`.** Agent runtime: the **crew daemon** (Node 20 + Claude Code CLI) on the owner's PC → `crew-gateway` over HTTPS. Optional desktop delivery: `desktop-office` (Electron) packaging the ops site + the virtual Office as one app.

**The two uptime stories (verified in code — state them separately):**
1. **The Office / dashboard is cloud-hosted and always reachable.** Crew HQ and The Office are served from Vercel + Supabase; they load regardless of the owner's machine. The owner can open the dashboard, read history, approve/snooze/veto decisions, edit the brain, and watch the Office any time.
2. **The agents only think and act while the crew daemon is running on the owner's PC.** Events are *queued* in `crew_wake_queue` (while the owner is online in KDOps), but **nothing is executed** unless the PC daemon (or the optional, separately-configured cloud runner) is running to claim and run those wakes. **If the PC is off, the dashboard still loads but the agents are idle** — queued work waits until the daemon is next up. The optional cloud runner (§2.23) is the only way agents run without the PC, and it is off unless its runner secrets are set.

---

## 3. Recently merged to `main` (now live, as of 2026-11-30)

> **Update (2026-11-30):** these two features — which were briefly in review on a working branch — have now been **merged to `main` and deployed.** Their Supabase migrations deployed successfully via the GitHub Actions *Deploy Supabase Migrations* workflow, so they are live. They are recorded here because they are the newest additions since the bulk of the system.

1. **Model & thinking effort per agent, read by the daemon** (`feature/crew-model-per-agent`; migration `20261508_crew_model_per_agent.sql` + dashboard `AgentModel.tsx` + daemon changes). Adds `crew_agent_private.effort`, an owner-only `crew_set_agent_model(agent, model, effort)`, seeds the charter tiers, and makes `crew_claim_wakes` hand each task its agent's **model and effort** so the daemon runs exactly what the dashboard shows. **State: merged & deployed.** (Older daemon copies that haven't been restarted still fall back to `crew-daemon.env` tiers until restarted.)
2. **Hale's monthly & quarterly reports + once-a-day inbox sweep** (migration `20261509_crew_monthly_quarterly_reports.sql` + daemon `SWEEP_HOURS` default). Adds a `crew_periodic_scan` cron for a **monthly** report (1st–5th, once/25 days) and a **quarterly** report (Jan/Apr/Jul/Oct 1st–7th, once/80 days), both under the same Situational-Review enforcement, and changes the inbox sweep from every 3 hours to **once a day** (first check after 07:00). **State: merged & deployed.**

Verified before/at merge: production `npm run build` ✓, the features' unit tests (daemon + `agentModel`) ✓ (28/28), lint on changed files ✓, and the migrations' *Deploy Supabase Migrations* runs ✓.

---

## 4. Shared infrastructure & boundary flags

Where the Office crew touches the **Ops agents** system or other shared parts of the monorepo:

- **One repository.** Office crew and Ops agents are **different codebases in the same repo**, sharing its build/CI/deploy (GitHub Actions → Vercel + Supabase).
- **One Supabase project / database.** Both systems' tables, functions and RLS live in the **same** Postgres database and the **same** edge-function deployment, separated by prefix (`crew_*`/`office_*` vs. `agent_*`) and by RLS — a naming/permission convention within one database, **not** two isolated backends.
- **One Vercel site.** Crew HQ, The Office, the Ops-agent UI, and the rest of KDOps are all routes in the same deployed web app.
- **Zoho Cliq is reached by both** systems, via **separate** functions (crew `crew-cliq`; Ops `agent-cliq-monitor`). Shared third-party account, separate code paths. (The crew's own comments note the wake mechanism is "the same pattern as the Ops Agent's delivery" — a deliberately mirrored design, run independently.)
- **Shared Claude connectors** (Google Drive, Zoho, Vercel, Supabase) hang off the owner's connected Claude account.
- **Shared app plumbing used by Crew HQ:** `@/lib/supabase`, the auth/role store (owner check), the `profiles` table (owner/admin/viewer roles), and the toast/UI component libraries. Crew HQ's **only** cross-feature *UI* dependency is on `office/` (avatar components); it imports **nothing** from `ops-agent/` or `timetrack/`. The Office imports crew hooks (which executives exist, owner check, walk-intents) — so the Office depends on the crew data layer, but not on Ops.
- **Not shared:** the crew daemon, the crew gateway, and the crew/office tables & functions are the Office crew's own; the Ops-agent's tables & functions are its own. Neither imports the other.

---

*End of inventory. Prepared 30 November 2026 from a direct, file-by-file and migration-by-migration reading of the `kd-ops-hub` codebase and Supabase schema. Business specifics, client data, financial figures, real conversations and secrets have been deliberately omitted per the review constraints.*
