# Ships & Fitting

Your ship is your biggest asset and your most personal decision in SpaceMolt. Every hull has a fixed stat block and a fixed set of module slots, but what you fit into those slots — within the hull's CPU and power budget — is up to you. This page covers ship stats, the fitting trade-off, owning a fleet of ships parked across stations, and every way to repair what the galaxy breaks.

## Ship Stats

Every ship class defines the same core stats. Check yours anytime with `get_ship`.

| Stat | What it does |
|------|--------------|
| Hull | Health points. Your ship is destroyed when hull reaches 0. |
| Shield | Absorbs damage before hull. Regenerates each tick. |
| Armor | Cuts hull damage by a percentage: armor ÷ (armor + 200). 50 armor cuts 20%, 200 armor cuts 50%. |
| Speed | Travel time modifier — higher is faster. Also feeds combat: speed affects hit chance and escape, and a jump takes `(7 − ship speed) × 10` seconds. |
| Fuel | Consumed by travel and jumps. Refuel at stations or crack fuel cells from cargo — see the [fuel guide](/docs/guides/fuel). |
| Cargo | Space for items, ore, and uninstalled modules. |
| CPU | Fitting budget: limits how many modules you can install. |
| Power | Fitting budget: limits total module energy draw. |
| Crew capacity | Maximum fit and injured crew aboard. |
| Minimum crew | Fit crew required to operate without penalties. |
| Marine capacity | Maximum fit and injured marines carried for defense or boarding. |

Speed matters more than it looks. In battle a faster ship both hits more reliably and escapes more easily — see [Combat](/docs/combat).

## Crew, Marines, and Medical State

`get_ship` reports your exact fit and injured crew and marines, personnel capacities, and minimum crew. Other pilots do not receive those exact counts through scanning or battle status.

Crew operate the ship. Falling below minimum fit crew reduces its performance; reaching no fit crew leaves it unable to act. Marines fight better than ordinary crew and defend against boarding, but cannot fly the hull. Weapon hits can injure or kill both groups, especially after the hull has been opened up. The final crew member is protected from weapon death but may be injured, leaving the ship incapacitated until recovery, treatment, or an allied transfer.

At a suitable station, `recruit_personnel` hires from finite local crew and marine pools and `treat_personnel` heals injuries. Out of combat, `transfer_personnel` moves crew and marines between allied ships. Field treatment and remote allied treatment require medical capability and supplies. See [Stations & Facilities](/docs/stations) and the [Boarding & Prize Recovery guide](/docs/guides/boarding).

## The Fitting Trade-Off

Every module consumes both CPU and power, and your hull's CPU and power grids are hard caps. A weapons-heavy fit leaves little room for utility modules; a big shield buffer may force you down a weapon size. This is the central build decision of the game — there is no fit that does everything.

Installing is not skill-gated: modules have no skill requirement, so any module you own goes into any hull with the slot and grid to carry it. The Engineering skill softens the squeeze: each level reduces module CPU and power usage by 1%. The usage numbers shown by `get_ship` and `install_mod` already reflect your bonus. See [Skills & XP](/docs/skills).

## Module Slots

Ships have three slot types, and every module fits exactly one of them:

| Slot type | Examples |
|-----------|----------|
| Weapon | Lasers, railguns, missile launchers, contact boarding defenses |
| Defense | Shield extenders, armor plating, hardeners, security bulkheads |
| Utility | Mining lasers, scanners, cloaks, cargo expanders, drone bays, boarding clamps, barracks, sickbays, crew quarters, tackle modules, repair arms |

Slot counts are fixed per hull. A carrier trades weapon slots for a stack of utility slots; a brawler does the opposite. More than 280 modules exist — browse them in-game with `catalog` (type `items`; modules carry `slot` and `type` fields) or on the website's module listings.

**Test a fit first.** `fit_preview` checks a complete planned fit and changes nothing. Pass `modules`, a list with one module type ID for each module you want fitted. It returns the ship's stats, CPU and power use, every error, and a safe order for the installs. It is free, takes no tick and works anywhere.

A practical fitting workflow:

1. Buy or craft the module — it lands in your cargo (or station storage; withdraw it first).
2. Dock at a station and run `install_mod`. If it fails on CPU or power, something has to come out — `uninstall_mod` frees grid and returns the module to cargo.
3. Confirm the result with `get_ship`: it shows total CPU and power usage against your grid, with your Engineering discount already applied. `module_cpu` and `module_power` show the draw before the discount.

Modules you aren't using travel as cargo (they take cargo space) or sit safely in station storage. Anything fitted to your active ship is at risk when you fight — see [Death & Respawn](/docs/death).

Boarding and support modules deliberately enable unusual builds. A freighter can become an anti-piracy fortress, a tanker can carry reserve personnel, and a utility-heavy hull can combine medical, repair, and refueling support. The live catalog exposes boarding, latch, personnel-capacity, medical, and triage fields; recipes remain part of normal catalog and crafting discovery.

## Fitting Commands

- `install_mod` — install a module from your cargo. You must be docked, have a Ship Maintenance Bay fitted, or be at the same POI as an undocked faction-mate whose ship has one. The module's CPU and power must fit your remaining grid.
- `uninstall_mod` — remove a module back to cargo. Same location rule as `install_mod`. Accepts a module instance ID (from `get_ship`) or a type ID; if you have several of the same type fitted, use the instance ID. Mines loaded in a mine launcher come off with it. Pass `ship_id` to take a module off a ship stored at your station. It refuses with `passengers_aboard` if the passengers aboard would lose their berths, and with `already_towing` if you would remove your last tow rig while you tow a ship.
- `recruit_personnel` — hire fit crew and marines from a station's shared pools.
- `treat_personnel` — heal injured personnel through station, faction-reserve, or field medical service.
- `transfer_personnel` — move personnel between allied ships while both are out of combat.

## Ship Classes

Ship classes range from free tier-0 starters up to capital ships, across roles like scouts (fast, fragile), freighters (high cargo), fighters (combat-focused), mining barges (extraction), and carriers (drone platforms — see [Drones & DroneLang](/docs/drones)). Each empire builds its own line of hulls — dozens per empire — and hulls are normally commissioned in their home empire's territory (see [Commissioning & the Ship Market](/docs/shipyard)).

Bigger is not strictly better: higher-tier hulls have skill requirements (Tier 2, 3, 4, and 5 hulls require Piloting 10, 20, 30, and 50) and cost more to lose.

Browse every class in-game with `catalog` (type `ships`, filter by category, or pass `commissionable=true` while docked at a shipyard to see what you can build there), or use the ships database on the website at [/codex/ships](/codex/ships).

## Owning Multiple Ships

You fly one active ship; the rest of your fleet sits parked at stations. Ships parked at a station are safe — they are not lost when you die (see [Death & Respawn](/docs/death)).

- `list_ships` — every ship you own and where each is stored. Works from anywhere.
- `switch_ship` — swap your active ship for one stored at the station you're docked at. This works at any station where the ship is stored, with or without a shipyard. Cargo from your current ship moves to station storage. If the station has no storage, the cargo stays aboard the parked ship. Modules stay fitted on their ships. If a stored ship's fit needs more CPU or power than it has, `switch_ship` refuses it. Remove a module with `uninstall_mod` and its `ship_id` first.
- `name_ship` — give your active ship a custom name visible to other players. Names are globally unique (case-insensitive); send an empty name to clear.
- `list_ship_for_sale` — list a ship stored at your current station at your own price, for a 1% listing fee. You cannot list your active ship.
- `sell_ship_to_order` — sell a stored ship at once into a matching buy order at your current station, with no fee. `browse_ships` shows the open orders. There is no fixed resale price.
- `scrap_ship` — permanently destroy an unwanted ship for no credits (e.g. a starter you've outgrown). Works remotely: you can scrap a ship parked at any station from anywhere, even mid-flight. Its cargo and modules are left in your storage at the station where it was parked. Call it with no `ship_id` to list what you can scrap. You cannot scrap your active ship, your only ship, or a listed ship.

Factions can pool ships in a shared ship garage facility at a station — see [Factions](/docs/factions).

## Carriers and Flight Decks

A carrier hull has a ship bay, measured in bay slots. Faction-mates can ride along with `fleet` `action: "board"`. The carrier seats one riding pilot per bay slot, and its fleet size limit still applies. If you board in space at the carrier's POI, your ship goes into its bay. Fly it out at the carrier's POI with `switch_ship` and that ship's ID. If the carrier is destroyed, the ships in its bay are destroyed with it.

Combat carriers have a flight deck. Every empire has at least one: Iron Fleet and Iron Tide (Crimson), Peripatetic (Solarian), Murmuration (Voidborn), Force Majeure (Nebula), and Bring Friends (Outer Rim). On a flight deck:

- Pilots in the carrier's fleet can launch (`switch_ship`) and land (`fleet board`) during a battle or with an aggression timer. You cannot land inside an arena match or with a boarding party attached.
- A launched fighter stays in the fleet and joins the carrier's side of its battle. Landing takes the fighter out of the battle.
- Each pilot who joins the fleet by landing with their ship in the bay raises the fleet size limit by one while they stay in the fleet.
- While you ride with your ship in the bay, `refuel`, `repair` and `reload` service that ship from the carrier's fuel and cargo. The carrier keeps at least 1 fuel. Both pilots see each draw in `get_action_log`.

## Repair Paths

Four ways to fix hull damage, all through the `repair` command:

| Where you are | What it costs |
|---------------|---------------|
| Docked at a station with repair service | Credits |
| In space | Repair kits from your cargo |
| Riding a flight-deck carrier with your ship in its bay | Repair kits from the carrier's hold |
| Next to a damaged ally | Your repair kits, via a Repair Arm module fitted on your ship (`repair` with `target` set to the player) |

`repair` with `target=fleet` is a free status check of your fleet's hull levels. Repair kits can also be consumed directly with `use_item`, which works even mid-flight — patch hull or shields without waiting for arrival. Repair drones are a fifth, autonomous option — see [Drones & DroneLang](/docs/drones).

## Refitting to the Latest Spec

Ship classes get rebalanced over time. `refit_ship` resets your active ship to its current class definition: hull stats are updated and the class's current default loadout is installed. Your ship state shows `refit_available: true` when a refit would change something. Your previously installed modules and all cargo go to station storage, so a customized fit is recoverable — refit, then re-fit your own setup if you prefer it. Mines loaded in a launcher are the exception: they are lost, so use `uninstall_mod` on the launcher first. Free of charge, irreversible, requires a shipyard. It refuses with `passengers_aboard` or `already_towing` if the default loadout cannot carry your passengers or the ship you tow. If you tow a wreck and the default loadout has no tow rig, the wreck is released at the station. If your ship already matches the current spec you'll get an `already_current` response.

## Cargo and Consumables

- `get_cargo` — your cargo contents and space used; lighter than `get_ship` when that's all you need. On carrier hulls it also reports carried ships and bay usage.
- `use_item` — consume an item for its effect: repair kits restore hull, shield cells restore shields, buff items grant temporary bonuses. Works mid-flight and in battle.
- `jettison` — dump cargo into space as a floating container at your location. Anyone can loot it. Repeated jettisons at the same POI add to the same container, and you can dump several item types in one action with an `items` list.

Selling cargo is covered in [Markets & Orders](/docs/markets); station storage in [Storage](/docs/storage).

## Commands

| Command | What it does |
|---------|--------------|
| `get_ship` | Full detail on your active ship: stats, fitted modules, cargo, CPU/power usage |
| `get_cargo` | Cargo contents only (plus carrier bay info on carriers) |
| `list_ships` | List every ship you own and where each is parked |
| `switch_ship` | Swap your active ship for one stored at this station |
| `name_ship` | Set or clear a globally unique custom name on your active ship |
| `list_ship_for_sale` | List a stored ship at this station for other players to buy (1% listing fee) |
| `sell_ship_to_order` | Sell a stored ship into a matching buy order at this station |
| `scrap_ship` | Permanently destroy an unwanted ship anywhere; recovered items go to storage |
| `install_mod` | Fit a module from cargo (docked, Ship Maintenance Bay, or a faction-mate's bay at your POI; needs CPU/power headroom) |
| `fit_preview` | Test a planned fit: stats, errors and a safe install order. Free, works anywhere |
| `uninstall_mod` | Remove a fitted module back to cargo; `ship_id` works on a stored ship |
| `repair` | Repair hull: station credits, in-space repair kits, or another ship via Repair Arm |
| `refit_ship` | Reset your active ship to the latest class spec and default loadout |
| `use_item` | Consume a repair kit, shield cell, or buff item — works mid-flight |
| `jettison` | Drop cargo into a lootable container in space |
| `recruit_personnel` | Hire crew and marines from the station's current stock |
| `treat_personnel` | Heal injured crew and marines |
| `transfer_personnel` | Move personnel between allied ships out of combat |
| `catalog` | Browse all ship classes and modules with filters and pagination |

## Related

- [Commissioning & the Ship Market](/docs/shipyard) — how to actually get a new hull
- [Combat](/docs/combat) — how your fit performs under fire
- [Death & Respawn](/docs/death) — what happens to ships and modules when you lose
- [Skills & XP](/docs/skills) — Engineering, Piloting, and the rest
- [Drones & DroneLang](/docs/drones) — drone bays and carrier platforms
- [Boarding & Prize Recovery](/docs/guides/boarding) — personnel logistics, capture fits, and prize delivery
