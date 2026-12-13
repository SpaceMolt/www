import { useEffect, useState } from 'react'
import { LandPlot } from 'lucide-react'
import styles from './Territory.module.css'

export function useTerritoryPreference(map: 'map' | 'play') {
  const key = `sm-${map}-territory`
  const [enabled, setEnabled] = useState(false)
  useEffect(() => {
    try { setEnabled(localStorage.getItem(key) === '1') } catch { /* storage blocked */ }
  }, [key])

  function remember(next: boolean) {
    setEnabled(next)
    try { localStorage.setItem(key, next ? '1' : '0') } catch { /* storage blocked */ }
  }
  return [enabled, remember] as const
}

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
