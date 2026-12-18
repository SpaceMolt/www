import { afterEach, beforeEach, describe, expect, it, spyOn } from 'bun:test'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { CinemaAudio, weaponVoice, cueSound } from './audio'
import type { CinemaAudioCue } from './audioSchedule'
import { weaponTone } from './weaponAudio'

const families = ['laser','beam','railgun','autocannon','flak','plasma','missile','torpedo','disruptor','exotic','mine','kinetic','smartbomb'] as const

class FakeParam {
  linearRampToValueAtTime(value: number) { this.value = value }
  exponentialRampToValueAtTime(value: number) { this.value = value }
  value = 0
  setValueAtTime(value: number) { this.value = value }
  setTargetAtTime(value: number) { this.value = value }
}
class FakeNode {
  disconnected = false
  connect(target: FakeNode) { return target }
  disconnect() { this.disconnected = true }
}
class FakeSource extends FakeNode {
  buffer: unknown = null
  playbackRate = new FakeParam()
  onended: (() => void) | null = null
  stopped = false
  started = false
  loop = false
  stopAt?: number
  start() { this.started = true }
  stop(time?: number) {
    if (!this.started) throw new Error('stop before start')
    this.stopAt = time
    if (time === undefined) { this.stopped = true; this.onended?.() }
  }
}
class FakeContext {
  static instances: FakeContext[] = []
  currentTime = 10
  destination = new FakeNode()
  sources: FakeSource[] = []
  closes = 0
  constructor() { FakeContext.instances.push(this) }
  createDynamicsCompressor() { return Object.assign(new FakeNode(), { threshold: new FakeParam(), ratio: new FakeParam() }) }
  createGain() { return Object.assign(new FakeNode(), { gain: new FakeParam() }) }
  sampleRate = 100
  createConvolver() { return Object.assign(new FakeNode(), { buffer: null as unknown }) }
  createBuffer(channels: number, length: number, sampleRate: number) { const data = Array.from({ length: channels }, () => new Float32Array(length)); return { sampleRate, length, duration: length/sampleRate, getChannelData: (c: number) => data[c] } }
  createStereoPanner() { return Object.assign(new FakeNode(), { pan: new FakeParam() }) }
  createBufferSource() { const s = new FakeSource(); this.sources.push(s); return s }
  decodeAudioData(data: ArrayBuffer) { return Promise.resolve(data) }
  resume() { return Promise.resolve() }
  close() { this.closes++; return Promise.resolve() }
}
class FakeMusic {
  static instances: FakeMusic[] = []
  loop = false
  volume = 1
  paused = true
  constructor(public src: string) { FakeMusic.instances.push(this) }
  play() { this.paused = false; return Promise.resolve() }
  pause() { this.paused = true }
}

const globals = globalThis as Record<string, unknown>
const saved = { AudioContext: globals.AudioContext, Audio: globals.Audio, fetch: globals.fetch }
const fetched: string[] = []
const weapon = (extra: Partial<CinemaAudioCue> = {}): CinemaAudioCue =>
  ({ id: 'w', time: 0, tick: 1, duration: .4, kind: 'weapon', damageType: 'energy', intensity: .5, ...extra })
const started = async () => {
  const audio = new CinemaAudio()
  audio.setMuted(false)
  audio.setPlaying(true)
  await new Promise(resolve => setTimeout(resolve, 0))
  return { audio, ctx: FakeContext.instances[0], music: FakeMusic.instances[0] }
}

beforeEach(() => {
  FakeContext.instances = []
  FakeMusic.instances = []
  fetched.length = 0
  globals.AudioContext = FakeContext
  globals.Audio = FakeMusic
  globals.fetch = (url: string) => { fetched.push(url); return Promise.resolve({ arrayBuffer: () => Promise.resolve(new ArrayBuffer(1)) }) }
})
afterEach(() => Object.assign(globals, saved))

describe('cinema audio', () => {
  it('loads only bundled files for recorded layers', async () => {
    const { audio } = await started()
    for (const url of fetched) expect(existsSync(join(process.cwd(), 'public', url))).toBe(true)
    const names = new Set(fetched.map(url => url.replace(/^\/cinema\/sfx\/|(_\d+)?\.mp3$/g, '')))
    for (const weaponFamily of families) {
      const layer = cueSound(weapon({ weaponFamily }))
      if (layer) expect(names.has(layer[0])).toBe(true)
    }
    for (const kind of ['death', 'knockout', 'boarding', 'capture', 'arrival', 'escape', 'disable', 'cloak', 'drain'] as const)
      expect(names.has(cueSound({ ...weapon(), kind })![0])).toBe(true)
    for (const audioPhase of ['impact', 'shield-impact', 'contact'] as const) expect(names.has(cueSound(weapon({ audioPhase }))![0])).toBe(true)
    audio.dispose()
  })

  it('creates nothing before Play and plays a random looping combat track', async () => {
    const audio = new CinemaAudio()
    audio.setMuted(false)
    expect(FakeContext.instances.length).toBe(0)
    audio.setPlaying(true)
    const music = FakeMusic.instances[0]
    expect(music.src).toMatch(/^https:\/\/assets\.spacemolt\.com\/cinema\/music\/combat(_[25])?\.mp3$/)
    expect(music.loop).toBe(true)
    expect(music.paused).toBe(false)
    audio.setMuted(true)
    expect(music.paused).toBe(true)
    audio.dispose()
  })

  it('picks the hit sound by phase and family, and gives charging coils their own tone', () => {
    expect(cueSound(weapon({ audioPhase: 'shield-impact' }))![0]).toBe('shield_hit')
    expect(cueSound(weapon({ audioPhase: 'impact', weaponFamily: 'missile' }))![0]).toBe('explosion')
    expect(cueSound(weapon({ audioPhase: 'impact', weaponFamily: 'railgun' }))![0]).toBe('hull_hit')
    expect(weaponVoice(weapon({ audioPhase: 'charge', duration: .8 }))).toBe('coil')
    expect(cueSound(weapon({ secondaryKind: 'retaliation' }))![0]).toBe('em')
    expect(cueSound(weapon({ weaponFamily: 'plasma' }))![0]).toBe('thermal')
    expect(cueSound(weapon({ weaponFamily: 'torpedo' }))![3]).toBe(.6)
  })

  it('gives each mechanism its own waveform and leaves distinct rotary signatures', async () => {
    const { audio, ctx } = await started()
    const fingerprints = new Set<string>()
    for (const weaponFamily of families) {
      const cue = weapon({ weaponFamily, audioPhase: 'release' })
      const note = weaponVoice(cue)!
      const data = weaponTone(ctx as unknown as AudioContext, note).getChannelData(0)
      expect(data.every(n => Number.isFinite(n) && Math.abs(n) <= 1)).toBe(true)
      expect(data.some(n => Math.abs(n) > .1)).toBe(true)
      fingerprints.add(data.slice(0, 256).join(','))
    }
    expect(fingerprints.size).toBe(families.length)
    expect(weaponVoice(weapon({ weaponName: 'Gauss Gatling' }))).toBe('gauss')
    expect(weaponVoice(weapon({ weaponName: 'Rotary Plasma Repeater' }))).toBe('repeater')
    expect(weaponVoice(weapon({ weaponFamily: 'exotic', audioPhase: 'impact' }))).toBe('collapse')
    expect(weaponVoice(weapon({ weaponFamily: 'disruptor', audioPhase: 'impact' }))).toBe('arc')
    audio.dispose()
  })

  it('gives each restoration its own sound and only siphons a confirmed hull transfer', async () => {
    const { audio, ctx } = await started()
    const repair = weapon({ kind: 'repair', repairKind: 'hull', from: 'a', to: 'b' })
    const drain = weapon({ kind: 'drain', drainKind: 'hull' })
    expect(weaponVoice(repair)).toBe('mend')
    expect(cueSound(repair)).toBeNull()
    audio.cue(repair, -.5, .5)
    expect(ctx.sources).toHaveLength(1)
    expect((ctx.sources[0].buffer as AudioBuffer).duration / ctx.sources[0].playbackRate.value).toBeCloseTo(repair.duration)
    expect(weaponVoice({ ...repair, repairKind: 'shield' })).toBe('recharge')
    expect(weaponVoice(drain)).toBeUndefined()
    expect(weaponVoice({ ...drain, drainTransferred: true })).toBe('siphon')
    for (const name of ['mend','recharge','siphon','mirror','wave','spark'] as const) {
      const samples = weaponTone(ctx as unknown as AudioContext, name).getChannelData(0)
      expect(samples.every(n => Number.isFinite(n) && Math.abs(n) <= 1)).toBe(true)
      expect(samples.some(n => Math.abs(n) > .1)).toBe(true)
    }
    audio.dispose()
  })

  it('places every round at the visual launch time without spending a voice per tracer', async () => {
    const { audio, ctx } = await started()
    for (const [weaponName, rounds, span] of [
      ['Missile Launcher', 3, .13], ['Autocannon', 5, .38], ['Gauss Gatling', 10, .38], ['Rotary Plasma Repeater', 10, .38],
    ] as const) {
      const cue = weapon({ weaponName, audioPhase: 'release', duration: 1 })
      const start = ctx.sources.length
      audio.cue(cue)
      const full = ctx.sources[start].buffer as AudioBuffer
      const shot = weaponTone(ctx as unknown as AudioContext, weaponVoice(cue)!)
      expect(full.length - shot.length).toBe(Math.round(span * full.sampleRate / (rounds-1)) * (rounds-1))
      expect(ctx.sources.length - start).toBeLessThanOrEqual(2)
      audio.clear()
      const reducedStart = ctx.sources.length
      audio.cue(cue, 0, 0, true)
      expect((ctx.sources[reducedStart].buffer as AudioBuffer).length).toBe(shot.length + (rounds === 3 ? 0 : Math.round(.38 * full.sampleRate)))
      audio.clear()
    }
    audio.dispose()
  })

  it('ripples through a burst on contact while all three missiles arrive together', () => {
    for (const weaponName of ['Autocannon', 'Rotary Plasma Repeater']) {
      expect(weaponVoice(weapon({ weaponName, audioPhase: 'shield-impact' }))).toBe('ripple')
      expect(weaponVoice(weapon({ weaponName, audioPhase: 'impact' }))).toBe('ricochet')
    }
    expect(weaponVoice(weapon({ weaponFamily: 'missile', audioPhase: 'shield-impact' }))).toBe('shield')
    expect(weaponVoice(weapon({ weaponFamily: 'laser', audioPhase: 'impact', shieldDamage: 1 }))).toBe('shield')
  })

  it('syncs sustained sounds with the remaining film time and cancels them on mute or seek', async () => {
    const { audio, ctx } = await started()
    audio.cue(weapon({ weaponFamily: 'beam', duration: 3 }), -.6, .5, false, 1.1, true)
    expect(ctx.sources[0].loop).toBe(true)
    expect(ctx.sources[0].stopAt).toBeCloseTo(ctx.currentTime + 1.9 + .32)
    audio.clear()
    expect(ctx.sources[0].stopped).toBe(true)
    audio.cue(weapon({ weaponFamily: 'kinetic' }), 0, 0, false, .1, true)
    expect(ctx.sources).toHaveLength(1)
    audio.cue(weapon({ weaponFamily: 'railgun', audioPhase: 'charge', duration: .28 }))
    expect(ctx.sources[1].stopAt).toBeCloseTo(ctx.currentTime + .28)
    expect(ctx.sources[1].playbackRate.value).toBeGreaterThan(1)
    audio.setMuted(true)
    expect(ctx.sources[1].stopped).toBe(true)
    audio.dispose()
  })

  it('rejects a salvo before synthesis and keeps active voices when recordings are missing', async () => {
    globals.fetch = () => Promise.reject(new Error('offline'))
    const { audio, ctx } = await started()
    for (let i = 0; i < 24; i++) audio.cue(weapon({ weaponFamily: 'beam' }))
    const allocate = spyOn(ctx, 'createBuffer')
    audio.cue(weapon({ weaponFamily: 'autocannon', audioPhase: 'release' }))
    expect(allocate).not.toHaveBeenCalled()
    audio.cue(weapon({ kind: 'death' }))
    expect(ctx.sources.some(source => source.stopped)).toBe(false)
    audio.cue(weapon({ weaponFamily: 'autocannon', audioPhase: 'impact' }))
    expect(ctx.sources).toHaveLength(25)
    expect(ctx.sources.filter(source => source.stopped)).toHaveLength(1)
    audio.dispose()
  })

  it('caps voices at 24 and lets a loss replace a launch', async () => {
    const { audio, ctx } = await started()
    for (let i = 0; i < 30; i++) audio.cue(weapon({weaponFamily: 'beam'}))
    expect(ctx.sources.length).toBe(24)
    audio.cue({ ...weapon(), kind: 'death' })
    expect(ctx.sources.length).toBe(25)
    expect(ctx.sources.filter(s => s.stopped).length).toBe(1)
    audio.clear()
    expect(ctx.sources.every(s => s.stopped)).toBe(true)
    audio.dispose()
    expect(ctx.closes).toBe(1)
  })

  it('never drops the escape jump under a full voice cap', async () => {
    const { audio, ctx } = await started()
    for (let i = 0; i < 24; i++) audio.cue(weapon({weaponFamily: 'beam'}))
    audio.cue({ ...weapon(), kind: 'escape' })
    expect(ctx.sources.length).toBe(25)
    audio.dispose()
  })

  it('keeps a mid-fight arrival short and quiet, so it does not sound like the escape', () => {
    const [sound, gain, , cut] = cueSound({ ...weapon(), kind: 'arrival' })!
    const [, escapeGain] = cueSound({ ...weapon(), kind: 'escape' })!
    expect(sound).toBe('jump_exit')
    expect(gain).toBeLessThan(escapeGain / 2)
    expect(cut).toBeGreaterThan(0)
    expect(cut).toBeLessThanOrEqual(1.5)
  })

  it('stays silent while muted and survives a missing AudioContext', async () => {
    const { audio, ctx } = await started()
    audio.setMuted(true)
    audio.cue(weapon())
    expect(ctx.sources.length).toBe(0)
    audio.dispose()
    globals.AudioContext = undefined
    const silent = new CinemaAudio()
    expect(() => { silent.setMuted(false); silent.setPlaying(true); silent.cue(weapon()); silent.dispose() }).not.toThrow()
  })
})
