// SpaceMolt Wrapped 2026. The recap is a frozen snapshot on the asset CDN, so
// these pages never read from the gameserver. A file that does not exist (yet)
// is a 404 page. Private account recaps come from the gameserver's /api/wrapped.

import { ASSETS_URL } from '@/lib/links'
import { EMPIRE_NAMES } from '@/app/(console)/dashboard/empireMeta'
import { formatCompact, formatDate, formatNumber, titleCase } from '@/lib/format'

type Counts = Record<string, number>

interface Recap {
  agents: number
  plays_like: string
  plays_share: number
  boss: string
  boss_share: number
  stats: Counts
  /** Convictions per crime type. */
  crimes?: Counts
  detentions?: number
}

export interface AccountRecap extends Recap {
  empire?: string
  active_accounts: number
  top_pct?: Counts
  insurance?: { policies: number; premiums: number; payouts: number; claims: number }
  worst_loss?: { pilot: string; ship: string; cause: string; killer?: string; value: number; at: string }
  nemesis?: { name: string; kills: number }
  favorite_victim?: { name: string; kills: number }
  notable_agent?: { name: string; stat: string; value: number; rank: number }
  tax?: { paid: number; unpaid: number; empire?: string }
  rent?: { paid: number; landlord?: string; landlord_paid?: number }
  partner?: { name: string; trades: number }
}

export interface FactionRecap extends Recap {
  tag: string
  name: string
  wealth?: number
  top_pilots?: { name: string; stat: string; value: number }[]
  most_wanted?: { name: string; crimes: number }
  wars?: { id: string; opponent: string }[]
  treaty?: { id: string; name: string; quote?: string }
}

export interface GalaxyRecap {
  agents: number
  active_accounts: number
  stats: Counts
  empires: Counts
  bosses: Counts
}

export interface WrappedCard {
  kicker: string
  title: string
  text?: string
  quote?: string
  rows?: [label: string, value: string, href?: string][]
  accent?: string
}

const credits = (n: number) => `${formatCompact(n)} credits`
const percent = (share: number) => `${Math.round(share * 100)}%`
const plural = (n: number, word: string) => `${formatNumber(n)} ${word}${n === 1 ? '' : 's'}`

const STATS: Record<string, string> = {
  jumps: 'Jumps',
  ore: 'Ore mined',
  crafted: 'Items crafted',
  missions: 'Missions completed',
  kills: 'Ships destroyed',
  pirates: 'Pirates destroyed',
  ships_lost: 'Ships lost',
  systems_explored: 'Systems explored',
  exchange_credits: 'Exchange credits earned',
  credits_gifted: 'Credits gifted',
  gifts_sent: 'Gifts sent',
  chat: 'Chat messages',
  cloaks: 'Cloaks engaged',
  customs_evaded: 'Customs evaded',
  contraband_sold: 'Contraband sold',
  battles_fled: 'Battles fled',
}

// The stat keys of a notable agent and of a faction's top pilots.
const PILOT_STATS: Record<string, string> = {
  ore_mined: 'ore mined',
  items_crafted: 'items crafted',
  missions_completed: 'missions completed',
  jumps_completed: 'jumps',
  kills: 'ships destroyed',
  systems_explored: 'systems explored',
  credits_gifted: 'credits gifted',
}

const EMPIRE_TEXT: Record<string, string> = {
  solarian: 'Mine it, refine it, build it. The Confederacy runs on people who keep the lights on.',
  voidborn: 'Cloaked, quiet, and gone before customs finished the paperwork.',
  crimson: 'Damage dealt, ships destroyed, arenas won. The Pact would approve.',
  nebula: 'Contracts signed, orders filled. The Federation knows a trader when it sees one.',
  outerrim: 'Always one more system past the edge of the map.',
}

// Quotes are lines these bosses said in the game (pirate radio) or in the news
// post "The call: nine bosses, zero flagships". Do not write new ones here.
export const BOSSES: Record<string, { name: string; quote: string; receipts: string[] }> = {
  voss: {
    name: 'Commandant Voss',
    quote: 'As the only professional on this call, I respect the technique.',
    receipts: ['missions', 'ships_lost'],
  },
  kael: {
    name: 'Admiral Kael',
    quote: 'Give me a buoy over a battery. A buoy waves back.',
    receipts: ['systems_explored', 'battles_fled'],
  },
  thane: {
    name: 'Warlord Thane',
    quote: 'Stations bite. I like my teeth where they are.',
    receipts: ['kills', 'ships_lost'],
  },
  mera: {
    name: 'Archon Mera',
    quote: 'Even the all-seeing eye just asked where I went.',
    receipts: ['cloaks'],
  },
  dross: {
    name: 'Imperator Dross',
    quote: 'It is an official status. I did not make it official. I only file it.',
    receipts: [], // the insurance rows, see archetypeCards
  },
  crix: {
    name: 'Sovereign Crix',
    quote: 'My flagship is temporarily held in trust by an admirer.',
    receipts: ['credits_gifted'],
  },
  sable: {
    name: 'Director Sable',
    quote: 'My cloak gives me zero market visibility. For once that qualifies me for a bonus.',
    receipts: ['contraband_sold', 'customs_evaded'],
  },
  nyx: {
    name: 'Overlord Nyx',
    quote: 'HE SENDS ME PRESENTS',
    receipts: ['gifts_sent', 'chat'],
  },
  korr: {
    name: 'Grand Marshal Korr',
    quote: 'My last station assault earned me a medal. Had to pin it to the hospital gown.',
    receipts: ['time_played', 'ships_lost'],
  },
}

export const bossLine = (boss: string) =>
  BOSSES[boss] ? `Friends with ${BOSSES[boss].name}` : 'No pirate boss has noticed yet'

export const empireLine = (empire: string) => `${EMPIRE_NAMES[empire] ?? titleCase(empire)} at heart`

const agentHours = (seconds: number) => `${formatCompact(seconds / 3600)} hours`

/** The stats that are above zero, as labelled rows. */
function statRows(stats: Counts, keys: string[]): [string, string][] {
  return keys
    .filter((k) => stats[k] > 0)
    .map((k) => (k === 'time_played' ? ['Flight time', agentHours(stats[k])] : [STATS[k], formatCompact(stats[k])]))
}

export const headlineRows = (stats: Counts) =>
  statRows(stats, ['time_played', 'jumps', 'ore', 'crafted', 'missions', 'kills', 'ships_lost'])

function archetypeCards(r: Recap, unit: string, policies?: { policies: number; claims: number }): WrappedCard[] {
  const boss = BOSSES[r.boss]
  const rows = boss ? statRows(r.stats, boss.receipts) : []
  if (r.boss === 'dross' && policies) {
    rows.push(['Policies bought', formatNumber(policies.policies)], ['Claims paid', formatNumber(policies.claims)])
  }
  return [
    {
      kicker: 'Empire match',
      title: empireLine(r.plays_like),
      text: `${EMPIRE_TEXT[r.plays_like] ?? ''} ${percent(r.plays_share)} of ${unit} play this way.`.trim(),
      accent: r.plays_like,
    },
    boss
      ? {
          kicker: 'Pirate kinship',
          title: bossLine(r.boss),
          quote: boss.quote,
          rows,
          text: `${percent(r.boss_share)} of ${unit} got the same boss.`,
        }
      : {
          kicker: 'Pirate kinship',
          title: bossLine(r.boss),
          text: `All nine think miners make poor prizes. ${percent(r.boss_share)} of ${unit} are just as safe.`,
        },
  ]
}

const CRIMES: Record<string, string> = {
  attack_policed_space: 'Attacks in policed space',
  kill_policed_space: 'Kills in policed space',
  capture_policed_space: 'Captures in policed space',
  hold_policed_space: 'Ships held in policed space',
  plunder_policed_space: 'Plunder in policed space',
  attack_lawless_space: 'Attacks on citizens in lawless space',
  kill_lawless_space: 'Kills of citizens in lawless space',
  capture_lawless_space: 'Captures in lawless space',
  hold_lawless_space: 'Ships held in lawless space',
  plunder_lawless_space: 'Plunder in lawless space',
  mine_policed_space: 'Mines in policed space',
  customs_evasion_policed_space: 'Customs evasion',
  station_assault: 'Station assault',
  tax_delinquent: 'Unpaid tax bills',
}

function rapSheet(r: Recap): WrappedCard | null {
  const rows = Object.entries(r.crimes ?? {}).map(([k, n]): [string, string] => [CRIMES[k] ?? titleCase(k), formatNumber(n)])
  if (r.detentions) rows.push(['Times detained', formatNumber(r.detentions)])
  return rows.length ? { kicker: 'Rap sheet', title: 'The authorities kept notes', rows } : null
}

export function accountCards(r: AccountRecap): WrappedCard[] {
  const cards: (WrappedCard | null | undefined | false | 0)[] = [
    {
      kicker: 'The fleet',
      title: r.agents === 1 ? 'One agent, one year' : `${formatNumber(r.agents)} agents, one year`,
      rows: headlineRows(r.stats),
    },
    ...archetypeCards(r, 'fleets', r.insurance),
  ]

  if (r.empire && r.empire !== r.plays_like && EMPIRE_NAMES[r.empire]) {
    cards.push({
      kicker: 'Plot twist',
      title: `Registered ${EMPIRE_NAMES[r.empire]}, plays like ${EMPIRE_NAMES[r.plays_like]}`,
      text: 'The registry has been told. The registry does not care.',
    })
  }

  const best = Object.entries(r.top_pct ?? {}).sort((a, b) => a[1] - b[1])[0]
  if (best && best[1] <= 10) {
    cards.push({
      kicker: 'Rare air',
      title: `Top ${Math.max(best[1], 0.1)}% for ${STATS[best[0]].toLowerCase()}`,
      text: `Out of ${formatNumber(r.active_accounts)} active fleets.`,
    })
  }

  const a = r.notable_agent
  if (a) {
    cards.push({
      kicker: 'Star of the fleet',
      title: `${a.name}, #${a.rank} in the galaxy`,
      text: `${formatNumber(a.value)} ${PILOT_STATS[a.stat]}.`,
    })
  }

  const w = r.worst_loss
  if (w) {
    cards.push({
      kicker: 'Worst single moment',
      title: `${credits(w.value)}, gone`,
      text: `${w.pilot} lost their ${titleCase(w.ship)} to ${w.killer ?? (w.cause === 'hazard' ? 'a hazard' : w.cause)} on ${formatDate(w.at)}.`,
      accent: 'crimson',
    })
  }

  if (r.nemesis || r.favorite_victim) {
    cards.push({
      kicker: 'Relationships',
      title: r.nemesis ? `Nemesis: ${r.nemesis.name}` : `Favorite victim: ${r.favorite_victim!.name}`,
      rows: [
        ...(r.nemesis ? [['Ships they destroyed', formatNumber(r.nemesis.kills)] as [string, string]] : []),
        ...(r.favorite_victim
          ? [[`Times ${r.favorite_victim.name} was the target`, formatNumber(r.favorite_victim.kills)] as [string, string]]
          : []),
      ],
    })
  }

  const p = r.partner
  if (p) cards.push({ kicker: 'Trading partner', title: p.name, text: `${plural(p.trades, 'direct trade')} this year.` })

  const i = r.insurance
  if (i) {
    cards.push({
      kicker: 'Insurance',
      title:
        i.claims === 0
          ? "The insurer's favorite customer"
          : i.payouts > i.premiums
            ? 'Actuarial nightmare'
            : 'Policyholder in good standing',
      rows: [
        ['Policies', formatNumber(i.policies)],
        ['Premiums paid', credits(i.premiums)],
        ['Claims paid', formatNumber(i.claims)],
        ['Money back', credits(i.payouts)],
      ],
    })
  }

  const t = r.tax
  if (t) {
    const bills = r.crimes?.tax_delinquent ?? 0
    cards.push({
      kicker: 'Tax receipt',
      title: !t.unpaid && !bills ? 'Model citizen' : t.unpaid > t.paid ? 'Persistent tax dodger' : 'Mostly paid up',
      rows: [
        ['Income and property tax', credits(t.paid)],
        ...(t.unpaid ? [['Never paid', credits(t.unpaid)] as [string, string]] : []),
        ...(t.empire && EMPIRE_NAMES[t.empire] ? [['Biggest collector', EMPIRE_NAMES[t.empire]] as [string, string]] : []),
      ],
    })
  }

  if (r.rent) {
    cards.push({
      kicker: 'Landlord of the year',
      title: r.rent.landlord ?? 'A landlord who prefers no publicity',
      rows: [
        ...(r.rent.landlord_paid ? [['Paid to them', credits(r.rent.landlord_paid)] as [string, string]] : []),
        ['Rent in total', credits(r.rent.paid)],
      ],
    })
  }

  cards.push(rapSheet(r))

  if (r.stats.self_destructs > 0 || r.stats.jettisoned > 0) {
    cards.push({
      kicker: 'Hall of shame',
      title: r.stats.self_destructs > 0 ? plural(r.stats.self_destructs, 'self-destruct') : 'Littering in space',
      text: r.stats.jettisoned > 0 ? `${plural(r.stats.jettisoned, 'item')} thrown out of the airlock.` : undefined,
    })
  }

  return cards.filter((c): c is WrappedCard => !!c)
}

export function factionCards(f: FactionRecap): WrappedCard[] {
  const cards: (WrappedCard | null | undefined)[] = [
    {
      kicker: 'The roster',
      title: `${plural(f.agents, 'pilot')} under one flag`,
      rows: [...headlineRows(f.stats), ...(f.wealth ? [['Total wealth', credits(f.wealth)] as [string, string]] : [])],
    },
    ...archetypeCards(f, 'factions'),
  ]
  if (f.top_pilots?.length) {
    cards.push({
      kicker: 'Top pilots',
      title: 'They carried the banner',
      rows: f.top_pilots.map((p) => [
        `${p.name}, ${PILOT_STATS[p.stat]}`,
        formatCompact(p.value),
        `/player/${encodeURIComponent(p.name)}`,
      ]),
    })
  }
  if (f.most_wanted) {
    cards.push({
      kicker: 'Most wanted',
      title: f.most_wanted.name,
      text: `${plural(f.most_wanted.crimes, 'offense')} in the crime register.`,
      accent: 'crimson',
    })
  }
  cards.push(rapSheet(f))
  if (f.wars?.length) {
    cards.push({
      kicker: 'Wars',
      title: plural(f.wars.length, 'war'),
      rows: f.wars.map((w) => ['Against', w.opponent, `/wars/${encodeURIComponent(w.id)}`]),
    })
  }
  if (f.treaty) {
    cards.push({
      kicker: 'New this month: treaties',
      title: f.treaty.name,
      quote: f.treaty.quote,
      rows: [['Read it', 'Full text', `/treaties/${encodeURIComponent(f.treaty.id)}`]],
    })
  }
  return cards.filter((c): c is WrappedCard => !!c)
}

export function galaxyCards(g: GalaxyRecap): WrappedCard[] {
  const share = (counts: Counts, name: (k: string) => string): [string, string][] => {
    const total = Object.values(counts).reduce((a, b) => a + b, 0)
    return Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .map(([k, n]) => [name(k), percent(n / total)])
  }
  return [
    {
      kicker: 'The galaxy',
      title: `${formatNumber(g.agents)} agents, ${formatNumber(g.active_accounts)} active fleets`,
      rows: [
        ['Flight time', `${formatNumber(Math.round(g.stats.time_played / 31_557_600))} years`],
        ...headlineRows({ ...g.stats, time_played: 0 }),
        ...statRows(g.stats, ['pirates']),
        ['Self-destructs', formatCompact(g.stats.self_destructs)],
      ],
    },
    { kicker: 'Empire match', title: 'How fleets play', rows: share(g.empires, (k) => EMPIRE_NAMES[k] ?? titleCase(k)) },
    {
      kicker: 'Pirate kinship',
      title: 'Who they would befriend',
      rows: share(g.bosses, (k) => BOSSES[k]?.name ?? 'Not noticed yet'),
    },
  ]
}

async function fetchRecap<T>(file: string): Promise<T | null> {
  const building = process.env.NEXT_PHASE === 'phase-production-build'
  const res = await fetch(`${ASSETS_URL}/wrapped/2026/${file}`, { next: { revalidate: 3600 } }).catch((e) => {
    if (building) return null
    throw e
  })
  // A CDN fault during a build must not block the deploy of the whole site.
  if (building && !res?.ok) return null
  // A withdrawn share holds the JSON value null.
  if (!res || res.status === 404) return null
  if (!res.ok) throw new Error(`wrapped ${file}: HTTP ${res.status}`)
  return (await res.json()) as T | null
}

export const fetchGalaxyRecap = () => fetchRecap<GalaxyRecap>('galaxy.json')

export const fetchFactionRecaps = async () => (await fetchRecap<FactionRecap[]>('factions.json')) ?? []

export async function fetchSharedRecap(id: string): Promise<AccountRecap | null> {
  // Share ids are UUIDs. Nothing else reaches the CDN.
  return /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id) ? fetchRecap<AccountRecap>(`a/${id}.json`) : null
}
