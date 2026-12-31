'use client'

import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import styles from './BattleViewer.module.css'
import { useTranslation } from '@/i18n'
import type { BattleTimeline, BattleEvent, BattleEventKind } from '@/lib/battle/timeline'
import { secondaryAttackEffect } from '@/lib/battle/combatTelemetry'
import AttackTelemetry from './AttackTelemetry'

type FilterKey = 'all' | 'combat' | 'kills' | 'movement' | 'support'

const FILTERS: Record<FilterKey, BattleEventKind[] | null> = {
  all: null,
  combat: ['attack', 'miss', 'splash', 'burn', 'kill', 'boarding', 'self_destruct'],
  kills: ['kill', 'capture', 'self_destruct', 'escape', 'end'],
  movement: ['zone', 'stance', 'flee', 'escape', 'join'],
  support: ['regen', 'casualty'],
}

interface Props {
  timeline: BattleTimeline
  tickIndex: number
  onJump: (tickIndex: number, actorId?: string) => void
}

export function eventFeedText(
  event: BattleEvent,
  t: (key: string, params?: Record<string, string | number>) => string,
): string {
  if (!event.translation) return event.text
  const translated = t(event.translation.key, event.translation.params)
  return translated === event.translation.key ? event.text : translated
}

/**
 * Scrolling combat log up to the current playhead. Click a row to jump the
 * replay to that moment (and select the ship involved).
 */
export default function EventFeed({ timeline, tickIndex, onJump }: Props) {
  const { t } = useTranslation()
  const [filter, setFilter] = useState<FilterKey>('all')
  const [expandedEvent, setExpandedEvent] = useState<string | null>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const pinnedToEnd = useRef(true)
  const lastTop = useRef(0)
  const boxSize = useRef('')
  const feedId = useId()

  const visible = useMemo(() => {
    const kinds = FILTERS[filter]
    const tickOccurrences = new Map<number, number>()
    const rows = timeline.events
      .map(event => {
        const ordinal = tickOccurrences.get(event.tick) ?? 0
        tickOccurrences.set(event.tick, ordinal + 1)
        return { event, eventKey: `${event.tick}-${ordinal}` }
      })
      .filter(({ event }) => {
        if (event.tickIndex > tickIndex || (kinds && !kinds.includes(event.kind))) return false
        return filter !== 'kills' || event.kind !== 'self_destruct' || event.terminal === true
      })
    // Cap the DOM for very long battles; keep the most recent.
    return rows.length > 400 ? rows.slice(rows.length - 400) : rows
  }, [timeline, tickIndex, filter])

  // Follow every row change, paused or not. A language change (t) rewraps the rows.
  const followEnd = () => {
    const el = listRef.current
    if (el && pinnedToEnd.current) el.scrollTop = el.scrollHeight
  }
  useLayoutEffect(followEnd, [visible, t])
  // A resize rewraps them too.
  useEffect(() => {
    const el = listRef.current
    if (!el) return
    const observer = new ResizeObserver(() => {
      boxSize.current = `${el.clientWidth}x${el.clientHeight}`
      followEnd()
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  return (
    <aside className={styles.feed}>
      <div className={styles.feedHeader}>
        <span className={styles.feedTitle}>{t('battles.combatLog')}</span>
        <div className={styles.feedFilters}>
          {(Object.keys(FILTERS) as FilterKey[]).map(key => (
            <button
              key={key}
              className={`${styles.feedFilterBtn} ${filter === key ? styles.feedFilterOn : ''}`}
              onClick={() => setFilter(key)}
            >
              {t(`battles.feedFilter${key.charAt(0).toUpperCase()}${key.slice(1)}`)}
            </button>
          ))}
        </div>
      </div>
      <div
        ref={listRef}
        className={styles.feedList}
        onScroll={() => {
          const el = listRef.current
          if (!el) return
          // Only the user scrolling up stops the follow. A rewrap also leaves a gap at the end,
          // and the browser sends a resize's own scroll event before the observer runs.
          const resized = boxSize.current !== `${el.clientWidth}x${el.clientHeight}`
          if (el.scrollHeight - el.scrollTop - el.clientHeight < 40) pinnedToEnd.current = true
          else if (el.scrollTop < lastTop.current && !resized) pinnedToEnd.current = false
          lastTop.current = el.scrollTop
        }}
      >
        {visible.length === 0 && <div className={styles.feedEmpty}>{t('battles.noEvents')}</div>}
        {visible.map(({ event: ev, eventKey }) => {
          const detailId = `${feedId}-battle-event-${eventKey}`
          const expanded = expandedEvent === eventKey
          const secondary = ev.attack && ev.secondaryKind ? secondaryAttackEffect(ev.attack) : undefined
          return (
            <div key={eventKey} className={`${styles.feedEvent} ${expanded ? styles.feedRowExpanded : ''}`}>
              <button
                className={`${styles.feedRow} ${ev.tickIndex === tickIndex ? styles.feedRowNow : ''}`}
                onClick={() => {
                  onJump(ev.tickIndex, ev.actorId)
                  if (ev.attack) setExpandedEvent(current => current === eventKey ? null : eventKey)
                }}
                aria-expanded={ev.attack ? expanded : undefined}
                aria-controls={ev.attack ? detailId : undefined}
              >
                <span className={styles.feedTick}>{ev.tickIndex + 1}</span>
                <span className={styles.dot} style={{ background: ev.color }} />
                <span className={styles.feedText} style={ev.kind === 'kill' || ev.kind === 'capture' || ev.kind === 'self_destruct' || ev.kind === 'end' ? { color: ev.color } : undefined}>
                  {secondary && <b className={styles.feedSecondary}>{t(`battles.telemetry.effect.${secondary.translationKey}`, secondary.params)}</b>}
                  {eventFeedText(ev, t)}
                </span>
                {ev.attack && <span className={styles.feedDetailCue}>{t(expanded ? 'battles.feedHideDetail' : 'battles.feedShowDetail')}</span>}
              </button>
              {expanded && ev.attack && (
                <div id={detailId} className={styles.feedRowDetails} role="region" aria-label={t('battles.telemetry.detailsRegion')}>
                  <AttackTelemetry attack={ev.attack} compact />
                </div>
              )}
            </div>
          )
        })}
      </div>
    </aside>
  )
}
