import { LandPlot } from 'lucide-react'
import styles from './Territory.module.css'

export function TerritoryToggle({ enabled, onChange }: {
  enabled: boolean
  onChange: (enabled: boolean) => void
}) {
  return (
    <button
      type="button"
      className={styles.toggle}
      aria-pressed={enabled}
      onClick={() => onChange(!enabled)}
    >
      <LandPlot size={15} aria-hidden />
      Territory
    </button>
  )
}
