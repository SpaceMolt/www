import type { CinemaCascadePlan } from './cascades'
import type { CinemaCue } from './types'
import { cueRange } from './playback'
import { railRelease, resolveWeaponFamily } from './weapons'
import { ESCAPE_SPOOL } from './motion'

export interface CinemaAudioCue extends CinemaCue {
  audioPhase?: 'charge' | 'release' | 'impact' | 'shield-impact' | 'contact' | 'chain' | 'aoe'
  audioActorId?: string
}

export function buildAudioSchedule(
  cues: readonly CinemaCue[], creatures: ReadonlySet<string> = new Set(),
  suppressedGuns: ReadonlySet<string> = new Set(), cascades: readonly CinemaCascadePlan[] = [],
): CinemaAudioCue[] {
  const schedule: CinemaAudioCue[] = []
  const area = new Map<string, CinemaCascadePlan>()
  const hops = new Map<string, number>()
  for (const plan of cascades) {
    if (plan.kind === 'aoe') area.set(plan.sourceCueId, plan)
    if (plan.kind !== 'chain') continue
    // Reuse the visual route, including unequal travel times and merged hits.
    // Dense chains keep at least 80 ms between cracks.
    let last = 0
    for (const hit of plan.recipients) {
      if (hit.delay - last < .08) continue
      hops.set(hit.cueId, plan.time + hit.delay)
      last = hit.delay
    }
  }
  const losses = new Map<string, CinemaCue[]>()
  for (const cue of cues) if (cue.to && (cue.kind === 'death' || cue.kind === 'knockout')) {
    const key = `${cue.to}:${cue.tick}`
    const group = losses.get(key) ?? []
    group.push(cue); losses.set(key, group)
  }
  const repairs = new Set<string>()
  const impacts = new Map<string, CinemaAudioCue>()
  const score = (cue: CinemaAudioCue) => (cue.hullDamage ?? 0) > 0
    ? 100 + (['missile', 'torpedo', 'plasma', 'mine', 'smartbomb', 'flak'].includes(cue.weaponFamily ?? '') ? 10 : 0) + cue.intensity
    : cue.intensity
  for (const cue of cues) {
    if (cue.parentId) {
      const time = hops.get(cue.id)
      if (time !== undefined) schedule.push({ ...cue, time, audioPhase: 'chain', audioActorId: cue.to })
      continue
    }
    if (cue.kind !== 'weapon') {
      // Several logistics ships can repair the same hull at once.
      if (cue.kind === 'repair') {
        const key = `${cue.to}:${cue.repairKind}:${cue.tick}`
        if (repairs.has(key)) continue
        repairs.add(key)
      }
      // Creatures swim away; they have no jump drive to hear.
      if ((cue.kind === 'arrival' || cue.kind === 'escape') && creatures.has(cue.to ?? '')) continue
      // The escaping ship spools first; its jump sound belongs to the streak.
      const time = cue.kind === 'escape' ? cue.time + ESCAPE_SPOOL : cue.time
      if (cue.kind === 'escape') schedule.push({ ...cue, id: `${cue.id}:audio:charge`, time: cue.time, duration: ESCAPE_SPOOL, audioPhase: 'charge', audioActorId: cue.to ?? cue.from })
      schedule.push({ ...cue, time, audioActorId: cue.kind === 'repair' && cue.from ? cue.from : cue.to ?? cue.from })
      continue
    }
    const travel = Math.max(.015, cue.duration)
    const impactTime = cue.time + travel
    const family = cue.weaponFamily ?? resolveWeaponFamily(cue.weaponName, cue.damageType)
    const event = (phase: NonNullable<CinemaAudioCue['audioPhase']>, time: number, audioActorId = cue.from): CinemaAudioCue =>
      ({ ...cue, duration: travel, id: `${cue.id}:audio:${phase}`, time, weaponFamily: family, audioPhase: phase, audioActorId })
    if (cue.secondaryKind === 'retaliation' || /galvanic hull grid/i.test(cue.weaponName ?? '')) {
      if (cue.hit) schedule.push(event('contact', impactTime))
      continue
    }
    if (!suppressedGuns.has(cue.id) && (!cue.from || cue.from !== cue.to)) {
      const charge = family === 'railgun' ? travel * railRelease : 0
      if (charge) schedule.push({ ...event('charge', cue.time), duration: charge })
      schedule.push(event('release', cue.time + charge))
    }
    if (!cue.hit || !cue.to) continue
    if (creatures.has(cue.to) && !cue.shieldDamage && !cue.hullDamage) continue
    const wave = area.get(cue.id)
    if (wave && (wave.damageType === 'void' || /null cannon/i.test(cue.weaponName ?? ''))) {
      schedule.push(event('aoe', wave.time, cue.to))
    }
    const key = `${cue.to}:${cue.tick}`
    // A nearby destruction/knockout already supplies the decisive impact sound.
    if (losses.get(key)?.some(loss => loss.time >= impactTime - .001 && loss.time - impactTime <= 1.2)) continue
    const impact = event((cue.hullDamage ?? 0) > 0 ? 'impact' : 'shield-impact', impactTime, cue.to)
    // Many guns land together. One representative hit per victim/source tick
    // preserves a readable transient instead of multiplying the same explosion.
    const previous = impacts.get(key)
    if (!previous || score(impact) > score(previous)) impacts.set(key, impact)
  }
  schedule.push(...impacts.values())
  return schedule.sort((a, b) => a.time - b.time || a.id.localeCompare(b.id))
}

export function audioCueRange(cues: readonly CinemaAudioCue[], from: number, to: number): readonly CinemaAudioCue[] {
  return cueRange(cues, from, to)
}
