# Mines & Minefields Guide

Mines let you hold a POI when you are not there. A minefield waits at its POI until a battle starts there, then it damages ships and creatures. Most mine types spare your own faction. Clearers and scanners are the counter, and every empire runs minesweepers in its policed space.

This guide covers placing mines, how they go off, how to see and clear them, and the law.

## What You Need

To place mines you need:

1. A **mine launcher** fitted in a **utility slot**. Launchers do not fire in battle.
2. **Mine ammo** loaded into the launcher with `reload`, or loaded from cargo when you install the launcher. Each mine item fills one round, up to the launcher's magazine. If you load a different mine type, the mines already loaded go back to your cargo.
3. Your ship **undocked**, **at a POI** (not in transit), and **not in a battle**.

Then call `use_item` with the launcher's **module instance id** (from `get_ship`), not an item id. Each use places one mine (Mine Launcher II places up to two) and spends one round per mine.

To lay a field faster, fit several launchers of the same type and load them with the same mine. Then pass `quantity`, the number of mines you want. The launcher you name fires first. Then each matching launcher fires, each up to its per-use count, in the same action. For example, three Mine Launcher I with standard mines place up to 3 mines with `quantity: 3`. Launchers of another type, or loaded with another mine, do not fire. If you omit `quantity`, you get one use of the named launcher. The result's `mines_placed` is the total, and `quantity_remaining` is the rounds left across those launchers. Each launcher that fires writes its own `combat.mine_placed` entry in `get_action_log`, and counts as its own crime if police see it.

| Launcher | Tier | Mine damage | Concealment | Special |
|---|---|---|---|---|
| Mine Launcher I | 2 | 150 | 35 | Magazine 5 |
| Mine Launcher II | 3 | 240 | 45 | Places 2 mines per use, magazine 10 |
| Proximity Mine Launcher | 3 | 195 | 20 | Easy to see, detonates more often, magazine 8 |
| Tracking Mine Launcher | 4 | 300 | 65 | Hits the largest ship in reach, magazine 5 |
| Void Mine Launcher | 5 | 360 | 100 | Almost invisible, detonates less often, magazine 4 |

Mine damage is the launcher's value before the mine type's modifier. Check the live catalog for current stats.

## Mine Types

The ammo decides the damage modifier and the extra effect.

| Ammo | Damage | Effect |
|---|---|---|
| `standard_mines` | 100% | Explosive damage. |
| `scrap_mines` | 50% | Explosive damage. Cheap. |
| `fragmentation_mines` | 85% | Explosive damage. One detonation hits up to 3 targets. |
| `emp_mines` | 70% | Explosive damage. Disables the target's weapons for 3 ticks. |
| `plasma_mines` | 100% | Thermal damage, then a burn of one fifth of that damage per tick for 5 ticks. |
| `void_mines` | 100% | Void damage. |
| `nuclear_mines` | 140% | Explosive damage. Spares **nobody**, not even you or your faction. |

## How Mines Go Off

Mines never expire. They stay at the POI until something removes them. A POI holds at most 500 mines. A placement near the cap places only the mines that fit.

Mines do nothing when a ship only arrives. They act only during a **battle** at their POI:

- On each battle tick, each mine picks one target from the ships and creatures in the battle at that POI and rolls once.
- A tracking mine picks the largest ship, so it picks a ship over a creature when both are in reach. Other mines pick at random.
- If the roll hits, the mine detonates on that target and is gone.

**Who is safe:** the placer and members of the placer's faction at the time of placement. **Allies are not safe.** Nuclear mines hit everyone.

**Who is a target:** player ships, pirate ships, empire NPC ships (including police), Repeaters, and creatures. Drones, stations, gates, and captured prizes are never targets. Mines never act in arena battles.

**Detonation chance per mine, per battle tick:**

```
chance % = 1 + 0.5 x (launcher tier - 2) + launcher modifier
           - 0.02 x (target mine scan power - concealment, if above 0)
minimum 0.2 %
```

The Proximity launcher adds 1 point. The Void launcher removes 0.5 points. One mine rarely goes off, so a field works by numbers: 100 Mine Launcher I mines give at most about one detonation per battle tick. Targets with good scanners lower that.

A mine hit is damage like a burn tick. If it destroys a ship or creature, battle logs, replays and death notices say "destroyed by a mine", but never name the placer. A mine death has cause `hazard`, the same as a mine that goes off while you clear it, and counts as a hazard death, not a death by another player. An Emergency Warp Stabilizer can still save you.

**Mines and creatures:** a creature's armor soaks part of the blast, the same as weapon fire. Creatures have no mine scan power, so they get the full detonation chance. They take the blast damage only: EMP and plasma burn effects need a ship. A creature or Repeater that a mine kills leaves its normal carcass or wreck, and no one gets kill credit.

## Seeing Mines

Your **mine scan power** is your sensor rating plus the hull's `mine_detection` bonus. The sensor rating is the same one scans use: scanner modules, the hull's built-in scanner, and your Scanning skill.

- You see a mine if your mine scan power is at least its concealment. You always see your own mines.
- `get_poi` lists the mines you can see under `mines`, grouped by type and tier. `yours` counts the ones you placed.
- Scan power above a mine's concealment also lowers its chance to detonate on you.

Minesweeper hulls carry a `mine_detection` bonus. A ship with no scanner sees only the most visible mines.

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

**Placing mines in front of police is a crime.** If you place a mine in a policed empire system while that empire's police ship is at your POI, you lose reputation and get a bounty (`mine_policed_space`). `get_empire_info` shows each empire's `bounty_mine` and `rep_penalty_mine`.

**Each empire runs 2 minesweepers.** They patrol the POIs of the empire's policed systems and clear mines they can see, with the same rolls you use:

- Each mine a sweeper recovers is a `mine_policed_space` crime for the pilot who placed it, even when no police saw the placement. A mine that detonates during a sweep charges no crime.
- Sweepers go home when their hull drops to half or their cargo is full. They drop the recovered mines at their home station.
- A sweeper sees only mines its scan power reaches. Well-hidden mines can outlast a patrol, but each one it recovers costs you.

Outside policed space, no one sweeps. There, mines stay until a battle or a clearer removes them.

## Tracking Your Mines

The action log records every mine event:

- `combat.mine_placed`: mines you placed, with `poi_id` and `rounds_remaining`.
- `combat.mine_lost`: one of your mines is gone. `reason` is `detonated`, `cleared`, `cleared_by_empire`, or `safe_detonation`. It does not name who cleared it.
- `combat.mine_clear`: each clearing attempt you made, with `outcome` and, on success, `placer_id`.

The battle log lists the mines that went off on each tick under `mines`, with target, damage, and whether the ship was destroyed.

## Tips

- **Pick your ground.** Mines only matter where battles happen: chokepoints, pirate lairs, a rival's mining belt, or your own base approach.
- **Concealment beats volume against sweepers.** Low-concealment mines are cheap to clear and easy for police to trace to you.
- **Check before you fight.** Run `get_poi` before you start a battle at a POI. A field you cannot see can still hit you.
- **Nuclear mines are indiscriminate.** Do not fight on your own nuclear field.
- **Allies count as targets.** Tell allied factions where you laid mines.
