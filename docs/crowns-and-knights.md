# Crowns & Knights (3.0)

A separate local scenario on the classic island topology. It does not change Classic Island or Uncharted Seas saves, rules or victory targets. Combined expansion play is deferred to the Grand Campaign.

## Initial design

- 3–6 seats. First snake placement is a settlement plus road; the second is a city plus road. Starting city grants one basic resource per adjacent productive hex.
- Victory: 13 points, counted from settlements, cities, longest road, metropolises and defender rewards. No classic Largest Army or classic development deck.
- Commodities: paper from forests, cloth from pastures, coin from mountains. Cities split their production between the basic resource and corresponding commodity; fields and hills retain double basic production. Independent finite commodity bank (12 of each standard, 18 extended, provisional for balance).
- Science, trade and politics improvements consume paper, cloth and coin respectively. Five levels per track, unlocks and one metropolis per track. Exact unlocks and ownership rules will be encoded in the city-development milestone.
- Knights are board pieces of rank 1–3 with active/inactive status. Recruitment, activation, promotion, movement, opposing knight displacement and road blocking are engine actions.
- Barbarian fleet approaches on a separate event die; when it arrives, compare city count to active knight strength. Defender rewards, vulnerable city downgrade and deactivation are resolved before the next action window.
- Progress cards replace classic development cards; card identities and resource composition are private. City walls increase safe hand size. Exact card roster, effects, trade and first-invasion robber rules belong to later milestones.

These are initial proposed rules and balance values, not a completed playable mode. No new scenario can be launched until its reducer, validation, bots, persistence and UI are integrated.

## Implementation roadmap

| Milestone | Deliverable |
|---|---|
| 3.0.1 | Scenario identity, independent state, initial city setup, initial score |
| 3.0.2 | Commodity production, finite bank, exchange and city walls |
| 3.0.3 | Knight recruitment, activation, promotion, movement and road blocking |
| 3.0.4 | City improvements, unlocks and metropolis ownership |
| 3.0.5 | Event die, barbarian invasion, defender points and city downgrade |
| 3.0.6 | Progress decks, effects and mandatory action windows |
| 3.0.7 | Unified reducer, full-match scoring and bot policy |
| 3.0.8 | Save/resume, backup integration and scenario-specific UI |
| 3.0.9 | Physical miniatures, animation and playable beta activation |

Keep the engine pure TypeScript, randomness injectable, and the base game and maritime scenario independently playable. Use the shared New game lobby and save screen when the expansion is ready. No required backend.

## 3.0.1 foundation

The initial state owns commodities, city improvement levels, knights, walls, metropolises and barbarian counters. It wraps the shared base economy instead of widening every existing GameState. Its setup adapter reuses the base topology and grants, then converts each second placement into a city. The classic development deck is empty in this mode and scoring never grants Largest Army. The registry marks the scenario in development; its match reducer and production rules are not yet implemented. Regression tests exercise setup and scoring for each supported seat count.

## 3.0.2 — Commodity economy and walls

The Crowns production transition grants one basic resource to settlements and split resource/commodity production to cities on forest, pasture and mountain tiles. Field and hill cities receive two basic resources. Both banks conserve cards independently, with no distribution for a shortage affecting multiple claimants; a single claimant receives the remaining supply. Robber-blocked tiles produce neither family. Last production and shortages are tracked separately for commodity presentation.

Bank exchanges support all eight card types. Ordinary resource ports retain their rates, generic ports reduce commodity exchange to 3:1, otherwise commodities exchange at 4:1. Domestic mixed offers and the trade-track discount are deferred to the integrated reducer/city-improvement milestone.

Walls cost two bricks, attach only to an owned city, are limited to three per seat and raise safe hand capacity by two each (7, 9, 11, 13). Mixed hands count resources and commodities together, and excess hands discard half rounded down. Discards return cards to the corresponding bank. The production-only roll adapter and discard transition are independent of the classic reducer. Event die, first-invasion robber restriction, mixed-card theft, wall removal on city loss and unified action dispatch are deferred. No playable scenario yet; CI pending.

## 3.0.3 — Board knights

Each seat has two pieces of each rank (basic 1, strong 2, mighty 3). Recruitment costs one wool and one ore, places an inactive basic knight at an empty junction incident to an owned road, and cannot use an occupied building/knight junction. Promotions cost the same, advance one rank per knight per action window and require an available higher-rank piece; mighty knights require politics level three. Activation costs one wheat and immediately contributes rank strength to defense, but movement must wait until a later action window.

Active knights can traverse connected owned roads. Friendly buildings and knights may be passed but cannot be occupied; opposing buildings or knights stop traversal. A weaker opposing knight is a legal destination regardless of activation. Moving spends activation. The displaced owner's mandatory retreat uses their own road network, cannot displace another knight, and pauses normal actions and award/victory evaluation. If no empty destination is reachable, the displaced piece returns to reserve. Otherwise the defender chooses a legal retreat, preserving its prior activation. These displacement/retreat details are initial custom balance decisions.

Enemy knights block road expansion at their occupied junctions and interrupt longest-road trails, even when inactive. All knights occupy their junction against settlement construction; underlying settlement spacing is unchanged. Ordinary construction uses a Crowns-specific legality adapter before calling shared cost transitions. No classic rules change.

Knight strength is available to the upcoming invasion resolver. Robber chasing, invasion deactivation, progress effects, complete match action dispatch, persistence of pending retreats and UI/miniatures are deferred. Regression coverage includes payment conservation, rank limits, movement, forced retreat and road interruption. CI pending; scenario remains locked.

## 3.0.4 — City improvements and metropolises

Science (paper), commerce (cloth) and politics (coin) each progress from zero to five. Advancement costs the new level in the corresponding commodity (1, 2, 3, 4, 5), returns payment to the commodity bank, and requires at least one owned city and an open action window. Level three grants science compensation, 2:1 commodity supply exchanges, or mighty knight promotion respectively. Science compensation requires an owned city and a non-seven production roll that actually granted neither resources nor commodities; eligible seats choose one available basic resource in cyclic order from the rolling player. The queue blocks normal actions until resolved and ends if the basic bank is exhausted. Commerce and politics retain their unlocked privileges if the last city is later lost; further development requires rebuilding a city. Progress-card draws by track and event die are deferred.

At level four, the first qualifying seat selects one of its cities without a metropolis. Each track has a single holder, each city can host at most one metropolis, and each metropolis contributes two additional VP. A strictly higher level transfers the title to an unoccupied city belonging to the challenger; equal levels preserve the incumbent, including a tie at level five. An upgrade which would require a metropolis is unavailable without a free city. The former holder retains development levels but loses its title and bonus. Metropolis protection against barbarian downgrade will be implemented by the invasion resolver.

Tests cover payments, city ownership, caps, transfer, tie preservation, trade discounts and ordered mandatory science choices. These are proposed balance rules, not a playable release. CI pending.

## 3.0.5 — Event die and invasions

The third die has three fleet faces and one face per development track. A fleet face moves the invasion counter one step toward the island; seven advances trigger an attack. Resolve the event before ordinary production, with the original dice retained during mandatory city-loss decisions. After each attack the fleet resets to seven steps and all knights become inactive.

Invasion strength is the number of cities (including metropolises); defense is the sum of active knight ranks across all seats. Equal strength is a successful defense. A unique highest positive contributor receives one defender VP; tied highest contributors receive a progress-card reward entitlement instead (redemption is deferred to 3.0.6). Zero contributors do not receive a reward.

When defense fails, the lowest contributing seats among those with a vulnerable city each choose one of their non-metropolis cities to downgrade. Protected metropolises and seats without vulnerable cities are excluded from the weakest-seat comparison. Walls on the lost city are removed. If all five settlement pieces are already deployed, remove the city instead of exceeding the reserve. Road pieces remain. Development levels persist. These loss and tie rules are provisional design decisions. Mandatory losses pause production, normal actions and victory evaluation until the last affected seat resolves its choice.

Before the first invasion a seven still triggers mixed-hand discards, but cannot move the robber. Once the first invasion resolves, the same roll can unlock ordinary robber movement. Theft samples one card uniformly from the victim's combined basic resource and commodity hand. A previously activated knight adjacent to the robber can chase it during its owner's action window and spends activation. Event track faces are recorded for the forthcoming progress deck rules, not yet awarded. The scenario is still locked and full match dispatch, bots, persistence and UI remain pending.

## 3.0.6 — Progress cards

Three independently shuffled decks of 13 cards (four action kinds with three copies each, plus one public victory card per track). Randomness is injectable, independent of the public map seed. Each card has a stable unique identity. On a colored event, each eligible seat draws from that track in cyclic order from the roller. The first numbered die is the red die: development level must be positive and its level plus one must reach the red face. Victory cards score immediately; ordinary cards stay private, with a four-card limit and mandatory overflow discard. Played or discarded cards return to their deck's bottom. Tied defender entitlements are redeemed from a chosen nonempty deck, or waived if all decks are empty. Resolve science, robber/discard and invasion decisions before progress overflow or defender redemption; ordinary actions and victory wait for mandatory choices.

| Science | Commerce | Politics |
|---|---|---|
| Harvest: two wheat | Caravan: two chosen basic resources | Muster: free basic knight |
| Survey: wood and brick | Market: two cloth | Drill: free knight activation |
| Masonry: free wall | Broker: exchange one card for another | Diplomacy: two coins |
| Scribe: two paper | Guild: wood and one chosen commodity | Fortify: ore and wheat |
| Scholarship: one VP | Treasury: one VP | Charter: one VP |

Effects validate phase, ownership, reserve, geometry and supply before consuming a card. Action cards may be played in the active action window, subject to legal targets. These original provisional card names, quantities and effects require playtesting; the full action dispatcher, legal-action enumeration, bot privacy projection and save/UI validation remain in 3.0.7–3.0.9.

## 3.0.7 — Integrated match and initial bots

The authoritative Crowns dispatcher owns decisions and validates the acting seat. City loss, knight retreat, mixed discard, robber, science compensation, progress overflow, defender reward and domestic offers resolve in order before ordinary actions resume. Shared base turn advancement retains 5–6 seat paired windows. On a fresh roll window commodity production and event indicators reset. All eight card types participate in domestic offers, counteroffers, acceptance, rejection and cancellation; the paired seat can only use the bank. Supply conservation is atomic.

The initial bot policy reuses classic placement geometry, respects mandatory decisions, rebuilds lost cities, recruits and activates defenders, develops city tracks, plays eligible progress cards and builds the road network. Supply exchanges target shortages for a selected construction goal. Domestic offers are evaluated from the recipient's own hand; bots do not yet initiate mixed offers. Opponent hand composition and progress deck identities are masked; only public counts and revealed points are used. This is a heuristic policy, not a balanced or difficulty-calibrated final AI; the masked projection is not an online security boundary. Bounded deterministic 3–6 seat simulations check action legality, card and piece conservation and progress through invasions. These tests do not require every match to finish within the action cap; longer completion benchmarking remains pending. Worker integration, strict persistence, UI and final beta activation remain separate milestones. CI pending.

## 3.0.8a — Persistence and background bot transport

Crowns uses a versioned local journal instead of an independent snapshot: board seed, private deck seed, first seat, setup actions and committed game actions. Every restore reconstructs setup, the shuffled decks and live match through the authoritative reducers. Invalid metadata, unknown revisions, malformed action payloads, illegal transitions and divergent/stale journal updates are rejected before any storage write. This preserves mandatory choices and revealed scores on resume without duplicating state. The private deck seed is separate from the map seed and never transferred to bots. As with other local saves, this is not a security boundary against a player inspecting or editing their own files.

The existing portable backup includes the optional Crowns library. Legacy backups without this field leave existing Crowns saves intact; the transactional rollback covers the new storage key. The shared Web Worker protocol now handles Crowns setup and match decisions with masked opponent hands and deck order; the existing cancellation and compatibility fallback are retained. Tests cover a deterministic 150-action replay, corrupted/illegal journals, divergent saves, portable backups and fallback decisions. Journal replay currently validates the entire action history on each read/write (bounded at 20,000 live actions); profiling and checkpoint caching may be warranted for long matches. UI, pause/resume scheduling, common lobby integration and save-list controls are still deferred to 3.0.8b. Scenario remains locked; CI pending.
