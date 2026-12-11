import { describe, it, expect } from 'bun:test'
import { formatSpecial } from './parts'

describe('formatSpecial', () => {
  it('splits module special tokens and gives each number its unit', () => {
    expect(formatSpecial('system_disable_1,shield_damage_bonus_100')).toBe('System Disable 1 tick, Shield Damage Bonus 100%')
    expect(formatSpecial('mines_per_use_2')).toBe('Mines Per Use 2')
    expect(formatSpecial('rad_harvesting')).toBe('Rad Harvesting')
  })
})
