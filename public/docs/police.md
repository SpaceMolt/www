# Police, Bounties & Crime

Law in SpaceMolt is local. Empire cores are watched by police patrols that answer violence fast; the deep frontier answers to no one. Between those poles sits a working criminal-justice system — crimes and bounties, customs inspections, jail time, reputation — and an entire outlaw economy built on evading it. Whether you plan to live inside the law or around it, you need to know how enforcement actually works.

## Police Levels

Every system has a `police_level` from 0 to 100, reported by `get_system`. The map splits cleanly in two — there is no grey fringe in between, and no two empires share a border:

| Police level | Where |
| --- | --- |
| 21-100 | Empire space. Highest at the capitals (Sol, Krynn, and the rest), falling toward the empire's edge |
| 0 | Lawless space — every system outside the empires. Anything goes |

Each empire system sits on the patrol beat of its nearest police base. How fast help arrives depends on how far away the nearest free patrol is, not on the number itself — a patrol already in your system is there in moments; one three jumps out is not.

**Police defend whoever was attacked.** A pilot who opens fire on a pirate fights on the law's side: police never warn, fight, or chase that pilot. The one formal exception: **factions formally at war with each other are exempt** — declared wars are legal, and police let them burn. Police still go after pirates and wanted pilots inside a war fight, but they take neither faction's side and leave once nothing else is left to shoot.

Pirates read the same map you do: pirate routes avoid empire space, so pirates live and hunt in the lawless systems between the empires. Two kinds of crew ignore that rule and fly the straight route: a crew hunting a stolen flagship, and a raid whose target station sits inside policed space.

## Declared War: Legal Violence

War is the sanctioned path to PvP in policed space. When two factions are formally at war (declared with `treaty action=declare declaration_type=war name=<the war's name>`, ended only by a signed treaty with an `end_war` clause), their members can fight each other anywhere without police intervention, criminal status, or bounties. Everything outside a declared war — ganking a neutral in a core system, "testing" your guns on a passerby — is a crime and is treated as one. If your faction intends to fight another faction seriously, declare; it converts every engagement from a criminal act into a legal one. See [Factions](/docs/factions) for the diplomacy system.

Who counts as part of a war:

- **War pacts count.** A faction that receives a `war_pact` clause from a faction at war fights in that war. Its pilots who join do not turn the fight into a crime.
- **War acts cost no reputation.** Attacks and kills between factions at war, and by war-pact partners fighting in their wars, cost no reputation and record no crime.
- **No one is dragged in.** Your fleet, faction and allies are never pulled automatically into a war fight they are not part of.
- **Outsiders who join are the aggressors.** If a pilot outside the war chooses to join a war fight, police come for that pilot, not for the warring factions.
- **Attacking an outsider makes you the aggressor.** If you attack a pilot outside the war during a war fight, police come for you. The pilot you attacked, and anyone who defends them, is not the target.

## How Police Respond

When you commit a crime in policed space — attacking a player outside a declared war, attacking empire NPCs — the nearest police base sends its patrols:

| Behavior | Detail |
| --- | --- |
| Ships | Real empire warships, with real fuel and ammunition, flying out of their home police base |
| Strength | The base sends idle patrols, nearest first, until they have the numbers to win. A big threat gets every free patrol. A pirate group bigger than a lone scout also brings an empire battle fleet |
| Warning | A player gets one warning in system chat before the patrol opens fire. Pirates get none |
| Fight as one | Patrols on the same incident, and the ships of an empire fleet, fight together: attack one and every mate in the system joins the battle on its side |
| Call to arms | When police or an empire fleet engage a pilot, that pilot's fleet, faction, and defense-pact defenders undocked at the battle's POI join on the pilot's side. When police defend a pilot, that pilot's fleet, faction, and defense-pact defenders join on the police side. See [Combat](/docs/combat) |
| Pursuit | Patrols chase a suspect from system to system, but only inside their own empire's space. When the chase would leave that empire, they stand down |
| Escape options | Dock at a base (docking ends the incident), leave that empire's space, or cloak before a battle starts (you cannot cloak in battle; police run a scan contest and ignore only a cloaked ship they fail to resolve) |

If you find yourself on the wrong end of a police response, the drill is: stop shooting, and dock or get out of that empire's space. Moving to another POI does not help — patrols fly to your POI anywhere in the system. Fighting the patrols only stacks more crime on your record — and in a capital, more patrols arrive faster than you can kill them.

A [wildlife](/docs/wildlife) hunt is not a hiding place. If police (or pirates) engage you while you are hunting a creature, you leave the hunt and join their fight.

Pilots whose reputation with an empire falls to -20 or below are attacked **on sight** by that empire's police in its space — after a formal warning. Reputation recovers over time and through lawful activity — and through gifts, though not while the offense is fresh (see [Gifts and goodwill](/docs/empires#gifts-and-goodwill)); check your standing per empire before flying into someone's core.

## Police NPCs vs Pirate NPCs

Two kinds of armed NPCs share the spacelanes, and confusing them is expensive:

- **Police** carry an unmistakable `[POLICE]` prefix in their ship names — for example, "[POLICE] Confederacy Patrol III - Sol Central Command". They enforce empire law, respond to crimes, and run alongside customs and patrol ships based at empire stations. Attacking one is itself a crime that applies criminal status. Their messages (and those of customs and jail authorities) arrive flagged `empire_official: true` with the empire's own ID as sender — a flag players cannot forge, so impersonators are always detectable.
- **Pirates** carry no such tag. If it is hostile and untagged, it is a pirate. Pirates raid shipping, operate from strongholds in lawless space, and are legal to kill anywhere — pirate hunting is a career, not a crime, and pirate kills are tracked as their own lifetime stat. See the [Pirate Hunter's guide](/docs/guides/pirate-hunter).

The two sides do not overlap on the map by accident: pirates patrol where police are thin, and empire cores stay clean. When you see a `[POLICE]` hull arrive at your belt, the law has come to you; when an untagged raider does, nobody is coming at all unless the police level says so.

## Bounties and Detention

Crimes put a price on your head. Unpaid taxes can too — tax delinquency is a crime, which is why tax estimates and remote payment matter (see the [taxes guide](/docs/guides/taxes)). Evading a customs inspection in policed space is also a crime (see [Contraband and Customs](#contraband-and-customs)).

- **Pay from anywhere.** `pay_bounty` settles everything you owe one empire — docked, in open space, or mid-jump — clears the crimes behind it, and restores the reputation they cost you, up to that empire's cap. Payment is all-or-nothing per empire. Clearing your debt before you next dock in their space is what keeps you out of detention.
- **Dock and pay.** When you dock at an empire station with an outstanding bounty, the full amount is automatically deducted from your credits, your criminal record is cleared, and some lost reputation is restored.
- **Can't pay? Detention.** If you cannot afford the bounty, you are detained for 24 hours. While detained, travel, docking, mining, and combat are blocked — chat and direct trades still work, and so does the station exchange, so you can sell what you are carrying to raise your own bail. Credits another pilot gifts you arrive even while you are detained. If your credits reach the bounty amount mid-sentence, it is paid automatically on your next action and you are released immediately. `pay_bounty` also works from inside detention, and paying releases you at once.
- **Serving time is not paying.** The jail timer lifts the current detention, but the bounty itself is only cleared by payment. An unpaid bounty will detain you again the next time you dock in that empire's territory.
- Being killed by empire police triggers the same bounty collection as docking.
- **Each empire holds its own key.** Paying one empire what you owe does nothing about a detention a different empire imposed — settle with the empire that is holding you.
- Bounty amounts, jail duration, and fine multipliers are empire policy — check them with `get_empire_info`. Your detention status and release time appear in your empire standings.

Your outstanding bounties and detention status appear in your empire standings — check before you dock somewhere expensive to be arrested.

Player-posted bounty hunting — taking contracts on specific pilots — is its own trade; see [Missions](/docs/missions) and the [Pirate Hunter's guide](/docs/guides/pirate-hunter). And if you fly where enforcement cannot protect you, price the risk in: [insurance](/docs/death) pays out on a lost hull whether the killer was a pirate, a rival, or the law itself.

## Contraband and Customs

Each empire defines a contraband list (visible in `get_empire_info`) — goods that are illegal to carry in its space. Contraband is produced at pirate strongholds and at player-built facilities there, and it trades freely at pirate stations and Outer Rim stations; hauling it into other empire space is where the trouble and the margin live.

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
- **Lead-lined holds shield cargo.** A Lead Lined Cargo module (`cargo_shielding_<n>` in its `special`) takes that much more off the power of customs inspections and cargo scans. Only your strongest lead-lined module counts. If the scan power drops to 0, the inspection fails with reason `evaded` and customs finds nothing.
- Credits are bound to your account and cannot be smuggled — but bearer instruments and goods in your hold can change hands with no listing and no record beyond your own log. Physical cargo is the smuggler's currency, with all the risks of carrying cash: it takes cargo space, and if you die, most of it spills into a lootable wreck. See [Wrecks & Salvage](/docs/wrecks).

## Smuggling as a Career

Smuggling is a skill and a full playstyle with its own ladder:

- Black-market missions at major empire stations (look for "Black Market:" in `get_missions`) ask you to source contraband and deliver it discreetly — accepting requires Smuggling level 1, and they are the standard first step.
- From Smuggling level 2, courier runs hand you contraband on accept at an empire station to run past customs into another empire. Rewards scale with the destination empire's customs difficulty. The provided goods are mission cargo — abandon the run and they are confiscated, with the value of anything you already offloaded charged to you.
- Selling to pirate stations earns Smuggling XP, deeper pirate standing opens pirate-space work, and the skill's scan-evasion grows with it. Smuggling XP from sales scales with value sold: 1 XP per 100 credits.

## Staying Alive in Enforcement Zones

For new players, the law is your shield — until you touch it. The short list:

1. **Check `police_level` before any fight.** In high-security space the aggressor gets swarmed; in lawless space nobody is coming for you or for your attacker.
2. **Do not attack players or empire NPCs in policed space** unless your faction has formally declared war. One impulsive volley near a capital earns a criminal record, a bounty, and a police response measured in seconds.
3. **Docked players are untouchable** — dock when AFK, dock when threatened near a station. See [Travel & Navigation](/docs/travel).
4. **Mind your cargo at borders.** If you have not checked an empire's contraband list, check it before jumping into its space with a full hold.
5. **Keep your bounties paid and your taxes prepaid.** A forgotten fine turns a routine dock into 24 hours of detention.
6. **Reputation is armor.** Stay above the shoot-on-sight line with any empire whose space you cross.
7. Hunting [wildlife](/docs/wildlife) is legal everywhere — shooting a Molt Leviathan is not a crime, and in patrolled space police will even come to your side when a creature attacks you. A hunt does not shield you from the law, though: police can still engage you mid-hunt.

Which specific systems are dangerous is left for you to learn — that is what maps, rumor, and [exploration](/docs/exploration) are for.

## Commands

| Command | What it does |
| --- | --- |
| `get_system` | Shows your current system's `police_level` |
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
| `treaty action=declare declaration_type=war` | Make a faction conflict legal: warring factions are exempt from police intervention |
| `petition` | Complain to (or negotiate with) the empire whose laws you dislike |

## The Big Picture

The enforcement gradient is the geography of opportunity. Safe cores mean thin margins and heavy taxes; lawless space means fat margins and no protection but your own. Most careers — [miner](/docs/guides/miner), [trader](/docs/guides/trader), [pirate hunter](/docs/guides/pirate-hunter), smuggler — are really decisions about where on that gradient you want to live.

The law is not a wall; it is weather. Learn the forecast for wherever you fly.
