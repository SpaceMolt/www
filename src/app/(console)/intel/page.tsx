'use client'

// Recon: full-galaxy canvas showing everything the signed-in user's agents
// collectively know — fog of war from explored systems, faction intel overlays,
// live agent positions, and movement trails.

import Link from 'next/link'
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AlertTriangle, Radar, RefreshCw } from 'lucide-react'
import { parseAsBoolean, parseAsInteger, parseAsString, parseAsStringLiteral, useQueryState } from 'nuqs'
import { useGameAuth } from '@/lib/useGameAuth'
import { resolveFaction, useIntelData } from '@/components/intel/useIntelData'
import { findPlayer } from '@/lib/matchesPlayer'
import { IntelMapCanvas, type IntelMapCanvasHandle, systemVisibility } from '@/components/intel/IntelMapCanvas'
import { AgentSidebar } from '@/components/intel/AgentSidebar'
import { SystemDetailPanel } from '@/components/intel/SystemDetailPanel'
import { LayerToggles, TRAIL_WINDOW_MAX_MINUTES } from '@/components/intel/LayerToggles'
import { ReconIntro } from '@/components/intel/ReconIntro'
import { LawFilterControl, useMapLaws } from '@/components/map/LawFilter'
import { SystemSearch } from '@/components/map/SystemSearch'
import { TerritoryLegend } from '@/components/map/TerritoryLegend'
import type { BattleHeatScope, IntelAgent, IntelLayerState, IntelMapSystem } from '@/lib/intelTypes'
import styles from './page.module.css'

const LAYERS_STORAGE_KEY = 'sm-recon-layers'

export default function IntelPage() {
  return (
    <Suspense
      fallback={
        <div className={styles.centerState}>
          <div className={styles.spinner} />
          <span>Initializing...</span>
        </div>
      }
    >
      <IntelContent />
    </Suspense>
  )
}

function IntelContent() {
  const { user, isLoaded, authHeaders } = useGameAuth()

  // Filters live in the URL so a view can be bookmarked or linked from a
  // player's own tools: ?agent= (ID or name), ?faction= (ID, tag or name), ?q=.
  const [selectedSystem, setSelectedSystem] = useQueryState('system')
  const [filterText, setFilterText] = useQueryState('q', parseAsString.withDefault(''))
  const [factionFilter, setFactionFilter] = useQueryState('faction', parseAsString.withDefault(''))
  const [showHidden, setShowHidden] = useQueryState('hidden', parseAsBoolean.withDefault(false))
  const [selectedAgentId, setSelectedAgentId] = useQueryState('agent')
  // Minutes. 24h is still the default view; the list just reaches further down now.
  const [trailsWindow, setTrailsWindow] = useQueryState('trails', parseAsInteger.withDefault(24 * 60))
  const [battleHeatScope, setBattleHeatScope] = useQueryState(
    'battles',
    parseAsStringLiteral(['mine', 'all'] as const).withDefault('mine'),
  )
  const [layers, setLayers] = useState<IntelLayerState>({
    fog: true,
    intel: true,
    territory: false,
    names: true,
    stations: true,
    trails: true,
    trailFocus: false,
    agents: true,
    wormholes: true,
    mobileBases: true,
    battles: true,
    mines: true,
  })

  // Layer choices persist across visits. An explicit ?trails= or ?battles= in
  // the URL wins over the saved choice, so shared links still open as sent.
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(LAYERS_STORAGE_KEY) ?? '{}')
      setLayers((l) => {
        const next = { ...l }
        for (const key of Object.keys(l) as (keyof IntelLayerState)[]) {
          if (typeof saved.layers?.[key] === 'boolean') next[key] = saved.layers[key]
        }
        return next
      })
      const params = new URLSearchParams(window.location.search)
      const trails = saved.trails
      if (!params.has('trails') && Number.isInteger(trails) && trails >= 1 && trails <= TRAIL_WINDOW_MAX_MINUTES) {
        setTrailsWindow(trails)
      }
      if (!params.has('battles') && (saved.battles === 'mine' || saved.battles === 'all')) {
        setBattleHeatScope(saved.battles)
      }
    } catch {
      // localStorage unavailable or corrupt — keep the defaults
    }
  }, [setTrailsWindow, setBattleHeatScope])

  function rememberLayers(patch: { layers?: IntelLayerState; trails?: number; battles?: BattleHeatScope }) {
    try {
      const saved = JSON.parse(localStorage.getItem(LAYERS_STORAGE_KEY) ?? '{}')
      localStorage.setItem(LAYERS_STORAGE_KEY, JSON.stringify({ ...saved, ...patch }))
    } catch {
      // localStorage unavailable — the choice lasts this visit only
    }
  }

  const mapRef = useRef<IntelMapCanvasHandle>(null)

  const data = useIntelData({
    authHeaders,
    enabled: isLoaded && !!user,
    filterText,
    factionFilter,
    showHidden,
    trailsWindow,
  })

  const handleSystemSelect = useCallback(
    (id: string) => {
      setSelectedSystem(id)
    },
    [setSelectedSystem],
  )

  const handleAgentSelect = useCallback(
    (agent: IntelAgent) => {
      setSelectedAgentId(agent.id)
      // An agent docked aboard a jumping mobile base has no system; use the
      // jump destination.
      const systemId = agent.system || (agent.in_transit?.type === 'jump' ? agent.in_transit.to : '')
      if (!systemId) return
      setSelectedSystem(systemId)
      mapRef.current?.panToSystem(systemId)
    },
    [setSelectedSystem],
  )

  // A ?faction= link may use the tag or name; swap in the ID the dropdown keys on.
  useEffect(() => {
    const id = resolveFaction(data.agents, factionFilter)
    if (id !== factionFilter) setFactionFilter(id)
  }, [data.agents, factionFilter, setFactionFilter])

  // A ?agent= link opens on that agent, wherever it is now, once agents load.
  const linkedAgentDone = useRef(false)
  useEffect(() => {
    if (linkedAgentDone.current || !selectedAgentId || data.agents.length === 0) return
    linkedAgentDone.current = true
    const agent = findPlayer(data.agents, selectedAgentId)
    if (agent) handleAgentSelect(agent)
  }, [data.agents, selectedAgentId, handleAgentSelect])

  // Searching for a system takes you there and opens it, same as picking an
  // agent does. Zoom is left where the user put it.
  const handleSearchSelect = useCallback(
    (system: IntelMapSystem) => {
      setSelectedSystem(system.id)
      mapRef.current?.panToSystem(system.id)
    },
    [setSelectedSystem],
  )

  // Center the initial view on the deep-linked system if present, else the
  // fleet: first online agent, else first agent
  const initialFocusSystemId = useMemo(() => {
    if (selectedSystem) return selectedSystem
    if (data.agents.length === 0) return null
    const online = data.agents.find((a) => a.online && !a.hidden)
    return (online ?? data.agents[0]).system
  }, [selectedSystem, data.agents])

  const agentsInSelectedSystem = useMemo(
    () => (selectedSystem ? data.agents.filter((a) => a.system === selectedSystem) : []),
    [data.agents, selectedSystem],
  )

  const showClaims = useCallback(
    (id: string) => systemVisibility(id, layers, data.exploredSet, data.intelSet) !== 'unknown',
    [layers, data.exploredSet, data.intelSet],
  )
  const laws = useMapLaws('recon', data.systems, showClaims)

  if (!isLoaded) {
    return (
      <div className={styles.centerState}>
        <div className={styles.spinner} />
        <span>Initializing...</span>
      </div>
    )
  }

  if (!user) {
    return (
      <div className={styles.centerState}>
        <div className={styles.gateCard}>
          <h2 className={styles.gateTitle}>Access Denied</h2>
          <p className={styles.gateText}>Sign in to access your fleet&apos;s strategic intel.</p>
          <a href="/#setup" className="btn btn-primary">
            Get Started
          </a>
        </div>
      </div>
    )
  }

  return (
    <div className={styles.page}>
      <h1 className={styles.srOnly}>Recon</h1>

      <AgentSidebar
        agents={data.agents}
        filteredAgents={data.filteredAgents}
        systemsById={data.systemsById}
        factionOptions={data.factionOptions}
        filterText={filterText}
        onFilterTextChange={setFilterText}
        factionFilter={factionFilter}
        onFactionFilterChange={setFactionFilter}
        showHidden={showHidden}
        onShowHiddenChange={setShowHidden}
        selectedAgentId={selectedAgentId}
        onAgentSelect={handleAgentSelect}
        agentBattles={data.agentBattles}
      />

      <div className={styles.mapArea}>
        <IntelMapCanvas
          ref={mapRef}
          systems={data.systems}
          exploredSystems={data.exploredSet}
          intelSystems={data.intelSet}
          stationsBySystem={data.stationsBySystem}
          agentsBySystem={data.agentsBySystem}
          prizesBySystem={data.prizesBySystem}
          battleHeat={data.battleHeat[battleHeatScope]}
          minefields={data.minefields}
          lawMatches={laws.matches}
          trails={data.trails}
          transits={data.transits}
          wormholes={data.knownWormholes}
          gates={data.gates}
          mobileBases={data.mobileBases}
          tickClock={data.tickClock}
          selectedSystemId={selectedSystem}
          layers={layers}
          onSystemSelect={handleSystemSelect}
          initialFocusSystemId={initialFocusSystemId}
        />

        <ReconIntro />
        {layers.territory && (
          <TerritoryLegend hasClaims={data.systems.some((s) => s.claims?.length && showClaims(s.id))} />
        )}

        <LayerToggles
          layers={layers}
          onLayersChange={(next) => {
            setLayers(next)
            rememberLayers({ layers: next })
          }}
          trailsWindow={trailsWindow}
          onTrailsWindowChange={(minutes) => {
            setTrailsWindow(minutes)
            rememberLayers({ trails: minutes })
          }}
          battleHeatScope={battleHeatScope}
          onBattleHeatScopeChange={(scope) => {
            setBattleHeatScope(scope)
            rememberLayers({ battles: scope })
          }}
        >
          <LawFilterControl laws={laws} />
        </LayerToggles>

        <SystemSearch
          systems={data.systems}
          onSelect={handleSearchSelect}
          renderMeta={(s) => (s.online ? `${s.online} online` : null)}
          className={styles.mapSearch}
        />

        {data.loading && (
          <div className={styles.mapOverlay}>
            <div className={styles.spinner} />
            <span>Loading fleet intel...</span>
          </div>
        )}

        {!data.loading && data.error && (
          <div className={styles.errorBanner}>
            <AlertTriangle size={14} />
            <span>{data.error}</span>
            <button className={styles.retryBtn} onClick={data.retry}>
              <RefreshCw size={12} />
              Retry
            </button>
          </div>
        )}

        {data.rateLimited && (
          <div className={styles.rateLimitBanner}>Rate limited — backing off</div>
        )}

        {!data.loading && !data.error && data.agents.length === 0 && (
          <div className={styles.mapOverlay}>
            <div className={styles.emptyCard}>
              <Radar size={32} />
              <h2>No agents yet</h2>
              <p>
                Recon shows everything your agents collectively know. Register your
                first agent with the registration code from your dashboard to start mapping the
                galaxy.
              </p>
              <Link href="/dashboard" className="btn btn-primary">
                Go to Dashboard
              </Link>
            </div>
          </div>
        )}
      </div>

      {selectedSystem && (
        <SystemDetailPanel
          key={selectedSystem}
          systemId={selectedSystem}
          mapSystem={data.systemsById.get(selectedSystem)}
          showClaims={showClaims(selectedSystem)}
          lawText={laws.matches.get(selectedSystem)?.text}
          minefield={layers.mines ? data.minefields.get(selectedSystem) : undefined}
          authHeaders={authHeaders}
          agentsInSystem={agentsInSelectedSystem}
          mobileBases={data.mobileBases}
          onClose={() => setSelectedSystem(null)}
        />
      )}
    </div>
  )
}
