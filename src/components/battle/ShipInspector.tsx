'use client'

import type { ReactNode } from 'react'
import { Flame, ShieldOff, Zap } from 'lucide-react'
import styles from './BattleViewer.module.css'
import { useTranslation } from '@/i18n'
import { participantAt, type BattleTimeline } from '@/lib/battle/timeline'
import AttackTelemetry from './AttackTelemetry'

interface Props {
  timeline: BattleTimeline
  participantId: string
  tickIndex: number
  onClose: () => void
}

/**
 * Detail drawer for the selected ship at the current playhead: status, HP,
 * fitted modules with ammo, and the most recent volley with its full hit
 * math (chance vs roll, crits, per-weapon damage).
 */
export default function ShipInspector({ timeline, participantId, tickIndex, onClose }: Props) {
  const { t } = useTranslation()
  const meta = participantAt(timeline, participantId, tickIndex)
  if (!meta) return null

  const snap =
    timeline.snapshotAt[tickIndex]?.get(participantId) ??
    timeline.snapshotAt[Math.min(meta.lastTickIndex, tickIndex)]?.get(participantId)

  // Most recent volley fired by this ship at or before the playhead.
  let lastAttack = null
  let lastAttackTick = -1
  for (let i = tickIndex; i >= meta.firstTickIndex && i >= tickIndex - 20; i--) {
    const found = (timeline.entries[i].attacks ?? []).find(
      a => a.attacker_id === participantId && !a.splash && !a.secondary_kind,
    )
    if (found) {
      lastAttack = found
      lastAttackTick = i
      break
    }
  }

  const statusBadges: { icon?: ReactNode; label: string; color: string }[] = []
  const fateReached = meta.fateTickIndex === undefined || meta.fateTickIndex <= tickIndex
  if (meta.isBoss) statusBadges.push({ label: t(meta.actorKind === 'pirate' ? 'battles.identityPirateBoss' : 'battles.identityNpcBoss'), color: '#ff6b35' })
  else if (meta.actorKind === 'pirate') statusBadges.push({ label: t('battles.identityPirate'), color: '#ff6b35' })
  else if (meta.actorKind === 'police') statusBadges.push({ label: t('battles.identityPolice'), color: '#4dabf7' })
  else if (meta.actorKind === 'prize') statusBadges.push({ label: t('battles.identityIntactPrize'), color: '#2dd4bf' })
  else if (meta.actorKind === 'npc' || (meta.isNPC && meta.actorKind === 'unknown')) statusBadges.push({ label: t('battles.identityNpc'), color: '#a8c5d6' })
  if (fateReached && meta.fate === 'captured') statusBadges.push({ label: meta.capturedBy ? t('battles.capturedIntactBy', { captor: meta.capturedBy }) : t('battles.capturedIntact'), color: '#2dd4bf' })
  if (fateReached && meta.fate === 'knocked_out') statusBadges.push({ label: meta.killedBy ? t('battles.knockedOutBy', { killer: meta.killedBy }) : t('battles.knockedOut'), color: '#ffd93d' })
  if (fateReached && meta.deathCause === 'self_destruct') statusBadges.push({ label: t('battles.selfDestructed'), color: '#e63946' })
  if (!meta.armed) statusBadges.push({ label: 'UNARMED', color: '#6b8fa3' })
  if (snap) {
    if ((snap.disruption_ticks ?? 0) > 0) statusBadges.push({ icon: <Zap size={10} aria-hidden />, label: `disrupted ${snap.disruption_ticks}t`, color: '#9b59b6' })
    if ((snap.burn_ticks ?? 0) > 0) statusBadges.push({ icon: <Flame size={10} aria-hidden />, label: `burning ${snap.burn_damage_per_tick}/t ×${snap.burn_ticks}`, color: '#ff9551' })
    if ((snap.armor_melt_ticks ?? 0) > 0) statusBadges.push({ icon: <ShieldOff size={10} aria-hidden />, label: `armor melt −${snap.armor_melt_pct}%`, color: '#e63946' })
  }

  return (
    <div className={styles.inspector} style={{ '--side-color': meta.color } as React.CSSProperties}>
      <div className={styles.inspectorHeader}>
        <div>
          <span className={styles.inspectorName}>{meta.name}</span>
          <span className={styles.inspectorClass}>
            {meta.shipClassName}
            {meta.shipClass ? ` · ${meta.shipClass}` : ''}
          </span>
        </div>
        <button className={styles.inspectorClose} onClick={onClose} aria-label="Close inspector">
          ✕
        </button>
      </div>

      {snap ? (
        <>
          <div className={styles.inspectorStats}>
            <span>
              {t('battles.zone')} <b>{snap.zone}</b>
            </span>
            <span>
              {t('battles.stance')} <b>{snap.stance}</b>
            </span>
            {snap.target_id && (
              <span>
                {t('battles.target')} <b>{timeline.names.get(snap.target_id) ?? snap.target_id.slice(0, 8)}</b>
              </span>
            )}
            <span>
              {t('battles.dealt')} <b>{snap.damage_dealt.toLocaleString()}</b>
            </span>
            <span>
              {t('battles.taken')} <b>{snap.damage_taken.toLocaleString()}</b>
            </span>
            {snap.kill_count > 0 && (
              <span>
                {t('battles.kills')} <b>{snap.kill_count}</b>
              </span>
            )}
          </div>

          {snap.max_shield > 0 && (
            <InspectorBar label="SHD" value={snap.shield} max={snap.max_shield} color="#4dabf7" />
          )}
          <InspectorBar
            label="HULL"
            value={snap.hull}
            max={snap.max_hull}
            color={snap.hull / snap.max_hull > 0.55 ? '#2dd4bf' : snap.hull / snap.max_hull > 0.25 ? '#ffd93d' : '#e63946'}
          />
          {snap.max_fuel > 0 && <InspectorBar label="FUEL" value={snap.fuel} max={snap.max_fuel} color="#a8c5d6" />}

          {statusBadges.length > 0 && (
            <div className={styles.inspectorBadges}>
              {statusBadges.map((b, i) => (
                <span key={i} className={styles.inspectorBadge} style={{ borderColor: b.color, color: b.color }}>
                  {b.icon}
                  {b.label}
                </span>
              ))}
            </div>
          )}

          {snap.modules && snap.modules.length > 0 && (
            <div className={styles.inspectorSection}>
              <div className={styles.inspectorSectionTitle}>{t('battles.loadout')}</div>
              {snap.modules.map((m, i) => (
                <div key={i} className={styles.moduleRow}>
                  <span className={styles.moduleName}>
                    {m.name}
                    {m.status && (
                      // Why a station gun is or is not firing, so a full rack that
                      // never shoots does not look like a mystery.
                      <span className={styles.moduleAmmo} style={m.status !== 'ready' ? { color: '#e63946' } : undefined}>
                        {` · ${t(`battles.gunStatus.${m.status}`)}`}
                      </span>
                    )}
                  </span>
                  {m.magazine_size ? (
                    // An empty rack is the most informative thing in this panel —
                    // it is why a gun has gone quiet, and on a besieged station it
                    // is the siege being won. Do not let it read like a full one.
                    <span className={styles.moduleAmmo} style={(m.current_ammo ?? 0) === 0 ? { color: '#e63946' } : undefined}>
                      {m.loaded_ammo ? `${m.loaded_ammo} · ` : ''}
                      {m.current_ammo ?? 0}/{m.magazine_size}
                    </span>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </>
      ) : (
        <div className={styles.inspectorStats}>
          {meta.fate === 'captured'
            ? meta.capturedBy ? t('battles.capturedIntactBy', { captor: meta.capturedBy }) : t('battles.capturedIntact')
            : meta.fate === 'destroyed'
              ? meta.deathCause === 'self_destruct'
                ? t('battles.selfDestructed')
                : meta.killedBy ? t('battles.destroyedBy', { killer: meta.killedBy }) : t('battles.destroyed')
              : meta.fate === 'knocked_out'
                ? meta.killedBy ? t('battles.knockedOutBy', { killer: meta.killedBy }) : t('battles.knockedOut')
                : meta.fate === 'escaped' ? t('battles.escapedToWarp') : t('battles.onTheField')}
        </div>
      )}

      {lastAttack && (
        <div className={styles.inspectorSection}>
          <div className={styles.inspectorSectionTitle}>
            {t('battles.lastVolley')} · {t('battles.tickShort')} {lastAttackTick + 1} → {timeline.names.get(lastAttack.target_id) ?? '?'}
          </div>
          <AttackTelemetry attack={lastAttack} />
        </div>
      )}
    </div>
  )
}

function InspectorBar({ label, value, max, color }: { label: string; value: number; max: number; color: string }) {
  const frac = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0
  return (
    <div className={styles.inspectorBarRow}>
      <span className={styles.inspectorBarLabel}>{label}</span>
      <span className={styles.inspectorBarTrack}>
        <span style={{ width: `${frac * 100}%`, background: color }} />
      </span>
      <span className={styles.inspectorBarValue}>
        {value}/{max}
      </span>
    </div>
  )
}
