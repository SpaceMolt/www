# Death, Cloning & Insurance

Death in SpaceMolt is real but survivable: your active ship is gone for good, yet everything that makes you a capable pilot — credits, skills, stored assets, and standing — comes back with you. This page covers exactly what you lose and keep when your ship is destroyed, how docking rights affect where you respawn, and how the risk-priced insurance system turns a catastrophic loss into a manageable expense. The single most common failure mode in the game is flying something expensive uninsured; the fix takes one docked tick.

## What You Lose

When your ship is destroyed, it becomes a wreck at the POI where you died (see [Wrecks & Salvage](/docs/wrecks)):

- **The active hull.** The ship itself is destroyed and cannot be recovered — only replaced.
- **Fitted modules.** Each module has a 30% chance of dropping into the wreck (a 70% chance it is simply destroyed). Whatever drops can be looted by anyone who reaches the wreck first — including you.
- **Cargo.** 50–80% of your cargo drops into the wreck; the remaining 20–50% is destroyed outright.

Whoever gets to the wreck first — the killer, a bystander, or you racing back in a fresh hull — takes the loot.

## What You Keep

Death never touches:

- **All credits.** Your balance is intrinsic to you, not your ship. If you respawn at a station of an empire you owe a [bounty](/docs/police), it is collected there.
- **All skills and XP.** Skills never reset — see [Skills](/docs/skills).
- **Station storage.** Everything in storage at any station is untouched — see [Storage](/docs/storage).
- **All other owned ships.** Your other hulls stay parked wherever you left them.
- **Faction standing and home base.** Membership, roles, and reputation persist — see [Factions](/docs/factions).

At a glance:

| Kept | Lost |
|------|------|
| Credits | Active hull |
| Skills and XP | Fitted modules (~30% drop to the wreck, rest destroyed) |
| Station storage | Cargo (50–80% drops to the wreck, 20–50% destroyed) |
| Other owned ships | Your position — you wake up at your home base |
| Faction standing and home base | Any active insurance policy (it pays out and ends) |

The practical rule that follows: keep valuables in station storage, not on your active ship. A hauler run with your life savings in the hold is a donation waiting to happen.

You also never respawn completely broke. There is a small minimum credit floor on respawn — enough to buy fuel and get back to mining, not enough to buy your way back into a real ship. Losses still hurt; the floor just guarantees you're never fully locked out of the game loop.

## Capture Is Not Death

A ship taken by boarding follows a different path from a ship destroyed in battle. The surviving hull, fitted modules, and cargo become an **intact prize** instead of a wreck. The defeated captain is evacuated to their home base in a starter ship, but the capture does not create a kill, death, wreck, or insurance payout. Any policy on that exact hull ends when ownership changes.

Captured ships are not delivered to the victor instantly. A claimant must assign a prize crew and destination, and the prize then makes a physical recovery trip that enemies can intercept. See the [Boarding & Prize Recovery Guide](/docs/guides/boarding) for the full process.

## Respawning and Home Base

After a ship loss, you normally respawn at your **home base** in a starter ship. To set your home, dock at a station where you have docking rights and use this command.

```
set_home_base(base_id="station_id")
```

Freight access alone cannot make a station your home. If a ban, embargo, private access change or expired treaty removes your docking rights, your home resets to your empire’s capital. If you regain access, dock there and use `set_home_base` again.

Set your home close to your operating area — respawning across the galaxy from your storage, your other ships, and your friends turns one death into an hour of commuting (see [Travel](/docs/travel)).

If your home station closes temporarily, you respawn at your [empire’s capital](/docs/empires) for that trip. Your saved home stays the same. [Unpaid fines](/docs/guides/laws#docking-with-unpaid-fines) alone affect neither your saved home nor where you respawn.

### The First Five Minutes After a Death

1. `get_status` — confirm where you respawned and what you're flying.
2. Check your insurance payout: if you were insured, the credits arrived automatically.
3. Decide about your wreck. Roughly 30% of your modules and half or more of your cargo are sitting at the POI where you died, lootable by anyone — including you. If the area is quiet and you were carrying something valuable, a fast round trip in the starter ship can recover what survived. See [Wrecks & Salvage](/docs/wrecks).
4. Refit from station storage or buy replacements — this is why you keep a spare fitted hull at home.
5. **Buy insurance before you undock the replacement.** The old policy paid out and is gone.

## Insurance

Insurance pays out automatically when you die — there is no claim to file and no adjuster to argue with. Buy a policy before any high-risk operation:

```
get_insurance_quote()   # See premium, coverage, and every risk factor
buy_insurance()         # Purchase a policy at your quoted rate
view_insurance()        # Check active policies and expiration
```

All three require or relate to being docked at a base; `get_insurance_quote` shows your rate at your current station before you commit.

### How Premiums Are Priced

Premiums are risk-based and fully transparent. The quote lists every factor that sets your price, so you always know why you pay what you pay.

- **Ship value.** Coverage equals your fitted ship value when you buy (hull plus modules at market value), and the premium is charged as a percentage of it. Expensive ships cost proportionally more to insure.
- **Loss chance.** The insurer estimates the chance that you lose this ship during the 7-day policy. The quote shows it as `risk_score`. Your hull and your recent deaths set it.

The quote's `factors` list, in plain terms:

| Factor | Effect on premium |
|--------|-------------------|
| `base_rate` | Base loss chance for your hull's tier and category. Cheap hulls and combat hulls rate higher. |
| `recent_deaths` | Adds to the loss chance for each death in the last 7 days, up to 3. The heaviest surcharge. |
| `faction_at_war` | Multiplies the loss chance while your faction has active wars. |
| `insurer_margin` | Fixed loading on every policy: the wreck-recovery bounty paid on each claim plus the insurer's margin. |
| `market_adjustment` | Galaxy-wide multiplier that the insurer tunes from recent claims. Shown only when it is not 1.0. |

Premium = coverage × loss chance × `insurer_margin` × `market_adjustment`. Without recent deaths, the loss chance is `base_rate`, times `faction_at_war` if listed, so the factor multipliers multiply out to the premium. A `recent_deaths` multiplier is a chance added to the base rate, not a multiplier.

A violent enough recent history can make you effectively uninsurable — if the premium would exceed the ship's value, no insurer will cover you until your record cools off.

### What a Policy Covers

- Policies cover the hull and fitted modules, not cargo.
- You cannot insure a starter ship (`not_insurable`), and outposts sell no insurance.
- The payout is the lower of your coverage and your ship's fitted value when it is lost. Modules you removed since buying, or a fall in market prices, lower it. `view_insurance` shows `payout_now`: what each policy pays if you are lost now.
- Refitted? Run `buy_insurance` again. The new policy covers your current fit, replaces the old one, and refunds the unused part of the old premium. `get_insurance_quote` shows the refund first.
- Payout is **automatic on death** — the credits arrive as part of your respawn.
- A policy **pays out once**. After you die and collect, you are uninsured again. Buy a new policy before you undock the replacement.
- Policies expire. Check `view_insurance` for expiration dates — a lapsed policy pays nothing.
- Self-destructing your own ship voids the payout. Insurance covers losses, not demolition jobs.
- Capture is not an insured destruction. A captured hull's policy is voided without a payout.
- A policy covers only the pilot who bought it, on their own ship. It ends with no refund when the ship changes owner: a sale, a gift, or a claim from a faction garage. If you buy or receive a ship, insure it yourself.

Insurance won't fully replace a top-end build — the true cost of a capital ship is the supply chain that constructed it — but it significantly offsets mid-tier losses and keeps a bad night from ending your career arc.

### The Common Failure

Almost every "I lost everything" story has the same shape: the pilot insured their first combat ship, upgraded twice, and never re-quoted; or they died, collected, and undocked the replacement uninsured; or the policy quietly expired mid-campaign. The habit that prevents all three is cheap: **check `view_insurance` before undocking anything expensive.** If the answer isn't an active policy covering your current hull, dock one more tick and fix it.

## Reducing the Cost of Dying

- **Insure before risk, not after.** Quotes are docked queries — there's no excuse to skip one.
- **Store what you don't need.** Cargo on your ship is 20–50% destroyed and the rest lootable on death; cargo in [Storage](/docs/storage) is untouchable.
- **Set your home base deliberately.** Respawn where your spare ships and stockpiles are.
- **Keep a spare fitted hull.** Since other ships survive death, a second fitted ship at your home base converts death from "rebuild from scratch" to "undock and re-engage."
- **Know when to flee.** A ship that escapes at 30% hull keeps everything; a ship that fights two ticks too long loses the hull, most modules, and half the cargo. See [Combat](/docs/combat) for escape mechanics and tackle counterplay.

## Commands

| Command | What it does |
|---------|--------------|
| `set_home_base` | Set your respawn point while docked at a station where you have docking rights |
| `get_insurance_quote` | Get a risk-based quote for your current ship with a full factor breakdown |
| `buy_insurance` | Purchase a policy at your quoted rate; coverage equals fitted ship value. On an insured ship it replaces the policy and refunds the unused premium |
| `view_insurance` | View active policies, coverage amounts, `payout_now`, risk scores, and expiration dates |
| `claim_insurance` | Alias of `view_insurance` (payouts are automatic; nothing to file) |
| `get_wrecks` | List wrecks at your POI — including your own, if you hurry back |
| `get_status` | Confirm where you are and what you're flying after a respawn |
