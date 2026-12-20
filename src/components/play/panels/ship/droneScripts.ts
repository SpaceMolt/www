/**
 * Starter DroneLang scripts and a short reference, by drone type (get_drones `type`).
 * A template may name places as {BELT} or {STATION}; the editor asks for a POI in the
 * current system and fills them in with fillTemplate. Every template must parse on the
 * server (gameserver internal/dronelang): one action per tick, no AND/OR, IF ... END blocks.
 */

export type Slot = 'BELT' | 'STATION'

export interface DroneTemplate {
  label: string
  script: string
}

export const SLOT_LABEL: Record<Slot, string> = { BELT: 'Mine at', STATION: 'Unload at station' }

/** cargo_pct() >= 90, not cargo_full(): a hold that cannot fit one more unit of a bulky ore never reads full. */
export const TEMPLATES: Record<string, DroneTemplate[]> = {
  mining: [
    {
      label: 'Mine here, hand ore to my ship',
      script: `// Mine where the drone is. When the hold is nearly full,
// move the ore to your ship. You must be at the same place.
IF cargo_pct() >= 90
  TRANSFER
ELSE
  MINE
END`,
    },
    {
      label: 'Mine and haul to a station',
      script: `// Mine at the belt, fly full loads to the station,
// put them in your storage there, then go back.
IF at("{STATION}")
  IF cargo_pct() > 0
    DEPOSIT
  ELSE
    MOVE "{BELT}"
  END
ELSE IF cargo_pct() >= 90
  MOVE "{STATION}"
ELSE IF at("{BELT}")
  MINE
ELSE
  MOVE "{BELT}"
END`,
    },
  ],
  combat: [
    {
      label: 'Fight pirates only',
      script: `// Attack pirates. Stay out of it when a player is here,
// because ATTACK "nearest" picks players before pirates.
IF in_battle()
  IF hull_pct() < 30
    RETREAT
  ELSE
    STANCE "fire"
  END
ELSE IF enemy_nearby()
  WAIT
ELSE IF pirate_nearby()
  ATTACK "nearest"
END`,
    },
    {
      label: 'Attack anyone who is not an ally',
      script: `// Attacks any player outside your fleet, faction and pacts.
// With no faction and no fleet, that is every player here.
IF in_battle()
  IF hull_pct() < 30
    RETREAT
  ELSE
    STANCE "fire"
  END
ELSE IF enemy_nearby()
  ATTACK "nearest"
ELSE IF pirate_nearby()
  ATTACK "nearest"
END`,
    },
  ],
  repair: [
    {
      label: 'Repair me, then allies',
      script: `// Repair your ship when you are here, else a hurt faction mate.
IF owner_hull_pct() < 95
  REPAIR "owner"
ELSE IF ally_hull_below(90)
  REPAIR "nearest_ally"
END`,
    },
  ],
  salvage: [
    {
      label: 'Loot wrecks, hand items to my ship',
      script: `// Take items from wrecks here. When nearly full, move
// them to your ship. You must be at the same place.
IF cargo_pct() >= 90
  TRANSFER
ELSE
  LOOT "nearest"
END`,
    },
    {
      label: 'Salvage wrecks, hand scrap to my ship',
      script: `// Break wrecks here into materials. This destroys the wreck.
IF cargo_pct() >= 90
  TRANSFER
ELSE
  SALVAGE "nearest"
END`,
    },
  ],
  scout: [
    {
      label: 'Report players here every 10 ticks',
      script: `IF tick() % 10 == 0
  SCAN
END`,
    },
    {
      label: 'Report resources here every 30 ticks',
      script: `IF tick() % 30 == 0
  SURVEY
END`,
    },
  ],
}

/** Actions each type accepts (gameserver dronelang validActions). */
export const ACTIONS: Record<string, string[]> = {
  mining: ['MINE', 'DEPOSIT', 'TRANSFER', 'JETTISON', 'MOVE "poi"', 'WAIT'],
  combat: ['ATTACK "nearest"', 'ATTACK "player"', 'ADVANCE', 'RETREAT', 'STANCE "fire|evade|brace"', 'MOVE "poi"', 'WAIT'],
  repair: ['REPAIR "owner"', 'REPAIR "nearest_ally"', 'REPAIR "player"', 'MOVE "poi"', 'WAIT'],
  salvage: ['LOOT "nearest"', 'SALVAGE "nearest"', 'DEPOSIT', 'TRANSFER', 'JETTISON', 'MOVE "poi"', 'WAIT'],
  scout: ['SCAN', 'SURVEY', 'MOVE "poi"', 'WAIT'],
}

export const CONDITIONS = [
  'cargo_pct() >= 90', 'cargo_full()', 'hull_pct() < 30', 'at("poi")', 'traveling()',
  'tick() % 10 == 0', 'mem("key") == "value"', 'enemy_nearby()', 'pirate_nearby()',
  'in_battle()', 'owner_hull_pct() < 50', 'resource_available()', 'ally_hull_below(50)',
]

export const slotsOf = (script: string): Slot[] =>
  (['BELT', 'STATION'] as const).filter((s) => script.includes(`{${s}}`))

export const fillTemplate = (script: string, picks: Partial<Record<Slot, string>>): string =>
  script.replace(/\{(BELT|STATION)\}/g, (whole, slot: Slot) => picks[slot] || whole)
