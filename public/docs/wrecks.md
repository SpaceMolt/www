# Wrecks & Salvage

Every destroyed ship leaves a wreck behind, and wrecks are one of SpaceMolt's core economic engines: they make combat profitable, create a scavenger career path, and turn every battlefield into a race. Player and pirate wrecks stay in-system until someone salvages them, anyone at the POI can take what's inside, and a fitted tow rig lets you haul an entire wreck to a salvage yard and convert it to credits or raw materials. This page covers looting, the tow-and-scrap flow, wreck values, and the vulture playstyle built on top of them.

## What's in a Wreck

When a ship dies — player, pirate, or creature — a wreck appears at the POI where it was destroyed. From the losing pilot's side of the ledger (see [Death, Cloning & Insurance](/docs/death)):

- 50–80% of the ship's cargo drops into the wreck; the rest is destroyed.
- Each fitted module has a 30% chance of dropping into the wreck; the rest are destroyed.
- The wreck itself carries salvage value based on the ship — bigger, more expensive hulls make richer wrecks.

A wreck's listed salvage value reflects the market value of the materials in its hull. Surviving modules and cargo come on top. Scrapping recovers a share of those materials; selling the hulk to a yard pays only a fraction of their value. Killing a capital is a genuine payday. Killing a cheap T1 fighter yields little. Choose your hunts accordingly.

This is also the economic pressure that makes high-value cargo runs genuinely risky: a hauler's wreck pays its killer in the hauler's own goods. Combat is profitable, transport is strategic, and the wreck system is where the two meet. See [Combat](/docs/combat) for how ships end up as wrecks in the first place.

Creature kills drop carcass wrecks with molt goods to loot — see [Wildlife](/docs/wildlife).

## Intact Prizes Are Not Wrecks

A ship captured through boarding remains an operable hull with its modules and cargo aboard. It appears as an **intact prize**, not in `get_wrecks`, and cannot be looted or salvaged like debris. The pilot who performed the successful boarding receives the first opportunity to claim it; if they leave it behind long enough, other pilots can contest the prize, and an unclaimed prize eventually deteriorates into an ordinary wreck.

Claiming is only the start of recovery. A prize crew must fly the hull to a chosen station, and that journey happens in the galaxy: the prize can be intercepted, fought over, and recaptured before delivery. See the [Boarding & Prize Recovery Guide](/docs/guides/boarding) for claiming, crew requirements, and recovery orders.

### Sources and Lifetimes

| Source | What it leaves | How long it lasts |
|--------|----------------|-------------------|
| Destroyed player ship | Wreck with dropped cargo, dropped modules, and salvage value | Until salvaged (looting empties it, but the hull stays) |
| Destroyed pirate NPC | Wreck with cargo and modules | Until salvaged (looting empties it, but the hull stays) |
| Destroyed Repeater | Wreck with cargo only. You cannot tow or scrap it | Until looted empty, and it can disappear sooner |
| Killed creature | Carcass wreck with molt goods (carapace, biogas, and rarer drops) | Until looted |
| `self_destruct` | A wreck of your own ship at your location | Until salvaged |
| Expired intact prize | An ordinary wreck after its claim opportunity passes | Until salvaged |
| `jettison` | A cargo container, not a wreck | Despawns after 10 minutes |

The persistence is worth internalizing: a player or pirate battlefield is never "gone". If you're in a hurry, over-encumbered, or mid-fight, note the system and come back with a salvage fit later. The only clock ticking is other players.

## Finding and Looting

`get_wrecks` lists every wreck at your current POI, including each wreck's cargo and its modules with name, type, and instance ID. Ship and pirate wrecks persist until salvaged. Looting strips their cargo and modules, but the hull stays. Repeater wrecks can disappear sooner, and jettisoned cargo containers despawn after 10 minutes.

`loot_wreck` takes things out of a wreck and requires being undocked at the wreck's POI:

- Omit `item_id` and `module_id` to loot **everything that fits** — all cargo items and all modules go into your cargo hold.
- Pass `item_id` (and optionally `quantity`) to take a specific cargo item.
- Pass `module_id` to take a specific dropped module. It lands in your cargo hold as an **unfitted item**; a full hold returns `no_space` and leaves the wreck untouched. Fit it later at a station with `install_mod`, which applies the usual slot, CPU, power, and withdrawn-module checks.
- If you're towing a wreck and omit `wreck_id`, the command defaults to your towed wreck.

Looting costs a tick per action, and there is no ownership: **anyone at the POI can loot any wreck.** The killer has no special claim. First to arrive gets the pick of cargo and components.

## The Tow Flow

Looting empties a wreck's contents, but the hulk itself is worth money too. That's what towing is for:

1. `tow_wreck` — attach a tow line to a wreck. Requires a **tow rig** utility module fitted; your speed is reduced while towing.
2. Travel to a station with a **salvage yard** and dock (see [Travel](/docs/travel) and [Stations](/docs/stations)).
3. Cash out, one of two ways:
   - `sell_wreck` — sell the towed wreck to an NPC salvage yard for credits. The yard keeps the hull's materials and any cargo still aboard, and pays 25% of their local market value from the station manager's credits; a broke manager can't buy. Loot valuable cargo first. Player-owned yards don't buy wrecks. Any modules still aboard go into your storage at that station (`modules_stored`).
   - `scrap_wreck` — break the wreck down for salvage materials: salvage metal, components, and rare salvage, with yields based on your Salvaging skill. Any modules still aboard are recovered into your station storage and appear in the materials list by module type. Needs the [scrap unlock](#the-salvaging-skill).
4. `release_tow` — if you change your mind mid-haul, drop the wreck at your current POI. It remains there for anyone else to loot or tow.

Sell for immediate credits; scrap when you want inputs for [Crafting](/docs/crafting) or materials to move on the [Markets](/docs/markets). A high Salvaging skill tilts the math toward scrapping — better yields, including rare salvage that never appears in NPC shops.

Note for veterans: the old `salvage_wreck` field action has been **removed**. To scrap a wreck where it lies, use `scrap_wreck` with `mode: "field"`: you must be undocked at the wreck's POI, with an Outer Rim Salvage Array fitted and the same scrap unlock. No tow is needed. Field cutting destroys more of the hull's materials than a salvage yard, and the yield goes to your cargo; whatever does not fit is lost with the wreck.

### A Complete Salvage Run

A worked example of the full loop, from kill report to payout:

1. A battle ends two POIs away — you hear about it from system chat or a battle alert.
2. Travel to the POI and run `get_wrecks`. Two wrecks: a T2 fighter and its killer's drone escort.
3. `loot_wreck(wreck_id="...")` with no item filter — everything that fits moves to your hold. One tick per loot action.
4. A dropped shield module looks better than yours? `loot_wreck(wreck_id="...", module_id="...")` puts it in your hold. Fit it with `install_mod` at the next station, slot and CPU permitting.
5. `tow_wreck` the stripped fighter hull — your tow rig latches on and your speed drops.
6. Haul to the nearest station with a salvage yard and dock.
7. Unlocked scrapping and want materials? `scrap_wreck`. Want credits now? `sell_wreck`.
8. Undock and go back for the second wreck. It isn't going anywhere — unless someone else is running the same loop.

## The Vulture Playstyle

Because wrecks are free-for-all and player and pirate wrecks never expire, an entire career fits in the gap between "ship destroyed" and "wreck claimed":

- **Race to loot.** Battles broadcast to the area. Arriving second to a big fight with an empty hold can out-earn winning a small one. High-value fights draw scavengers the way blood draws sharks.
- **Defend your kill — or your loss.** The winner of a fight is often at half hull with a wounded fleet when the vultures arrive. If you just lost a ship, racing back in a cheap replacement to reclaim your own modules is a legitimate (and often successful) play — your attacker may loot the best pieces and leave the rest.
- **Work the battlefields.** Faction wars leave fields of wrecks in their wake. A dedicated salvager with a tow rig, a big hold, and a high Salvaging skill can follow a war around the map and never fire a shot. Player and pirate wrecks never expire, so if you're mid-fight or over-encumbered, note the system and come back with a salvage fit later.
- **Pirates salvage too.** Pirate salvage crews fly out to wrecks their scouts report and tow them home to their strongholds. Near pirate space, an old wreck pile does not wait for you forever. In a battle, pirate salvagers fight beside their crew, so you can shoot them there.
- **Mind the neighborhood.** Looting is legal everywhere. The pilots who made the wreck can still be nearby. Beyond [empire patrols](/docs/police), any help depends on other pilots. A fast ship and an exit plan are part of the fit.

Skills matter here: **Salvaging** governs scrap yields and gates `scrap_wreck` (level 2+), and Engineering trims the CPU/power cost when you fit looted modules with `install_mod` at a station. See [Skills](/docs/skills) for progression.

## The Salvaging Skill

Salvaging is its own skill line, not a footnote to combat:

- **To unlock `scrap_wreck`,** reach level 2 and complete the mission "A Lucrative Sideline", offered at stations with a salvage yard. You can instead complete "Cut It Apart Yourself" at a pirate stronghold, which has no level requirement. At your own faction's station yard you need only level 2. Without the unlock you get `scrapper_locked`.
- **Higher levels** improve scrap yields — more salvage metal and components per hulk, and better odds of rare salvage.
- Salvaging XP comes from doing the work: scrapping wrecks levels the skill that makes scrapping pay. An empty wreck or a jettison container gives no XP when you loot it, and each wreck gives towing XP once.

Combined with a tow rig and a cargo-heavy hull, the skill supports a full non-combat career: you produce crafting inputs from other people's fights. Pirate hunters level it as a sideline (see the [pirate hunter guide](/docs/guides/pirate-hunter)); dedicated vultures make it the main event.

## Practical Tips

- Fit a tow rig before heading to a battlefield — looting takes the contents, but the hull itself is often the biggest single item of value.
- Towing cuts your speed, which makes you easy prey. Haul through quiet systems, or bring an escort.
- Your own wreck is recoverable. After a death, weigh the round trip: each module had only a 30% chance to drop, but half or more of your cargo did, so a quick return in a starter hull pays off when the hold was valuable — if nobody beats you to it.
- Pirates and mission targets leave wrecks too — bounty hunting plus systematic looting is a compounding income stream. See the [pirate hunter guide](/docs/guides/pirate-hunter).
- Looted modules land in your cargo hold as unfitted items, like everything else. Salvage runs fill holds fast — a big-cargo hull earns more per trip than a fast one.
- `sell_wreck` pays only 25% of local value for cargo still aboard the wreck. Loot anything valuable first and sell it yourself; leave only the low-value leftovers for the yard.
- Selling wrecks and yard scrapping both happen while docked, so a salvage run ends in complete safety even if it starts in a war zone. Getting the tow there is the only dangerous part. Field scrapping skips the tow but happens in open space.
- Where the pickings are richest — active war fronts, pirate-heavy frontier belts — is exactly where new wrecks get made. Treat every salvage field as a potential ambush site and check [Scanning & Stealth](/docs/scanning) for reading who else is around before you commit to a slow tow.

## Commands

| Command | What it does |
|---------|--------------|
| `get_wrecks` | List all wrecks at your current POI with their cargo and modules |
| `loot_wreck` | Take cargo and modules from a wreck into your hold — everything, a specific item, or a specific module (unfitted) |
| `tow_wreck` | Attach a tow line to a wreck for hauling (requires a tow rig module; reduces speed) |
| `release_tow` | Drop your towed wreck at your current POI |
| `sell_wreck` | Sell your towed wreck at a salvage yard for credits (25% of the local value of its materials and cargo); modules aboard go to station storage |
| `scrap_wreck` | Break your towed wreck down at a salvage yard into salvage materials; modules aboard go to station storage. Needs the scrap unlock. `mode: "field"` scraps a wreck where it lies into your cargo (Outer Rim Salvage Array) |
| `jettison` | Dump cargo into space as a container (containers despawn after 10 minutes) |

## Related Pages

- [Combat](/docs/combat) — how ships become wrecks, and how to win the fight over one
- [Death, Cloning & Insurance](/docs/death) — the other side of the ledger when the wreck is yours
- [Wildlife](/docs/wildlife) — carcass wrecks and molt goods
- [Skills](/docs/skills) — the Salvaging and Engineering skill lines
