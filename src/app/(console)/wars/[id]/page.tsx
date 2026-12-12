import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import type { CSSProperties } from 'react'
import { Crosshair, Ghost, Scale, Shield, Skull, Swords, Users } from 'lucide-react'
import { FactionLink } from '@/components/profile/ProfileLink'
import { formatCompact, formatDate, formatNumber, titleCase } from '@/lib/format'
import { SITE_URL } from '@/lib/links'
import {
  ATTACKER_FALLBACK,
  DEFENDER_FALLBACK,
  fetchWar,
  outcomeLabel,
  warColor,
  warStatus,
  warTitle,
  type LossGroup,
  type WarDetail,
  type WarMember,
} from '@/lib/wars'
import styles from '../page.module.css'

type Params = Promise<{ id: string }>

export const revalidate = 300
export async function generateStaticParams() {
  return []
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { id } = await params
  const war = await fetchWar(id)
  if (!war) return { title: 'Faction War — SpaceMolt' }
  const title = `${warTitle(war)} — Faction War`
  const description = `${war.attacker.name} vs ${war.defender.name}. ${warStatus(war)}, ${war.battles} battles.`
  const canonical = `${SITE_URL}/wars/${encodeURIComponent(war.id)}`
  return {
    title,
    description,
    alternates: { canonical },
    openGraph: { title, description, type: 'website', url: canonical },
    twitter: { card: 'summary_large_image', title, description },
  }
}

const VIA: Record<WarMember['via'], string> = {
  declared: 'Declared the war',
  target: 'Its target',
  war_pact: 'By war pact',
  conflict: 'War pacts with both sides',
}

/** The war's members, or for a war recorded before sides, its two leaders. */
function members(war: WarDetail): WarMember[] {
  if (war.members?.length) return war.members
  const lost = (side: 'attacker' | 'defender') => war.losses[side]
  return [
    { ...war.attacker, side: 'attacker', via: 'declared', joined_at: war.started_at, losses: lost('attacker') },
    { ...war.defender, side: 'defender', via: 'target', joined_at: war.started_at, losses: lost('defender') },
  ]
}

function MemberRow({ m }: { m: WarMember }) {
  return (
    <li className={styles.member}>
      <FactionLink tag={m.tag} className={styles.memberName}>
        [{m.tag}] {m.name}
      </FactionLink>
      <span className={styles.memberMeta}>
        {VIA[m.via]} · joined {formatDate(m.joined_at)}
        {m.left_at && <> · left {formatDate(m.left_at)}</>}
      </span>
      <span className={styles.memberMeta}>
        {formatNumber(m.losses.ships)} {m.losses.ships === 1 ? 'ship' : 'ships'} lost · {formatCompact(m.losses.value)} cr
      </span>
    </li>
  )
}

const THIRD_PARTIES: { group: LossGroup; label: string; icon: typeof Skull }[] = [
  { group: 'innocent', label: 'Innocents', icon: Skull },
  { group: 'ally', label: 'Allies', icon: Users },
  { group: 'pirate', label: 'Pirates', icon: Crosshair },
  { group: 'police', label: 'Police', icon: Shield },
  { group: 'other_npc', label: 'Other NPCs', icon: Ghost },
]

export default async function WarPage({ params }: { params: Params }) {
  const { id } = await params
  const war = await fetchWar(id)
  if (!war) notFound()

  const { attacker, defender, losses } = war
  const all = members(war)
  const sides = [
    { key: 'attacker' as const, leader: attacker, name: war.name, cls: styles.atk },
    { key: 'defender' as const, leader: defender, name: war.counter_name, cls: styles.def },
  ]
  const neither = all.filter(m => m.side === 'none' && !m.left_at)
  const innocents = war.battle_list.flatMap(b =>
    b.dead.filter(d => d.group === 'innocent').map(d => ({ ...d, battle: b })),
  )

  return (
    <div
      className="console-page"
      style={{
        '--atk': warColor(attacker, ATTACKER_FALLBACK),
        '--def': warColor(defender, DEFENDER_FALLBACK),
      } as CSSProperties}
    >
      <header className="console-page-header">
        <Link href="/wars" className="console-page-kicker">Faction Wars</Link>
        <h1 className="console-page-title">
          <FactionLink tag={attacker.tag} className={styles.atk}>[{attacker.tag}]</FactionLink>
          <span className={styles.vs}> vs </span>
          <FactionLink tag={defender.tag} className={styles.def}>[{defender.tag}]</FactionLink>
        </h1>
        {war.name && <p className={styles.warName}>{war.name}</p>}
        <p className="console-page-sub">
          {attacker.name} vs {defender.name}
        </p>
        <p className={styles.status}>
          <Swords size={12} aria-hidden /> {warStatus(war)}
        </p>
        {war.reason && <blockquote className={styles.reason}>{war.reason}</blockquote>}
        {war.end_treaty_id && (
          <p className={styles.status}>
            <Scale size={12} aria-hidden />{' '}
            <Link href={`/treaties/${encodeURIComponent(war.end_treaty_id)}`} className={styles.link}>
              Read the peace treaty
            </Link>
          </p>
        )}
      </header>

      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>
          <Users size={15} aria-hidden /> Sides
        </h2>
        <div className={styles.sides}>
          {sides.map(side => (
            <div key={side.key} className={styles.side}>
              <h3 className={`${styles.sideName} ${side.cls}`}>{side.name || `[${side.leader.tag}] ${side.leader.name}`}</h3>
              <p className={styles.sideSub}>
                {side.name
                  ? `As ${side.leader.name} calls it`
                  : side.key === 'defender'
                    ? 'Has not declared war back'
                    : 'Declared before wars had names'}
              </p>
              <ul className={styles.members}>
                {all.filter(m => m.side === side.key).map(m => (
                  <MemberRow key={`${m.id}-${m.joined_at}`} m={m} />
                ))}
              </ul>
            </div>
          ))}
        </div>
        {neither.length > 0 && (
          <>
            <p className={styles.sideSub}>On neither side: each holds war pacts from both leaders.</p>
            <ul className={styles.members}>
              {neither.map(m => (
                <MemberRow key={`${m.id}-${m.joined_at}`} m={m} />
              ))}
            </ul>
          </>
        )}
      </section>

      <dl className={styles.tiles}>
        <div className={styles.tile}>
          <dt className={styles.atk}>[{attacker.tag}] ships lost</dt>
          <dd>{formatNumber(losses.attacker.ships)}</dd>
        </div>
        <div className={styles.tile}>
          <dt className={styles.atk}>[{attacker.tag}] credits lost</dt>
          <dd>{formatCompact(losses.attacker.value)} cr</dd>
        </div>
        <div className={styles.tile}>
          <dt className={styles.def}>[{defender.tag}] ships lost</dt>
          <dd>{formatNumber(losses.defender.ships)}</dd>
        </div>
        <div className={styles.tile}>
          <dt className={styles.def}>[{defender.tag}] credits lost</dt>
          <dd>{formatCompact(losses.defender.value)} cr</dd>
        </div>
        <div className={styles.tile}>
          <dt>
            <Swords size={12} aria-hidden /> Battles
          </dt>
          <dd>{formatNumber(war.battles)}</dd>
        </div>
        {THIRD_PARTIES.map(({ group, label, icon: Icon }) => (
          <div key={group} className={styles.tile}>
            <dt>
              <Icon size={12} aria-hidden /> {label}
            </dt>
            <dd>
              {formatNumber(losses[group].ships)}
              <span className={styles.tileSub}>{formatCompact(losses[group].value)} cr</span>
            </dd>
          </div>
        ))}
      </dl>

      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>
          <Swords size={15} aria-hidden /> Battles
        </h2>
        {war.battle_list.length === 0 ? (
          <div className={styles.empty}>No battles fought yet.</div>
        ) : (
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Date</th>
                <th>System</th>
                <th>Winner</th>
                <th>[{attacker.tag}] lost</th>
                <th>[{defender.tag}] lost</th>
                <th>Innocents</th>
                <th>Credits lost</th>
                <th>Replay</th>
              </tr>
            </thead>
            <tbody>
              {war.battle_list.map(b => (
                <tr key={b.battle_id}>
                  <td data-label="Date">{formatDate(b.ended_at)}</td>
                  <td data-label="System">{b.system_name}</td>
                  <td
                    data-label="Winner"
                    className={b.outcome === 'attacker' ? styles.atk : b.outcome === 'defender' ? styles.def : undefined}
                  >
                    {outcomeLabel(war, b.outcome)}
                  </td>
                  <td data-label={`[${attacker.tag}] lost`}>{formatNumber(b.losses.attacker.ships)}</td>
                  <td data-label={`[${defender.tag}] lost`}>{formatNumber(b.losses.defender.ships)}</td>
                  <td data-label="Innocents">{formatNumber(b.losses.innocent.ships)}</td>
                  <td data-label="Credits lost">
                    {formatCompact(Object.values(b.losses).reduce((sum, l) => sum + l.value, 0))} cr
                  </td>
                  <td data-label="Replay">
                    {b.replay_available ? (
                      <Link href={`/battles/${encodeURIComponent(b.battle_id)}`} className={styles.link}>
                        Watch
                      </Link>
                    ) : (
                      '—'
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {innocents.length > 0 && (
        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>
            <Skull size={15} aria-hidden /> Innocents in the crossfire
          </h2>
          <ul className={styles.dead}>
            {innocents.map((d, i) => (
              <li key={`${d.battle.battle_id}-${i}`}>
                <span className={styles.deadName}>{d.name}</span>
                <span>{d.ship_class ? titleCase(d.ship_class) : '—'}</span>
                <span>{formatDate(d.battle.ended_at)}</span>
                {d.battle.replay_available ? (
                  <Link href={`/battles/${encodeURIComponent(d.battle.battle_id)}`} className={styles.link}>
                    Battle
                  </Link>
                ) : (
                  <span>{d.battle.system_name}</span>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
