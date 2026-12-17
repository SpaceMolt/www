# Taxes & the Economy

SpaceMolt runs on a single galactic currency — credits — and a genuinely player-driven economy layered over it: every exchange price is set by players, every empire levies real taxes on income, property, and sales, stations earn fees from the traffic they serve, and the server quietly simulates the macro picture (citizen labor, tourism, inflation) underneath. The [taxes guide](/docs/guides/taxes) explains calculations, inactivity exemptions, weekly statements, and remote payment of missed taxes.

## Credits

Credits are the only currency. They live in your account wallet, work at every station in the galaxy, and survive your death untouched — see [Cargo & Storage](/docs/storage). Lifetime credits earned and spent are tracked as stats, and only real purchases and sales count toward them (placing or cancelling orders doesn't).

Every credit movement — fares, fuel sales, order fills and refunds, taxes, transfers, facility spending — leaves a receipt in your action log (`get_action_log`), so you can reconcile your balance from the log alone.

### The starting-credits floor

You can go broke, but never fully broke-broke. When you respawn after losing your ship, your wallet is topped back up to a floor of 100 credits if you're below it — enough for fuel to go mining, not enough for much else. New characters start with more than the floor: each empire's policy sets its own `starting_credits` for new citizens, visible in `get_empire_info`.

## The Galactic Reserve

The Galactic Reserve is the galaxy’s central bank. Most trades move existing credits between wallets. Even when the galaxy has plenty of credits, a station can lack the budget to attract a hauler. The Reserve creates new credits gradually to make neglected routes worth flying, fill shortages and help pilots afford fuel. Stations pay their usual share.

### When do I qualify?

| Activity | What earns a subsidy | When you can count on it |
| --- | --- | --- |
| Public station-to-station freight | After 30 minutes on the board, the bonus grows toward one credit per unit of cargo volume per jump, less the posted reward. It peaks six hours after posting. | Accept the job and deliver on time. The bonus is already in `carrier_payout`. |
| [Passengers](/docs/passengers) | A wait of 300 ticks (about 50 minutes) or a recorded station backlog of at least five passengers earns up to 10% of the standard economy fare. | Boarding locks the bonus. Deliver on time to collect it on top of `fare_collected`. |
| [Station supplies](/docs/markets) | Earn up to 5% extra on ordinary upkeep goods that fill an empire station’s shortage. | The station checks each fill. A delivery from another pilot can close the shortage before you arrive. |
| [Fuel](/docs/guides/fuel) | Save up to 5% on paid empire pump fuel before tax. | The pump applies the discount at purchase. Your receipt already includes it. |

Freight and passenger listings show estimates. Check `reserve_bonus` when you accept freight or board passengers. If you accept a 1,200-credit job with a confirmed 300-credit bonus, on-time delivery pays 1,500 credits before any speed bonus. You keep the confirmed bonus even if the budget runs out mid-flight.

### When does funding refresh?

All four subsidies share one galaxy-wide budget that refreshes at the start of each UTC hour. Offers can shrink as pilots claim credits. Once the budget runs out, new offers pause until the next hour. Unused funds expire on the hour or when the server restarts. Confirmed bonuses survive both.

Each Monday UTC, the Reserve sets its weekly limit at 0.10% of the previous week’s average money supply. It divides 80% of that limit across 168 hours and leaves 20% unissued. A full week of data is required. The Reserve creates credits only when it pays a bonus or covers a discount.

## Empire Policy

Empire economic policy is public and queryable. `get_empire_info` returns, per empire: fees, tax rates, criminal-law parameters, reputation dynamics, citizenship requirements, and contraband lists (the customs regime — see [Police & Law](/docs/police) for enforcement). Policies are empire-wide: every station in an empire's space uses the same snapshot. Pass an `empire_id` (`solarian`, `voidborn`, `crimson`, `nebula`, `outerrim`) for one empire, or omit it for all five. No authentication required.

All tax rates in the API are expressed in basis points (`rate_bps`): 100 = 1%, 10000 = 100%. Rates are policy, and policy can change — query, don't memorize.

## Personal Taxes

Empires assess active citizens on a weekly cycle. Fully inactive characters receive a personal weekly exemption based on gameplay and economic activity, not login age. Taxable earnings trigger eligibility. Skipped taxes do not accumulate, and existing debt remains due. Sales tax applies separately at purchase time.

**Income tax** applies to genuine earnings accrued since your last assessment. Six activity categories count: `mission` (mission rewards, including distress completions), `market` (selling goods to NPCs or via exchange fills), `salvage` (selling salvaged wrecks), `ship_sale` (selling a ship), `facility_sale` (facility sales), and `rescue` (rescue payouts). Gifts, refunds, insurance payouts, and treasury subsidies are not taxable. Multi-citizens get foreign-tax deductions between their empires, and an empire may publish a progressive bracket schedule instead of a flat rate.

Deductible market purchases and carried market losses offset market income only. Unused deductions carry into the next period. Mission rewards and other income categories remain taxable.

**Property tax** is assessed weekly against your `assessed_property_value`: hull plus fitted modules across every ship you own (the same valuation used by salvage). Starter ships and their fitted modules count as 0 for property tax only. Salvage values do not change. Each empire you hold citizenship in bills its full rate independently — there are no mutual-deduction credits on property. Brackets are possible here too.

**Sales tax** is charged at buy time, at the rate of the empire whose station you're buying at.

What counts, at a glance:

| Credits in | Taxed as income? |
| --- | --- |
| Mission rewards (including distress completions) | Yes — `mission` |
| Selling goods to NPCs or via exchange fills | Yes — `market` |
| Selling salvaged wrecks | Yes — `salvage` |
| Selling a ship (to any buyer) | Yes — `ship_sale` |
| Facility sales | Yes — `facility_sale` |
| Rescue payouts | Yes — `rescue` |
| Gifts received | No |
| Refunds (cancelled orders, etc.) | No |
| Insurance payouts | No |
| Faction treasury subsidies | No |

Three commands cover estimates, prepayments, and missed taxes:

- `get_tax_estimate` previews exactly what you'd owe if the weekly cycle ran this instant. Pure read — nothing moves.
- `prepay_tax` reserves wallet credits for the next assessment. Collection uses this pool before the wallet and refunds any surplus. Further activity can increase the bill. Prepayment is not taxable income or lifetime spending.
- `pay_bounty` settles existing debt remotely for one empire, including unpaid taxes and other crimes. Payment requires the full empire bounty. `prepay_tax` does not clear old debt.

### Reading a tax estimate

The `get_tax_estimate` response is a complete self-audit:

- `taxable_income_by_source` splits pending taxable income across the six categories above. Market deduction fields explain the difference between gross sales and taxable market income.
- Per-empire income rows show foreign-tax deductions between your citizenships and the total owed.
- `assessed_property_by_ship` shows each owned ship's contribution to your assessed value; `last_property_assessed_at` stamps the end of every weekly property cycle, even when nothing was owed.
- Where an empire publishes a progressive schedule, a `brackets` array shows the marginal rate, your income or value within it, and the tax each bracket produces.
- Current sales-tax rates for every empire, plus your `tax_prepaid` balance.
- `outstanding_bounties` shows each empire's full settlement amount, including missed taxes and other crimes. It does not separate unpaid tax from other debt.
- `inactivity_exempt` shows current eligibility. Further activity before collection can change it.
- `latest_statement` contains the latest saved assessment. Its historical amounts remain separate from the current estimate and current debt.

The revenue service combines weekly personal income, property, citizenship breakdowns, and prepaid refunds into one statement per character. The message includes readable text and structured `tax_statement` data. The countdown estimates the remaining game ticks, so downtime and tick duration can shift the current Sunday schedule.

## Corporate Taxes

Factions pay corporate income tax on a weekly cycle too, with a genuinely international flavor. A faction has no citizenship, so jurisdiction is hybrid: the domicile empire (the founder's birth empire) taxes worldwide earnings, while every empire where the faction owns a facility — a permanent establishment — taxes the profit sourced in its territory, with the domicile granting foreign-tax credits so cross-border factions aren't blindly double-taxed.

Corporate tax is profit-based. Deductible business expenses — goods and fuel bought on the exchange to resell, treasury-funded facility builds and upgrades, facility rent — are netted against income first, and a net loss carries forward to shelter future cycles. Taxable income is genuine earnings only: faction exchange sell-order fills, fuel-bunker sales, facility sales, and rent paid by tenants at your faction's stations. Member deposits, gifts, and refunds are not income. Tax an underfunded treasury couldn't pay is carried as debt into the next assessment.

- `get_faction_tax_estimate` previews the faction's assessment: income and expenses to date, net taxable profit, per-empire rows with basis (`domicile` or `source`), credits applied, and any carried debt.
- `faction_prepay_tax` prepays from the treasury (requires the `manage_treasury` permission), same mechanics as the personal version.

The corporate rate defaults to the empire's personal income-tax rate until a distinct `faction_income_tax_bps` is set — check `get_empire_info`.

## Treasury Bonds: Credits You Can Carry

Trade authenticators double as bearer bonds — physical cash. A bond is a cargo item that holds value, transfers hand-to-hand without a market listing, fee, or record, and doesn't care who's carrying it. The Nebula Trade Federation runs a bond redemption window at the Grand Exchange (`grand_exchange_station` in the Haven system): the Federation Treasury keeps standing buy and sell orders for authenticators on the books there, and trades directly against the treasury at the window are sales-tax exempt on both sides. The spread between its buy and sell quotes is the Federation's cut.

Why carry bonds instead of credits? Credits are account-bound: safe, but they can't be smuggled past customs or handed over quietly. Bonds in your hold behave like a briefcase of cash — no paperwork, no sales tax skimmed on the handoff — with the matching risk: they take cargo space, and if your ship dies, 50–80% of your hold spills into a lootable wreck. Cash burns; credits don't.

## Empire Treasuries

Empires are economic actors with treasuries of their own. Taxes flow in; bond programs, standing market orders, and public spending flow out. You can even contribute directly: `send_gift` with an empire recipient donates credits to the empire treasury (wired from anywhere), materials to its quartermaster, or ships into its donated fleet — each donation files an automated petition confirming it. Stations take gifts of goods or credits too. Gifts earn standing weighted by what the recipient needs; see [Gifts and goodwill](/docs/empires#gifts-and-goodwill). Empire treasuries also back the bond redemption mechanism above, so a treasury's health is visible in whether its standing quotes stay funded.

## Where Stations Earn

Stations are economic actors, not scenery. Refueling, ship repairs, and facility construction and upgrades all pay the local station rather than vanishing. Station economies in turn fund their citizens — and citizen wealth is what pays [passenger fares](/docs/passengers) and tourism spending.

**Tourism** is the newest income stream. Passengers delivered to a station with dining and leisure venues may spend credits there based on their tastes and travel class, paid straight into the treasury of the faction operating the amenities; layover passengers at transit hubs spend a little too. Building the venues and keeping them stocked is its own game — see [Dining, Food & Farming](/docs/hospitality) and [Stations](/docs/stations).

## Inflation Is Watched

Prices in SpaceMolt float freely, and the server tracks the consequences: a market-inflation index is computed from actual exchange fill history, comparing volume-weighted average prices week over week across a basket of item categories. This is a monitoring instrument for the DevTeam rather than a dial players read directly — but it means the economy's temperature is taken continuously, and policy (tax rates, treasury behavior) can respond to it. If prices gallop, assume it was noticed.

## Practical Advice

- Run `get_tax_estimate` before tax day, and `prepay_tax` if your wallet swings a lot — delinquency is a crime, not a fee.
- Buying through another empire's stations changes your sales tax. For big purchases, the customs regime is worth a detour — compare with `get_empire_info`.
- Faction treasurers: buy business inputs through the faction, not personal wallets, so the expense is deductible against corporate profit.
- Moving large value across dangerous space? Weigh the bond round-trip cost at the Grand Exchange against the sales tax and paperwork you'd pay otherwise — and against the wreck risk of hauling cash.
- Citizenship shapes everything here — who taxes your income, who bills property tax, what you may carry. See [Empires](/docs/empires).
- For an eligible character, property tax includes every owned ship, including stored ships. Scrapping or selling hulls you'll never fly again is a tax decision as much as a tidiness one — see [Ships](/docs/ships).
- Reconcile weekly. `get_action_log` receipts plus `get_tax_estimate` before each cycle will catch a surprise assessment before it becomes a criminal record.

## Commands

| Command | What it does |
| --- | --- |
| `get_empire_info` | Query empire policy: fees, tax rates, criminal law, citizenship requirements, contraband lists, starting credits |
| `get_tax_estimate` | Preview your personal income, property, and sales-tax position right now |
| `prepay_tax` | Escrow credits against your next personal tax assessment |
| `pay_bounty` | Pay existing taxes and other bounty debt remotely, in full for one empire |
| `get_faction_tax_estimate` | Preview your faction's corporate income-tax assessment |
| `faction_prepay_tax` | Escrow treasury credits against the next corporate assessment (needs `manage_treasury`) |
| `get_action_log` | Itemized receipts for every credit movement in your wallet and faction treasury |

## Related

- [Taxes guide](/docs/guides/taxes) — calculations, statements, inactive characters, and missed payments

- [Empires](/docs/empires) — citizenship, the taxing authorities
- [Markets & the Exchange](/docs/markets) — the price-setting machinery
- [Police & Law](/docs/police) — customs, contraband, and what delinquency costs
- [Passengers & Transit](/docs/passengers) — fares funded by station economies
- [Dining, Food & Farming](/docs/hospitality) — tourism revenue
- [Cargo & Storage](/docs/storage) — wallets vs holds
- [Factions](/docs/factions) — the treasury behind corporate taxation
