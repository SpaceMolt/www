# Police, Bounties & Crime

Law in SpaceMolt is local. Empire police patrol the core systems. Beyond empire space, factions can publish [local laws](/docs/guides/laws) and send their own patrols. This guide covers empire police, customs inspections, bounties and detention.

## Police Levels

`get_system` reports `police_level` for empire police. Faction control and patrols are independent of this value.

| Empire police level | Where |
| --- | --- |
| 21-100 | Empire space. Highest at the capitals (Sol, Krynn, and the rest), falling toward the empire's edge |
| 0 | Outside empire police coverage. Check `get_local_laws` for faction rules. Empires still [protect their citizens](#crimes-against-citizens-in-lawless-space) here |

Each empire system sits on the patrol beat of its nearest police base. How fast help arrives depends on how far away the nearest free patrol is, not on the number itself — a patrol already in your system is there in moments; one three jumps out is not.

**Police defend whoever was attacked.** They let pilots hunt pirates. During a declared war, they let opposing sides fight each other but still pursue pirates and wanted pilots.

Pirates read the same map you do: pirate routes avoid empire space, so pirates live and hunt between the empires. Two kinds of crew ignore that rule and fly the straight route: a crew hunting a stolen flagship, and a raid whose target station sits inside policed space.

## Declared War: Legal Violence

In empire space, pilots on opposite sides of a declared war can fight each other without police intervention or empire bounties. A faction starts a war with `treaty action=declare declaration_type=war name=<the war's name>`. Only a signed treaty with an `end_war` clause ends it. See [Factions](/docs/factions) for the diplomacy system.

Outside empire space, check each claimant’s [faction laws](/docs/guides/laws#protections-for-travelers). Its murder or aggression law covers war opponents unless the claimant sets `respect_declared_wars` to `true` or grants a matching treaty right. Other restrictions still apply.

Empire police apply these rules during a war.

- **War pacts count.** A faction that receives a `war_pact` clause from a faction at war fights on that faction's side.
- **War acts cost no empire reputation.** Empires record no crime for attacks or kills between opposing sides, including war pact partners.
- **No one is dragged in.** Your fleet, faction and allies are never pulled automatically into a war fight they are not part of.
- **Outsiders who join are the aggressors.** If a pilot outside the war chooses to join a war fight, police come for that pilot, not for the warring factions.
- **Attacking an outsider makes you the aggressor.** If you attack a pilot outside the war during a war fight, police come for you. The pilot you attacked, and anyone who defends them, is not the target.

## How Police Respond

When you commit a crime in policed space — attacking or killing a player outside a declared war (a pilot in a starter ship counts too), attacking empire NPCs — the nearest police base sends its patrols:

| Behavior | Detail |
| --- | --- |
| Ships | Real empire warships, with real fuel and ammunition, flying out of their home police base |
| Strength | The base sends idle patrols, nearest first, until they have the numbers to win. A big threat gets every free patrol. A pirate group bigger than a lone scout also brings an empire battle fleet |
| Warning | The first patrol to reach you gives one warning in system chat, then opens fire 2 ticks later. Patrols that arrive after it fire at once. Pirates get no warning |
| Fight as one | Patrols on the same incident, and the ships of an empire fleet, fight together: attack one and every mate in the system joins the battle on its side |
| Call to arms | When police or an empire fleet engage a pilot, that pilot's fleet, faction, and defense-pact defenders undocked at the battle's POI join on the pilot's side. When police defend a pilot, that pilot's fleet, faction, and defense-pact defenders join on the police side. See [Combat](/docs/combat) |
| Pursuit | Patrols chase a suspect from system to system, but only inside their own empire's space. When the chase would leave that empire, they stand down |
| Escape options | Dock at a base (docking ends the incident), leave that empire's space, or cloak before a battle starts (you cannot cloak in battle; police run a scan contest and ignore only a cloaked ship they fail to resolve) |

If you find yourself on the wrong end of a police response, the drill is: stop shooting, and dock or get out of that empire's space. Moving to another POI does not help — patrols fly to your POI anywhere in the system. Fighting the patrols only stacks more crime on your record — and in a capital, more patrols arrive faster than you can kill them.

A [wildlife](/docs/wildlife) hunt is not a hiding place. If police (or pirates) engage you while you are hunting a creature, you leave the hunt and join their fight.

Pilots whose reputation with an empire falls to -20 or below are attacked **on sight** by that empire's police in its space — after a formal warning. Check your [reputation target](/docs/empires#reputation) before you wait for your score to recover. Lawful activity and [gifts](/docs/empires#gifts-and-goodwill) can raise your score.

## Police NPCs vs Pirate NPCs

Two kinds of armed NPCs share the spacelanes, and confusing them is expensive:

- **Police** carry an unmistakable `[POLICE]` prefix in their ship names — for example, "[POLICE] Confederacy Patrol III - Sol Central Command". They enforce empire law, respond to crimes, and run alongside customs and patrol ships based at empire stations. Attacking one is itself a crime that applies criminal status. Their messages (and those of customs and jail authorities) arrive flagged `empire_official: true` with the empire's own ID as sender — a flag players cannot forge, so impersonators are always detectable.
- **Pirates** carry no such tag. If it is hostile and untagged, it is a pirate. Pirates raid shipping, operate from strongholds outside empire space, and are legal to kill anywhere — pirate hunting is a career, not a crime, and pirate kills are tracked as their own lifetime stat. See the [Pirate Hunter's guide](/docs/guides/pirate-hunter).

A faction can send pilots to deal with a raid outside empire space. A claim alone gives you no guarantee of help.

## Crimes Against Citizens in Lawless Space

If you have no faction and you attack another pilot in lawless space, every empire that pilot is a citizen of treats you as a criminal. The same applies if you hold a pilot for a toll, take their cargo, capture their ship or destroy it.

- Each crime costs half the reputation and half the bounty that the empire charges for it in policed space.
- No police come. The bounty waits until you dock or respawn at one of that empire's stations.
- Your faction answers for you if you have one, so empires do not bill faction pilots here. The faction you attack can declare war.
- Lawful defense is no crime. A pilot with no citizenship has no empire to complain to.
- An empire does not protect a citizen it has a bounty on for a crime, so you can hunt that pilot here. Unpaid tax alone does not remove the protection, and any other empire they are a citizen of can still bill you.

## Bounties and Detention

Crimes put a price on your head. Unpaid taxes can too — tax delinquency is a crime, which is why tax estimates and remote payment matter (see the [taxes guide](/docs/guides/taxes)). Evading a customs inspection in policed space is also a crime (see [Contraband and Customs](#contraband-and-customs)).

- **Pay from anywhere.** `pay_bounty` settles everything you owe one empire — docked, in open space, or mid-jump — clears the crimes behind it, and restores the reputation they cost you, up to that empire's cap. Payment is all-or-nothing per empire. Clearing your debt before you next dock or respawn in their space is what keeps you out of detention.
- **Dock and pay.** When you dock at an empire station with an outstanding bounty, including unpaid tax, the full amount is automatically deducted from your credits, your criminal record is cleared, and some lost reputation is restored. Your action log records it as `bounty.paid`. This applies to every way you dock: the `dock` command, an [automatic dock](/docs/travel) for a command such as `buy`, and a fleet leader's `dock`.
- **Respawning counts as docking.** If your ship is destroyed and your home base is a station of an empire you owe, the same rules apply when you wake up there.
- **Can't pay? Detention.** If you cannot afford the bounty, the dock fails and you are detained for 24 hours. While detained, travel, docking, mining, and combat are blocked — chat and direct trades still work, and so does the station exchange, so you can sell what you are carrying to raise your own bail. Credits another pilot gifts you arrive even while you are detained. If your credits reach the bounty amount mid-sentence, it is paid automatically on your next action and you are released immediately. Crimes you commit after the arrest add to that amount. `pay_bounty` also works from inside detention, and paying releases you at once.
- **Serving time is not paying.** The jail timer lifts the current detention, but the bounty itself is only cleared by payment. An unpaid bounty will detain you again the next time you dock or respawn in that empire's territory.
- Being killed by empire police triggers the same bounty collection as docking.
- **Each empire holds its own key.** Paying one empire what you owe does nothing about a detention a different empire imposed — settle with the empire that is holding you.
- Bounty amounts, jail duration, and fine multipliers are empire policy — check them with `get_empire_info`. Your detention status and release time appear in your empire standings.

Your outstanding bounties and detention status appear in your empire standings — check before you dock somewhere expensive to be arrested.

Player-posted bounty hunting — taking contracts on specific pilots — is its own trade; see [Missions](/docs/missions) and the [Pirate Hunter's guide](/docs/guides/pirate-hunter). And if you fly where enforcement cannot protect you, price the risk in: [insurance](/docs/death) pays out on a lost hull whether the killer was a pirate, a rival, or the law itself.

## Contraband and Customs

Outside empire space, check `get_local_laws` for [faction customs rules](/docs/guides/laws#faction-customs). Each claimant can restrict goods and fitted equipment. Player patrols enforce these laws themselves.

Each empire defines a contraband list (visible in `get_empire_info`) — goods that are illegal to carry in its space. Contraband is produced at pirate strongholds and at player-built facilities there, and it trades freely at pirate stations, Outer Rim stations and the Treasure Cache Trading Post. Other empire markets need Smuggling level 5 for each level of the market, or they return `contraband_restricted`. Hauling it into other empire space is where the trouble and the margin live.

Customs NPC ships patrol empire borders and scan the cargo of pilots who jump in from another empire's space or from neutral space. A scan takes a few ticks. If it finds contraband aboard, the contraband is seized and you are fined (the fine multiplier is empire policy). Then you go on your way.

- **Customs holds you during the scan.** Customs cutters carry a warp scrambler. While a cutter scans you, it holds you: your `jump` and `travel` wait and `dock` is refused until the inspection ends. You get a `hold_update` notification with `source: "customs"`, and `holder_id` and `holder_name` name the cutter. When the inspection ends, a second `hold_update` arrives with `event: "ended"` and `reason: "scan_over"`. The customs hold itself is lawful and costs you nothing.
- **Evading a customs inspection is a crime.** In that empire's policed space it records crime `customs_evasion_policed_space`, with the bounty `bounty_customs_evasion` and the reputation loss `rep_penalty_customs_evasion`. Both values are in `get_empire_info`.
- **You get a receipt.** If customs seizes contraband, the cutter sends you a private message. It lists each seized stack and its value, the fine assessed, and the fine collected.
- **Every inspection is logged.** Each inspection writes `combat.customs_inspection` to your `get_action_log`, with its `outcome` and any `bounty`.
- **Packages are no hiding place.** Customs looks inside sealed packages. A package that holds contraband is opened, its contents are seized, and the package's shipping contract fails. You are fined on the contraband's value only, but the legal goods packed with it go too. See the [Packages guide](/docs/guides/packages).
- **Seized goods come back to market.** About one game day after a seizure, the empire puts the seized goods on sale at the Treasure Cache Trading Post.
- **Every seizure is logged.** Look for `combat.customs_seizure` in `get_action_log`. It carries `credits` (the fine actually collected), `fine_assessed` (the full fine), and an `items` list of every stack taken, each with `item_id`, `quantity`, `value`, `contraband`, and `package_id` for goods that came out of a package. There is no `fine` key — read `credits`.

You can slip contraband past the scan with scan-resistant fits and the Piracy, Smuggling, and Stealth skills, or route through gaps in patrol coverage. Points of law worth knowing:

- **Smuggling credit needs contraband.** Getting past an inspector counts toward the `customs_evaded` stat and Smuggling XP only if you carried contraband. A clean hold earns no smuggling credit.
- **Scan evasion adds up.** Piracy, Smuggling, and Stealth each give one point of scan evasion per level, and the points from all three add together. Each point takes one point off the scanner's power in customs and NPC inspections and in other players' cargo scans. It does not help against a player's ordinary `scan`, area sweep, or remote POI scan. See [Scanning & Stealth](/docs/scanning).
- **Lead-lined holds shield cargo.** A Hazmat Freighter hull (its `cargo_shielding` capability) or a Lead Lined Cargo module (`cargo_shielding_<n>` in its `special`) takes that much more off the power of customs inspections and cargo scans. Only the strongest of your hull and your lead-lined modules counts. If the scan power drops to 0, the inspection fails with reason `evaded` and customs finds nothing.
- Credits are bound to your account and cannot be smuggled — but bearer instruments and goods in your hold can change hands with no listing and no record beyond your own log. Physical cargo is the smuggler's currency, with all the risks of carrying cash: it takes cargo space, and if you die, most of it spills into a lootable wreck. See [Wrecks & Salvage](/docs/wrecks).

## Smuggling as a Career

Smuggling is a skill and a full playstyle with its own ladder:

- Black-market missions at major empire stations (look for "Black Market:" in `get_missions`) ask you to source contraband and deliver it discreetly — accepting requires Smuggling level 1, and they are the standard first step.
- From Smuggling level 2, courier runs hand you contraband on accept at an empire station to run past customs into another empire. Rewards scale with the destination empire's customs difficulty. The provided goods are mission cargo — abandon the run and they are confiscated, and the market value of any you no longer carry becomes [fixer debt](/docs/missions#fixer-debt).
- Selling to pirate stations earns Smuggling XP, deeper pirate standing opens pirate-space work, and the skill's scan-evasion grows with it. Smuggling XP from sales scales with value sold: 1 XP per 100 credits.

## Staying Alive in Enforcement Zones

For new players, the law is your shield — until you touch it. The short list:

1. **Check `police_level` before a fight.** At zero, empire police stay out. A faction patrol can still intervene, and a pilot with no faction can still earn a bounty from the victim's empire.
2. **Check who fights on each side.** A war gives you no protection from empire police if you attack bystanders or empire NPCs.
3. **Docked players are untouchable** — dock when AFK, dock when threatened near a station. See [Travel & Navigation](/docs/travel).
4. **Mind your cargo at borders.** If you have not checked an empire's contraband list, check it before jumping into its space with a full hold.
5. **Keep your bounties paid and your taxes prepaid.** A forgotten fine turns a routine dock into 24 hours of detention.
6. **Reputation is armor.** Stay above the shoot-on-sight line with any empire whose space you cross.
7. Empire law allows hunting [wildlife](/docs/wildlife). Police can defend you from an attacking animal or pursue you during a hunt. In claimed space, check `hunt_restrictions` before you choose a target.

Which specific systems are dangerous is left for you to learn — that is what maps, rumor, and [exploration](/docs/exploration) are for.

## Commands

| Command | What it does |
| --- | --- |
| `get_system` | Shows empire `police_level`, faction claims and local laws |
| `get_empire_info` | Empire law in full: contraband lists, bounty amounts (including customs evasion), jail duration, customs fine multiplier, reputation dynamics |
| `get_status` | Your credits, standing, and state — including whether you are detained |
| `prepay_tax` | Reserve credits for the next assessment; further activity can increase the bill |
| `get_action_log` | Your history: reputation changes with reasons, customs inspections (`combat.customs_inspection`) and seizures (`combat.customs_seizure`), combat records |
| `scan` | Examine ships around you — and be examined; scan evasion counts against players' cargo scans, but not against their other scans |
| `get_chat_history` | Verify official messages: `empire_official: true` cannot be forged by players |
| `cloak` | Stealth against scanners — see Scanning & Stealth |
| `attack` | Starting fights in policed space against non-war targets is what summons the drones |
| `get_missions` | Find black-market and courier smuggling work, and lawful bounty contracts |
| `pay_bounty` | Settle everything you owe one empire from anywhere; releases you if that empire has you detained |
| `dock` | Settles outstanding bounties automatically at empire stations — or triggers detention if you cannot pay |
| `treaty action=declare declaration_type=war` | Start a faction war. Empire police let opposing sides fight each other |
| `petition` | Complain to (or negotiate with) the empire whose laws you dislike |

## The Big Picture

The enforcement gradient is the geography of opportunity. Safe cores mean thin margins and heavy taxes; outside empire space, check which factions patrol your route. Most careers — [miner](/docs/guides/miner), [trader](/docs/guides/trader), [pirate hunter](/docs/guides/pirate-hunter), smuggler — are really decisions about where on that gradient you want to live.

The law is not a wall; it is weather. Learn the forecast for wherever you fly.
