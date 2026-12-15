'use client'

import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { ChevronDown, CircleMinus, Diamond, Scale } from 'lucide-react'
import { lawLabels, matchLawSystems, readLawSelection, type LawCodes, type LawScope, type LawSystem, type MapLaw } from '@/lib/mapLaws'
import { useVisiblePoll } from '@/lib/useVisiblePoll'
import styles from './LawFilter.module.css'

export function useMapLaws(scope: LawScope, systems?: LawSystem[], visible?: (id: string) => boolean) {
  const key = `sm-${scope}-laws`
  const [selected, setSelected] = useState<MapLaw[]>([])
  const [codes, setCodes] = useState<LawCodes | null>()
  const pending = useRef<AbortController | null>(null)
  // Recon always loads the codes: its system panel lists every law.
  const enabled = (selected.length > 0 || scope === 'recon') && !!systems

  useEffect(() => {
    try { setSelected(readLawSelection(scope, localStorage.getItem(key))) } catch { /* Storage disabled. */ }
  }, [key, scope])

  function select(next: MapLaw[]) {
    setSelected(next)
    try { localStorage.setItem(key, next.join(',')) } catch { /* Keep the session selection. */ }
  }

  async function refresh() {
    if (!enabled || pending.current) return
    const request = new AbortController()
    pending.current = request
    try {
      const res = await fetch('/api/map-laws', { signal: request.signal })
      if (!res.ok) throw new Error('Laws unavailable')
      const data: LawCodes = await res.json()
      if (!request.signal.aborted) setCodes(data)
    } catch {
      if (!request.signal.aborted) setCodes(null)
    } finally {
      if (request === pending.current) pending.current = null
    }
  }

  useEffect(() => {
    if (enabled) void refresh()
    else setCodes(undefined)
    return () => {
      pending.current?.abort()
      pending.current = null
    }
  }, [enabled])
  useVisiblePoll(refresh, 60_000)

  const matches = useMemo(() => matchLawSystems(systems ?? [], codes ?? {}, selected, visible),
    [systems, codes, selected, visible])
  const status = codes === null ? 'Laws unavailable' : codes === undefined ? 'Loading laws…'
    : matches.size === 0 ? 'No matching systems' : `${matches.size} system${matches.size === 1 ? '' : 's'}`
  return { scope, selected, select, matches, codes, status, unavailable: enabled && codes === null }
}

export function LawFilterControl({ laws }: { laws: ReturnType<typeof useMapLaws> }) {
  const { selected, select, status, scope, matches } = laws
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const id = useId()
  const play = scope === 'play'
  const active = selected.length > 0

  useEffect(() => {
    if (!play || !open) return
    function dismiss(event: PointerEvent) {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false)
    }
    document.addEventListener('pointerdown', dismiss)
    return () => document.removeEventListener('pointerdown', dismiss)
  }, [open, play])

  if (scope === 'map') {
    return (
      <div className={styles.public}>
        <button type="button" aria-pressed={active} className={styles.button}
          title="Highlight systems where a faction restricts entry. Treaty permits can apply."
          onClick={() => select(active ? [] : ['entry'])}>
          <CircleMinus size={15} aria-hidden /> Closed borders
          {active && matches.size > 0 && <span className={styles.count}>{matches.size}</span>}
        </button>
        {active && <span className={styles.note} role="status">{matches.size === 0 ? status : 'Permits can apply'}</span>}
      </div>
    )
  }

  return (
    <div ref={root} className={play ? styles.play : styles.recon}
      onKeyDown={event => {
        if (!open || event.key !== 'Escape') return
        event.stopPropagation()
        setOpen(false)
        trigger.current?.focus()
      }}>
      <button ref={trigger} type="button" className={styles.button} aria-expanded={open} aria-controls={id}
        data-active={active} onClick={() => setOpen(!open)}>
        <Scale size={14} aria-hidden /> {laws.unavailable ? status : 'Laws'}
        {active && !laws.unavailable && <span className={styles.count}>{selected.length}</span>}
        <ChevronDown size={12} aria-hidden />
      </button>
      {open && (
        <div className={styles.options} id={id} role="group" aria-label="Filter by faction law">
          <div className={styles.title}>Faction laws
            <button type="button" disabled={!active} onClick={() => select([])}>Clear</button>
          </div>
          {(Object.keys(lawLabels) as MapLaw[]).map(type => (
            <label key={type}>
              <input type="checkbox" checked={selected.includes(type)} onChange={event =>
                select(event.target.checked ? [...selected, type] : selected.filter(law => law !== type))} />
              {lawLabels[type]}
              {type === 'entry' ? <CircleMinus size={13} className={styles.red} aria-hidden /> : <Diamond size={12} aria-hidden />}
            </label>
          ))}
          <div className={styles.summary} role="status">{active ? status : 'Select laws to highlight'}</div>
          <p>Matches any selected law. Treaty permits can apply. Aggression also covers murder.</p>
        </div>
      )}
    </div>
  )
}
