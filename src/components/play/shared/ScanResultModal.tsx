'use client'

import type { CreatureInfo, ScanContact, ScanResponse } from '@spacemolt/lib'
import { Radar } from 'lucide-react'
import { getItem } from '@/data/catalog'
import { titleCase } from '@/lib/format'
import shared from '../shared.module.css'
import { Modal } from './Modal'
import { Notes } from './Readout'

// These fields arrive before the corresponding generated client types.
type HuntTarget = (CreatureInfo | ScanResponse) & { hunt_restrictions?: string[] }
type ScanDetails = ScanResponse & {
  fitted?: { type_id: string; loaded_ammo_id?: string; current_ammo?: number }[]
}

export function HuntRestrictions({ target, name }: { target: HuntTarget; name?: string }) {
  const rules = target.hunt_restrictions
  if (!rules?.length) return null
  return <Notes warn notes={[`${name ? name + ' · ' : ''}Hunting restricted · ${rules.join(', ')}. You can defend against this creature if it attacks.`]} />
}

function scanRows(s: ScanContact | ScanDetails): [string, string][] {
  const creature = s.revealed_info?.includes('species')
  const rows: [string, string | number | undefined][] = [
    [creature ? 'Creature' : 'Pilot', s.username],
    ['Ship', s.ship_name],
    ['Class', s.ship_class && titleCase(s.ship_class)],
    ['Hull', s.hull],
    ['Shield', s.shield],
    ['Cloaked', s.cloaked === undefined ? undefined : s.cloaked ? 'Yes' : 'No'],
  ]
  if ('success' in s && s.success) {
    if (creature) {
      rows.push(['Owner', s.brand_faction], ['Ranch', s.brand_ranch])
    } else if (!s.swept && !s.poi_id && !s.mode) {
      if (!s.fitted?.length) rows.push(['Fitted', s.fitted ? 'None' : 'Unknown'])
      for (const mod of s.fitted ?? []) {
        const name = getItem(mod.type_id)?.name ?? titleCase(mod.type_id)
        const ammo = mod.loaded_ammo_id
        rows.push(['Fitted', ammo ? `${name} · ${mod.current_ammo} × ${getItem(ammo)?.name ?? titleCase(ammo)}` : name])
      }
    }
  }
  return rows.filter((r): r is [string, string | number] => r[1] !== undefined && r[1] !== '').map(([k, v]) => [k, String(v)])
}

const SCAN_FAILED: Record<string, string> = {
  evaded: 'Scan failed: the target evaded your sensors.',
  target_left: 'Scan failed: the target left, docked or boarded a carrier.',
  target_lost: 'Scan failed: the target cloaked beyond your sensors.',
  scanner_left: 'Scan failed: you left the POI, docked or boarded a carrier.',
}

export function ScanResultModal({ scan, onClose }: { scan: ScanDetails; onClose: () => void }) {
  const ships = [scan, ...(scan.contacts ?? [])].map(scanRows).filter((rows) => rows.length > 0)
  return (
    <Modal title="Scan results" icon={<Radar size={14} />} onClose={onClose}>
      {(scan.message || scan.description) && <p className={shared.listCardMeta}>{scan.message || scan.description}</p>}
      <HuntRestrictions target={scan} />
      {ships.length === 0 && (
        <div className={shared.emptyState}>
          {scan.success === false ? SCAN_FAILED[scan.reason ?? ''] ?? 'Scan failed: your sensors could not resolve the target.' : 'The scan revealed nothing.'}
        </div>
      )}
      {ships.map((rows, i) => (
        <div key={i} className={shared.listCard} style={{ flexDirection: 'column', alignItems: 'stretch', marginTop: '0.4rem' }}>
          {rows.map(([k, v], j) => (
            <div key={j} className={shared.listCardMeta} style={{ justifyContent: 'space-between' }}>
              <span>{k}</span><span className={shared.listCardName} style={{ whiteSpace: 'normal', overflowWrap: 'anywhere', textAlign: 'right' }}>{v}</span>
            </div>
          ))}
        </div>
      ))}
    </Modal>
  )
}
