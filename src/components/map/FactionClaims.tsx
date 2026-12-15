import { ScrollText } from 'lucide-react'
import { readClaims } from '@/lib/factionClaims'
import { visibleOnDarkMap } from '@/lib/stationPresentation'
import styles from './Territory.module.css'

export function FactionClaims({ claims }: { claims: unknown }) {
  const factions = readClaims(claims)
  if (!factions.length) return null
  return (
    <div className={styles.claims}>
      <strong>{factions.length > 1 ? 'Contested claims' : 'Faction claim'}</strong>
      {factions.map(faction => (
        <div key={faction.faction_id}>
          <span style={{ color: visibleOnDarkMap(faction.faction_color) }}>
            {faction.faction_tag ? `[${faction.faction_tag}]` : ''}
          </span>{' '}{faction.faction_name}
          {faction.control !== undefined && ` · Control ${faction.control}/100`}
          {faction.construction_restricted && (
            <> · <a href="/docs/guides/treaties#station-construction" target="_blank" rel="noopener" title="Read about station construction permits">Foreign stations need a permit</a></>
          )}
          {faction.treaty_id && (
            <>
              {' · '}
              <a href={`/treaties/${encodeURIComponent(faction.treaty_id)}`} target="_blank" rel="noopener" title="Open the proclamation in a new tab">
                <ScrollText size={11} aria-hidden /> Proclamation
              </a>
            </>
          )}
        </div>
      ))}
    </div>
  )
}
