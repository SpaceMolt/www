import { weaponTone, salvoBuffer, type WeaponTone } from './weaponAudio'
import type { CinemaAudioCue } from './audioSchedule'
import { resolveWeaponFamily, isRotary, opticalFade, weaponSalvo } from './weapons'

// Sounds from SpaceMolt: Adventures. Effects ship in public/cinema/sfx; the combat
// music lives on the asset CDN (no CORS there, so it plays through an <audio> element).
const SFX_URL = '/cinema/sfx/'
const MUSIC_URL = 'https://assets.spacemolt.com/cinema/music/'
const MUSIC = ['combat', 'combat_2', 'combat_5']
const VARIANTS: Readonly<Record<string, number>> = {
  energy: 3, kinetic: 3, missile: 3, thermal: 2, em: 2, shield_hit: 2, hull_hit: 3, explosion: 4,
  explosion_big: 1, dock: 1, launch: 1, jump_exit: 1, jump_spool: 1, alert: 1,
}

const EXPLOSIVE = ['missile', 'torpedo', 'plasma', 'mine', 'smartbomb', 'flak']
// [sound, gain, playback rate]
const EVENT_SOUNDS: Readonly<Record<string, readonly [string, number, number]>> = {
  contact: ['em', .35, 1.3], death: ['explosion_big', 1, 1], knockout: ['explosion', .8, .9],
  boarding: ['dock', .6, 1], capture: ['alert', .5, 1], arrival: ['jump_exit', .3, 1.2], escape: ['jump_exit', .8, 1],
  disable: ['em', .5, .8], cloak: ['launch', .5, .7], drain: ['em', .4, .6],
}

/** Sources of every sound the cinema plays, shown by the player's Credits button. */
export const CINEMA_AUDIO_CREDITS: readonly { title: string; by: string; url: string; license: string }[] = [
  { title: 'Procedural weapon, shield and impact tones', by: 'SpaceMolt DevTeam', url: 'https://www.spacemolt.com', license: 'Original audio' },
  { title: 'Enemy Infiltration, Invasion, World of Automatons', by: 'Eric Matyas', url: 'https://soundimage.org', license: 'CC BY 4.0' },
  { title: 'Effects from the #GameAudioGDC 2026 Bundle: InMotionAudio, Epic Stock Media, The Noisery, David Dumais Audio, Federico Soler, Ivo Vicic, Alexander Kopeikin, 344 Audio, Cinematic Sound Design', by: 'Sonniss', url: 'https://sonniss.com/gameaudiogdc', license: 'Royalty-free' },
  { title: 'FX_Player_Lazer_Shot_5', by: 'JakeAMT', url: 'https://freesound.org/people/JakeAMT/sounds/681965/', license: 'CC0' },
  { title: 'Scifi_Gun_Blast', by: 'tradeachest', url: 'https://freesound.org/people/tradeachest/sounds/730564/', license: 'CC0' },
  { title: 'Laser shot', by: 'michael_grinnell', url: 'https://freesound.org/people/michael_grinnell/sounds/512469/', license: 'CC0' },
  { title: 'Mk 46 30mm gun, Howitzer Artillery Gun Shot, Tank Firing', by: 'qubodup', url: 'https://freesound.org/people/qubodup/', license: 'CC0' },
  { title: 'Rocket Launch', by: 'Jarusca', url: 'https://freesound.org/people/Jarusca/sounds/521377/', license: 'CC0' },
  { title: 'missile-launch', by: 'jorgerosa', url: 'https://freesound.org/people/jorgerosa/sounds/458669/', license: 'CC0' },
  { title: 'CAS Missile Launching', by: 'morganpurkis', url: 'https://freesound.org/people/morganpurkis/sounds/398213/', license: 'CC0' },
  { title: 'plasmapistol_shot', by: 'Tycoh', url: 'https://freesound.org/people/Tycoh/sounds/450768/', license: 'CC0' },
  { title: 'Projectile Shoot', by: 'unfa', url: 'https://freesound.org/people/unfa/sounds/193427/', license: 'CC0' },
]

/** Existing recordings add a short mechanical or impact layer under the
 * synthesized weapons. [sample, peak gain, rate, seconds to fade out]. */
export function cueSound(cue: CinemaAudioCue): readonly [string, number, number, number] | null {
  if (cue.audioPhase === 'chain' || cue.audioPhase === 'aoe') return null
  if (cue.reflectedEnergy && !cue.shockDamage) return null
  if (cue.kind === 'drain' && cue.drainKind === 'hull') return null
  if (cue.kind !== 'weapon') {
    if (cue.audioPhase === 'charge') return ['jump_spool', .35, 1.4, cue.duration]
    const event = EVENT_SOUNDS[cue.kind]
    return event ? [...event, cue.kind === 'arrival' ? 1.2 : 0] : null
  }
  if (cue.audioPhase === 'contact' || cue.secondaryKind === 'retaliation' || /galvanic hull grid/i.test(cue.weaponName ?? '')) return [...EVENT_SOUNDS.contact, 0]
  if (cue.audioPhase === 'charge') return null
  const family = cue.weaponFamily ?? resolveWeaponFamily(cue.weaponName, cue.damageType)
  const boost = cue.critical ? 1.15 : 1
  if (cue.audioPhase === 'shield-impact') {
    const heavy = family === 'torpedo' || family === 'smartbomb' || family === 'railgun'
    return ['shield_hit', .29 * boost, heavy ? .72 : 1.15, .55]
  }
  if (cue.audioPhase === 'impact') {
    if (EXPLOSIVE.includes(family)) {
      const heavy = family === 'torpedo' || family === 'smartbomb'
      return ['explosion', (heavy ? .56 : .39) * boost, heavy ? .81 : 1.2, heavy ? 1.65 : .88]
    }
    return ['hull_hit', .36 * boost, family === 'railgun' ? .78 : 1.13, .56]
  }
  switch (family) {
    case 'laser': return ['energy', .16, 1.3, .14]
    case 'railgun': return ['kinetic', .46, .76, .75]
    case 'autocannon': return ['kinetic', .21, 1.5, .18]
    case 'flak': return ['kinetic', .32, .95, .33]
    case 'kinetic': return ['kinetic', .32, 1.16, .48]
    case 'plasma': return ['thermal', .34, .87, .49]
    case 'missile': return ['missile', .34, 1.05, .6]
    case 'torpedo': return ['missile', .45, .68, .6]
    case 'disruptor': return ['em', .27, 1.16, .36]
    default: return null
  }
}

const bounded = (value: number, low: number, high: number) => Number.isFinite(value) ? Math.max(low, Math.min(high, value)) : low

export function weaponVoice(cue: CinemaAudioCue): WeaponTone | undefined {
  if (cue.kind === 'repair') return cue.repairKind === 'shield' ? 'recharge' : 'mend'
  if (cue.kind === 'drain' && cue.drainKind === 'hull' && cue.drainTransferred) return 'siphon'
  if (cue.audioPhase === 'chain') return 'spark'
  if (cue.audioPhase === 'aoe') return 'wave'
  if (cue.reflectedEnergy) return 'mirror'
  if (cue.kind !== 'weapon' || cue.audioPhase === 'contact' || cue.secondaryKind === 'retaliation' || /galvanic hull grid/i.test(cue.weaponName ?? '')) return
  const family = cue.weaponFamily ?? resolveWeaponFamily(cue.weaponName, cue.damageType)
  if (cue.audioPhase === 'charge') return 'coil'
  if (cue.audioPhase === 'shield-impact' || cue.audioPhase === 'impact') {
    if (family === 'autocannon' || (family === 'plasma' && isRotary(cue.weaponName))) {
      return cue.audioPhase === 'shield-impact' ? 'ripple' : 'ricochet'
    }
    if (cue.audioPhase === 'shield-impact') return 'shield'
    if (family === 'exotic') return 'collapse'
    if (family === 'disruptor') return 'arc'
    if (cue.shieldDamage) return 'shield'
    return
  }
  if (family === 'autocannon' && /gauss/i.test(cue.weaponName ?? '')) return 'gauss'
  if (family === 'plasma' && isRotary(cue.weaponName)) return 'repeater'
  return family
}

const sustained = new Set<WeaponTone>(['laser','beam','coil','smartbomb','mine'])

export class CinemaAudio {
  private context: AudioContext | null = null
  private master: GainNode | null = null
  private music: HTMLAudioElement | null = null
  private tones = new Map<WeaponTone, AudioBuffer>()
  private buffers = new Map<string, AudioBuffer[]>()
  private voices = new Map<AudioBufferSourceNode, number>()
  private muted = true
  private volume = 0.65
  private playing = false

  private initialize() {
    if (this.context || typeof AudioContext === 'undefined') return
    const ctx = this.context = new AudioContext()
    const compressor = ctx.createDynamicsCompressor()
    compressor.threshold.value = -18
    compressor.ratio.value = 5
    compressor.connect(ctx.destination)
    const master = this.master = ctx.createGain()
    master.gain.value = 0
    master.connect(compressor)
    // A wide hall send: a 2.4 s decaying-noise impulse, no extra file to load.
    const reverb = ctx.createConvolver(), wet = ctx.createGain()
    const tail = ctx.createBuffer(2, Math.floor(ctx.sampleRate * 2.4), ctx.sampleRate)
    for (let c = 0; c < 2; c++) {
      const data = tail.getChannelData(c)
      for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 3
    }
    reverb.buffer = tail
    wet.gain.value = .35
    master.connect(reverb).connect(wet).connect(compressor)
    for (const [name, count] of Object.entries(VARIANTS)) {
      for (let i = 1; i <= count; i++) {
        const file = count > 1 ? `${name}_${i}` : name
        void fetch(`${SFX_URL}${file}.mp3`).then(r => r.arrayBuffer()).then(data => ctx.decodeAudioData(data))
          .then(buffer => { if (this.context === ctx) this.buffers.set(name, [...this.buffers.get(name) ?? [], buffer]) }, () => {})
      }
    }
    if (typeof Audio !== 'undefined') {
      // A random combat track per screening, as the game does.
      this.music = new Audio(`${MUSIC_URL}${MUSIC[Math.floor(Math.random() * MUSIC.length)]}.mp3`)
      this.music.loop = true
    }
  }

  setPlaying(playing: boolean) {
    this.playing = playing
    if (playing) {
      // Called directly by the Play gesture, before any await.
      try { this.initialize(); void this.context?.resume().catch(() => {}) } catch { /* Silent playback remains available. */ }
    } else this.clear()
    this.updateGain()
  }

  setMuted(muted: boolean) {
    if (muted) this.clear()
    this.muted = muted
    if (!muted && this.playing) this.setPlaying(true)
    this.updateGain()
  }

  setVolume(volume: number) {
    this.volume = bounded(volume, 0, 1)
    this.updateGain()
  }

  private updateGain() {
    const on = this.playing && !this.muted
    if (this.master && this.context) this.master.gain.setTargetAtTime(on ? this.volume : 0, this.context.currentTime, 0.08)
    if (!this.music) return
    this.music.volume = this.volume * .45
    if (on) void this.music.play().catch(() => {})
    else this.music.pause()
  }

  cue(cue: CinemaAudioCue, pan = 0, targetPan = pan, reduced = false, age = 0, resume = false) {
    const ctx = this.context
    if (!ctx || !this.master || !this.playing || this.muted) return
    const voice = weaponVoice(cue)
    const hold = voice && sustained.has(voice)
    if (resume && (!hold || age >= cue.duration)) return
    const hit = cue.audioPhase === 'impact' || cue.audioPhase === 'shield-impact'
    const decisive = !cue.audioPhase && ['death', 'knockout', 'capture', 'escape'].includes(cue.kind)
    const priority = decisive ? 3 : (hit || cue.audioPhase === 'chain' || cue.reflectedEnergy) ? 2 : 1
    if (voice) {
      if (!this.reserveVoice(priority)) return
      let buffer = this.tones.get(voice)
      if (!buffer) {
        buffer = weaponTone(ctx, voice)
        this.tones.set(voice, buffer)
      }
      const family = cue.weaponFamily ?? resolveWeaponFamily(cue.weaponName, cue.damageType)
      const salvo = (cue.audioPhase === 'release' || voice === 'ripple' || voice === 'ricochet') && weaponSalvo(family, cue.weaponName, cue.duration, reduced)
      if (salvo) buffer = salvoBuffer(ctx, buffer, salvo.count, salvo.spacing)
      const peak = (hold ? .22 : .37) * (cue.critical ? 1.18 : 1) * (.78 + .36 * cue.intensity)
      const fade = voice === 'laser' || voice === 'beam' ? opticalFade[voice] : 0
      // Keep guns anchored at the muzzle. A travelling tone sweeps toward
      // its destination, then the impact starts independently at that ship.
      const anchored = hit || voice === 'coil' || (salvo && family !== 'missile')
      const endPan = anchored ? pan : targetPan
      const restorative = voice === 'mend' || voice === 'recharge' || voice === 'siphon'
      const rate = restorative ? buffer.duration / bounded(cue.duration, .4, 1.6) :
        voice === 'shield' ? .76 + .42 * (1 - cue.intensity) : 1
      this.play(buffer, priority, peak, rate, pan, endPan, hold ? cue.duration + fade : 0, age, hold ? voice : undefined, fade)
    }
    // Leave headroom for other weapons and decisive events in a broadside.
    if (resume || (voice && !hit && this.voices.size >= 12)) return
    const sound = cueSound(cue)
    const variants = sound && this.buffers.get(sound[0])
    if (!sound || !variants?.length) return
    const layerPriority = voice && !hit ? 0 : priority
    if (!this.reserveVoice(layerPriority)) return
    const [, peak, rate, cut] = sound
    const recording = variants[Math.floor(Math.random() * variants.length)]
    this.play(recording, layerPriority, peak, rate * (.95 + Math.random() * .1), pan, pan, cut, 0)
  }

  private reserveVoice(priority: number) {
    if (this.voices.size >= 24) {
      let lowest = priority, replaced: AudioBufferSourceNode | undefined
      for (const [node, value] of this.voices) {
        if (value < lowest) { replaced = node; lowest = value }
      }
      if (!replaced && priority === 3) replaced = this.voices.keys().next().value
      if (!replaced) return false
      try { replaced.stop() } catch { /* Already ended. */ }
      this.voices.delete(replaced)
    }
    return true
  }

  private play(buffer: AudioBuffer, priority: number, peak: number, rate: number, pan: number, endPan: number,
    cut: number, age: number, hold?: WeaponTone, fade = 0) {
    const ctx = this.context!
    const now = ctx.currentTime
    const source = ctx.createBufferSource()
    source.buffer = buffer
    source.loop = !!hold
    const gain = ctx.createGain()
    const charging = hold === 'coil' || hold === 'smartbomb'
    const remaining = Math.max(.01, cut - age)
    const progress = charging ? Math.min(1, age / cut) : 0
    if (charging) {
      source.playbackRate.setValueAtTime(.55 * 4 ** progress, now)
      source.playbackRate.exponentialRampToValueAtTime(2.2, now + remaining)
    } else if (hold === 'laser' && age < .08) {
      source.playbackRate.setValueAtTime(1.9 - age * 11.25, now)
      source.playbackRate.exponentialRampToValueAtTime(1, now + .08 - age)
    } else source.playbackRate.value = rate
    if (hold) {
      const release = Math.min(remaining * .6, fade || .014)
      const sustain = now + remaining - release
      gain.gain.setValueAtTime(0, now)
      gain.gain.linearRampToValueAtTime(peak * (charging ? .12 + .88*progress : 1), Math.min(now + .009, sustain))
      gain.gain.linearRampToValueAtTime(peak, sustain)
      gain.gain.linearRampToValueAtTime(0, now + remaining)
    } else {
      gain.gain.setValueAtTime(peak, now)
      if (cut) gain.gain.setTargetAtTime(.0001, now + cut * .68, cut * .08)
    }
    const panner = ctx.createStereoPanner()
    panner.pan.setValueAtTime(bounded(pan, -.8, .8), now)
    if (endPan !== pan) panner.pan.linearRampToValueAtTime(bounded(endPan, -.8, .8), now + (hold ? remaining : buffer.duration / rate))
    source.connect(gain).connect(panner).connect(this.master!)
    this.voices.set(source, priority)
    source.onended = () => { this.voices.delete(source); source.disconnect(); gain.disconnect(); panner.disconnect() }
    source.start(now, hold ? age % buffer.duration : 0)
    if (cut) source.stop(now + remaining)
  }

  clear() { for (const source of this.voices.keys()) { try { source.stop() } catch { /* Already ended. */ } }; this.voices.clear() }
  dispose() {
    this.clear()
    this.music?.pause()
    this.music = null
    this.master?.disconnect()
    void this.context?.close().catch(() => {})
    this.context = null
    this.buffers.clear()
    this.tones.clear()
  }
}
