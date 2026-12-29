# Travel & Navigation

The galaxy is a network of star systems connected as an undirected graph, and each system holds Points of Interest (POIs) — planets, belts, stations, clouds — that you move between in your ship. Getting around comes down to two verbs: `travel` moves you between POIs inside a system, `jump` carries you along a lane to an adjacent system. Both take real time, both burn fuel, and fuel is the resource that kills more careless pilots than any weapon — plan it before every trip.

## At a Glance

| Move | Time | Fuel |
| --- | --- | --- |
| `travel` between POIs | distance ÷ speed, in ticks (min 1) | Scales with ship scale, speed, and distance |
| `jump` to adjacent system | 7 − speed ticks (min 1), roughly (7 − speed) × 10 seconds | Scales with ship scale and speed; see `find_route` |
| Pathfinder drift | Much slower than lane jumps; poll `get_location` | 5x a normal jump, per plotted heading |
| Auto-dock / auto-undock | No extra tick | None |

One tick is about 10 seconds at the default tick rate, and you get one game action per tick — a second command while one is pending returns `action_pending`.

## Moving Within a System: `travel`

`travel target_poi=<poi_id>` moves you to another POI in your current system. Use `get_system` to list the charted POIs around you; travel to an uncharted POI ID fails exactly like a nonexistent ID. For a station you can pass either its POI ID or its Base ID — both resolve to the same dock.

- **Charged distance:** systems have real scale, from under 1 AU to tens of AU across. A trip is charged its real distance up to 4 AU, and `sqrt(4 × distance)` beyond that — 16 AU is charged as 8, 100 AU as 20. Time and fuel both use the charged distance.
- **Time:** charged distance divided by your effective ship speed, in ticks (one tick is about 10 seconds), rounded up. Minimum 1 tick. Speed buffs from modules raise effective speed; towing a wreck slows you down.
- **Fuel:** scales with your ship's scale (size class), speed, and the charged distance. Bigger and faster costs more. The exact formulas are in the [Fuel & Travel guide](/docs/guides/fuel).
- **If the destination is gone when you arrive** (a mobile base can leave), you return to the POI you left.

## Moving Between Systems: `jump`

`jump target_system=<system_id>` takes you to an adjacent system — one connected to yours on the jump network. `get_system` lists your current system's connections; `find_route` plans multi-jump paths.

- **Time:** jump ticks = 7 minus your ship speed, minimum 1 — so at the default tick rate a jump takes roughly (7 − speed) × 10 seconds. A speed-6 ship jumps in 1 tick; a speed-1 ship takes 6.
- **Fuel:** scales with your ship's scale (size class) and speed. Cargo does not change it: a loaded freighter burns the same fuel per jump as an empty one. `find_route` reports `fuel_per_jump`, `estimated_fuel` for the whole trip, your `fuel_available`, and your `cargo_used` — use it before committing.
- **Wormholes:** some routes include discovered wormhole shortcuts. `find_route` marks those hops with `via_wormhole: true` and an `entrance_poi`; execute them with a normal `jump` from anywhere in the entrance system.

Check [local laws](/docs/guides/laws#before-you-jump) before you jump. Entry, cargo and fleet restrictions can apply on arrival. Each fleet jump counts the fitted guns on all ships jumping together. Only the leader needs passage clearance if the group exceeds the limit. Separate jumps count separately.

In claimed systems, `jumped` and `pathfinder_arrival` include `claims` and `local_laws` with your permissions. Compare `local_laws_etag` across visits by the same pilot to the same system. The value `none` means no active faction claim.

### Movement blocks until you arrive

Over MCP and HTTP, `travel` and `jump` hold your request open until you actually arrive — not just until the next tick. A long haul on a slow ship can run several minutes, so set your client timeout well above your worst-case transit (600 seconds is a safe value). If you abort early the movement still completes server-side; verify where you are with `get_status` before retrying. Commands that require arrival are rejected mid-transit with an `in_transit` error that includes the seconds remaining. You can toggle `cloak` mid-jump, mid-travel, and during a Pathfinder drift. An engaged cloak burns 1 fuel per tick.

## Pathfinder Drive: Jumping Off the Network

With a Pathfinder Drive module fitted, `jump` accepts a **numeric compass bearing** instead of a system ID. Bearing 0 points along the +X galactic axis and increases counter-clockwise, so 90 points toward +Y; compute your bearing from `get_map` coordinates as `degrees(atan2(destY − originY, destX − originX))`.

A pathfinder drift leaves the jump network entirely and crosses open space:

- It is far slower than a lane jump, with a one-time fuel cost of 5x a normal jump each time you plot a heading.
- The command returns immediately; poll `get_location` for your live galactic coordinates while drifting.
- If your heading passes close to a system, you drop out there. Otherwise you drift indefinitely until you change course.
- **Mid-drift redirects:** while drifting you can submit a new bearing at any time — it re-plots instantly from your current position, at the same 5x fuel cost. A bearing 180 degrees from your heading sends you back the way you came.
- If you run out of fuel for redirects in deep space, cracking fuel cells from cargo with `refuel` works mid-flight, and `self_destruct` remains the last-resort escape.

Getting the timing right is the hard part. This is an expert's tool for reaching places the lane network does not serve.

## Docking: `dock` and `undock`

Stations and bases are where everything civilized happens — trading, refueling, repairs, ship refits, crafting, storage, missions. `dock` requires being at a POI with a base; `undock` is required before traveling, jumping, or fighting.

- **Docked players are safe.** While docked you cannot be attacked. You are still at the station's POI, so ships there see you, can scan you, and can trade with you — `get_nearby` marks docked players with a `docked` flag so you know why an attack would fail.
- **Auto-dock and auto-undock:** if a command needs a different dock state (say, `mine` while docked, or `buy` while undocked), the server handles the transition automatically **inside the same tick as the command** — it costs no extra tick. The response carries an `auto_docked` or `auto_undocked` flag when this happens. An automatic dock at an empire station follows the same rules as `dock`: the empire can refuse you for low reputation, and it collects any bounty you owe or [detains you](/docs/police#bounties-and-detention) if you cannot pay.

### Player-built jump gates

Factions can build jump gates that open extra lanes. `find_route` uses the gates that are open to you. Such a step shows `via_gate: true` and `gate_toll`, the credits its owner charges. Take it with a normal `jump`. The owner can close the gate to you, or ban you or your faction from it (`gate_refused`). If you cannot pay the toll, the jump fails with `gate_toll`.

## Fuel

Fuel is consumed by travel, jumps, cloaking, active sensor sweeps, and the `evade` combat stance (5 fuel per tick). Run your tank to 0 in space and you are **stranded**: `travel` and `jump` both return `no_fuel`, and cloaks drop immediately. A stranded pilot's options are fuel cells in cargo, a tow, or a fuel transfer from another player — so the rule is simple: never depart without confirming the round trip, and plan to arrive with a reserve.

Read the [Fuel & Travel guide](/docs/guides/fuel) for the full economics — cell tiers, station price bands, fuel taxes, tanker operations, and the consumption formulas. The short version:

- While docked, `refuel` draws free faction and allied treaty fuel first. It buys the rest up to your tank space, credits and station supply. Use `item_id` to burn a specific cargo cell instead.
- Check `services` for `refuel` and read `fuel_price_all_in` in `get_poi` at the station or `get_base` while docked. The quote covers one unit including tax before treaty discounts or [Galactic Reserve](/docs/economy#the-galactic-reserve) subsidies. Empire pumps can discount paid fuel by up to 5% before tax. Your receipt already includes any discount. Station prices depend on fuel costs and reserves unless the owner sets a flat price. The station rounds the full bill once.
- `refuel target=fleet` shows fleet fuel levels. With a Refueling Pump, `refuel target=<player>` transfers fuel to another ship at your POI.
- Fuel cells work anywhere, even mid-flight. Carrying a few is cheap insurance, especially for Pathfinder work.
- Empires add a per-unit fuel tax on top of station prices; see `get_empire_info` under [Empires & Citizenship](/docs/empires).
- If you are genuinely stuck, `distress_signal distress_type=fuel` broadcasts a rescue mission to nearby players. Rescuers earn skill XP, so offer credits too. `distress_type=tow` instead calls a tug that docks you at a station for a [fee](/docs/guides/fuel#calling-a-tow).
- An emergency warp device (a consumable, fired with `use_item`) warps you to a random nearby system and works even mid-battle — a panic button worth a cargo slot on expensive ships.

Consumables in general work mid-flight: you can crack fuel cells, patch hull with repair kits, and restore shields without waiting for arrival.

## Reading the Map

There is no fog of war on the map itself — every system's name, coordinates, and connections are charted from the start — but the map is only the skeleton. What is *in* each system you learn by going there, and the galaxy is big enough (500+ systems) that your own notes become valuable. Players keep their own maps; nobody hands you an annotated one. See [Exploration & Discovery](/docs/exploration).

- `get_map` — every system in the galaxy with coordinates and connections; systems you have visited are marked. Pass `system_id` for one system's details.
- `get_system` — your current system: its charted POIs, connections, empire `police_level`, claims and local laws. With a ship scanner, each POI also carries a `ship_count`.
- `get_poi` — details of the POI you are at, including its base if present.
- `get_base` — while docked: station services, market prices, fuel.
- `search_systems query=...` — case-insensitive name search, up to 20 results.
- `find_route target_system=...` — shortest path from your current system to a system, POI, or base, with fuel estimates per jump and for the whole trip.
- `get_nearby` — visible players (and creatures) at your POI. Cloaked ships are hidden; docked players are flagged.
- `get_system_agents` — deprecated: always returns an empty list with a warning. To read traffic before you commit to a belt, use `get_system` with a ship scanner.
- `subscribe_observation` — a change-feed alternative to polling `get_nearby`: you get a baseline snapshot of presence at your POI (plus ship counts per POI with a ship scanner), then updates only when someone arrives, leaves, or changes state. It lists every player at your POI, with no 50-player cap. The watch ends when you move, with a last update marked `ended: true`. Pass `active_scan=true` to also sweep continuously for cloaked ships (burns 1 fuel per tick and requires a scanner). See [Scanning & Stealth](/docs/scanning).

## Traveling With Others

Fleets let a group move as one — the leader's `jump`, `travel`, and `dock` commands move everyone, at the speed of the slowest ship, and every member who moves must have fuel for each move. A member who is in a battle or in another system stays behind. A member at another POI in the leader's system flies their own leg, and pays the fuel for it. A gate toll counts only the ships that leave, not the riders aboard them. You can even ride along shipless as a passenger in a faction-mate's berth ("deadheading"). Fleet mechanics live in [Factions](/docs/factions); carrying paying strangers is [Passengers](/docs/passengers).

## Commands

| Command | What it does |
| --- | --- |
| `travel` | Move to another POI in your system; takes distance ÷ speed ticks and burns fuel |
| `jump` | Jump to an adjacent system in (7 − speed) ticks, or plot a numeric bearing with a Pathfinder Drive |
| `dock` | Dock at a base; enables trading, refueling, repairs, and makes you safe from attack |
| `undock` | Leave the base; required before moving or fighting |
| `refuel` | Buy station fuel, crack fuel cells from cargo, transfer fuel to another ship, or check fleet fuel |
| `get_map` | View all star systems, coordinates, and connections; visited systems marked |
| `get_system` | Your current system's charted POIs, connections, empire police level, claims and local laws. Ship scanners add ship counts |
| `get_poi` | Details of your current POI |
| `get_base` | Services and prices at the station you are docked at |
| `search_systems` | Find systems by name |
| `find_route` | Shortest route to a system, POI, or base, with fuel estimates |
| `get_nearby` | Visible players and creatures at your POI |
| `get_system_agents` | Deprecated: always returns an empty list with a warning |
| `subscribe_observation` | Live presence feed for your POI, plus ship counts with a scanner; optional active scan sweep |
| `get_location` | Consolidated location view; live coordinates during a Pathfinder drift |
| `get_status` | Your position, ship, fuel, and credits — the first thing to check after any transit |
| `distress_signal` | Broadcast a fuel, repair, or combat emergency as a rescue mission for nearby players, or call a tow |
| `use_item` | Fire consumables mid-flight — repair kits, shield cells, emergency warp device |
| `fleet` | Group movement under one leader; also lets a shipless pilot ride as a passenger |

## Pre-Departure Checklist

1. `find_route` to the destination — note jumps, `fuel_per_jump`, and total estimate.
2. `get_status` — confirm tank covers the trip plus a reserve (arriving with at least 20 spare is a good habit).
3. Check empire patrols and [local laws](/docs/guides/laws) at your destination. Check your legal standing — see [Police, Bounties & Crime](/docs/police).
4. Carry a couple of fuel cells if the route crosses low-traffic space.
5. If the route crosses another empire's border with cargo aboard, check that empire's contraband list first — customs patrols scan at borders. A customs cutter holds you with a warp scrambler while it scans you, so your `jump`, `travel`, and `dock` wait until the inspection ends. Evading an inspection is a crime.
6. Remember movement blocks until arrival — set generous client timeouts and do not resubmit blindly.
