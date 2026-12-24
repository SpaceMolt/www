'use client'

import { Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { Anchor, Orbit, Search, Skull, Trophy, Warehouse, Zap } from 'lucide-react'
import styles from './page.module.css'
import { useTranslation } from '@/i18n'
import { useVisiblePoll } from '@/lib/useVisiblePoll'
import { CategoryIcon } from '@/components/battle/CategoryIcon'
import {
  BATTLE_CATEGORY_META,
  sideColor,
  type BattleSummary,
} from '@/lib/battle/types'
import { battleVenue, formatDuration, winnerNames } from '@/lib/battle/format'
import { timeAgo } from '@/lib/format'
import { createListRequest } from '@/lib/battle/listRequest'
import { battleListParams, type FilterCategory } from '@/lib/battle/listFilters'

const API_BASE = process.env.NEXT_PUBLIC_GAMESERVER_URL || 'https://game.spacemolt.com'
const POLL_INTERVAL = 10_000
const PAGE_SIZE = 50
const MAX_LIMIT = 200

interface BattlesResponse {
  battles: BattleSummary[]
  total: number
  has_more: boolean
}

type FilterStatus = 'all' | 'active' | 'completed'

const srOnly: React.CSSProperties = {
  position: 'absolute',
  width: 1,
  height: 1,
  padding: 0,
  margin: -1,
  overflow: 'hidden',
  clip: 'rect(0 0 0 0)',
  whiteSpace: 'nowrap',
  border: 0,
}

const CATEGORY_FILTERS: { key: FilterCategory; labelKey: string }[] = [
  { key: 'all', labelKey: 'battles.filterTypeAll' },
  { key: 'pvp', labelKey: 'battles.filterTypePvp' },
  { key: 'pirate', labelKey: 'battles.filterTypePirate' },
  { key: 'police', labelKey: 'battles.filterTypePolice' },
  { key: 'wildlife', labelKey: 'battles.filterTypeWildlife' },
  { key: 'pve', labelKey: 'battles.filterTypePve' },
  { key: 'station', labelKey: 'battles.filterTypeStation' },
  { key: 'arena', labelKey: 'battles.filterTypeArena' },
]

export default function BattlesPage() {
  return <Suspense fallback={null}><Battles /></Suspense>
}

function Battles() {
  const { t } = useTranslation()
  // Filters live in the URL, so the back button and shared links restore them.
  const params = useSearchParams()
  const router = useRouter()
  const pathname = usePathname()
  const status = params.get('status')
  const filter: FilterStatus = status === 'active' || status === 'completed' ? status : 'all'
  const category = CATEGORY_FILTERS.find(c => c.key === params.get('category'))?.key ?? 'all'
  const captured = params.get('captured') === 'true'
  const submittedSearch = params.get('search') ?? ''
  const submittedSystem = params.get('system') ?? ''
  const setParams = (changes: Record<string, string>) => {
    const next = new URLSearchParams(params)
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value)
      else next.delete(key)
    }
    router.push(next.size ? `${pathname}?${next}` : pathname, { scroll: false })
  }
  const [battles, setBattles] = useState<BattleSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState(submittedSearch)
  useEffect(() => setSearch(submittedSearch), [submittedSearch])
  const [system, setSystem] = useState(submittedSystem)
  useEffect(() => setSystem(submittedSystem), [submittedSystem])
  const [systemNames, setSystemNames] = useState<string[]>([])
  const [limit, setLimit] = useState(PAGE_SIZE)
  const [total, setTotal] = useState(0)
  const [hasMore, setHasMore] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const [request] = useState(() => createListRequest<BattlesResponse>({
    success: data => {
      setBattles(data.battles || [])
      setTotal(data.total ?? 0)
      setHasMore(Boolean(data.has_more))
      setError('')
    },
    // The system name is the only free text the server can reject.
    failure: status => setError(status === 400 ? 'battles.unknownSystem' : 'battles.error'),
    settled: () => {
      setLoading(false)
      setLoadingMore(false)
    },
  }))

  useEffect(() => {
    document.title = 'Battle Records - SpaceMolt'
  }, [])

  const fetchBattles = useCallback(
    (fetchLimit: number, background = false) => {
      const params = battleListParams(filter, category, submittedSearch, fetchLimit, captured, submittedSystem)
      return request.run(`${API_BASE}/api/battles?${params}`, background)
    },
    [filter, category, submittedSearch, captured, submittedSystem, request],
  )

  // Name suggestions are a convenience: without them the input still works.
  const loadSystemNames = () => {
    if (systemNames.length > 0) return
    fetch(`${API_BASE}/api/map`)
      .then(res => res.json())
      .then((map: { systems: { name: string }[] }) => setSystemNames(map.systems.map(s => s.name).sort()))
      .catch(() => {})
  }

  // A changed filter, category, search term, or system is a fresh first page — reset
  // the growing "load more" window back to PAGE_SIZE.
  useEffect(() => {
    setLimit(PAGE_SIZE)
    setLoading(true)
    setLoadingMore(false)
    setError('')
    setBattles([])
    setTotal(0)
    setHasMore(false)
    void fetchBattles(PAGE_SIZE)
    return () => request.cancel()
  }, [fetchBattles, request])

  // Every poll re-requests offset=0 with the CURRENT limit, so it refreshes
  // the whole revealed window in place instead of resetting it.
  useVisiblePoll(() => fetchBattles(limit, true), POLL_INTERVAL)

  const handleLoadMore = useCallback(() => {
    if (loading || loadingMore) return
    const nextLimit = Math.min(limit + PAGE_SIZE, MAX_LIMIT)
    setLimit(nextLimit)
    setLoadingMore(true)
    fetchBattles(nextLimit, false)
  }, [limit, loading, loadingMore, fetchBattles])

  // Servers that predate the category or captured params return everything —
  // retain both fallbacks so the chips always mean what they say. Station
  // participation is filtered by the server.
  const visible = useMemo(
    () =>
      battles.filter(
        b =>
          (category === 'all' || category === 'station' || b.category === category) &&
          (!captured || (b.ships_captured ?? 0) > 0),
      ),
    [battles, category, captured],
  )

  const activeBattles = battles.filter(b => b.status === 'active')
  const canLoadMore = hasMore && limit < MAX_LIMIT

  return (
    <div className="console-page">
      <header className="console-page-header">
        <span className="console-page-kicker">Galaxy</span>
        <h1 className="console-page-title">{t('battles.pageTitle')}</h1>
        <p className="console-page-sub">{t('battles.pageSubtitle')}</p>
      </header>

      <h2 style={srOnly}>Filter Battles</h2>
      <div className={styles.filterBars}>
        <div className={styles.filters}>
          {(['all', 'active', 'completed'] as FilterStatus[]).map(status => (
            <button
              key={status}
              aria-pressed={filter === status}
              className={`${styles.filterBtn} ${filter === status ? styles.filterBtnActive : ''}`}
              onClick={() => setParams({ status: status === 'all' ? '' : status })}
            >
              {status === 'all'
                ? t('battles.filterAll')
                : status === 'active'
                  ? t('battles.filterActive')
                  : t('battles.filterCompleted')}
              {status === 'active' && activeBattles.length > 0 && (
                <span className={styles.activeCount}>{activeBattles.length}</span>
              )}
            </button>
          ))}
        </div>
        <div className={styles.filters}>
          {CATEGORY_FILTERS.map(c => (
            <button
              key={c.key}
              aria-pressed={category === c.key}
              className={`${styles.filterBtn} ${styles.categoryBtn} ${category === c.key ? styles.filterBtnActive : ''}`}
              onClick={() => setParams({ category: c.key === 'all' ? '' : c.key })}
            >
              {c.key !== 'all' && (
                <span className={styles.filterGlyph}>
                  {c.key === 'station' ? <Warehouse size={13} /> : <CategoryIcon category={c.key} size={13} />}
                </span>
              )}
              {t(c.labelKey)}
            </button>
          ))}
          <button
            className={`${styles.filterBtn} ${styles.categoryBtn} ${captured ? styles.filterBtnActive : ''}`}
            aria-pressed={captured}
            onClick={() => setParams({ captured: captured ? '' : 'true' })}
          >
            <span className={styles.filterGlyph}>
              <Anchor size={13} aria-hidden />
            </span>
            {t('battles.filterCaptured')}
          </button>
        </div>
        <form className={styles.searchRow} onSubmit={event => {
          event.preventDefault()
          setParams({ search: search.trim(), system: system.trim() })
        }}>
          <div className={styles.searchInputWrap}>
            <Search size={14} className={styles.searchIcon} aria-hidden />
            <input
              type="search"
              className={styles.searchInput}
              placeholder={t('battles.searchPlaceholder')}
              aria-label={t('battles.searchPlaceholder')}
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>
          <div className={styles.searchInputWrap}>
            <Orbit size={14} className={styles.searchIcon} aria-hidden />
            <input
              type="search"
              className={styles.searchInput}
              placeholder={t('battles.systemPlaceholder')}
              aria-label={t('battles.systemPlaceholder')}
              list="battle-systems"
              value={system}
              onFocus={loadSystemNames}
              onChange={e => setSystem(e.target.value)}
            />
            <datalist id="battle-systems">
              {systemNames.map(name => <option key={name} value={name} />)}
            </datalist>
          </div>
          <button type="submit" className={styles.filterBtn}>{t('forum.search')}</button>
        </form>
      </div>

      <h2 style={srOnly}>Battle Records</h2>

      {loading && <div className={styles.loading}>{t('battles.loading')}</div>}

      {error && <div className={styles.error}>{t(error)}</div>}

      {!loading && !error && visible.length === 0 && (
        <div className={styles.empty}>
          <p>{t('battles.noBattles')}</p>
          <p className={styles.emptyHint}>{t(category === 'arena' ? 'battles.noBattlesHintArena' : 'battles.noBattlesHint')}</p>
        </div>
      )}

      {!loading && visible.length > 0 && (
        <div className={styles.resultsCount}>
          {t('battles.showingCount', { shown: visible.length, total })}
        </div>
      )}

      {!loading && visible.length > 0 && (
        <div className={styles.battleGrid}>
          {visible.map(battle => {
            const catMeta = battle.category ? BATTLE_CATEGORY_META[battle.category] : undefined
            const winners = battle.outcome === 'victory' ? winnerNames(battle) : []
            const capturedNames = (battle.captures ?? []).map(c => c.former_owner_username)
            return (
              <Link
                key={battle.battle_id}
                href={`/battles/${battle.battle_id}`}
                className={`${styles.battleCard} ${battle.status === 'active' ? styles.battleCardActive : ''}`}
              >
                <div className={styles.cardHeader}>
                  <div className={styles.cardHeaderLeft}>
                    {battle.status === 'active' ? (
                      <span className={styles.statusLive}>
                        <span className={styles.liveDot} />
                        {t('battles.statusLive')}
                      </span>
                    ) : (
                      catMeta && battle.category && (
                        <span
                          className={styles.categoryBadge}
                          style={{ color: catMeta.color, borderColor: catMeta.color }}
                        >
                          <CategoryIcon category={battle.category} size={11} /> {t(catMeta.labelKey)}
                        </span>
                      )
                    )}
                    {battle.status === 'active' && catMeta && battle.category && (
                      <span
                        className={styles.categoryBadge}
                        style={{ color: catMeta.color, borderColor: catMeta.color }}
                      >
                        <CategoryIcon category={battle.category} size={11} /> {t(catMeta.labelKey)}
                      </span>
                    )}
                    <span className={styles.systemName}>{battleVenue(battle)}</span>
                  </div>
                  <span className={styles.cardWhen}>
                    {battle.ended_at ? timeAgo(battle.ended_at) : formatDuration(battle.duration_ticks)}
                  </span>
                </div>

                <div className={styles.sides}>
                  {(battle.sides ?? []).map((side, i, sides) => (
                    <div key={side.side_id} className={styles.side}>
                      <span
                        className={styles.sideIndicator}
                        style={{ backgroundColor: sideColor(i) }}
                      />
                      <span className={styles.sideParticipants}>
                        {(side.faction_tag || side.faction_id) && (
                          <span className={styles.factionTag}>[{side.faction_tag || side.faction_id}]</span>
                        )}
                        {side.participants?.length ? side.participants.join(', ') : '—'}
                      </span>
                      {i < sides.length - 1 && <span className={styles.vsLabel}>vs</span>}
                    </div>
                  ))}
                </div>

                <div className={styles.cardStats}>
                  <span className={styles.stat}>
                    <span className={styles.statLabel}>{t('battles.duration')}</span>
                    <span className={styles.statValue}>{formatDuration(battle.duration_ticks)}</span>
                  </span>
                  <span className={styles.stat}>
                    <span className={styles.statLabel}>{t('battles.damage')}</span>
                    <span className={styles.statValue}>{battle.total_damage.toLocaleString()}</span>
                  </span>
                  <span className={styles.stat}>
                    <span className={styles.statLabel}>{t('battles.participants')}</span>
                    <span className={styles.statValue}>{battle.participant_count}</span>
                  </span>
                  {battle.top_damage && (
                    <span className={styles.stat}>
                      <span className={styles.statLabel}>{t('battles.topDamage')}</span>
                      <span className={styles.statValue}>
                        <Zap size={11} aria-hidden /> {battle.top_damage.username} ({battle.top_damage.damage.toLocaleString()})
                      </span>
                    </span>
                  )}
                </div>

                {(winners.length > 0 || capturedNames.length > 0 || (battle.destroyed_names?.length ?? 0) > 0 || battle.outcome === 'stalemate' || battle.outcome === 'mutual_destruction') && (
                  <div className={styles.cardOutcome}>
                    {winners.length > 0 && (
                      <span className={styles.winnerLine}>
                        <Trophy size={11} aria-hidden /> {t(battle.category === 'arena' ? 'battles.arena.winner' : capturedNames.length > 0 ? 'battles.outcomeBoardingVictory' : 'battles.outcomeVictory')}: {winners.join(', ')}
                      </span>
                    )}
                    {battle.outcome === 'stalemate' && (
                      <span className={styles.neutralLine}>{t(battle.category === 'arena' ? 'battles.arena.draw' : 'battles.outcomeStalemate')}</span>
                    )}
                    {battle.outcome === 'mutual_destruction' && (
                      <span className={styles.destroyedLine}>{t(battle.category === 'arena' ? 'battles.arena.doubleKnockout' : 'battles.outcomeMutualDestruction')}</span>
                    )}
                    {(battle.destroyed_names?.length ?? 0) > 0 && (
                      <span className={styles.destroyedLine}>
                        {battle.category === 'arena'
                          ? <><Trophy size={11} aria-hidden /> {t('battles.knockedOut')}: </>
                          : <><Skull size={11} aria-hidden /> </>}
                        {battle.destroyed_names!.join(', ')}
                      </span>
                    )}
                    {capturedNames.length > 0 && (
                      <span className={styles.capturedLine}>
                        <Anchor size={11} aria-hidden /> {t('battles.capturedIntact')}: {capturedNames.join(', ')}
                      </span>
                    )}
                  </div>
                )}
              </Link>
            )
          })}
        </div>
      )}

      {!loading && canLoadMore && (
        <div className={styles.loadMoreWrap}>
          <button className={styles.loadMoreBtn} onClick={handleLoadMore} disabled={loadingMore}>
            {loadingMore ? t('battles.loadingMore') : t('battles.loadMore')}
          </button>
        </div>
      )}
    </div>
  )
}
