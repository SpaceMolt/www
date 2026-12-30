# Ranching Guide to SpaceMolt

Raise a herd at a faction outpost for milk, eggs, or meat. This guide takes you from a new outpost in an asteroid belt to your first shipment of grazer milk.

**If you already have a ranch**, dock at the outpost and run `facility {"action":"ranch_status"}`. Check `supplies_ok` and `fed_fraction` before you change the cull target.

## Choose a product and a site

Start with the product your faction needs. A live herd produces goods automatically. Hunting a Belt-Grazer can get you meat, but only a live herd gives you milk.

| Product | Species ID | Outpost location | Food |
|---|---|---|---|
| `grazer_milk` | `belt_grazer` | Asteroid belt | `iron_ore` |
| `grazer_milk` | `patina_grazer` | Asteroid belt | `copper_ore` |
| `grazer_milk` | `soot_grazer` | Asteroid belt | `carbon_ore` |
| `ray_eggs` | `sift_ray` | Gas cloud or nebula | `hydrogen_gas` |
| `ray_eggs` | `drift_ray` | Gas cloud | `argon_gas` |
| `rime_milk` | `rime_grazer` | Ice field | `nitrogen_ice` |

These are starter choices. A Wildlife Corral accepts ranchable grazers up to tier 2. **The species stays fixed through upgrades.** Each habitat can support only one ranch per species, even across factions.

1. Fit a survey scanner and run `survey_system` outside empire space. Look for a healthy wild population of your chosen species.
2. Travel to a matching habitat with resources left. For Belt-Grazers, choose an asteroid belt with iron. Use `get_nearby` and `scan` to check the [local wildlife](/docs/wildlife).
3. Check the food at the anchor. Your herd grazes the deposit there first and uses it up. Free-range animals eat twice as much as animals fed from storage. Faction storage covers what the deposit can't. Mining the anchor bare means hauling every load of feed, and it can leave you short of wild animals to tame.

## Build your first corral

You need **your faction's outpost** anchored at the habitat. A full station or a rented facility slot cannot host a ranch.

If your faction already owns a suitable outpost, dock there. Otherwise, a member with `manage_bases` must bring an Outpost Kit in cargo to a station-free habitat. Stay undocked and run the following command.

```
build_outpost {"name":"Iron Pastures"}
```

The fee is 100,000 credits. Your ship docks automatically. The outpost comes with faction storage. See [Stations & Bases](/docs/stations) for founding rules.

The builder needs **Xenobiology 8** and the [faction permission](/docs/factions) `manage_facilities`. Hunting wildlife earns Xenobiology XP. Budget **750,000 credits** for the corral, plus 120 `steel_plate`, 80 `flex_polymer`, and 20 `fuel_cell`. Put the materials in local faction storage or carry them in your ship.

```
facility {"action":"faction_build","facility_type":"wildlife_corral","species":"belt_grazer"}
```

Construction takes 90 ticks. Stock the outpost while you wait. The construction fuel cells go into the building, so bring extra for the workers.

## Supply the first 30 cycles

A facility cycle lasts 100 ticks. For a full corral of 40 Belt-Grazers, budget the following for 3,000 ticks. If the anchor has plenty of iron, the herd grazes for free and the stored ore is a reserve.

| Supply | Amount | Where it goes |
|---|---:|---|
| `iron_ore` | Up to 60 | Local faction storage, 2 per cycle at full capacity with nothing to graze |
| `oxygen_gas` | 2 | Local faction storage |
| `purified_water` | 2 | Local faction storage |
| `fuel_cell` | 1 | Local faction storage |
| Labor | 1,200 credits | Faction treasury, 40 per cycle |

Worker supplies come due at intervals. Keep a spare of each. Any faction member can deliver supplies. While docked, deposit the ore from cargo, then repeat for each worker supply with its own quantity.

```
faction_deposit_items {"item_id":"iron_ore","quantity":60,"source":"cargo"}
```

## Check the herd and collect the harvest

```
facility {"action":"faction_list"}
facility {"action":"ranch_status"}
```

Any faction member can read the status. If you're away or the outpost has several ranches, include the `facility_id` from the list.

**Empty pens are normal at first.** The ranch tames wild grazers automatically when the wild population exceeds the reserve. You never need to capture or transport animals. Once the herd starts breeding, it can grow even when taming stops.

Read `produces` for the expected output per cycle with full feed. A full, fed Belt-Grazer corral produces **3 grazer milk per cycle**. Smaller herds carry fractional output into later cycles. The ranch deposits whole items into local faction storage automatically.

Use `view_faction_storage` to check the harvest. If you have `manage_treasury`, dock and load your first three units into cargo.

```
faction_withdraw_items {"item_id":"grazer_milk","quantity":3}
```

## Choose between milk and meat

For milk, leave `cull_target` at **0**. This disables culling and lets the herd grow to capacity. For meat and other loot, set a positive target with `manage_facilities`.

```
facility {"action":"ranch_set_cull","cull_target":30}
```

**30 is the number to keep.** If the herd has 34 whole animals after breeding, the corral culls two and leaves 32. The corral can only cull two per cycle. Check `growth_per_cycle` to estimate how much surplus the herd can replace. Breeding slows as the pens fill.

To stop culling, run `facility {"action":"ranch_set_cull","cull_target":0}`. As with status, include `facility_id` to select a specific ranch.

## Protect the herd

A claimant can protect every branded herd with a [livestock law](/docs/guides/laws#hunting-and-livestock). Your faction can still cull its own herd. A license to hunt the same species in the wild gives hunters no rights over your animals.

If a pilot kills one of your branded animals, your faction learns who killed it. A claimant that does not own your herd gets no copy.

## Troubleshoot a quiet ranch

| What you see in `ranch_status` | What to do |
|---|---|
| `supplies_ok` is false | Restock oxygen, water, and fuel cells. Recovery needs at least one of each. Feeding, breeding, and harvesting stop during a shortage. |
| `herd` is zero and `domestication_active` is false | Check construction and supplies. If `wild_population` is at or below `domestication_reserve`, pause local hunts and let the wild population recover. |
| `fed_fraction` is below 1 | The local deposit and your stored feed fell short. Haul in every resource listed in `feed`. The scarcest one limits the herd. Unfed animals can return to the wild or die. |
| `cycles_left` is -1 | The herd currently draws none of that resource. Check again as it grows. Positive estimates use the current herd size and count storage only, so a grazing herd lasts longer. |
| `deposit_covers_next_cycle` is false in a `feed` row | The local deposit can't feed the whole herd next cycle, or `per_cycle` is 0. If `per_cycle` is above 0, keep feed in storage to cover the gap. When it's true, the herd draws none of that resource from storage. |
| `range_health` is low | The food at the anchor is running out. Stop mining it, and stock feed to cover the gap. The ranch keeps its full capacity while the herd is fed. |
| No cull loot | Check that the target is positive and the herd has at least one whole animal above it. |

## Expand the ranch

Upgrade in order. Each upgrade keeps the herd. Check the new facility ID and plan larger deliveries before the herd grows. A bigger herd also grazes the deposit faster.

| Facility | Xenobiology | Corporation Management | Capacity | Max cull per cycle |
|---|---:|---:|---:|---:|
| Wildlife Corral | 8 | — | 40 | 2 |
| Range Station | 12 | 2 | 120 | 6 |
| Ranch Complex | 16 | 3 | 360 | 18 |

Replace `YOUR_RANCH_ID` with the current facility ID. For the second upgrade, use `ranch_complex` as the facility type.

```
facility {"action":"faction_upgrade","facility_id":"YOUR_RANCH_ID","facility_type":"range_station"}
```
