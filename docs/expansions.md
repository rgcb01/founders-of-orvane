# Expansion architecture — 2.0.1 foundation

The classic local game remains independent and playable. No server or account is required.

- Engine owns expansion metadata, versioned scenario IDs and the board factory.
- Each match identifies its scenario; legacy schema-1 saves without this field mean base-v1. Unsupported IDs fail closed rather than loading a different map.
- Base-v1 uses the unchanged deterministic board generator and existing rules, bot, victory and persistence behavior.
- The expansion catalog uses the registry, not a separate hard-coded UI list. Uncharted Seas is in development, not playable.
- Scenario IDs represent stable rule/map contracts. A breaking generator or rules change requires a new ID or an explicit migration.
- Do not enable new scenarios until board topology, setup, legal actions, state validation, bots, rendering and save/resume understand them. The current save validator is still base-specific.
- Future combination of expansions must use explicit compatibility rules, not arbitrary feature flags. Scenario metadata is not a complete rules dispatcher yet.

## Implementation order

2.0.2: deterministic archipelago topology; distinguish land, sea and coast without changing classic boards.
2.0.3: ships, inventory, costs and legal placement.
2.0.4: mixed road/ship routes and connectivity.
2.0.5: discovery and island scenario objectives.
2.0.6: pirate and additional terrain.
2.0.7: scenario-aware bots.
2.0.8: playable scenario selection, versioned saves and scenario victory conditions.
2.0.9: 3D art and interaction polish.

The 2.0.1 milestone is infrastructure only, not a stable-release claim or a version bump. Physical-device acceptance and performance QA of the preceding beta remain deferred.

## 2.0.2 — Maritime map contract

`generateArchipelago(seed, size)` returns a separate revision-1 map type. It cannot be passed to classic rules without an explicit conversion; sea is not a classic resource terrain.

| Layout | Home island | Outer islands | Total land |
| --- | --- | --- | --- |
| Standard (3–4 intended seats) | 13 | 3 + 3 | 19 |
| Extended (5–6 intended seats) | 19 | 4 + 4 + 3 | 30 |

Seeded island silhouettes/orientation and terrain/token placement use the existing classic inventory counts but not its topology. Ocean hexes have no production token; desert remains nonproductive. Red tokens remain nonadjacent. A two-hex water envelope connects islands while separating their land masses.

Vertices and edges have reciprocal tile incidence and stable coordinate IDs. Classification:
- Land edge: road domain only.
- Coast edge: candidate for either road or ship; one future route piece maximum.
- Sea edge: ship domain only.
- Land/coast vertex: candidate settlement domain, still subject to future connectivity and distance rules.
- Sea-only vertex: no settlement.

These helpers return terrain domains, not complete legal build actions. Harbors, ship costs/inventory/occupancy, scenario setup and victory, bot strategy, and maritime rendering are not implemented here. The maritime scenario remains unavailable for play or save loading. Map sizes and land distribution are provisional design choices for the first scenario, not final balance decisions.

Automated tests cover 60 seed/size combinations, repeatability, connectivity, island separation, terrain/token inventories, red-token placement, reciprocal topology and domain separation. CI is required before merging.

## 2.0.3 — Ship construction

The maritime construction module introduces a serializable ship piece (owner and edge ID), a 15-piece reserve per player independent of roads, and a cost of one lumber and one wool. These are provisional balance values.

A paid ship action is legal only during the active player's action window, with no outstanding offer, sufficient resources and an available piece. A ship occupies one vacant coast or sea edge and must extend an owned settlement/city or ship chain. Opponent buildings block continuation through their vertex. A bare road is not a ship anchor; coast edges cannot hold both a ship and a road. The reducer returns resources to the bank and leaves the input state unchanged.

This module is isolated from the classic match reducer and is not yet a complete maritime game. Initial placement, ship relocation, mixed-route scoring, overseas settlement, scenario save validation, bots and UI remain future milestones. The next milestone establishes the mixed route graph and longest-route rules.

## 2.0.4 — Mixed trade routes and ship relocation

The longest trade route counts each owned road or ship edge at most once. Changes between road and ship require an owned settlement or city; rival buildings stop traversal. Branches are not simply summed. The award is worth two points with a minimum length of five; incumbent ties use the existing award-holder policy.

During an action window, a player can relocate at most one existing ship from an open end of an anchored shipping chain. A newly built ship cannot move during its construction turn. A closed chain or disconnected chain is not movable. The destination must be a different vacant coast/sea edge connected to the remaining owned shipping network or a building. Moving costs no resources and does not consume a reserve piece. The turn marker is part of maritime state; setup ships may omit builtTurn.

The route award is computed but not yet wired into maritime victory. Relocation rules are provisional; pirate restrictions, initial maritime setup, discovery, integrated scenario reducer and persistence remain later milestones. The classic game is unchanged.

## 2.0.5 — Overseas settlement and island rewards

Paid maritime settlements require an empty land/coast vertex, the existing one-edge distance restriction, and an adjacent owned road or ship. Settlements and city upgrades use classic resource costs, with five settlement pieces and four city pieces per player. Sea-only vertices cannot host buildings. A city replaces an owned settlement, returning its settlement piece to the reserve.

The first paid settlement by each player on each outer island records that island ID in a per-player discovery ledger, granting two bonus victory points. The home island, repeat settlements and city upgrades grant no discovery reward. This is a provisional scenario scoring rule; exploration fog and unknown terrain are not implemented. The helper computes discovery points but does not yet integrate them into the complete maritime victory reducer. Initial placement must eventually be restricted to the home island, and the maritime save validator must validate route connectivity and the discovery ledger.

The current module assumes valid existing maritime route state. Tests exercise legal destination selection and immutable resource payment with controlled ship fixtures, not complete sailing matches.

## 2.0.6 — Pirate threat

The pirate starts on a deterministic sea tile, preferring a tile without a coast edge. During the mandatory threat window (currently represented by the existing robber phase), the active player may move it to another sea tile. If an opponent has a ship bordering that tile and at least one resource card, the player must choose one such opponent and steal a uniformly random resource card, with injected randomness for reproducibility. Otherwise no theft occurs. Resource totals and bank contents are preserved.

All edges bordering the pirate tile are unavailable for new ships and for ship relocation, at both source and destination. Existing ships are not removed and continue to count for the longest trade route; roads, buildings and production are unaffected. Moving the pirate immediately releases the old tile's restrictions. These rules are provisional.

The pirate module is not yet dispatched by a complete maritime match reducer. The later scenario integration must offer the land robber or pirate after rolling seven (following any discards) or playing a knight, preserve the resume phase, and validate serialized pirate state. New terrain/resources beyond sea are deferred until a scenario needs them. No classic rules, UI, or published version changes here.

## 2.0.7 — Maritime bot policy

The maritime policy receives a public projection of the match: own resources, rival hand sizes (not their composition), board pieces, visible discovery achievements and threat position. It does not inspect hidden development cards.

The policy prioritizes legal settlements, especially a newly discovered outer island, and productive city upgrades. If no building is affordable, a multi-source breadth-first search finds the shortest remaining shipping connection to a legal empty vertex on an undiscovered island. Occupied edges, rival buildings and pirate restrictions constrain new construction. A new ship or relocation is selected only when it reduces that distance. Normal/hard/expert prefer a useful free relocation before buying ships; easy selects randomly among improving ship placements. These are provisional heuristics, not independently calibrated difficulty tiers.

In the threat phase, the policy scores pirate destinations by rival ship count and public building/discovery score, penalizes blocking its own ships, and chooses an eligible opponent using only public hand sizes. Randomness is injected for reproducible decisions.

The policy returns null when no supported action is useful. It must be composed with land construction, trade, cards, setup, turn progression, discards, and the land-robber alternative in the future integrated maritime reducer. Tests exercise isolated controlled routes and legal reducers, not complete autonomous maritime games. No classic bot or live UI changes.

## 2.0.8a — Integrated maritime match engine

A scenario-specific setup and match reducer now joins the maritime modules without changing the classic game interface. Setup uses the home island, snake order, a free settlement followed by a free road or ship, and second-settlement resource grants. Land-only projections reuse classic production, development cards, robber, trade and paired 5–6-player turns. Home-island harbors are generated deterministically; outer-island harbors are not yet assigned.

Ships and roads share coast occupancy. The route development card permits up to two free legal roads or ships. After a seven and required discards, or after a knight, the player may resolve the threat window with a land robber move or a pirate move. Maritime scoring combines buildings, longest mixed route, largest army, discovery rewards and hidden victory cards. The target is provisionally 13 points; this is not a balance result.

The engine supports scenario actions in memory. The expansion catalog remains locked: the next slice must integrate the complete bot/turn policy, versioned maritime save validation and UI dispatch/rendering before enabling public play. Tests exercise setup for 3–6 seats, turn transitions, discard/pirate resolution, route cards and score thresholds, not full human or autonomous matches. CI pending.

## 2.0.8b — Full-cycle maritime bot policy

Maritime bots now choose initial settlements and starting roads/ships, resolve dice, offers, discards, robber/pirate threats, development cards, free mixed routes, paid buildings, road/ship expansion, bank trades and end turns. Existing classic decisions are reused on land projections; maritime-specific legality remains authoritative. The land road projection omits ship-occupied edges and corresponding harbor entries for safe policy scoring; the maritime bank planner uses actual land-board harbor rates. A negotiation attempt counter supplied by the caller bounds counteroffers.

The integration includes seeded autonomous 3- and 6-seat match regressions (up to 900 actions each), resource conservation, unique occupancy, legal actor dispatch and deterministic replay. A run may reach the action cap without a winner; this is not a guaranteed completion or balance benchmark. The scenario remains locked until persistence and UI integration. Difficulty heuristics are provisional. No published version change.

## 2.0.8c — Maritime persistence

Uncharted Seas has a separate local library (orvane.maritime.library.v1) and explicit scenario/map revision. The classic library and menu remain unchanged until scenario routing is integrated. Saves contain seed, player preferences, setup, match state, activity and bot negotiation attempts. The validator regenerates the map, replays setup, checks terrain domains, occupancy, piece limits, resource conservation, threat positions, discovery ledger, mixed-route awards and winning score. Invalid or unknown revisions fail closed without overwriting existing data. This is snapshot validation, not a full replay of every match action.

Portable backups include the maritime library as an optional field under the existing backup format. New backups restore it atomically with classic data; old backups without the field preserve current maritime saves. Maritime career history and cosmetics are not yet integrated. Scenario selection and in-game autosave wiring remain the next slice. CI pending.

## 2.0.8d1 — Experimental maritime tabletop

The expansion catalog opens a separate experimental SVG table with a new-game lobby, maritime save/resume and deletion, autosave on committed state transitions, visible land/sea hexes, roads, ships, buildings, pirate and robber. Legal placements are highlighted; players may select a reserve piece and click a target or drag the button to a highlighted site. The table includes initial placement, ship relocation, threat/victim selection, dice, trade and development panels via scenario action callbacks, local bot turns, pass-and-play handoff, and maritime scoring. Classic panel callers still use the original reducer.

This is a functional first UI slice, not a production release. Scenario status remains in-development, with explicit preview entry rather than changing classic new-game defaults. The 2D table lacks the classic 3D camera/physics, animations, worker-based bot execution, port artwork, polished construction previews and browser acceptance coverage. The existing fixed header/dock is provisional. No release version bump; activation and 3D integration remain pending.

## 2.0.8d2 — Maritime tabletop controls

Refines the experimental SVG view with floating HUD controls, cursor-anchored wheel zoom, bounded drag pan, fit and zoom buttons, an expedition journal, a compact pause menu, port artwork and highlighted pirate-blocked edges. Construction uses legal-site snapping in SVG world coordinates, pointer-captured drag, a non-interactive piece ghost, destination preview and cancellation cleanup; dropping away from a legal target does not commit. Resource-hand and private panel components are keyed by decision seat. The pass-and-play curtain and menu block private controls.

This slice is desktop-first. Pinch/multitouch, worker-based maritime bots, visual/browser acceptance, 3D rendering and physical dice remain outstanding. SVG piece icons and floating HUD styling are provisional, not final 3D art. No public release or status promotion.

## 2.0.9a — Shared 3D maritime board

The experimental maritime table now defaults to the classic Three.js renderer, with a manual 2D/3D toggle and automatic SVG fallback when WebGL is unavailable. The render-only projection preserves every archipelago tile, vertex and edge ID while orienting harbors using their adjacent land tile. Sea hexes use invisible selection surfaces beneath a continuous animated ocean, rather than elevated terrain platforms. The depth texture derives coastal shallows from land only. Existing terrain miniatures, light, shadows, camera, land pieces and port labels remain shared.

Maritime play supplies legal tile/vertex/edge markers, pirate-blockade marks, and temporary ship/pirate silhouettes. Selection and reserve-piece drops dispatch through the same maritime action reducer. The 3D drop uses projected legal-site proximity; the existing SVG interaction is retained. Final ship models, 3D drag ghosts, placement/movement animations, physical maritime dice, worker integration and visual/browser acceptance are outstanding. Tests cover the projection, not real GPU rendering. No release promotion; CI pending.

## 2.0.9b — Maritime vessel miniatures

Merchant vessels use low-poly tapered wooden hulls, raised decks, owner-coloured trim and pennants, curved canvas sails and rigging. The pirate uses dark sails, a second mast, crimson accents and a contrasting sail emblem. Both share a board-scale procedural model factory; mesh geometries are cached and placed in instanced batches with per-instance colours. Existing 3D construction previews now support ships and the maritime drag path requests the matching translucent miniature for legal targets.

The new models are procedural rather than imported assets. Unit regressions check owner palette changes, footprint and pirate distinction. Actual visual approval, browser checks, ship motion/relocation animation and physical dice remain outstanding; the expansion is still experimental. CI pending.

## 2.0.9c — Maritime motion and physical dice

The shared renderer updates vessel instance transforms for bounded wave motion, a drop-in animation for new ships, and eased travel for unambiguous same-owner relocation and pirate movement. It retains shared geometry and batches. Reduced-motion, paused and hidden states avoid prolonged transitions; low graphics quality can still render short placement transitions. Sailing interpolates directly between logical endpoints rather than simulating navigation or collision avoidance.

Maritime rolls now use the existing Rapier dice scene for human and bot turns, unless turbo pace, reduced motion or SVG fallback is active. Players can click or drag the roll control to supply a throw impulse. Vessel positions add conservative collision boxes to the dice scene. The rules reducer chooses and commits the dice result once, before presentation, so saving or reloading cannot reroll it. Action controls and bot progression are gated until the animation completes or a bounded fallback clears the presentation. The physical motion is illustrative, not a random-number generator.

Unit regressions cover vessel transitions and wave bounds. Real browser/GPU acceptance of maritime motion and dice, worker-based bots and official scenario activation remain outstanding. No release promotion; CI pending.

## 2.0.9d — Playable maritime beta

Uncharted Seas is registered as a playable archipelago scenario for 3–6 seats and appears as Play · Beta in the expansion catalog. The typed registry routes classic islands and archipelagos through separate generators; the classic persistence validator continues to reject maritime snapshots. Existing maritime saves retain their schema and scenario ID.

Maritime setup and match decisions use the existing BotClient/worker protocol. The transfer masks rival resource compositions and development cards, preserving hand counts for live match policy. The main thread remains authoritative for action legality and autosave. Pause, hidden tab, menu, dice presentation and unmount prevent stale decisions from committing. The existing compatibility fallback is available when workers are unsupported.

This activates the local beta, not a stable release or a new published version. No claim of full browser/GPU or physical-device acceptance, complete six-seat balance, online play or career integration. Release metadata remains unchanged until a separate release decision.

## Unified new-game flow

New game now selects Classic Island or Uncharted Seas within the same scenario and seat settings. Human count, difficulty, pace and seed share the classic controls; the right-hand preview reflects the selected scenario. Start launches the maritime table directly without a second lobby. The expansion catalog is informational and its shortcut opens the same configuration screen. Both modes appear in Saved games, and Continue journey chooses the newest unfinished match across libraries. Save formats remain separate and unchanged. Guided setup and classic career statistics remain classic-only; the maritime scenario retains its beta designation.
