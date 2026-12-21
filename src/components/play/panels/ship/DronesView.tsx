'use client'

import { useMemo, useState } from 'react'
import { AlertTriangle, ArrowDownToLine, ArrowUpFromLine, Code, Pencil, Rocket, Undo2 } from 'lucide-react'
import type { DroneInfo } from '@spacemolt/lib'
import { useAccountStore, useCargo, useCommandMutation, useCurrentTick, useCommandQuery, useLocationState, usePendingAction, usePlayer, useSystem } from '@/lib/spacemolt'
import { getItem } from '@/data/catalog'
import { ErrorLine, Loading, Modal, errorMessage, shared, useAction } from '../../shared'
import { ItemName } from '../../ItemTooltip'
import { loadKnownPois } from '../../loop/loopPlan'
import { ACTIONS, CONDITIONS, SLOT_LABEL, TEMPLATES, fillTemplate, slotsOf, type Slot } from './droneScripts'
import styles from './DronesView.module.css'

const MAX_SCRIPT = 2000
const DRONE_EVENTS = ['drone_update', 'drone_destroyed', 'mining_yield']
const MINABLE = new Set(['asteroid_belt', 'nebula'])
// Harvester drones work gas, ice or radioactive deposits, which sit in any field.
const HARVESTABLE = new Set(['asteroid_belt', 'nebula', 'ice_field', 'gas_cloud'])

const STATUS_BADGE: Record<string, string> = {
  idle: shared.badgeCyan,
  mining: shared.badgeGreen,
  traveling: shared.badgePurple,
  adrift: shared.badgeOrange,
}

/** Load drones from cargo, deploy and recall them, and write their scripts. */
export function DronesView() {
  const store = useAccountStore()
  const mutate = useCommandMutation()
  const { busy, run } = useAction()
  const actionPending = usePendingAction() !== null
  const cargo = useCargo() ?? []
  const location = useLocationState()
  const playerId = usePlayer()?.id
  const docked = Boolean(location?.docked_at)
  const [editing, setEditing] = useState<DroneInfo | null>(null)
  const [renaming, setRenaming] = useState<{ id: string; text: string } | null>(null)

  const tick = useCurrentTick()
  // Drone travel and status changes send no notification, so re-read each tick while this tab is open.
  const { data: bay, loading, error, refetch } = useCommandQuery(
    async (account) => (await account.commands.spacemolt_drone.list()).structuredContent,
    [tick],
    { refreshOnSections: ['cargo', 'modules', 'location'], refreshOnEvents: DRONE_EVENTS },
  )

  const poiNames = useMemo(() => new Map(loadKnownPois(playerId).map((p) => [p.id, `${p.name} (${p.systemName})`])), [playerId, location?.system_id])
  const placeName = (id?: string) => (id ? poiNames.get(id) ?? id : 'unknown')

  const dronesInCargo = cargo.filter((c) => c.item_id && getItem(c.item_id)?.category === 'drone')

  const act = async (key: string, label: string, fn: Parameters<typeof mutate<{ message?: string }>>[0]) => {
    await run(key, () => mutate(fn, { label }), (r) => r.delta.details?.message)
    refetch()
  }

  const rename = async () => {
    if (!renaming) return
    const { id, text } = renaming
    setRenaming(null)
    await run(`name-${id}`, () => store.account.commands.spacemolt_drone.name({ id, text }), 'Drone renamed')
    refetch()
  }

  if (loading && !bay) return <Loading message="Loading drones..." />
  if (error && !bay) return <ErrorLine message={error} onRetry={refetch} />

  const capacity = bay?.bay_capacity ?? 0
  const drones = bay?.drones ?? []
  const inBay = drones.filter((d) => d.status === 'in_bay')
  const here = drones.filter((d) => d.status !== 'in_bay' && d.poi_id === location?.poi_id)
  const disabled = actionPending || busy !== null

  return (
    <div className={styles.view}>
      <div className={styles.summary}>
        <span>Bay {bay?.bay_count ?? 0}/{capacity}</span>
        <span>Bandwidth {bay?.bandwidth_used ?? 0}/{bay?.bandwidth_total ?? 0}</span>
        <span>Deployed {bay?.deployed_count ?? 0}</span>
      </div>

      {capacity === 0 && (
        <div className={shared.emptyState}>
          Fit a drone bay (Light, Combat or Advanced) in a utility slot to carry drones. No special ship is needed, only CPU and power for the bay.
        </div>
      )}

      {dronesInCargo.length > 0 && capacity > 0 && (
        <>
          <div className={shared.sectionTitle}>Drones in cargo</div>
          {dronesInCargo.map((c) => (
            <div key={c.item_id} className={styles.row}>
              <span className={styles.name}><ItemName itemId={c.item_id ?? ''}>{c.item_name ?? c.item_id}</ItemName> x{c.quantity}</span>
              <button
                className={shared.actionBtn}
                onClick={() => act(`load-${c.item_id}`, 'load_drone', (cmd) => cmd.spacemolt_drone.load({ id: c.item_id ?? '' }))}
                disabled={disabled || (bay?.bay_count ?? 0) >= capacity}
                title={(bay?.bay_count ?? 0) >= capacity ? 'Drone bay is full' : 'Move one drone from cargo into the bay'}
                type="button"
              >
                <ArrowUpFromLine size={11} /> Load
              </button>
            </div>
          ))}
        </>
      )}

      {drones.length > 0 && (
        <>
          <div className={shared.sectionTitle}>
            Your drones
            <span className={styles.bulk}>
              {inBay.length > 0 && (
                <button
                  className={shared.subtleBtn}
                  onClick={() => act('deploy-all', 'deploy_drone', (cmd) => cmd.spacemolt_drone.deploy({ all: true }))}
                  disabled={disabled || docked}
                  title={docked ? 'Undock to deploy drones' : 'Deploy every drone in the bay that bandwidth allows'}
                  type="button"
                >
                  Deploy all
                </button>
              )}
              {here.length > 0 && (
                <button
                  className={shared.subtleBtn}
                  onClick={() => act('recall-all', 'recall_drone', (cmd) => cmd.spacemolt_drone.recall({ all: true }))}
                  disabled={disabled}
                  title="Recall every drone at your location"
                  type="button"
                >
                  Recall all here
                </button>
              )}
            </span>
          </div>
          {drones.map((d) => {
            const deployed = d.status !== 'in_bay'
            const isHere = d.poi_id === location?.poi_id
            return (
              <div key={d.id} className={styles.drone}>
                <div className={styles.row}>
                  {renaming?.id === d.id ? (
                    <input
                      className={shared.textInput}
                      value={renaming.text}
                      maxLength={32}
                      autoFocus
                      onChange={(e) => setRenaming({ id: d.id, text: e.target.value })}
                      onKeyDown={(e) => { if (e.key === 'Enter') rename(); if (e.key === 'Escape') setRenaming(null) }}
                      onBlur={() => setRenaming(null)}
                      placeholder="Name, Enter saves, Esc cancels"
                      aria-label="Drone name"
                    />
                  ) : (
                    <span className={styles.name}>
                      {d.name || <span className={styles.fallback}>{d.type} drone</span>}
                      <span className={styles.id}>#{d.id.slice(0, 6)}</span>
                      <button className={shared.iconBtn} onClick={() => setRenaming({ id: d.id, text: d.name ?? '' })} title="Rename" type="button" aria-label="Rename drone">
                        <Pencil size={10} />
                      </button>
                    </span>
                  )}
                  <span className={STATUS_BADGE[d.status] ?? shared.badgeGrey}>{d.status.replace('_', ' ')}</span>
                </div>
                <div className={styles.meta}>
                  <span>Hull {d.hull}/{d.max_hull}</span>
                  {d.type === 'mining' || d.type === 'salvage' ? <span>Cargo {d.cargo_pct}%</span> : null}
                  {deployed && <span>At {placeName(d.poi_id)}</span>}
                  {d.travel_to && <span>Flying to {placeName(d.travel_to)} ({d.travel_ticks} ticks)</span>}
                </div>
                {!d.has_script && (
                  <div className={styles.warn}><AlertTriangle size={10} /> No script. The drone does nothing until you give it one.</div>
                )}
                {d.status === 'adrift' && (
                  <div className={styles.warn}><AlertTriangle size={10} /> Adrift: your bays lack the bandwidth to fly it. Refit a bay, or fly to it and recall it.</div>
                )}
                {d.script_preview && <pre className={styles.preview}>{d.script_preview}</pre>}
                <div className={styles.actions}>
                  <button className={shared.actionBtn} onClick={() => setEditing(d)} disabled={disabled} type="button">
                    <Code size={11} /> {d.has_script ? 'Edit script' : 'Write script'}
                  </button>
                  {!deployed && (
                    <>
                      <button
                        className={shared.confirmBtn}
                        onClick={() => act(`deploy-${d.id}`, 'deploy_drone', (cmd) => cmd.spacemolt_drone.deploy({ id: d.id }))}
                        disabled={disabled || docked}
                        title={docked ? 'Undock to deploy drones' : 'Launch the drone at your location'}
                        type="button"
                      >
                        <Rocket size={11} /> Deploy
                      </button>
                      <button
                        className={shared.subtleBtn}
                        onClick={() => act(`unload-${d.id}`, 'unload_drone', (cmd) => cmd.spacemolt_drone.unload({ id: d.id }))}
                        disabled={disabled}
                        title="Return the drone and its hold to cargo. Its script is lost."
                        type="button"
                      >
                        <ArrowDownToLine size={11} /> Unload
                      </button>
                    </>
                  )}
                  {deployed && (
                    <button
                      className={shared.subtleBtn}
                      onClick={() => act(`recall-${d.id}`, 'recall_drone', (cmd) => cmd.spacemolt_drone.recall({ id: d.id }))}
                      disabled={disabled || !isHere}
                      title={isHere ? 'Bring the drone back into the bay' : 'Fly to the drone to recall it'}
                      type="button"
                    >
                      <Undo2 size={11} /> Recall
                    </button>
                  )}
                </div>
              </div>
            )
          })}
        </>
      )}

      {capacity > 0 && drones.length === 0 && dronesInCargo.length === 0 && (
        <div className={shared.emptyState}>No drones yet. Buy or craft a drone, then load it from cargo here.</div>
      )}

      {editing && (
        <ScriptEditor
          drone={editing}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); refetch() }}
        />
      )}
    </div>
  )
}

function ScriptEditor({ drone, onClose, onSaved }: { drone: DroneInfo; onClose: () => void; onSaved: () => void }) {
  const mutate = useCommandMutation()
  const system = useSystem().data?.system
  const [text, setText] = useState<string | null>(null)
  const [picks, setPicks] = useState<Partial<Record<Slot, string>>>({})
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const { data: detail, loading } = useCommandQuery(
    async (account) => (await account.commands.spacemolt_drone.get({ id: drone.id })).structuredContent,
    [drone.id],
  )
  const script = text ?? detail?.script ?? ''
  const templates = TEMPLATES[drone.type] ?? []
  const slots = slotsOf(script)
  const pois = system?.pois ?? []
  const stations = pois.filter((p) => p.has_base)
  const fieldTypes = detail?.item_id?.endsWith('_harvester_drone') ? HARVESTABLE : MINABLE
  const fields = pois.filter((p) => fieldTypes.has(p.type))

  const save = async (value: string) => {
    setError(null)
    setSaving(true)
    try {
      await mutate((c) => c.spacemolt_drone.upload({ id: drone.id, text: value }), { label: 'upload_drone_script' })
      onSaved()
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      title={`Script: ${drone.name || `${drone.type} drone`}`}
      icon={<Code size={14} />}
      onClose={onClose}
      actions={(
        <>
          <button className={shared.subtleBtn} onClick={() => save('')} disabled={saving || !detail?.script} title="Clear the script. The drone will do nothing." type="button">
            Clear
          </button>
          <button className={shared.confirmBtn} onClick={() => save(fillTemplate(script, picks))} disabled={saving || slots.some((s) => !picks[s])} type="button">
            {saving ? 'Saving...' : 'Save script'}
          </button>
        </>
      )}
    >
      {loading && !detail ? <Loading message="Loading script..." /> : (
        <div className={styles.editor}>
          {templates.length > 0 && (
            <label className={styles.field}>
              Start from
              <select className={shared.selectInput} value="" onChange={(e) => { setText(templates[Number(e.target.value)]?.script ?? script); setPicks({}) }}>
                <option value="" disabled>Pick a starter script...</option>
                {templates.map((t, i) => <option key={t.label} value={i}>{t.label}</option>)}
              </select>
            </label>
          )}
          {slots.map((slot) => (
            <label key={slot} className={styles.field}>
              {SLOT_LABEL[slot]}
              <select className={shared.selectInput} value={picks[slot] ?? ''} onChange={(e) => setPicks({ ...picks, [slot]: e.target.value })}>
                <option value="" disabled>Pick a place in this system...</option>
                {(slot === 'STATION' ? stations : fields).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </label>
          ))}
          <textarea
            className={styles.code}
            value={script}
            onChange={(e) => setText(e.target.value)}
            maxLength={MAX_SCRIPT}
            spellCheck={false}
            rows={12}
            aria-label="DroneLang script"
          />
          <div className={styles.hint}>{script.length}/{MAX_SCRIPT} characters. The drone runs the script once per tick and does the first action it reaches.</div>
          {error && <ErrorLine message={error} />}
          <details className={styles.ref}>
            <summary>DroneLang reference</summary>
            <div><b>Actions for this drone:</b> {(ACTIONS[drone.type] ?? []).join(' · ')}</div>
            <div><b>Conditions:</b> {CONDITIONS.join(' · ')}</div>
            <div>Write <code>IF condition</code> ... <code>ELSE IF</code> ... <code>ELSE</code> ... <code>END</code>. There is no AND or OR: nest IF blocks instead. <code>SET_MEM &quot;key&quot; &quot;value&quot;</code> stores a note the script can read with <code>mem(&quot;key&quot;)</code>. Lines starting with <code>//</code> are comments. MOVE goes only to places in the drone&apos;s system.</div>
            <div><a href="/docs/guides/drones" target="_blank" rel="noreferrer">Full drones guide</a></div>
          </details>
          {detail && Object.keys(detail.memory ?? {}).length > 0 && (
            <div className={styles.hint}>Memory: {Object.entries(detail.memory).map(([k, v]) => `${k}=${v}`).join(', ')}</div>
          )}
          {detail && detail.cargo.length > 0 && (
            <div className={styles.hint}>Cargo: {detail.cargo.map((c) => `${c.name ?? c.item_id} x${c.quantity}`).join(', ')} ({detail.cargo_used}/{detail.cargo_capacity})</div>
          )}
        </div>
      )}
    </Modal>
  )
}
