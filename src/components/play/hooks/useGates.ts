'use client'

/**
 * What the player can do here, so panels can hide controls the server would only reject.
 * Each hook reads data the client already has; only faction permissions cost one request.
 */
import { useMemo } from 'react'
import type { FactionCreateRolePermissions, FactionInfoResponse } from '@spacemolt/lib'
import { useCommandQuery, useLocationState, useModules, usePlayer, useStations } from '@/lib/spacemolt'
import { getItem, type RawCatalogItem } from '@/data/catalog'

/**
 * Services of the docked station (shipyard, market, storage, crafting, missions, refuel, repair, salvage_yard...).
 * Read from the docked base, because the station directory loads once per page and misses a service built since.
 * The directory answers until that read returns. Empty when undocked or not loaded yet.
 */
export function useStationServices(): string[] {
  const dockedAt = useLocationState()?.docked_at
  const directory = useStations()
  const { data } = useCommandQuery(
    async (account) => (await account.commands.spacemolt.get_base()).structuredContent,
    [dockedAt],
    { enabled: Boolean(dockedAt) },
  )
  const live = dockedAt && data?.base?.id === dockedAt ? data.services : undefined
  const listed = dockedAt ? directory.data?.find((s) => s.base_id === dockedAt)?.services : undefined
  return useMemo(() => live ?? listed ?? [], [live, listed])
}

/** Catalog entries for every fitted module, for loadout checks such as cloak_strength or survey_power. */
export function useFittedModules(): RawCatalogItem[] {
  const modules = useModules()
  return useMemo(() => (modules ?? []).flatMap((m) => getItem(m.type_id) ?? []), [modules])
}

// The installed SDK predates faction fines.
export type RolePermissions = FactionCreateRolePermissions & { issue_fines?: boolean }
export type FactionPermission = keyof RolePermissions

/**
 * Whether a faction role grants a permission (gameserver models.Faction.HasPermission). The role is
 * the player's faction_rank, matched by role id or name. An unknown role allows, so the server decides.
 */
export function roleCan(info: Pick<FactionInfoResponse, 'roles'> | undefined, rank: string | undefined, permission: FactionPermission): boolean {
  const role = info?.roles?.find((r) => r.id === rank || r.name === rank)
  const permissions: RolePermissions | undefined = role?.permissions
  return permissions ? Boolean(permissions[permission]) : true
}

/**
 * The player's faction permissions, loaded once per faction while `enabled`. `can` is false outside
 * a faction and until the roles have loaded, so gated controls appear only once allowed.
 */
export function useFactionPermissions({ enabled = true } = {}) {
  const player = usePlayer()
  const factionId = player?.faction_id
  const { data, refetch } = useCommandQuery(
    async (account) => (await account.commands.spacemolt_faction.info({ limit: 1 })).structuredContent,
    [factionId],
    { enabled: enabled && Boolean(factionId) },
  )
  const rank = player?.faction_rank
  return useMemo(() => ({
    loaded: Boolean(data),
    info: data,
    refetch,
    can: (permission: FactionPermission) => Boolean(factionId && data) && roleCan(data, rank, permission),
  }), [data, refetch, factionId, rank])
}
