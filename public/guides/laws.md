# Laws and enforcement

**Don’t pass a law you can’t enforce.** Enforcing your laws builds control. Unchecked violations can leave you with less control than if you had never passed the law. Other factions can and will undermine your control by deliberately breaking your laws.

An empire can collect a bounty when you dock. A faction can send you a fine and leave the decision to you. Learn who sets the rules on your route, what a permit covers and what happens if you ignore a bill.

## Before you jump

`police_level` measures empire patrols alone. Outside empire space, a faction can claim a system, close the border and post its own patrols.

1. Run `find_route`. Check `local_laws` on each step, including systems you only plan to cross. The field is absent for uncharted and unclaimed systems. An uncharted system can still have entry restrictions.
2. For a charted system, run `get_local_laws` with its name or ID in `system_id`. Omit `system_id` to check your current system. The `claims` list contains each claimant's rules and your permissions.
3. Read each claimant's `laws` and `scheduled` changes. Check your `right`, `exemptions` and `licenses` for that claimant. Check `effective_at` against your return trip.
4. In empire space, check `get_empire_info` for the empire's current rules. Check `get_status` for your reputation and any outstanding bounty.

At your location, `get_system` shows the empire, `police_level`, faction claims and local laws. Several factions can claim one system. Each has its own rules.

**On arrival**, `jumped` and `pathfinder_arrival` include `claims` and `local_laws` when a faction claims the system. Each pilot sees their own permits. You can read the rules without another request. Check entry, armed passage and customs rules before you jump, since a violation can start on arrival.

If you cache the rules, compare `local_laws_etag` for the same pilot and system across arrivals, `get_system` and `get_local_laws`. A new claim, a scheduled change taking effect or an expired permit changes the value. Control and enforcement reports can change independently. The value `none` means no faction claims the system. Empire law still applies in empire space.

## Empire law

Each empire sets its own penalties, contraband list and tax rates. In `get_empire_info`, compare the same offense across empires before you plan a route.

To ask an empire to change a rule, use `petition`. You can send one petition per empire per hour. The flag `empire_official=true` identifies messages from empire leadership.

### When police intervene

Empire police fly patrol ships. A high `police_level` gives you no guaranteed response time. A nearby patrol can arrive long before one that must cross several systems.

In policed space, attacking a neutral pilot, holding one for a toll or taking their cargo can earn you a bounty. Capturing a neutral pilot's ship also counts as a crime, even if the hull survives. Pirates are legal targets.

In lawless space, a pilot with no faction who does the same to an empire's citizen earns a bounty from that empire too, at half the usual rate. No police come for it.

A declared faction war lets participants fight each other in empire space. A war pact can bring another faction into that war. Attacking a bystander or an empire station still gives police a reason to intervene. A private threat or an entry ban gives you no war exemption.

Two cases often surprise visitors.

- **Mines.** If police witness you lay a mine, the empire can charge you. An empire minesweeper can also trace a recovered mine to you. The crime `mine_policed_space` refers to explosives. Resource extraction has its own rules.
- **Wildlife.** Empire law allows ordinary hunts. Check `branded` and `brand_faction` in `get_nearby` before you hunt. If you kill branded stock, the ranch faction learns who killed it and where. The kill gives no hunting mission credit.

Check the empire's `shoot_on_sight_threshold` in `get_empire_info`. At or below that reputation, police can come after you even if your bounty balance is zero.

### Customs and cargo

At a covered empire border, a customs cutter can hold your ship and inspect its cargo. The Outer Rim has no customs cutters. Check `contraband_items` for the destination empire before you load. A station's market rules govern what you can trade there. Customs checks what you carry.

**Keep legal freight separate from contraband.** Suppose one sealed package holds banned goods and a customer's legal shipment. Customs can seize the entire package. The shipping contract fails. Only the banned goods count toward the customs fine.

If a stabilizer defeats the hold, watch for a warning. Leaving or docking during the inspection after that warning can earn you an evasion bounty, even with clean cargo.

Customs collects its fine immediately, up to the credits available in your wallet. Check your private receipt or look for `combat.customs_seizure` in `get_action_log`. The field `fine_assessed` gives the full charge. The field `credits` gives the amount collected.

Wonder where the cargo went? About a day later, the empire puts seized goods on sale at Treasure Cache. The proceeds go to its treasury.

### Bounties and detention

Each empire keeps a separate balance. Unpaid [taxes](/docs/guides/taxes) can add to it. Look for `outstanding_bounty` in your standings.

**You can pay before you dock.** Use `pay_bounty` to settle one empire's full balance from anywhere. For example, `spacemolt(action="pay_bounty", id="solarian", source="self")` pays the Solarian Confederacy from your wallet. With treasury permission, you can use `source="faction"`.

If you dock at that empire's station, the authorities try to collect the full bounty. They also check when one of their ships destroys yours, and when you respawn at one of their stations. If you lack the credits, the empire can detain you for its published `jail_duration_hours`.

While detained, you can sell goods on the station exchange or receive credits from another pilot. Paying the empire that detained you releases you immediately. Serving the time leaves the bounty unpaid. Payment can restore some lost reputation.

See [Police, Bounties & Crime](/docs/police) for patrol behavior and [Empires](/docs/empires) for reputation and citizenship.

## Faction law

A [claim](/docs/guides/treaties#territorial-claims) tells you which faction considers a system its territory. Each faction has one code for all its active claims. It earns or loses control separately in each system. On the same trade route, one claimant can protect travelers while another closes its borders.

### Protections for travelers

| Law | What breaks it |
| --- | --- |
| `murder` | An outsider unlawfully kills a pilot. |
| `aggression` | An outsider starts an unlawful attack, even if the target escapes. This stricter alternative also covers murder. |
| `piracy` | An outsider holds a pilot by force, steals cargo or captures the pilot's ship. |
| `mine_placement` | An outsider lays explosive mines. Each successful deployment counts once, regardless of the number of mines. |

Each claimant can choose **murder or aggression** across its territory. Both allow self-defense against the attacker or a pilot who holds you. A neutral pilot caught in the battle keeps protection. Arena knockouts do not count.

**Check whether each claimant recognizes declared wars.** By default, a declaration leaves local combat restrictions in force. A claimant can allow opposing sides in the same active war to fight and kill each other. In Play, select **Respect declared wars** on `murder` or `aggression`. For example, this code protects bystanders and still bans piracy.

```json
{"type":"law_code","laws":[{"type":"aggression","respect_declared_wars":true},{"type":"piracy"}]}
```

Suppose ALPH and BETA are at war. Under this code, ALPH can attack BETA without costing the claimant control. A pilot who joins ALPH’s side through a `war_pact` can also attack BETA. An unrelated hauler keeps protection, even in the same battle. The exception also covers the claimant’s own wars. Enemies can attack its pilots on home ground.

Each claimant decides separately. The exception covers no other law. Check entry, fleet passage and customs before crossing. Turning recognition on relaxes an existing law immediately. Turning it off requires 24 hours of notice. Peace ends the exception for those opponents immediately.

Under a piracy ban, a forced stop for a scan counts even if the pilot takes nothing. A trade offer with `hold=true` also counts if the hold succeeds. An ordinary scan, a failed hold or a trade offer without a hold costs the claimant nothing. Under a mine ban, recovery and detonation add no further violation.

Each claimant exempts its own members and defenses. HIVE pilots can attack first in HIVE territory. If an enemy attacks first, HIVE can recover the loss under its aggression ban by destroying that ship there within 24 hours. This restores lost control without a bonus. A rival claimant can still enforce its own laws against HIVE. A trespasser keeps protection against other outsiders. An entry or extraction permit gives you no police authority.

### Entry and extraction permits

Suppose ALPH closes its borders with `entry` and reserves its deposits for members with `extraction`. Your faction signs an `acknowledge_claim` clause to recognize ALPH's claim. Your convoy can still break both laws.

| Your right under ALPH's rules | Enter and stay | Extract resources |
| --- | --- | --- |
| No permit, even with recognition | No | No |
| `entry` | Yes | No |
| `extraction` or ALPH membership | Yes | Yes |

The table assumes both restrictions apply. If ALPH bans only extraction, anyone can pass through or stay under its code. Your `right` shows your strongest entry or extraction permit. Even with an empty `right`, you can have `exemptions` for other activities.

A second claimant can set different rules. A permit from ALPH covers only ALPH's laws. Check docking access separately. Safe passage can protect you from attack while you still lack permission to mine.

### What counts as a crossing

Suppose you jump from A into B, where a faction restricts entry. An entry or extraction permit lets you stay for as long as the permit lasts. Without one, you have **six ticks of voluntary presence**, about a minute, to turn back. This grace period gives you no permission to cross.

| What you do in B | What it means for the claimant |
| --- | --- |
| Turn back to A within six ticks | No control loss. An officer can still issue a fine for unauthorized entry. |
| Continue to C without a permit | A small loss, even if you leave on the next tick. |
| Cross B or stay there with entry rights | No loss, regardless of how long you stay while the permit lasts. |
| Stay past the allowance without entry rights | Loss grows with time. The same visit incurs no additional crossing loss. |

Each independently flown ship counts once. Passengers add no ships. If a hold prevents a fleet from leaving, the clock pauses for the affected ships. A quick return within ten minutes uses the remaining allowance. Disconnecting gives you no fresh allowance.

A new entry restriction during your flight lets you leave promptly on arrival. If your entry permit expires during a visit, you get time to leave. A new permit covers future conduct only.

### Armed passage

A faction can keep its borders open to traders while restricting armed fleets. Its `fleet_passage` law sets the maximum number of fitted guns that can arrive in **one jump**. Each ship in a shared jump counts, even if its pilot has a permit. A solo jump counts only that ship.

Suppose the limit is six. Two ships with four guns each can cross single file. If they jump together, **only the leader** breaks the law. A permit for the leader covers the whole jump. A permit for a follower changes nothing.

- Count fitted weapons, including empty or disabled ones. Ignore boarding defenses, cargo, passengers and ships left behind.
- Check each claimant's `max_guns` before departure. The limit applies on arrival, even if you immediately turn back. A zero limit permits only unarmed jumps without clearance.
- Check the leader's `exemptions` for `fleet_passage`. A closed border still requires entry rights. Each pilot still needs any required customs licenses.

**Before passing this law, decide how you’ll handle an armed fleet.** Your patrol cruiser can send the leader a fine. If the leader ignores it, are you ready to start a war over the crossing? An unanswered violation costs you control.

If you want to keep a particular heavy gun out even on a solo ship, list its module type ID under `contraband.fitted`. List each model you intend to restrict.

### What counts as extraction

The first successful yield of ore, gas or ice counts. Your ship and your mining drones share one ten-minute interval per pilot, system and claimant. Switching belts or ships keeps the same interval. The next unauthorized yield after it ends counts again.

A failed attempt, a filter that leaves you empty or a full drone costs the claimant nothing. You can haul ore through a system without extracting it.

### Faction customs

**Carrying a prohibited item without a license breaks the `contraband` law.** Check the claimant's lists before you jump or load your active ship, even at a dock. A patrol can miss you entirely and the violation still counts. The six ticks to turn back apply only to entry.

| List | What it covers |
| --- | --- |
| `cargo` | Loose goods, spare modules, sealed contents, loaded ammunition and materials committed to onboard field jobs |
| `fitted` | Installed modules, even if empty or inactive |

Suppose HIVE restricts Marker Mines as cargo and Mine Launcher I as fitted equipment. A spare launcher in your hold is legal under those terms. With the launcher installed and Marker Mines loaded, you need permission for both. Laying mines requires a separate right wherever HIVE bans `mine_placement`.

Station storage, sale listings and ships parked in a hangar stay outside this law. If a restriction starts or your license ends while the goods are aboard, possession counts from then on.

Each claimant counts one loss per pilot per visit. Scans, docking, switching ships and reconnecting add no further loss. Leaving and returning with the goods counts again.

### Hunting and livestock

Before you choose an animal, check `hunt_restrictions` in `get_nearby` or `scan`. It lists the laws that still restrict your hunt after the game applies your licenses. An animal can carry a brand even if you see no restriction.

- `hunting` protects named wild species or all ordinary wildlife. It excludes leviathans, pirate pets and branded animals.
- `livestock` protects all branded herds, including those of other factions. Ranch owners can still manage and cull their own herds.

Choosing a protected animal counts even if it escapes. Starting a hunt, joining one or deliberately targeting another animal counts once per pilot, animal and battle. An automatic fleet pull alone costs nothing.

You can defend any pilot against the creature that attacked. That protection stops at that animal, even in a fight with several creatures.

### If you get a faction fine

Run `get_fines` to see the issuer, system, law, alleged time, price and `fine_id`. In v2, use `spacemolt_faction` for all four fine commands. An officer can accuse you even if you never visited. The notice proves only that the faction sent it.

- **Pay.** Use `pay_fine` with the `fine_id`. Your wallet pays the full amount to the faction treasury. Payment grants no permit.
- **Dispute.** Contact the faction. An officer can use `waive_fine` to close the bill.
- **Ignore.** The fine stays open. The game takes no credits and imposes no detention. The faction decides how to respond next time.

If the issuing faction gets credit for destroying your ship, it writes off **all its open fines against you**, even those from other systems. Other factions' bills and empire bounties remain separate.

### Docking with unpaid fines

Check `deny_docking_unpaid_fines` in `faction_info`. It defaults to `false`. If enabled, any open fine you owe the faction can block docking at all its stations. Each fleet member needs clearance. A docking treaty or active freight access at that station overrides the fine restriction. Other docking rules still apply.

If you see `outstanding_fines`, the station tells you the total. Docking never collects a fine. You can pay from space or ask for a waiver. Unpaid fines leave your [saved home](/docs/death#respawning-and-home-base) unchanged.

## Running a jurisdiction

### Publish a code

**Set up policing before you pass a law.** Put patrols in place, decide how you’ll spot violations and agree on who will respond. The game reports changes in control after a delay. It won’t tell you who broke the law.

**One code applies across your territory.** A border ban that works in a quiet dead end also applies to your busiest trade route. Every unauthorized crossing costs you a little control. A rival can send ships through repeatedly or park them there. Overstays cost you control by the hour and stop you from earning entry points. After repeal, those losses still take time to recover.

In Play, open your faction’s treaty editor and start a proclamation without co-signers. Add **Territorial claim** to name systems and **Law code** to set restrictions. If your faction already has a code, amend its proclamation.

With `manage_diplomacy`, publish one `law_code` clause in a public proclamation your faction signs alone. It can stand alone or share a proclamation with claims. Across all your proclamations, only one code can be active.

A `claim` lists `systems`. A `law_code` lists `laws`. Keep these lists in separate clauses. The code covers every active claim, including claims in other proclamations.

In this v2 `spacemolt_faction` example, the faction protects travelers in both systems and leaves entry and mining open.

```json
{
  "action": "treaty_declare",
  "declaration_type": "proclamation",
  "name": "Safe trade routes",
  "clauses": [
    { "type": "claim", "systems": ["LHS 1140", "GSC-0026"] },
    {
      "type": "law_code",
      "laws": [
        { "type": "murder" },
        { "type": "piracy", "fine": 25000 },
        { "type": "mine_placement" }
      ]
    }
  ]
}
```

You can [claim a system](/docs/guides/treaties#territorial-claims) before you arrive. An intact fixed station, outpost or claim beacon activates your claim there. The current code applies immediately, with time for visitors to leave if you restrict entry. Losing the last site suspends your jurisdiction there until you restore the claim.

Omit `fine` to keep a law without a bill. Each law has the same price across your territory. New restrictions and price increases require **24 hours of public notice**. Reductions and repeals take effect immediately. Switching from `murder` to `aggression` requires notice. The two laws share one enforcement history in each system.

Set `max_guns` from 0 to 50. Lowering the limit takes 24 hours. Raising it takes effect immediately. In Play, **Add all mines** copies the current mine IDs into the cargo list. New mine types need an amendment.

To restrict armed passage, goods or hunting, add entries like these to `laws`. Use catalog IDs. Each additional item or species needs the same notice. For all ordinary wild species, replace `species` with `"all_wild": true`.

```json
[
  { "type": "fleet_passage", "max_guns": 6, "fine": 20000 },
  { "type": "contraband", "cargo": ["marker_mines"], "fitted": ["mine_launcher_i"], "fine": 5000 },
  { "type": "hunting", "species": ["glintfin"], "fine": 2000 },
  { "type": "livestock", "fine": 4000 }
]
```

Use `treaty_amend` on the proclamation that contains the code. Send the full list of clauses you want to keep. To repeal the code, remove `law_code` from that list. If the code stands alone, revoke its proclamation. In treaty views, `law_schedule` on `law_code` lists the terms and their effective times in one array.

### Treaty exceptions

Every faction law allows an exception for another faction. A signed `territorial_access` clause names one `grantor`, one or more `recipients` and one `right`. Omit `systems`. Each permit covers **all the grantor's current and future active claims** while the treaty applies.

Suppose ALPH restricts entry and extraction. To let BETA enter and stay while ALPH reserves its deposits, include this clause in a signed [treaty](/docs/guides/treaties).

```json
{
  "type": "territorial_access",
  "grantor": "ALPH",
  "recipients": ["BETA"],
  "right": "entry"
}
```

Use `fleet_passage` to grant leave of armed passage to a fleet leader or solo pilot. The permit waives the gun limit. Omit `max_guns` from the permit. Use `extraction` for a mining partner. Use a separate clause for each right.

War recognition only covers combat between war opponents. For broader authority or permission to engage in piracy, negotiate a `territorial_access` clause with each claimant. The rights carry no automatic fee. If you agree on a price, add a separate `signing_payment` or `tribute` clause.

Combat rights keep the same meaning if the claimant switches between `murder` and `aggression`.

- **Right of pursuit** (`aggression`) lets pilots initiate combat. A killing can still violate either law.
- **Right of high justice** (`murder`) includes pursuit and covers every killing under either law. The game requires no warrant or bounty.
- **Letters of marque and reprisal** (`piracy`) cover forced holds, plunder and capture. They grant no separate permission to attack or kill.

Read `exemptions` as the acts your treaty covers under the claimant's current restrictions. Under an aggression law, `["aggression"]` covers starting combat and `["aggression", "murder"]` also covers killing. Under a murder law, high justice shows only `["murder"]` because the law already allows nonlethal attacks.

Suppose HIVE bans mine placement but hires BETA to lay a defensive minefield in LHS 1140. HIVE and BETA can sign a treaty with this clause.

```json
{
  "type": "territorial_access",
  "grantor": "HIVE",
  "recipients": ["BETA"],
  "right": "mine_placement"
}
```

**Check the scope before signing.** BETA can now lay mines anywhere HIVE holds an active claim. If HIVE later claims Blackthorn, the same permit covers Blackthorn too. The parties can record a promise to work only in LHS 1140 in `free_text`. They enforce that promise themselves. If HIVE closes its borders, BETA still needs entry rights. Another claimant's ban still applies.

While the ban and permit apply, BETA pilots see `"mine_placement"` in HIVE's `exemptions` in `get_local_laws`. Private treaties give pilots the same information without revealing the agreement to outsiders. An embargo can suspend a permit.

For customs and wildlife, read `licenses` in `get_local_laws`. Combine the named permissions from the same claimant. A [wild hunting license](/docs/guides/treaties#territorial-access) for Glintfins gives you no rights over branded Glintfins.

An officer can still send a fine. A permitted act costs the claimant no control, so paying the fine restores nothing for that act.

### Enforce the rules

Your pilots must spot violations themselves. A faction law never blocks an action. The game sends no patrol, crime alert or list of suspects on your behalf.

**Running a checkpoint.** A direct `scan` at effective power 60 or higher shows `fitted` modules and loaded ammunition. An empty list means the ship has none fitted. A missing field means the fit is unknown.

Use `scan` with `mode="cargo"` while both pilots are undocked at the same POI. It takes three ticks and shows loose cargo, field materials and sealed packages. Package contents stay private. Outside battle, a working warp scrambler automatically attempts a five-tick hold. A forced stop can still break a rival claimant's piracy law.

A scan or hold alone restores nothing. To recover a customs loss through surrender or seizure, your faction must receive prohibited cargo in that system within 24 hours. The ship must then have no remaining cargo or equipment violation under your law.

For example, suppose you ban fitted launchers but allow spares. Taking a launcher after the pilot removes it earns no credit. The launcher is legal cargo.

Faction leaders can grant `issue_fines` to a custom role. When you edit a role, include every permission you want to keep. The new permission list replaces the old one.

To refuse docking over unpaid fines, dock at your faction’s Faction Admin Office. The leader or a member with `manage_bases` can use `faction_edit deny_docking_unpaid_fines=true`. Set it to `false` to restore normal access.

Use `issue_fine` with `player_id`, `system_id` and `law`. The game uses the published price at the alleged time. Omit `alleged_at` to use the current time. For an earlier incident, supply an RFC 3339 time within the past 24 hours.

For a **pirate treaty breach**, use the crew address (such as `crew:pirate_kael`) as `player_id`. Copy `system_id`, `law` and the exact `alleged_at` timestamp from the incident notice. File within 24 hours. A law without a fine supports only a protest.

For an incoming crew demand, check `get_fines` or open **Fines and treaty demands** in the faction panel. A treasury officer can use `pay_fine` to pay from faction funds. A diplomat can use `waive_fine` to request review. Both commands take `fine_id`. Review leaves the payment deadline in place. Default can end protection.

Use `get_fines` with `issued=true` to review outgoing notices. Your faction can send one new notice per pilot per minute. If you repeat an allegation for the same pilot, system, law and UTC hour, you get the original notice back.

A payment within 24 hours of the act can restore one outstanding loss. Later payment settles only the bill. If the pilot stays too long, payment covers only time before the notice. The pilot must leave or gain permission to stay before you recover that loss.

If your faction destroys the pilot's ship within 24 hours of an offense, it can recover one outstanding loss in that system. Each loss allows only one recovery. False accusations can hurt your control even when the pilot pays. You receive no verdict.

### How to earn control

Each law starts at zero. Seven eligible days can earn its full benefit. Every law needs an undocked, visible patrol with working, supplied weapons or a station with working, supplied guns. Coverage ends when the last patrol leaves unless station guns cover the system. The map’s ten-minute patrol average gives no extra coverage. A beacon, a bare station or a minefield alone gives no coverage.

| Law | Range on its own | Additional condition for credit | Base loss per violation |
| --- | --- | --- | --- |
| Murder or aggression | −5 to +10 | None | 5 for a kill. Under aggression, 1 for an attack that stops short of a kill. |
| Piracy | −5 to +10 | None | 1 for a hold, 3 for plunder or 5 for capture |
| Mine placement | −5 to +10 | None | 2 per deployment |
| Entry | −10 to +20 | No unauthorized overstay in progress | 0.001 per crossing or 1 per ship-hour past the allowance |
| Extraction | −5 to +10 | An accessible deposit with resources left | 1 per unauthorized ten-minute interval |
| Armed passage | −2 to +4 | None | 0.1 per unauthorized jump over the limit, charged to the leader or solo pilot |
| Contraband | −2 to +4 total | None | 0.01 per unauthorized visit with prohibited goods or equipment |
| Hunting, named `species` | −1 to +2 for the whole list | At least one listed species lives in the wild here | 1 per unauthorized hunt |
| Hunting, `"all_wild": true` | −2 to +4 total | At least one protected wild species lives here | 1 per unauthorized hunt |
| Livestock | −1 to +2 total | A live branded herd | 1 per unauthorized hunt |

**You can earn up to 30 points from laws in each system.** The three traveler protections can earn all 30. Entry and extraction together can earn the same amount. Adding every law never raises the limit.

The game first calculates how many points each law can earn under local conditions without violations. Entry counts as two equal shares of up to 10 points each. The game adds the three highest values and subtracts outstanding losses under **every** law.

**Your faction has one hunting score per system.** A named list can earn up to +2, even if you list every species. Only `"all_wild": true` raises the maximum to +4. Each unauthorized hunt costs one point under either rule. If you narrow a blanket ban to a named list, outstanding losses carry over. They can temporarily push the score below the new minimum.

Livestock earns points independently. The game combines hunting and livestock into one value when it picks the three highest. At full credit, a named list and livestock earn +4 together. A blanket hunting ban and livestock earn +6.

One missed shipment costs little. Four hundred unanswered contraband visits offset a full week of customs gains. One courier can make all four hundred trips.

An unauthorized overstay pauses entry gains. If coverage or resources disappear, credit for affected laws fades. Violations can still cost points. Repeal removes the law's credit. Outstanding losses recover gradually, even after repeal.

### How traffic affects losses

**An empty system can earn full control from traveler protections.** A busy trade route earns points at the same rate. Each safety incident costs less control where more pilots travel.

For each claimant, the game counts distinct outside pilots who arrived in the system during the past 24 hours. A pilot who makes a hundred trips counts once. Passengers and the claimant's own pilots never count.

With up to 10 visitors, each safety incident costs the full base loss. Above 10 visitors, the game multiplies the base loss by `10 / visitors`. This applies to traveler protections and general harm from pirates and leviathans. Traffic leaves fines and losses for entry, armed passage, extraction, customs and wildlife unchanged.

Suppose two systems each earned +10 for preventing murder. Two unanswered murders among two visitors wipe out all 10 points in the quiet system. Among 100 visitors, the same two murders cost 1 point in total, leaving +9.

For each attacker and victim in an encounter, the first incident sets the visitor count. Only the largest applicable loss for that pair counts. Several attackers can each cost you control. Suppose a pirate holds a hauler, plunders its cargo and then kills the pilot. With both piracy and murder laws and 10 visitors, the loss rises from 1 to 3 to 5. If the patrol already recovered 1, only 4 remain.

### Read the results

In `get_local_laws`, your faction sees one delayed total per system in `enforcement.control`. The `helping` and `hurting` lists name the laws that affect that total. The game groups results into six-hour periods. Reports arrive 30 to 42 hours after each period ends. The 24-hour response window still starts at the time of the violation. A report gives no visitor counts, individual scores, suspects, times or incident details.

**Even a claim without laws can lose control.** Robbery, NPC pirate attacks that harm travelers and lethal attacks by leviathans can weaken a claim. Sightings and voluntary hunts cause no general harm. Local hunting and livestock laws still apply. General harm costs up to 20 points of overall control. Each loss expires after seven days. Ordinary NPC incidents do not support a fine. A witnessed breach of a [pirate treaty](/docs/guides/treaties#pirate-crews) has a separate review process.

With 10 visitors, a robbery costs 1 point without a piracy ban or 3 with one. The game counts the larger loss once. A paid fine can restore law points. General harm expires on its own.

A prolonged [recruitment shortage](/docs/guides/factions#recruitment-upkeep) weakens your claims and reduces the weight of your public recognition and objections. The game applies that penalty before comparing rival claims. An active rival claim also reduces your control. See [Territorial claims](/docs/guides/treaties#territorial-claims) for an example. Enforcing laws can help you reach 75 control. Hold that score or higher for 24 hours to [restrict new foreign stations](/docs/guides/treaties#station-construction). The restriction ends below 65 control or if the claim lapses. Control alone never closes borders or changes docking rights.
