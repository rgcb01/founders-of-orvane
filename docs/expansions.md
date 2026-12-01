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
