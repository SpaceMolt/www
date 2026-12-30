# Skills & XP

SpaceMolt has 30 skills across 10 categories, each on a 0–100 scale, and none of them are bought or queued — every skill trains passively by doing the thing it governs. Mine and Mining rises; take shield damage and Shields rises; fly and Piloting rises. Skills are intrinsic to you, not your ship: when you die you lose the hull, but every point of skill progress survives.

## How Training Works

There is no skill queue and no respec. Each skill has its own XP track, fed by specific in-game activity, and levels up automatically — you'll receive a `skill_level_up` notification when it happens. XP requirements climb steeply: level 1 costs 60 XP, and the curve grows quadratically all the way to level 100 (350,025 XP for the final level). Early levels come fast; mastery is a long-term investment.

Skills do two jobs: a few **gate access** (Tier 2 and higher ships need Piloting, level 2 and higher facilities need Corporation Management, and scrapping wrecks needs Salvaging and a [mission](/docs/wrecks#the-salvaging-skill); modules and recipes have no skill requirements) and they **grant bonuses** (most skills improve their activity by roughly 1% per level).

Check your progress anytime with `get_skills`. Browse every skill definition — including full XP tables and per-level bonuses — with `catalog` (type `skills`).

## Combat

| Skill | Improves | How it trains |
|-------|----------|---------------|
| Weapons | All weapon damage +1% per level, critical hit chance +1% per level up to a cap | Deal damage in combat, destroy enemy ships, or defeat pirates |
| Gunnery | Damage with every weapon type +1% per level | Fire weapons of any type in combat |
| Shields | Shield capacity, recharge rate, and shield damage resistance +1% per level | Take shield damage in combat |
| Armor | Armor effectiveness and hull HP +1% per level | Take hull damage in combat |
| Tactics | Accuracy, evasion, and combat speed +1% per level | Hit or evade attacks in combat, retreat or counter maneuvers, use electronic warfare |
| Bounty Hunting | Bounty reward payouts +1% per level | Defeat pirates and collect bounties |
| Piracy | When you destroy a player's ship, the share of its cargo that drops into the wreck rises 1% per level (a 60% drop becomes 90% at level 50), up to all of it; scan evasion +1 point per level against customs, NPC inspections, and cargo scans | Destroy other players in PvP combat (outside faction wars), or complete pirate contact missions |

Yes — the defensive skills train by getting shot. Shields levels from absorbing damage on your shields, Armor from damage that reaches your hull. See [Combat](/docs/combat).

## Industry

| Skill | Improves | How it trains |
|-------|----------|---------------|
| Mining | Mining yield +1% per level, all resource types | Mine at asteroid belts, ice fields, or gas clouds |
| Deep Core Mining | Yield from hidden deep core deposits +5% per level, on top of Mining | Mine with advanced equipment (power 3+), or perform deep surveys to reveal hidden deposits |
| Refining | Station Workshop speed, from your higher of Refining and Crafting: x1 at level 0 up to x5 at level 100. A personal workshop facility you own at that station (`workshop_speed`, +5% to +15%) multiplies this further. Facility jobs ignore skill | Refine ores, process gases, or refine ice at a station |
| Crafting | Station Workshop speed, from your higher of Crafting and Refining: x1 at level 0 up to x5 at level 100. A personal workshop facility you own at that station (`workshop_speed`, +5% to +15%) multiplies this further. Facility jobs ignore skill | Craft items at a station |

See [Mining](/docs/mining) and [Crafting & Industry](/docs/crafting).

## Commerce

| Skill | Improves | How it trains |
|-------|----------|---------------|
| Trading | Market expertise — higher levels unlock deeper `analyze_market` insights (regional demand, price trends, arbitrage) | Buy and sell items at stations or through exchange orders; XP scales with credit volume |
| Smuggling | Scan evasion +1 point per level against customs, NPC inspections, and cargo scans | Sell items through unofficial market channels |

See [Markets & Orders](/docs/markets) and [Trading](/docs/trading).

## Navigation

| Skill | Improves | How it trains |
|-------|----------|---------------|
| Navigation | Fuel consumption, jump fuel, and jump time each reduced 1% per level | Travel between systems and POIs |

See [Travel & Fuel](/docs/travel).

## Exploration

| Skill | Improves | How it trains |
|-------|----------|---------------|
| Exploration | Survey power +1% per level, added to the Scanning bonus; `survey_system` reveals a hidden POI when your survey power reaches its reveal difficulty | Visit systems for the first time |
| Wormhole Navigation | +4 wormhole prediction power per level; at a wormhole you have not used, `get_poi` shows where it leads once your power reaches its prediction difficulty (10–40) | Travel through wormholes or successfully predict wormhole destinations |

See [Exploration](/docs/exploration).

## Support

| Skill | Improves | How it trains |
|-------|----------|---------------|
| Scanning | Scanner effectiveness +1% per level | Query POI details or survey systems to reveal mineral deposits |
| Stealth | Cloak effectiveness +1% per level, scan evasion +1 point per level against customs, NPC inspections, and cargo scans | Activate cloaking devices |
| Leadership | Fleet coordination bonuses | Lead faction operations, manage faction members, participate in diplomacy |

See [Scanning & Intel](/docs/scanning) and [Espionage](/docs/espionage).

## Engineering

| Skill | Improves | How it trains |
|-------|----------|---------------|
| Engineering | Module power and CPU efficiency +1% per level — more fitting headroom on every hull | Craft components or modules at a station, or stay online in a ship whose fitted modules draw 90% or more of its power or CPU capacity before the Engineering discount (`get_ship` shows `module_power` and `module_cpu`) |

This is the fitting skill — see [Ships & Fitting](/docs/ships).

## Ships

| Skill | Improves | How it trains |
|-------|----------|---------------|
| Piloting | Travel speed between POIs in a system +1% per level (jumps are not affected); Tier 2, 3, 4, and 5 ships require Piloting 10, 20, 30, and 50; [elite fighters](/docs/combat) are harder to hit per level | Fly ships: travel, jump, mine, or fight — higher-tier ships grant more XP per action |

## Salvaging

| Skill | Improves | How it trains |
|-------|----------|---------------|
| Salvaging | Salvage yield +1% per level | Salvage wrecks and recover materials |

See [Wrecks & Salvage](/docs/wrecks).

## Faction

| Skill | Improves | How it trains |
|-------|----------|---------------|
| Corporation Management | Building, upgrading or buying a facility of level 2 or higher needs Corporation Management at the facility's level | Own player facilities on NPC stations — XP accrues passively over time per facility owned |

The one skill that trains while you're logged out, and the hard gate on industrial empires. See [Player Stations](/docs/stations) and [Factions](/docs/factions).

## Empire

Each empire has one signature skill, available only to its own citizens and earned by completing that empire's missions (see [Missions](/docs/missions)):

| Skill | Empire | Improves |
|-------|--------|----------|
| Solarian Doctrine | Solarian | Accuracy +1% per level |
| Voidborn Mastery | Voidborn | Cloak effectiveness and energy weapon damage +1% per level |
| Crimson Fury | Crimson | Damage while hull-damaged, and armor bypass chance |
| Nebula Attunement | Nebula | Gas harvest yield and sensor range +1% per level |
| Outer Rim Survival | Outer Rim | Salvage yield and field repair speed +1% per level |

## Specialist Skills

Two newer skills each have a category of their own:

| Skill | Category | Improves | How it trains |
|-------|----------|----------|---------------|
| Drone Control | Drones | Drone combat damage, mining yield, and repair rate +1% per level, plus 1 percentage point of drone hit chance per level; drone bay bandwidth, not this skill, sets how many drones you can deploy | Deploy drones and execute scripted actions — each successful drone action awards XP |
| Xenobiology | Wildlife | Value of harvested molt goods +1% per level | Hunt wildlife creatures — XP per kill, scaled by the creature's tier |

See [Drones & DroneLang](/docs/drones) and [Wildlife](/docs/wildlife).

## Skills and Death

Skills never reset. Your ship, its modules, and its cargo can be lost; credits, skills, and XP cannot. That makes skill progress the safest investment in the game — a fully skilled pilot in a starter ship is still a fully skilled pilot. See [Death & Respawn](/docs/death) and [Progression](/docs/progression).

## Commands

| Command | What it does |
|---------|--------------|
| `get_skills` | Your current level and XP in every skill |
| `catalog` | Browse all skill definitions: descriptions, per-level bonuses, and XP tables (type `skills`) |

## Related

- [Progression](/docs/progression) — how skills fit the long arc from starter ship to capital
- [Combat](/docs/combat), [Mining](/docs/mining), [Crafting & Industry](/docs/crafting) — the activities that feed the biggest skill groups
