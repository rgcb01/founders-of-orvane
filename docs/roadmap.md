# Roadmap

| Version | Scope |
|---|---|
| 0.1 | Seeded board, topology, responsive explorer, CI/Pages |
| 0.2 | Player state, snake-order initial placement, settlement distance rule, roads, cities |
| 0.3 | Dice, resource bank, turn phases, production |
| 0.4 | Trade offers, bank and ports |
| 0.5 | Robber, discards, development cards |
| 0.6 | Longest route, largest army, victory and 5–6 player rules |
| 0.7 | Fair local bots, simulation harness, difficulty |
| 0.7.1 | Mobile-first match UI, action prompts, AI balance and usability |
| 0.8 | Local save/resume, versioned saves, PWA/offline support |
| 0.8.1 | Local profile, XP, ranks, achievements and avatar rewards |
| 0.8.2 | Themed collections, equipable dice, card backs, sea palettes and titles |
| 0.8.3 | Piece customization, robber, ambient themes and effects |
| 0.8.4 | Challenges, tracked career metrics, advanced achievements and match rewards |
| 0.9 | Turbo and performance, stronger AI, end-to-end testing, base-game polish |
| 1.0 | Complete local base game (human + bots and pass-and-play) |
| 2.0 | Sailing expansion |
| 3.0 | Cities and knights expansion |
| 4.0 | Trade and barbarians expansion |
| 5.0 | Exploration and pirates expansion |
| 6.0 | Combined expansion campaign |

## Decisions

The engine is pure TypeScript and cannot depend on DOM or UI. A single seeded generator owns map inventory and topology; actions in future versions must validate against the engine, never the view. The initial renderer is SVG for low setup cost, accessibility and touch interaction; evaluate PixiJS when profiling shows a need. No server is required for the local game, base-game release, or any expansion. The extended island is a 30-hex base-game layout, not an archipelago expansion. Ports and initial placement are implemented; paid construction and trade follow the base rules. Turbo must preserve game probabilities. Original assets and branding; verify rights before publishing derivative material.

## Economy preview limitations
Seven now triggers discards and robber movement; a blocked hex does not produce. Paired 5–6-player turns and 10-point victory are implemented in v0.6. Trading is available from v0.4. The local interface hides inactive players' exact hands, but is not a security boundary.

## Art direction
Emoji terrain and resource symbols are the lightweight visual language for the web client. Rendering varies by platform; engine state never depends on emoji. Ports are seeded coastal placements (not a fixed physical board layout).

Development cards: 25/34 cards, separate randomized deck, no same-turn non-VP use, one non-VP card per turn. Local hands are not a security boundary; public state projections will be needed for online play. Victory awards and paired turns are implemented in v0.6.

## Victory and action windows
The longest trail does not reuse edges and stops at opposing buildings. Awards preserve incumbent ties; otherwise a unique qualifying leader earns the bonus. Victory is evaluated for the active player when mandatory effects resolve. Paired play follows the 2025 5–6 player rules: third seat acts after primary, without dice or domestic trade. Each action window has its own card-use limit; the production round increments after both windows. Random roll-off determines first placement. Variable maps remain custom seeded layouts rather than physical fixed setup.

## Local bots
Heuristic policy with own hand/public board, aggregate holdings and public scores only. The local projection masks opponents and deck order; this is not a security boundary. Difficulty affects setup noise and negotiation; hard/expert are currently similar heuristic policies, not Monte Carlo search. Browser schedules one action at a time with a short turbo delay; Web Workers and richer personalities are future optimizations. Automated matches report winner, rounds and trade/build counts.

## Optional online module (not on the critical path)

Online play is deferred and may be developed independently if desired. It is not a release gate for 1.0 or expansions. Keep GitHub Pages as the primary frontend, with local play, AI and saves usable without a backend. A future opt-in authoritative service (candidate: Cloudflare Workers + Durable Objects) may provide private rooms, invite links, mixed human/bot seats, per-seat private state, server-generated randomness, idempotent actions, reconnection, persistent games and bot substitution. Public matchmaking, rankings and chat are later optional features. Email/password accounts, recovery and cloud progression/save sync are deferred as a separate optional module; see [local progression](progression.md). Do not introduce a required service URL, credentials, account, or paid dependency into the local build. Preserve shared engine and serialization boundaries for eventual online support.

## Mobile and audio (v0.7.1)
Mobile match controls remain accessible in a fixed safe-area-aware dock. Lobby settings collapse during play. Original synthesized Web Audio effects use a single master gain, gesture activation and persistent audio preferences; bot effects are optional and muted by default in turbo. No downloads or audio assets required. Expert has slightly more deterministic placement and negotiation and prioritizes a city when it can close out the game; deeper AI calibration remains for v0.9.

## UX review — v0.7.2
Keep the local game milestone at 0.7.x for iterative playtesting. Default relaxed bot pacing (1.4s between actions, 2.2s in action phase), normal and optional turbo. Pause/step affects bot scheduling only, never engine rules. A visible recent-event feed reports public actions and solo-player production without showing opponent hands. Larger contextual map targets, legal-site rings and clear confirmation text. Next UX passes should focus on onboarding, trade/cards and full mobile browser testing before 0.8.

## Animated UX (v0.7.3)
State transitions derive a serial presentation queue; bot actions wait for the queue, and human action controls unlock after it. SVG overlays mark production, construction and robber motion. Public trades have a visual exchange stage; hidden cards and theft details remain private. Reduced-motion preference disables moving map overlays, turbo skips presentation, and hidden tabs suspend progression. Future: actual DOM-to-board resource flight paths, camera focus and richer card/award effects. Engine rules are unchanged.

## Cinematic UX (v0.7.4)
Camera follows offscreen public actions without forcing zoom-in; manual pan cancels motion and follow can be disabled. Solo income animates from the receiving building into visible hand slots, with delayed dock count. Card purchases stay face down; played action cards reveal their public type. Separate city silhouette and synchronized queued audio. Reduced motion skips moving effects. Real iPhone and browser end-to-end validation remains pending.

## Game feel (v0.7.5)
Presentation adds paid construction costs before placement, directional public trade transfers in the board event stage, hidden-card theft, CSS dice tumble, human victory confetti, independent optional music volume and haptics on compatible browsers. Original synthesized ambient loop is off by default; background tabs stop scheduled music. Dice animation is cosmetic, not a physical dice simulation. Trade proposals remain static until accepted. Local engine unchanged.

## Interface redesign (v0.7.6)
Home screen separates setup from play; planned expansion roadmap is non-playable. Compact player HUD, resource card hand, board-adjacent build choices, trade preview and sidebar tabs prioritize the map. Mandatory discard/robber/free-road and trade prompts override panel navigation. Contextual rules guide is available without leaving the match. Manual browser/iPhone validation remains pending.

## Persistence and offline (v0.8.0)
Versioned local-storage library stores setup/game state, board seed, preferences and history. Autosave after committed transitions; resume restores without replay and pauses bots. Invalid/incompatible libraries are preserved rather than overwritten. Completed solo outcomes are recorded once and persist after deleting a save. Build-generated scoped service worker precaches the shell and hashed assets; browser controls PWA installation. No account/server. Cross-device sync, export/import and real-device offline testing remain pending.

## Local progression (v0.8.1)
Local profile UUID, derived XP ledger, rank thresholds, one-time achievements, equipable avatar cosmetics. No password/authentication, cloud sync or online service required. Further cosmetic categories are pending. See [design and online boundary](progression.md).

## AI balance (v0.9.0)
Four explicit policies, weighted settlement/resource planning, expert opening lookahead, resource reservation for near-affordable buildings, adaptive trade thresholds and road-award evaluation using the actual incumbent tie rule. Cached board production geometry and lazy hand evaluation reduce redundant work. Frozen 0.8.4 policy under benchmarks enables reproducible comparison with rotating seats and independent dice/deck RNG. This remains heuristic AI, not Monte Carlo tree search; balance and browser/device performance need further calibration. Local progression and rules unchanged.

## Advanced AI (v0.9.1)
Deterministic per-board/seat personalities (Builder, Merchant, Expansionist, Warlord) alter advanced resource goals and trade tendencies; the same seat retains its style after resume. Expert adds a combined road/settlement resource goal, public threat/production-weighted trade partner choice, two-card offers and two-bank-exchange lookahead. The policy still uses masked opponent hands and never reads hidden deck order. Corrected offer limits for Normal/Expert. Benchmark: 200 seeded matches with seat rotation and independent dice/deck RNG, comparing v0.9.0 frozen expert to current expert on 4/6-player maps plus mixed tiers. Heuristic, not full future-turn search; performance on phones and statistical confidence need further validation.

## Performance and polish (v0.9.2)
Bot decisions use a reusable module Web Worker with masked state, request IDs, timeout, cancellation and main-thread rule validation; compatibility fallback remains available. Turbo removes artificial wait and bypasses visual queues while preserving normal/relaxed settings and checkpoints. Portable versioned JSON backups explicitly replace local profile/library/preferences after validation and confirmation; best-effort rollback on storage failure, no cloud or encryption. Full future-turn search and real iOS testing remain pending.

Browser smoke tests run against production preview in Chromium desktop and WebKit iPhone viewport: real Worker, offline cache, save/resume and portable backup transfer. This is browser emulation, not physical iPhone verification.

## Tactical search (v0.9.3)
Expert runs a bounded deterministic two-action search over legal settlement/city/road construction and bank exchanges. It evaluates combined sequences (e.g. bank trade then city, road then settlement), public geometry/production and VP, using masked opponent holdings and a fixed candidate budget. Actual actions still go through the authoritative game engine; hidden deck draws, opponent trades and future dice rolls are never simulated as known. The v0.9.1 policy is frozen for reproducible rotating-seat benchmark comparison. Search is not full MCTS, no invented opponent hands. Offline/local-first unchanged.

## Immersive UX (v0.9.4)
The game now uses a full-viewport match stage rather than a scrollable site layout. Turn prompt and primary actions stay in a compact HUD; board fills the available area, with floating construction controls and a resource tray. Field journal, development and trade are contextual overlays, not always-present page columns. Mobile uses a bottom action dock and an accessible closing bottom sheet. The title screen has a bespoke vector island and console-like navigation. Esc opens/closes the pause menu; 1–3 select build type, I opens journal, T trading, C cards when legal. Bots stop while the pause menu is open, without changing saved pace; manual pause and autosave still work. Fullscreen is optional, local-first, no game rule changes. Visual regression testing and real device testing remain needed.

## Guided tutorial (v0.9.5)

Contextual, opt-in guided play is available from the main rules screen, the new-game setup and the match header. The first new match starts with a compact tutorial coach; future matches default to ordinary play after the essential actions are completed or the user skips it. It teaches setup placement, first turn, construction, trades, development cards and the robber. Lessons are attached to the actual engine phase, so forced discards, offers and free roads always override the normal coaching topic. Progress is recorded only on real legal state transitions attributable to a human; bots cannot complete the player's milestones. Optional lessons such as the robber do not gate the game. A Show action button focuses or opens the relevant control; no dice, resources, card draws or opponent decisions are scripted.

Tutorial progress is an optional versioned field in each existing save and backup. Legacy matches resume without surprise onboarding. The coach can be hidden, resumed or skipped; a static reference guide remains available. No changes to the engine, costs, scores, PWA or progression.

## 1.0 Release gate (v0.9.6)
Automated full-match audit covers 3–6 seats, up to five local human-seat proxies, rotating deterministic seeds/difficulties, game completion, resource and piece conservation, hidden victory threshold and exact state replay across repeated local save/read checkpoints. Browser smoke adds two-human six-player setup and tutorial milestones. These checks improve confidence but do not replace device and human playtesting; see docs/release-audit.md for the open manual acceptance matrix. No graphics expansion or backend work in the release freeze.

## 0.9.7 stabilization
Fix local pass-and-play turn handoff privacy so a different human hand is never rendered before explicit confirmation. Keep solo unchanged; prevent keyboard shortcuts while awaiting ready. Add functional browser and unit regression coverage, plus manual QA acceptance notes. No new gameplay features. Device-specific physical touch/privacy QA is still required for 1.0 RC.

## v0.9.8 mobile release blocker
Physical iPhone 15 Pro Max feedback reported web-like density and unreliable touch. Introduce anchored pinch/drag camera controls, touch hit zones, reduced phone chrome, safe-area/landscape layout and in-menu pace access. Automated WebKit viewport tests are not physical Safari verification. Keep 1.0 RC manual acceptance open until device retest.

## 1.0.0-rc.1 — Release candidate
The v0.9.8 physical iPhone 15 Pro Max retest passed all six requested checks (pan, pinch, selection, orientation, save/resume, app-like feel). The mobile blocker is closed for the tested experience. Freeze gameplay and begin release candidate validation; see the manual evidence and remaining gates in docs/release-audit.md. No 1.0.0 stable tag until remaining gates are checked.

## 2.0.1 — Expansion foundation

The versioned scenario registry is shared by the engine, board factory, save identity and expansion catalog. Classic Island remains the only playable scenario. See [expansion architecture](expansions.md) for compatibility boundaries and maritime milestones.

## 3.0.1 — Crowns & Knights foundation

Separate scenario state, initial city placement and 13-point scoring. The expansion remains locked until its rules and interface are complete. See [Crowns & Knights design and roadmap](crowns-and-knights.md).
