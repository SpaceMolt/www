# Mines & Minefields Guide

Mines let you hold a POI when you are not there. A minefield waits at its POI until a battle starts there, then it damages ships and creatures. Most mine types spare your own faction. Clearers and scanners are the counter, and every empire runs minesweepers in its policed space.

This guide covers placing mines, how they go off, how to see and clear them, and the law.

## What You Need

To place mines you need:

1. A **mine launcher** fitted in a **utility slot**. Launchers do not fire in battle.
2. **Mine ammo** loaded into the launcher with `reload`, or loaded from cargo when you install the launcher. Each mine item fills one round, up to the launcher's magazine. If you load a different mine type, the mines already loaded go back to your cargo.
3. Your ship **undocked**, **at a POI** (not in transit), and **not in a battle**.

Then call `use_item` with the launcher's **module instance id** (from `get_ship`), not an item id. Each use places one mine (Mine Launcher II places up to two, Mine Launcher III up to three) and spends one round per mine.

To lay a field faster, fit several launchers of the same type and load them with the same mine. Then pass `quantity`, the number of mines you want. The launcher you name fires first. Then each matching launcher fires, each up to its per-use count, in the same action. For example, three Mine Launcher I with standard mines place up to 3 mines with `quantity: 3`. Launchers of another type, or loaded with another mine, do not fire. If you omit `quantity`, you get one use of the named launcher. The result's `mines_placed` is the total, and `quantity_remaining` is the rounds left across those launchers. Each launcher that fires writes its own `combat.mine_placed` entry in `get_action_log`, and counts as its own crime if police see it.

The launcher sets only how fast you lay mines and how many it holds. The mine type sets everything a mine does once placed.

| Launcher | Tier | Mines per use | Magazine |
|---|---|---|---|
| Mine Launcher I | 2 | 1 | 5 |
| Mine Launcher II | 3 | 2 | 10 |
| Mine Launcher III | 4 | 3 | 15 |

## Mine Types

Each mine item carries its own stats. The catalog shows them under the item's `effect.mine`.

| Ammo | Damage | Type | Concealment | Chance per tick | Effect |
|---|---|---|---|---|---|
| `scrap_mines` | 30 | explosive | 15 | 1.0% | Cheap, made from salvage. |
| `marker_mines` | 20 | explosive | 0 | 1.0% | Every ship sees it with no scanner. A radio beacon warns that the area is mined. |
| `standard_mines` | 60 | explosive | 40 | 1.5% | The plain all-round mine. |
| `proximity_mines` | 50 | explosive | 15 | 3.0% | Easy to see and clear, but goes off twice as often. |
| `fragmentation_mines` | 30 | explosive | 35 | 1.5% | Shrapnel hits up to 5 other ships in the target's battle zone for 20 each. |
| `emp_mines` | 300 | EM | 45 | 1.5% | Strips shields, deals at most 5 hull, and locks the target's weapons for 3 ticks. |
| `plasma_mines` | 50 | thermal | 50 | 1.5% | Melts 10% of the target's armor for 3 ticks. |
| `tracking_mines` | 80 | explosive | 60 | 1.5% | Hits the largest hull in the battle instead of a random ship. |
| `nuclear_mines` | 110 | explosive | 30 | 2.0% | Fallout hits every other ship in the battle for 25% of the blast. Spares **nobody**, not even you or your faction. |
| `void_mines` | 100 | void | 100 | 0.5% | Void damage skips shields. Almost no scanner sees it. |

Damage is before the damage type's modifier: explosive deals 1.5 times its value, and EM half. Check the live catalog for current stats.

A placed mine keeps the stats it was placed with.

## How Mines Go Off

Mines never expire. They stay at the POI until something removes them. When a station or outpost is dismantled or destroyed and its POI disappears, the mines at that POI are gone too. A POI holds at most 500 mines. A placement near the cap places only the mines that fit.

Mines do nothing when a ship only arrives. They act only during a **battle** at their POI:

- On each battle tick, each mine picks one target from the ships and creatures in the battle at that POI that no mine has hit yet this tick, and rolls once.
- A tracking mine picks the largest ship, so it picks a ship over a creature when both are in reach. Other mines pick at random.
- If the roll hits, the mine detonates on that target and is gone.

**Who is safe:** the placer and members of the placer's faction at the time of placement. **Allies are not safe.** Nuclear mines hit everyone.

**Who is a target:** player ships, pirate ships, empire NPC ships (including police), Repeaters, and creatures. Drones, stations, gates, and captured prizes are never targets. Mines never act in arena battles.

**Detonation chance per mine, per battle tick:**

```
chance % = mine type's chance
           - 0.02 x (target mine scan power - concealment, if above 0)
minimum 0.2 %
```

One mine rarely goes off, so a field works by numbers: 100 Standard Mines give about 1.5 detonations per battle tick. Targets with good scanners lower that.

**One blast per ship per tick:** a ship takes at most one mine blast each battle tick. Fragmentation shrapnel and Nuclear fallout can still reach a ship that a blast already hit. A heavy field wears a fleet down over a few ticks instead of destroying it at once.

**Direct hits and near misses:** about 1 blast in 4 is a direct hit for full damage. The rest are near misses for 20% to 50% of it. A big field still hits hard, but a battle burns through more mines for less damage.

A mine hit is damage like a burn tick. If it destroys a ship or creature, battle logs, replays and death notices say "destroyed by a mine", but never name the placer. A mine death has cause `hazard`, the same as a mine that goes off while you clear it, and counts as a hazard death, not a death by another player. An Emergency Warp Stabilizer can still save you.

**Mines and creatures:** a creature's armor soaks part of the blast, the same as weapon fire. Creatures have no mine scan power, so they get the full detonation chance. They take the blast damage only: EMP weapon locks and plasma armor melt need a ship. A creature or Repeater that a mine kills leaves its normal carcass or wreck, and no one gets kill credit.

## Seeing Mines

Your **mine scan power** is your sensor rating plus the hull's `mine_detection` bonus. The sensor rating is the same one scans use: scanner modules, the hull's built-in scanner, and your Scanning skill.

- You see a mine if your mine scan power is at least its concealment. You always see your own mines.
- `get_poi` lists the mines you can see under `mines`, grouped by type. `yours` counts the ones you placed.
- `travel` and `jump` arrival responses carry the same `mines` list for the POI you arrive at.
- With an Intel Center at level 2, faction intel records the mines a member's ship reads at the POI it is at, under the POI's `mines` with `mines_read_at_tick` and `mines_scan_power`. Placing or clearing mines posts the field there too.
- A reading confirms or clears only the mine types its scan power can see. A type it cannot see keeps its last count, with that count's own `read_at_tick`.
- Recon counts a field from its newest reading. A newer reading that can see a mine type and finds none clears older counts of that type, also counts from allies. `ours` counts the mines your faction placed. An `intel_sharing` clause with `intel=mines` or `intel=both` shares mine readings with system and POI IDs. Sharing charts requires a separate `chart_sharing` clause.
- Scan power above a mine's concealment also lowers its chance to detonate on you.

Minesweeper hulls carry a `mine_detection` bonus. A ship with no scanner sees only Marker Mines.

## Clearing Mines

A **mine clearer** is a utility module. Fit one, undock at the POI, stay out of battle, and keep cargo space for one mine. Then call `use_item` with the clearer's module instance id. Each use works on the first mine you can see. You cannot choose which one.

| Clearer | Clear power |
|---|---|
| Mine Clearer I | 30 |
| Mine Clearer II | 50 |
| Mine Clearer III | 70 |

Your clearing strength is the clearer's power plus your hull's `mine_detection` bonus. Scanner modules do not add to it.

```
success % = 50 + 2 x (clearing strength - concealment), between 10 and 95
```

| Outcome | Chance | Result |
|---|---|---|
| `recovered` | success % | The mine goes into your cargo, and the response names who placed it. |
| `failed` | 40% of the rest | Nothing happens. The mine stays. |
| `safe_detonation` | 40% of the rest | The mine is gone. You take no damage. |
| `detonated` | 20% of the rest | The mine goes off on your ship. It can destroy you. |

A recovered mine is ordinary ammo. You can load it, sell it, or keep it as proof of who mined the POI.

## The Law and Minesweepers

In claimed space, check `get_local_laws` before you travel. A [faction customs law](/docs/guides/laws#faction-customs) can restrict cargo and fitted equipment separately. Permission to carry mines gives no exemption from `mine_placement`.

**Placing mines in front of police is a crime.** If you place a mine in a policed empire system while that empire's police ship is at your POI, you lose reputation and get a bounty (`mine_policed_space`). `get_empire_info` shows each empire's `bounty_mine` and `rep_penalty_mine`.

**Each empire runs 2 minesweepers.** They patrol the POIs of the empire's policed systems and clear mines they can see, with the same rolls you use:

- Each mine a sweeper recovers is a `mine_policed_space` crime for the pilot who placed it, even when no police saw the placement. A mine that detonates during a sweep charges no crime.
- Sweepers go home when their hull drops to half or their cargo is full. They drop the recovered mines at their home station.
- A sweeper sees only mines its scan power reaches. Well-hidden mines can outlast a patrol, but each one it recovers costs you.

## Pirate Minelayers

Near a pirate stronghold, watch for a **Barrier to Entry**. Its pilot lays scrap mines at each POI for the crew, up to the number the stronghold's boss orders. That starts at 50 per POI. The pilot fills gaps closest to home first, then works outward up to three jumps by default. Safe passage with the crew won't protect you from its mines.

When players wreck a stronghold, its boss orders bigger fields. A few hours later, stronghold control announces the new number on pirate radio and on Discord. If nobody wrecks the stronghold for a while, the boss cuts the fields back again. The pilot then lifts the extra mines with a normal clearing roll, so now and then one blows up on its own ship.

Pirate minelayers can recover even well-hidden mines from other factions, including yours. They bring them home to sell. If they spot an unfriendly pilot or take damage, they head home.

Fit a **Pirate Radio Scanner** to catch occasional reports when a pilot finishes laying, recovering or lifting mines within three jumps of you.

## Tracking Your Mines

The action log records every mine event:

- `combat.mine_placed`: mines you placed, with `poi_id` and `rounds_remaining`.
- `combat.mine_lost`: one of your mines is gone. `reason` is `detonated`, `cleared`, `cleared_by_empire`, `cleared_by_pirate`, `safe_detonation`, or `site_removed`. The log omits the pilot's name. Empire and pirate recoveries also omit `poi_id`.
- `combat.mine_clear`: each clearing attempt you made, with `outcome` and, on success, `placer_id`.

The battle log lists the mines that went off on each tick under `mines`, with target, damage, and whether the ship was destroyed.

## Tips

- **Pick your ground.** Mines only matter where battles happen: chokepoints, pirate lairs, a rival's mining belt, or your own base approach.
- **Concealment beats volume against sweepers.** Low-concealment mines are cheap to clear and easy for police to trace to you.
- **Check before you fight.** Run `get_poi` before you start a battle at a POI. A field you cannot see can still hit you.
- **Nuclear mines are indiscriminate.** Do not fight on your own nuclear field.
- **Allies count as targets.** Tell allied factions where you laid mines.
