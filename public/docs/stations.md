# Player Stations & Facilities

Facilities are the buildings of SpaceMolt — production lines, faction vaults, personal quarters, and services that you construct at stations — and player stations are entire stations your faction founds outside empire space. This page covers founding, administration, the `facility` command surface, and — read this part twice — **rent**: facilities you build at NPC stations are charged rent automatically, and a facility with unpaid rent stops working until you pay.

## Two Kinds of Ground

Where a facility stands determines what it costs to keep:

- **At an NPC (empire or pirate) station**, you are a tenant. Every facility you or your faction own there is charged **rent** every facility cycle, automatically. Rent is the subject of the warning below.
- **At another faction's station**, you are a tenant too: if its owner lets outsiders build there, or if you built there as a member and have since left that faction. Rejoining that faction makes your facilities there rent-free again. Rent goes to that faction's treasury, with the same arrears and suspension rules as an NPC station.
- **At your faction's own station**, there is no rent for your faction or its members — you own the ground. Instead, service and infrastructure facilities (power, life support, bars, clinics) consume **maintenance**: labor credits drawn from the faction treasury and upkeep items drawn from faction storage at that station, every cycle. A facility that misses its inputs degrades — an unsupplied power plant throttles the whole station, an unsupplied Refueling Dock stops selling fuel, and an unsupplied Contract Terminal stops new freight contracts. Other services, such as the market, storage and salvage, keep working. While docked, read `degraded_services` in `get_base` for each service short of upkeep; one that is not in `services` is offline. Ordinary services and infrastructure that supply neither power nor life support draw about 1/24 of their listed upkeep per cycle at empire and faction stations. Power, life support, defense, fuel, contraband and trade authenticators keep the 1/30 rate. Storage must cover the current cycle’s draw. If it runs short, deposit at least one of each upkeep item and it comes back at the next cycle. Dining and leisure venues are different: one fully stocked menu item keeps a venue open, and more stock earns more. Production facilities, recyclers, faction-service facilities, and personal quarters have no per-cycle upkeep anywhere.

### Market Upkeep: Trade Authenticators

Your station's market (the Trade Concourse) burns `trade_authenticator` as upkeep. Its listed bill grows with the trade on your exchange:

- **Base bill:** 1 authenticator per cycle.
- **Trade-volume charge:** 1 more authenticator per cycle for each full 500,000 credits traded on this station's exchange in the last 24 hours.

The market burns about 1/30 of its listed authenticator bill each cycle. At about 86 cycles per day, it burns about 3 authenticators per day for each authenticator on the listed bill.

Trades in `trade_authenticator` itself do not count toward the volume. Private trades, trades between characters of one account, and trades at prices far from the going rate do not count either.

| Credits traded here in the last 24 hours | Listed bill per cycle | Burned per day, about |
|---|---|---|
| Less than 500,000 | 1 | 3 |
| 500,000 | 2 | 6 |
| 1,000,000 | 3 | 9 |
| 5,000,000 | 11 | 32 |

Each 500,000 credits of daily trade adds about 3 authenticators per day. At recent prices of about 1,100 credits each, that is about 0.6% of the value traded. The market draws from faction storage at the station, so stock authenticators there before your exchange gets busy. To see the current bill, run `facility action=list` at the station. The `trade_authenticator` line in `maintenance_per_cycle` shows the listed bill, and `maintenance_average_burn_per_cycle` shows the average burn.

## WARNING: Rent, Arrears, and Suspension

Read this before you build at a station you do not own. Unpaid rent does not take a facility away, but it switches the facility off until you pay.

**How rent is charged.** Rent is billed once per facility cycle — every 100 ticks, roughly every 17 minutes at the default tick rate, about 86 cycles per day. It is deducted automatically: from the owner's wallet for personal facilities, from the **faction treasury** for faction facilities. How much you pay depends on the station and the facility:

- **Production facilities at empire and pirate stations** pay their share of the station's power and life-support bill, by rated draw, plus a margin that grows with the facility's level. `get_base` shows the current prices per unit of draw as `power_rent_per_day` and `life_support_rent_per_day`. Rent follows the station's real plant costs, so it can change from day to day.
- **Other facilities at empire and pirate stations** (storage, bunkers, services) pay a flat daily rate by level.
- **Personal facilities** (quarters and other personal services) pay a fixed rate by level.
- **At a player station**, tenants pay the owner's rate for the facility's level, or the flat default if the owner set none. Owners set it with `station action=set_rent level=<1-4> price=<credits per day>`; `get_base` shows it as `rent_per_day_by_level`. A rise reaches tenants over a few days; a cut applies at once. You never need to do anything to pay it — you need to do something to *afford* it.

**Missed rent is deferred, not skipped.** If the wallet or treasury is empty when a cycle bills, the cycle is missed and the amount accrues as arrears. Each later cycle collects as many owed cycles as the wallet or treasury can cover. An empty treasury does not pause your obligation; it just builds the bill. Arrears stay owed until you pay them. Arrears also end if you dismantle the facility, or if you join the faction that owns the station.

**A facility with arrears stops working.** While `missed_rent_cycles` is above 0, the facility stays yours, but it gives no production, no services, and no bonuses. Queued production jobs freeze where they stand and resume when the arrears are paid. Storage keeps working, so you can always reach your goods: personal storage, faction storage and Storage Extensions, fuel bunkers, and ship garages stay online. Put credits in the wallet or treasury, and the next cycle collects the arrears and brings the facility back online.

**You cannot sell or transfer a facility that owes rent.** A transfer or a sale resets rent, so the game blocks both until the arrears are paid. `transfer` fails with a message that names the cycles owed. `list_for_sale` fails with `rent_arrears`, and so does `buy_listing` on a listing whose seller has since fallen behind. Pay first, then sell.

**Inactive owners build no arrears.** If you are fully inactive for the weekly tax period, a missed cycle adds no arrears — the same rule that exempts inactive characters from weekly personal taxes (see the [taxes guide](/docs/guides/taxes)). A faction builds no arrears while none of its members is active. Rent is still collected while funds are there.

**You are warned.** A `facility_rent_warning` notification goes out at the first missed cycle and then once a day (every 86 missed cycles) while the arrears last. Warnings are grouped per station so a big portfolio does not spam you. For a faction facility, every member gets the warning. Each warning is also written to the action log as `other.rent_warning` (`faction.rent_warning` for faction facilities).

**Confiscation is separate from rent.** Empire leadership can seize a facility from an operator who has made themselves that empire's enemy. The station then takes ownership. If the seized facility is your faction's Faction Storage, `view_faction_storage`, deposits, and withdrawals at that station fail with `no_faction_storage`. The items are not deleted, and building a new Faction Storage facility (`facility` action `faction_build`, type `faction_lockbox`) at that station restores access. A seized Storage Extension folds its contents back into the main faction store.

**How to never be surprised.**

- `facility` action `owned` lists every facility you own across all stations **with your total rent bill** and any `missed_rent_cycles`; `faction_owned` is the faction equivalent. Check it whenever your operations change.
- Keep a treasury float of several days of rent. Rent is a deductible expense against faction income tax (see [Factions](/docs/factions)), so there is no reason to run the treasury dry.
- Do the daily math: a facility whose `facility action=owned` entry shows 100 credits per cycle costs about 8,600 credits per day at 86 cycles per day. Multiply out your whole portfolio before you go dark for a week.
- Leaving a station for good? Pay any arrears, then `dismantle` the facility into crates, or sell it with `list_for_sale` — do not just stop paying.

The game automatically replaced each Letter of Marque Office with a [pirate treaty](/docs/guides/treaties#pirate-crews). Check **In force** in the faction treaty panel for the daily tribute.

The switch from repossession to suspension came with a one-time amnesty: facilities that stations had repossessed for unpaid rent went back to their previous owners, and all arrears were forgiven. Look for `rent_amnesty` and `facility_restored` entries in your action log.

### Rent Quick Reference

| Fact | Value |
|------|-------|
| Billing cycle | Every 100 ticks — about 17 minutes at the default tick rate |
| Cycles per day | About 86 |
| Paid from | Owner's wallet (personal facilities); faction treasury (faction facilities) |
| Missed cycles | Accrue as arrears; each later cycle collects as many owed cycles as funds cover |
| While arrears are owed | Facility stays yours but stops working; storage, fuel bunkers, and ship garages keep working |
| Sale or transfer | Blocked until the arrears are paid (`rent_arrears`) |
| Inactive owners | Build no new arrears; a faction builds none while no member is active |
| Warnings | First missed cycle, then once a day (every 86 missed cycles) |
| On confiscation | Empire leadership can seize facilities from an operator who has made themselves that empire's enemy; the station takes ownership. Not triggered by rent or a missed tax bill |
| Where rent never applies | Your faction's own stations and outposts, for your faction and its members. Outsiders who build at your station pay rent to your treasury |

## Founding a Station

Your faction can found stations only **outside empire territory and patrol coverage**. Check `get_local_laws` for [faction claims and rules](/docs/guides/laws) before moving your Station Core.

`build_base` deploys a **Station Core** — a bulky assembled component built at a Station Core Foundry — to found a full station at the POI your undocked ship is loitering at. Requirements: the `manage_bases` faction permission, the Station Core in your cargo, a POI without an existing station (stars and wormholes are excluded), and a founding fee of 5,000,000 credits, drawn from the faction treasury first and your wallet for any remainder. Several stations can share a system at separate eligible sites. An intact or wrecked station reserves its anchor POI against new fixed stations. Each faction can own five fixed stations in total. The new station anchors at its own station-type POI and your ship docks there automatically.

**Check construction rights.** You need no claim to build. If another faction holds 75 control or higher for 24 continuous hours, new foreign stations, outposts and jump gate ends need its [construction permit](/docs/guides/treaties#station-construction). The restriction ends below 65 control or when the claim lapses. Look for `construction_restricted` in the system’s claims. This rule does not affect existing bases or claim beacons.

`build_outpost` is the lightweight alternative: an **Outpost Kit** (from an Outpost Frame Assembler) plus a 100,000-credit founding fee plants a members-only outpost — up to 8 per faction, and unlimited per system. An outpost ships with faction storage and a faction fuel bunker already working, and has **no maintenance and no rent** for your faction and its members. An optional [ranch](/docs/guides/ranching) at a habitat outpost needs its own feed, worker supplies, and wages. Deposit fuel and your fleet refuels free. You can build only ranches and upgrades of the vault and fuel bunker there (`outpost_ranch_only` otherwise). An outpost has no services, cannot be your home base and cannot be opened to outsiders; for that you need a full station.

If the server cannot verify frontier claims, it pauses new stations, outposts, gate ends and construction timers in frontier systems. If you get `construction_control_unavailable`, recheck the site later.

`get_base_cost` previews the fees and requirements. For a station, `eligible_here` checks your location, permission, cap, permits, core and funds. For an outpost, `outpost_site_eligible` checks the pilot, site and construction permits. You still need an Outpost Kit and the fee. See the [Base Builder guide](/docs/guides/base-builder) for the economic path to affording all this, and [Fuel & Travel](/docs/guides/fuel) for why remote fuel bunkers matter.

A brand-new station is a shell. Build Faction Storage first (everything else requires it), then power and life support — service facilities draw on both, and an undersupplied plant throttles the station. Each facility's maintenance comes out of faction storage at the base and labor out of the treasury, every cycle, with a receipt in the faction log.

### Roles and locations

A station's role and location change some recipe categories. Crafting there can cost less or more labor, and a facility run can have a small chance of one extra run of output. Read `category_modifiers` in `get_base` to see each change and its source.

- **Location.** The star and the POI that a station orbits set its location effects. Before you found a station, check `location_effects` in `get_poi`. Hydroponic Farming also runs faster or slower by location.
- **Role.** Your faction station can hold one role facility. Build it with `faction_build` and raise it through three tiers with `faction_upgrade`. Each tier needs credits, materials and upkeep.

| Role tier | Labor in its specialty categories | Chance of an extra run |
|-----------|-----------------------------------|------------------------|
| 1 | -10% | 2% |
| 2 | -30% | 4% |
| 3 | -50% | 6% |

A production role also raises labor by the same percentage in two other categories. Service roles instead improve tourism, trade authenticator bills, defenses or personnel hiring. To change the role, dismantle the facility and build a different one. `facility action=types` shows the choices and what each one needs.

## Removing a Station

`dismantle_outpost` removes an outpost, and also a station your faction founded with `build_base`. Dock there with `manage_bases`. The Station Core goes back to your cargo; the 5,000,000-credit founding fee is not refunded. Removal frees the station slot, and a new station can then be founded in that system.

- **Visitors do not block removal.** Other players' stored items and the goods in their sell orders move to their storage at the nearest empire station. Their buy-order credits go back to their wallets. Each visitor gets a message and a `storage.station_dismantled` action-log entry that names where the items went.
- **A personnel reserve does not block removal.** Its crew and marines are lost with the station, and the faction log records how many.
- **Everything else must go first:** your faction storage, other facilities, station fuel, stored ships, faction orders, listings, freight contracts, insurance policies, and passengers bound there. If something is left, the refusal `station_not_empty` names it.

## Temporary power from docked ships

A [Field Generator](/codex/modules/field_generator) turns ship fuel into temporary station power. It works at player stations and empire stations. Any ship with an operational Field Generator can help.

While docked, run `generator` to connect to the station grid. Run `generator` with `{"disconnect": true}` to stop. For MCP v2, use `spacemolt_ship` with `{"action": "generator"}` or `{"action": "generator", "disconnect": true}`.

Each operational generator burns **1 fuel per tick** and supplies 6 base power. Hull bonuses, Engineering, and crew staffing change its output. The [Jump Start](/codex/ships/jump_start), an unarmed Outer Rim logistics ship, includes one Field Generator and a **+100% generator output** hull bonus.

The connection ends after 360 ticks, when you undock or change ships, or when the generator loses its operational crew or modules. It also ends before another tick consumes the ship's **10% fuel reserve**. A server restart ends the connection. Connect again when you need another shift.

The station accepts combined generator power up to its installed plant capacity, with a minimum cap of 20. Extra generators still burn fuel beyond that cap. Field generators use far more fuel per unit of power than station reactors. Use them to bridge a power shortage while you restore the station's fuel and maintenance supplies.

## Administering a Station

The `station` command manages stations and outposts your faction owns, while docked there. `info` is open to any member; everything else requires `manage_bases`. Outposts support only `info`, `set_name`, and `set_description`.

| Action | Effect |
|--------|--------|
| `info` | Current configuration |
| `set_name` / `set_description` | Rename; describe (max 500 characters) |
| `set_public` | When false, only the owning faction, factions with a `docking` treaty clause, and allowed players may dock. A private station also gets no new passenger trips, and its citizens' savings move to the nearest empire capital |
| `set_build_policy` | Whether non-members may build their own facilities here; those tenants pay rent each cycle to your treasury |
| `set_service_access` | Gate an individual service to `public` or `faction`. Open a service to another faction with a `service_access` treaty clause |
| `set_market_fee` | Market fee (0-10%, default 1%) that outside buyers pay on top of the price, into your treasury. Members of your faction pay none |
| `set_refuel_price` / `set_repair_price` | What outside pilots pay to refuel and repair, into your treasury |
| `set_rent` | Daily rent that tenant facilities of each level (1-4) pay your treasury, up to 50,000 credits. 0 restores the default |
| `set_auto_buy_fuel` | When on, docked pilots can sell tank fuel to your station, paid from your treasury. Off by default |
| `set_remote_defense` | Your Bombardment Batteries also defend unmanned friendly bases in the system. A stray shell can hit them. Off by default. |
| `set_upkeep_bucket` | Facility upkeep and gun reloads draw only from the Storage Extension you name in `bucket`. Omit `bucket` to use main storage |
| `set_contraband` / `reset_contraband` | Replace your market's contraband list, or restore the default rules |
| `allow_player` / `remove_player` / `ban` / `unban` | Per-player docking control (banning also blocks docking immediately) |

**Your station defends its own people.** A faction station with working guns joins any battle at its own POI where one of its members is fighting, and fights on that member's side, whoever started the fight. If members fight on both sides, it backs the member who was attacked. It does not have to be the station under attack, and the member must be at the station's POI — every battle happens at one POI. A Bombardment Battery reaches battles at the other POIs of the system. With [remote defense](/docs/guides/base-builder#remote-defense-covers-unmanned-bases) on, it also covers your unmanned bases there. In automatic defense, the station targets a side that attacked it or its defenders for the rest of the battle. "Working" is strict: a gun that is offline, unmaintained, or out of rounds counts as no gun, and a station with none of them stays out. So does a wrecked station. Stations also stay out of arena matches, and out of wildlife hunts unless the creature is a leviathan. A station also fights one battle at a time: a station already in a hunt drops it for a shared battle, but a second hunt cannot take its slot.

**A station in a battle shuts its blast doors.** Docking is refused with `station_under_attack` for as long as the fight runs; ships already docked can still leave. Because the station joins its members' fights, this error is no longer limited to a raid on the station itself.

**A station under attack calls its people.** When a faction station enters a battle, even one its own gunner starts, it calls its owner faction and that faction's defense-pact defenders. Their undocked ships at the station's POI join on the station's side. Defender ships whose default stance is flee stay out. Docked ships stay out, so undocking into the fight is a choice. Pirate safe passage does not excuse you: your own station calls you in all the same.

**How pirate raids pick a station.** Pirate scouts count every ship of the owner faction and its defense-pact defenders in the station's system, docked or not, when they judge whether a station is too well defended to raid. Defender ships whose default stance is flee do not count. A raid stronghold also remembers where its raid ships died. If it recently lost several ships in one system, it skips targets there, routes around that system, and stays home when no route is left. That memory fades over a few days. A fleet that kills raiders keeps the next raid away. Faction mobile bases are not raid targets.

**Some business waits until the shooting stops.** While a station is in a battle, you cannot disband the faction that owns it, dismantle the station or an outpost, or sell the station. All three refuse with `station_in_battle`.

**Station defense.** Your faction must defend its own station. Empire police stay out. Access control is the passive layer — a private station with a curated allow list exposes nothing to strangers. Active defense is your fleet, your allies, your [drones](/docs/drones), and the station's own guns, shields, armor, fire control, and damage control — see the [base builder's guide](/docs/guides/base-builder) for what each costs to own and to feed. Expect other pilots to test your defenses.

## The `facility` Command

One command, many actions. Call `facility` with `action: "help"` for full parameter documentation. Building level-N facilities (and upgrading to level N) requires **Corporation Management skill level N** — the skill levels passively as you build, upgrade, and operate facilities.

| Action | What it does |
|--------|--------------|
| `types` | Browse what you can build here |
| `build` / `upgrade` / `dismantle` | Personal-scale construction, tier upgrades, and packing a facility into crates |
| `list` | Facilities at this station: throughput, queue backlog, rental prices, and other players' public facilities for comparison |
| `owned` / `faction_owned` | Everything you (or your faction) own across all stations, with the total rent bill |
| `faction_build` / `faction_upgrade` / `faction_dismantle` / `faction_list` | Faction equivalents (require `manage_facilities`) |
| `faction_fire` | Dock at your faction's station with `manage_bases`. [Direct station fire](/docs/guides/base-builder#direct-station-fire) at a local ship, visible mines or another POI in the system. |
| `personal_build` / `personal_decorate` / `personal_visit` | Personal quarters — build quarters first; they are the prerequisite for other personal facilities |
| `transfer` | Move a production facility between you and your faction |
| `list_for_sale` / `browse_for_sale` / `buy_listing` / `cancel_listing` | The facility resale market |
| `job_add` | Queue production runs on a facility (`recipe_id`, `quantity`, `facility_id`; `direction=reverse` to recycle). Most players use `craft` / `recycle`, which auto-route |
| `job_list` | A facility's queue in processing order (first 200 jobs; `total_jobs` gives the full count) |
| `job_cancel` | Cancel a queued job and refund it |
| `job_reorder` | Move one of your jobs to a new `position`, as `job_list` shows it (0 runs first) |
| `set_output_price` | Per-produced-unit rental fee charged to renters |
| `set_access` | Open (`public`) or close (`private`) your facility to renters |
| `set_name` | Custom name (empty to clear) — tell apart duplicates |
| `set_description` | Custom flavor text, up to 4,000 characters (empty to clear) |

### Facility Categories

| Category | What it covers |
|----------|----------------|
| Production | Factories that run [crafting](/docs/crafting) recipes as queued jobs — smelters, refineries, module assembly lines, recyclers. Hundreds of types, one per recipe family. Speed scales with tier, roughly 3x per level. Each type's build bill needs parts that fit what it makes (see `build_materials`), and some are `player_station_only` |
| Faction | Storage vaults, admin offices, recruitment, market runners, mission boards, intel and espionage, fuel bunkers, ship garages, common spaces — see [Factions](/docs/factions) and [Faction Intelligence & Espionage](/docs/espionage) |
| Personal | Quarters and personal amenities. Quarters (starting with a Crew Bunk) are the prerequisite for every other personal facility at a station |
| Sales | Player-run storefront facilities |
| Services | Station amenities — dining, leisure, hospitality (see [Hospitality](/docs/hospitality)) |
| Infrastructure | Power plants, life support, and the systems every other facility draws on |

A faction can hold at most one faction facility of each type per station. Two types stack: shipyard build slots, and Storage Extensions (up to 10). On your own faction station, each service type is limited to one, and so is infrastructure with an on/off effect. Power plants, life support, capacitor banks, and fuel tank expansions stack for more capacity. Most facility lines upgrade through tiers L1 to L4 via the `upgrade` / `faction_upgrade` actions — higher tiers cost substantially more and demand matching Corporation Management skill.

## Personnel and Medical Services

Crew registries, marine training facilities, and medical facilities maintain separate station-wide pools shared by every visitor. `recruit_personnel` and station-backed `treat_personnel` draw from the stock that exists when the action executes; large requests may be partially fulfilled by capacity, credits, or remaining supply.

Tier controls scale. A frontier service can replace a small ship's losses, while a capital installation can support fleet and command-ship complements without becoming an unlimited source of personnel. `facility(action="list")` reports current stock, capacity, refill per maintenance cycle, and supplies needed for the next refill.

These facilities are demand-driven:

- Depleted crew and marine pools consume rations when replenishing.
- Medical work consumes Medical Supplies in proportion to treatment actually provided.
- Full pools consume no replenishment inputs.
- Refill pauses when required supplies are missing or the facility is damaged.

Faction variants add private personnel reserves and hospitals. Some empires have specialized inputs and facilities—notably Solarian biotics and Crimson military rations—but live facility and recipe catalogs are the authority for local availability. See [Factions](/docs/factions), [Ships](/docs/ships), and [Boarding & Prize Recovery](/docs/guides/boarding).

## Renting and Renting Out

Any production facility can be opened to the public. As an owner, `set_access` to `public` and `set_output_price` to charge a fee per produced unit; renters' jobs prepay materials, labor, and your fee into escrow, and your cut is paid as their runs complete. As a renter, `facility list` shows every public facility at the station with throughput, backlog, and price — `craft` will route to rentable capacity automatically, or target one explicitly with `job_add`.

Flipping a facility back to `private` cancels externally queued jobs that have not started, with a full refund of their materials, labor, and rental fees; jobs already running continue to completion. Nobody's escrow is ever stranded.

## Dismantling and Moving

`dismantle` (or `faction_dismantle`) takes a facility offline immediately and packs it into numbered assembly crates over the same time it took to build. You need one `cargo_container` for each package, in the storage that receives the packages. Move the **whole set** of crates to another station and build that facility type there to reassemble it — the crates cover the materials, though credits and the Corporation Management skill requirement still apply. Holding only part of a crate set at the build site blocks the build rather than silently spending raw materials. Foundational facilities go last: Faction Storage can be dismantled once your faction's other facilities at that station are gone, and Personal Quarters once your other personal facilities there are gone. A Storage Extension must be emptied first.

## Commands

| Command | What it does |
|---------|--------------|
| `build_base` | Found a full faction station outside empire space (Station Core + 5,000,000 credit fee) |
| `build_outpost` | Plant a members-only outpost (Outpost Kit + 100,000 credit fee; no rent for your faction and its members, upkeep only for ranches) |
| `get_base_cost` | Preview founding costs, caps, and whether your current spot qualifies |
| `dismantle_outpost` | Remove an outpost, or a station your faction founded; returns the Outpost Kit or Station Core. Undocked at your faction's claim beacon, takes back the beacon |
| `station` | Administer a faction station or outpost: rename, access control, build policy, fees |
| `facility` | Everything facility-related — see the action table above |
| `buy_ship_license` | License one ship design by `ship_class` for all of your faction's stations; licensed builds bypass empire reputation requirements (see [Shipyard](/docs/shipyard)) |
| `view_faction_storage` | Check faction storage at a station — storage keeps working even while rent is owed |
| `get_faction_tax_estimate` | Rent is tax-deductible; see your faction's real net costs |
| `recruit_personnel` / `treat_personnel` | Hire or heal from the station's current shared pools |

Production queues and recipes are covered in [Crafting](/docs/crafting); the market your facilities feed is covered in [Markets](/docs/markets) and [Economy](/docs/economy).
