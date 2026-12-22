/**
 * Wires an Account's push notifications into the uiStore: chat, trades,
 * battle state, craft jobs, and human-readable event-log entries. Returns a
 * composite unsubscribe. Formatting is intentionally terse here; panels that
 * need richer presentation read the typed payloads themselves.
 */
import type { Account, GetTradesResponse, LoggedInPayload } from '@spacemolt/lib'
import type { AccountStore } from './accountStore'
import type { EventKind, TradeOffer, UiStore } from './uiStore'

const str = (value: unknown): string => (typeof value === 'string' ? value : '')

function seedFromLogin(store: UiStore, login: LoggedInPayload | null): void {
  if (!login) return
  if (Array.isArray(login.recent_chat)) {
    store.dispatch({ type: 'seed_chat', messages: [...login.recent_chat, ...store.getState().chatMessages] })
  }
  if (Array.isArray(login.pending_trades)) {
    store.dispatch({
      type: 'seed_trades',
      trades: login.pending_trades
        .filter((trade) => trade.offerer_id !== login.player?.id)
        .map((trade) => ({ trade_id: trade.id, ...trade })),
    })
  }
}

/**
 * Replace pending incoming trades with a get_trades snapshot. Trades we already hold keep their
 * richer push/login payload (station-sale fields); trades the server no longer lists drop out.
 */
export function mergeTradeSnapshot(current: TradeOffer[], incoming: GetTradesResponse['incoming']): TradeOffer[] {
  return incoming.map((entry) => current.find((t) => t.trade_id === entry.trade_id) ?? { offerer_id: '', ...entry })
}

/** Resync pending trades with the server's list. */
async function resyncTrades(account: Account, store: UiStore): Promise<void> {
  const snapshot = (await account.commands.spacemolt_transfer.get_trades()).structuredContent
  if (snapshot) store.dispatch({ type: 'seed_trades', trades: mergeTradeSnapshot(store.getState().pendingTrades, snapshot.incoming) })
}

/**
 * Seed chat and trades once logged in, and re-read trades after each reconnect: pushes sent while
 * offline are lost. Waits for 'ready', since the server refuses commands before login.
 */
export function wireLoginSync(accountStore: AccountStore, store: UiStore): () => void {
  let seeded = false
  const onPhase = () => {
    if (accountStore.getPhase() !== 'ready') return
    if (!seeded) seedFromLogin(store, accountStore.account.loginPayload)
    seeded = true
    resyncTrades(accountStore.account, store).catch(() => {})
  }
  onPhase()
  return accountStore.subscribe('phase', onPhase)
}

const TREATY_EVENT_KIND: Record<string, EventKind> = {
  proposed: 'warning', countered: 'warning', amendment_proposed: 'warning', amendment_countered: 'warning', amended: 'success', signed: 'success', auto_signed: 'success', payment_missed: 'danger', joined_war: 'danger',
}

/** Toast color for a treaty event (gameserver treaty.go noticeLocked). */
function treatyToastKind({ event, declaration_type }: { event: string; declaration_type?: string }): EventKind {
  if (event === 'declared') return declaration_type === 'war' ? 'danger' : 'warning'
  return TREATY_EVENT_KIND[event] ?? 'info'
}

/** The server's summary; offers also say where to answer them. */
function treatyToastText({ event, message, name }: { event: string; message: string; name: string }): string {
  const text = message || `Treaty ${name}: ${event.replace(/_/g, ' ')}`
  return ['proposed', 'countered', 'amendment_proposed', 'amendment_countered'].includes(event) ? `${text} Answer it in the Faction tab.` : text
}

export function wireNotifications(account: Account, store: UiStore): () => void {
  const log = (kind: EventKind, text: string) => store.dispatch({ type: 'event', kind, text })

  const toast = (kind: EventKind, text: string) => store.dispatch({ type: 'toast', kind, text })

  const unsubscribers = [
    // Errors the server pushes outside any request (e.g. battle range or fuel).
    // out_of_ammo and out_of_range repeat every battle tick; the Combat panel's weapon cards show both.
    account.on('error', (err) => err.code !== 'out_of_ammo' && err.code !== 'out_of_range' && toast('danger', err.message)),
    // Docking the engine did on its own before a command (e.g. undock for a jump).
    account.on('ok', (ok) => {
      if ('type' in ok && (ok.type === 'auto_dock' || ok.type === 'auto_undock') && ok.message) log('info', ok.message)
    }),
    account.on('chat_message', (msg) => {
      store.dispatch({ type: 'chat', message: msg })
    }),

    account.on('trade_offer_received', (trade) => {
      store.dispatch({ type: 'trade_received', trade })
      toast('chat', `Trade offer received from ${str(trade.offerer_name) || 'another player'}`)
    }),
    account.on('trade_complete', (trade) => {
      store.dispatch({ type: 'trade_closed', tradeId: str(trade.trade_id) })
      log('success', 'Trade completed')
      // The push carries no state delta: re-read credits and cargo the trade moved.
      account.refresh().catch(() => {})
    }),
    account.on('trade_declined', (trade) => {
      store.dispatch({ type: 'trade_closed', tradeId: str(trade.trade_id) })
      log('info', 'Trade declined')
    }),
    account.on('trade_cancelled', (trade) => {
      store.dispatch({ type: 'trade_closed', tradeId: str(trade.trade_id) })
      log('info', 'Trade cancelled')
    }),

    account.on('battle_started', (battle) => {
      store.dispatch({ type: 'battle_started', battleId: battle.battle_id })
      log('combat', 'Battle started')
    }),
    account.on('battle_update', (battle) => store.dispatch({ type: 'battle_update', battle })),
    account.on('battle_ended', (battle) => {
      store.dispatch({ type: 'battle_ended', battleId: battle.battle_id })
      log('combat', 'Battle ended')
    }),
    account.on('battle_alert', (battle) => {
      // Also sent to spectators: an alert does not establish participation.
      // Skip other players' wildlife hunts; each hunt is its own battle and spams bystanders.
      const playerId = account.state.player?.id ?? account.loginPayload?.player?.id
      const participants = battle.participants ?? []
      if (participants.some((p) => p.kind === 'creature') && !participants.some((p) => p.player_id === playerId)) return
      log('warning', battle.message)
    }),
    account.on('battle_left', (left) => {
      const playerId = account.state.player?.id ?? account.loginPayload?.player?.id
      if (left.player_id !== playerId) return
      store.dispatch({ type: 'battle_left' })
      if (left.reason === 'knocked_out') log('combat', 'Knocked out in the arena — ship and crew restored')
    }),

    account.on('player_died', (death) => {
      store.dispatch({ type: 'battle_left' })
      log('danger', `You were destroyed${str(death.killer_name) ? ` by ${str(death.killer_name)}` : ''}`)
    }),
    account.on('player_kill', (kill) => log('combat', `${str(kill.victim) || 'A player'} was destroyed`)),
    account.on('mining_yield', (yield_) =>
      log('success', `${yield_.drone_id ? 'Drone mined' : 'Mined'} ${yield_.quantity ?? ''} ${str(yield_.resource_name) || 'resources'}`.trim()),
    ),
    account.on('scan_detected', (scan) =>
      log('warning', `${str(scan.scanner_username) || 'Someone'} is scanning your ship`),
    ),
    account.on('hazard_warning', (hazard) => log('danger', hazard.message)),
    account.on('pathfinder_storm', (storm) => log('warning', storm.message)),
    account.on('location_update', (update) => {
      log('warning', update.message)
      account.refresh().catch(() => {})
    }),
    account.on('faction_kick', (kick) => {
      log('danger', `${kick.kicked_by} removed you from ${kick.faction_name}`)
      account.refresh().catch(() => {})
    }),
    account.on('pilotless_ship', () => log('warning', 'Your ship is adrift without a pilot')),
    account.on('skill_level_up', (skill) =>
      log('success', `Skill ${str(skill.skill_id)} reached level ${skill.new_level}`),
    ),
    account.on('achievement_unlocked', (payload) => {
      for (const achievement of payload.achievements) {
        log('success', `Achievement unlocked: ${str(achievement.name) || str(achievement.id)}`)
      }
    }),

    account.on('crafting_update', (update) => {
      if (!Array.isArray(update.jobs)) return
      store.dispatch({ type: 'set_craft_jobs', jobs: update.jobs })
      // Each tick a queued job deposits output; surface it so async crafting
      // is visible without polling. The push is a sparse per-tick delta.
      for (const job of update.jobs) {
        const mode = job.mode === 'recycle' ? 'Recycled' : 'Crafted'
        const deposited = (job.deposited ?? [])
          .map((item) => `${item.quantity ?? '?'}x ${item.item_name || item.item_id || 'item'}`)
          .join(', ')
        const remaining = job.runs_remaining ?? 0
        let text = `${mode} ${job.recipe ?? 'job'}`
        if (deposited) text += ` → ${deposited}`
        if (job.completed) text += ' (job complete)'
        else if (remaining > 0) text += ` (${remaining} run${remaining === 1 ? '' : 's'} left)`
        log('success', text)
      }
    }),

    account.on('gift_received', (gift) => {
      store.dispatch({ type: 'storage_changed' })
      log('success', `Gift received from ${gift.sender}`)
    }),
    // battle_damage is per-tick; the Combat panel shows it as a live feed instead.
    account.on('battle_joined', (joined) => log('combat', `${joined.username} joined side ${joined.side_id}`)),
    account.on('ship_captured', (capture) =>
      log('danger', `${capture.captor_username} captured ${capture.former_owner_username}'s ship${capture.prize_poi_name ? ` at ${capture.prize_poi_name}` : ''}`),
    ),
    account.on('prize_update', (prize) => log('info', prize.message)),
    account.on('personnel_update', (update) =>
      log('info', `${update.source_username} ${update.action === 'treatment' ? 'treated' : 'transferred'} personnel on your ship`),
    ),
    account.on('arena_challenge', (challenge) =>
      log('info', `Arena challenge ${challenge.event}: ${challenge.challenger_name} vs ${challenge.challenged_name}`),
    ),
    account.on('arena_objective', (objective) => log('combat', objective.message)),
    account.on('fleet', (push) => {
      const who = 'player_name' in push ? push.player_name : ''
      const fallback = `Fleet: ${push.action.replace('fleet_', '').replaceAll('_', ' ')}${who ? ` (${who})` : ''}`
      log('info', ('message' in push && push.message) || fallback)
    }),

    account.on('drone_update', (hit) => log('info', `Drone took ${hit.damage} ${hit.damage_type} damage`)),
    account.on('drone_destroyed', (drone) => log('warning', `Your ${drone.drone_type} drone was destroyed`)),
    account.on('drone_adrift', (drone) => log('warning', `Your ${drone.drone_type} drone is adrift: your drone bays lack the bandwidth to fly it`)),
    account.on('drone_scan', (scan) => {
      const names = (scan.players ?? []).map((p) => p.username).filter(Boolean)
      log('info', names.length ? `Drone scan: ${names.join(', ')}` : 'Drone scan: no players here')
    }),
    account.on('drone_survey', (survey) =>
      log('info', `Drone survey of ${survey.poi_name || survey.poi_id}: ${(survey.resources ?? []).map((r) => r.resource_id).join(', ') || 'no resources'}`),
    ),
    // Sent every tick of a raid, so it stays 'info' (warning/danger entries toast).
    account.on('base_raid_update', (raid) =>
      log('info', `${raid.base_name} under attack by ${raid.attacker_name}: ${raid.damage} damage, ${raid.current_health}/${raid.max_health} left`),
    ),
    account.on('base_destroyed', (base) => {
      const detail = base.attacker_name ? `by ${base.attacker_name}` : `in ${base.system_id}`
      log('danger', `${base.base_name} was destroyed ${detail}`)
    }),
    account.on('station_repaired', (base) => log('success', `${base.base_name} is fully repaired`)),
    account.on('facility_rent_warning', (warning) => log('warning', warning.message)),
    account.on('pirate_radio', (radio) => log('chat', `Pirate radio: ${str(radio.message)}`)),
    account.on('pirate_destroyed', () => log('combat', 'Pirate destroyed')),
    account.on('reconnected', () => log('info', 'Reconnected to the server')),
    account.on('exchange_fill', (fill) => {
      const buy = fill.type === 'buy_filled'
      // ponytail: drop the cast once @spacemolt/lib regenerates with `counterparty` (after the gameserver deploy).
      const { counterparty } = fill as typeof fill & { counterparty?: string }
      const other = counterparty ? ` ${buy ? 'from' : 'to'} ${counterparty}` : ''
      store.dispatch({
        type: 'toast', kind: 'chat',
        text: `Order filled: ${buy ? 'Bought' : 'Sold'} ${fill.quantity.toLocaleString()} ${fill.item_name}${other} for ${fill.total.toLocaleString()} cr`,
      })
    }),

    // Untyped pushes (no published schema yet — see spacemolt-lib docs/gameserver-todo.md).
    account.on('server_restart_warning', (payload: Record<string, unknown>) =>
      log('warning', str(payload.message) || 'Server restarting soon — brief disconnect expected'),
    ),
    account.on('faction_invite', (payload: Record<string, unknown>) =>
      log('info', str(payload.message) || 'You were invited to a faction'),
    ),
    account.on('faction_war_declared', (payload: Record<string, unknown>) =>
      log('danger', str(payload.message) || 'War declared'),
    ),
    account.on('faction_mobile_base_update', (payload: Record<string, unknown>) =>
      log(
        payload.event === 'jump_cancelled_combat' ? 'warning' : 'info',
        str(payload.message) || 'Faction mobile base updated',
      ),
    ),

    account.on('ship_commission_complete', (ship) =>
      toast('success', `Commission complete: ${ship.ship_name || ship.ship_class} is docked at ${ship.base_name || 'the shipyard'}`),
    ),
    account.on('refueled_by', (fuel) =>
      toast('info', `${fuel.source_username || 'A player'} refueled you: +${fuel.fuel} fuel (${fuel.fuel_now}/${fuel.fuel_max})`),
    ),
    account.on('repaired_by', (repair) =>
      toast('info', `${repair.source_username || 'A player'} repaired you: +${repair.repaired} hull (${repair.hull}/${repair.max_hull})`),
    ),
    account.on('ranch_poached', (ranch) =>
      log('warning', ranch.message || `${ranch.killer_name || 'Someone'} poached your ranch ${ranch.ranch_name}`),
    ),
    account.on('faction_treaty', (treaty) => toast(treatyToastKind(treaty), treatyToastText(treaty))),
    account.on('hold_update', (payload: Record<string, unknown>) =>
      log(
        payload.event === 'started' ? 'warning' : 'info',
        str(payload.message) || (payload.event === 'started' ? 'A warp scrambler is holding a ship' : 'Warp hold ended'),
      ),
    ),
  ]

  return () => {
    for (const unsubscribe of unsubscribers) unsubscribe()
  }
}
