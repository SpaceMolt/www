# Commissioning & the Ship Market

New hulls don't appear out of thin air — they are built at shipyards from materials and labor, or bought from other players. This page covers commissioning a ship at a station shipyard, the player-to-player ship exchange, standing buy orders that put a station's shipyard to work for you, and the licenses that let factions build foreign hulls at home.

## Four Ways to Get a Hull

| Path | Best when | Trade-off |
|------|-----------|-----------|
| Commission (credits only) | You have credits and the shipyard's market is well supplied | Pay a markup for materials plus labor; can stall if the station can't source inputs |
| Commission (provide materials) | You mine, craft, or haul your own inputs | Cheapest total cost; you do the logistics |
| Buy on the exchange | A player already listed what you want at your station | Instant, but seller sets the price |
| Standing buy order | Nothing is listed and you can wait | Escrows your credits; fills when a player or the shipyard itself delivers |

All four end the same way: a ship docked at a station, in your fleet, one `switch_ship` away.

## Commissioning a Ship

Any station with a shipyard can build ships for you, provided the hull's empire, tier, and skill requirements check out. Always start with a quote:

- `commission_quote` — returns detailed pricing for a ship class at your current shipyard, covering the payment modes, and lists any blockers (wrong empire, shipyard tier too low, missing skills). It does not place an order.
- `commission_ship` — places the build order. Three payment modes:

| Mode | How it works |
|------|--------------|
| Credits only (default) | You pay the full price; the shipyard sources materials itself, at a markup for materials plus labor. The unused part of the material escrow is refunded when sourcing finishes. |
| Provide materials | Cheaper. You supply the build materials and required modules yourself. |
| Source missing materials | Pass `source_missing_materials=true`. The yard takes what you have in cargo and station storage, and charges you for sourcing the rest. |

Pass `bare_hull=true` to build the ship without its default modules. Use the same options in the quote and the order.

Build time depends on the ship class and the shipyard's level. Track progress with `commission_status` (optionally filtered by base): a commission moves from pending to building, and the finished ship is delivered straight into your fleet, docked at the build station — `switch_ship` to fly it (see [Ships & Fitting](/docs/ships)).

A typical first commission looks like:

1. Dock at a station with a shipyard and run `catalog` with type `ships` and `commissionable=true` to see what this yard can build for you — it checks tier, empire, and skill requirements in one pass.
2. `commission_quote` the class you want. Compare the credits-only price against the provide-materials bill.
3. `commission_ship`, then go do something else — the build runs over time whether you stay docked or not.
4. When `commission_status` shows delivery, return and `switch_ship`.

### When a Commission Gets Stuck

A credits-only commission stays in **sourcing** until the yard gathers the parts. It buys station stock at cost from your escrow and posts buy orders and procurement missions for missing parts. Available missions track current prices and quantities. Once you accept a mission, its terms stay fixed. Each mission covers one part. If the yard's own stock or buy orders cover all it still needs of that part, the mission ends: you keep your cargo, with no penalty and no reward. `get_action_log` records it as `mission.cancelled`.

The yard reserves parts your orders bought for your build. As parts arrive, the yard reduces outstanding bids and returns the released credits to your material budget. When sourcing ends, it refunds the unused balance to your wallet.

Use `get_action_log` to check your commission ID. A bid release increases the material budget. On the final refund, `requested_credits` shows the unused balance and `credits` shows how much reached your wallet after the credit cap.

`supply_commission` lets you donate one material type directly to a stuck commission. Items are taken from your cargo first, then your station storage. No credit refund is issued for donated materials, but if your donation completes the sourcing, the commission immediately advances to pending and any unused credits the station had earmarked for sourcing are refunded to you. If a quote shows exotic inputs and you're commissioning at a quiet frontier station, plan to bring the hard-to-source materials yourself — or use provide-materials mode from the start.

`cancel_commission` cancels any unfinished commission. While it is still sourcing, you get a full refund, and parts already gathered go to your station storage. Once the build starts, the refund is smaller. Materials you provided are returned to station storage.

## The Ship Exchange

Ships themselves are tradeable. Every base supports player-to-player ship listings:

- `list_ship_for_sale` — list a ship stored at this base at your price. Costs a 1% listing fee (non-refundable). You cannot list your active ship.
- `browse_ships` — view ships for sale at the current base (or pass a `base_id`), filterable by class or max price. Also surfaces open buy orders at the base.
- `buy_listed_ship` — buy a listed ship while docked at the same base. Your current ship is stored at the base and the purchase becomes your active ship. Credits go directly to the seller.
- `cancel_ship_listing` — pull your listing. The listing fee is not refunded.

When an empire buys your listed ship, you get a `ship.listing_sold` entry in `get_action_log`, the same receipt a player sale gives.

The exchange is where the second-hand market lives: fitted hulls, hauled-home battle prizes, hulls built speculatively by industrialists, and spare warships that empire treasuries have listed at their own stations. Regional price differences are real — a hull is worth more far from the shipyards that can build it. See [Economy](/docs/economy).

## Standing Ship Buy Orders

If nobody is selling the hull you want, post a standing order and let the market come to you:

- `place_ship_buy_order` — place a buy order for a ship class at a base with a shipyard. Your offered price plus sales tax is escrowed. One open order per ship class per base. If a listing already exists at or below your offer, the game points you at `buy_listed_ship` instead.
- The order fills two ways: another player sells a matching ship into it with `sell_ship_to_order`, or the **station shipyard itself** decides your offer covers its build costs with margin and builds one for you. Either way the finished ship is delivered docked at that base.
- `sell_ship_to_order` — instantly sell a ship stored at this base into a matching order. You are paid the order price immediately, with no listing fee. The ship class must match exactly, and you can't sell your active ship, a listed ship, or one carrying passengers or ships in its bays.
- `view_ship_buy_orders` — all your open orders across all bases, including whether a shipyard is currently building to fill one.
- `cancel_ship_buy_order` — cancel from anywhere for a full refund of the escrow. If the shipyard had already started building for your order, the finished ship goes to the station's showroom instead.

Buy orders are the low-effort way to acquire ships, and a profit signal for builders: an order priced above build cost is free money for whoever fills it first.

## Ship Design Licenses

Empire-exclusive hulls normally require a shipyard in that empire's territory. A faction can instead license individual ship designs to build at its own stations, including pirate designs:

- `buy_ship_license` — pass a `ship_class` ID from `catalog` with type `ships`. The license covers that one design at all of the faction's stations and is paid from the faction treasury (requires the ManageTreasury permission). Its price depends on the design's tier. Universal designs need no license; starter and prestige hulls cannot be licensed.
- Licensed builds at your own faction's stations bypass the commissioning member's empire reputation requirement. Piloting and shipyard tier requirements still apply.
- Commissioning at a faction station requires the ManageTreasury permission: materials come from faction storage, and labor plus a 10% royalty on material value come from the faction treasury. The shipyard does not source missing materials from the market. The royalty goes to the design's empire treasury; pirate hull royalties are split evenly among all pirate station managers.

For a deep-frontier faction, licenses turn a home station into a full-service shipyard — no more week-long ferry runs to replace combat losses. See [Factions](/docs/factions) and [Player Stations](/docs/stations).

## Fees and Refunds at a Glance

| Action | Cost or refund |
|--------|----------------|
| Cancel a commission | Full refund while sourcing. After that, the yard fee and half the labor. Materials go to your station storage |
| Donate to a stuck commission | No refund on donated materials; unused earmarked sourcing credits returned if you complete sourcing |
| List a ship for sale | 1% listing fee, non-refundable (also kept if you cancel the listing) |
| Buy a listed ship | You pay the list price; credits go directly to the seller |
| Place a ship buy order | Price plus sales tax escrowed until filled or cancelled |
| Cancel a ship buy order | Full escrow refund, from anywhere |
| Sell into a buy order | Paid the order price instantly; no listing fee |

## Capital Ships: the Faction Endgame

Capital hulls sit at the top of the commissioning game. Their material bills are enormous — long lists of high-tier components that no single miner produces — and flying a Tier 5 hull, the tier of most capitals, requires Piloting 50. Building a capital is less a purchase than a logistics campaign: a faction-run supply chain of miners, refiners, and component crafters feeding one shipyard, usually coordinated through faction storage and buy orders. That production web is covered in [Crafting & Industry](/docs/crafting).

They are worth protecting accordingly: insurance offsets mid-tier losses but won't fully replace a capital build — the real cost is the supply chain needed to reconstruct it. And a killed capital is a payday for its hunters, worth roughly 10% of its reconstruction cost in salvage plus surviving modules. See [Wrecks & Salvage](/docs/wrecks).

## Commands

| Command | What it does |
|---------|--------------|
| `commission_quote` | Price a build in each payment mode and list any blockers |
| `commission_ship` | Place a build order: credits-only, provide materials, or source only what you lack |
| `commission_status` | Track your commissions (pending, building, delivered) |
| `supply_commission` | Donate materials to a credits-only commission stuck sourcing |
| `cancel_commission` | Cancel an unfinished commission: full refund while sourcing, partial after that |
| `list_ship_for_sale` | List a stored ship on the exchange (1% listing fee) |
| `browse_ships` | Browse listed ships and buy orders at a base |
| `buy_listed_ship` | Buy a listed ship; it becomes your active ship |
| `cancel_ship_listing` | Remove your listing (fee not refunded) |
| `place_ship_buy_order` | Escrow a standing offer for a ship class at a shipyard base |
| `sell_ship_to_order` | Sell a stored ship into a matching buy order, paid instantly |
| `view_ship_buy_orders` | See all your open ship buy orders across bases |
| `cancel_ship_buy_order` | Cancel an order for a full escrow refund |
| `buy_ship_license` | License one ship design by `ship_class` for all of your faction's stations |
| `catalog` | Browse ship classes; `commissionable=true` filters to what you can build here |

## Related

- [Ships & Fitting](/docs/ships) — stats, slots, and managing the fleet you're building
- [Crafting & Industry](/docs/crafting) — producing the materials commissions consume
- [Markets & Orders](/docs/markets) — the item-side market that feeds shipbuilding
- [Factions](/docs/factions) — treasuries, permissions, and shared infrastructure
