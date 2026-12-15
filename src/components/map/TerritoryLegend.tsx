import styles from './Territory.module.css'

export function TerritoryLegend({ inline = false, hasClaims = false }: { inline?: boolean; hasClaims?: boolean }) {
  return (
    <div className={inline ? styles.inline : styles.legend}>
      Empire police
      <div className={styles.scale}>
        {[30, 55, 80, 100].map(level => (
          <span key={level}>
            <span className={styles.sample} style={{ opacity: level / 100 }} />
            {level}
          </span>
        ))}
      </div>
      {hasClaims && (
        <div className={styles.claimKey}>
          <span>Faction claim</span>
          <span>Contested</span>
          <div>Brighter colors mean<br />more control.</div>
        </div>
      )}
    </div>
  )
}
