import { minePulse, opticalPulse, type CinemaWeaponFamily } from './weapons'

export type WeaponTone = CinemaWeaponFamily | 'coil' | 'gauss' | 'repeater' | 'arc' | 'collapse' | 'shield' | 'ricochet' | 'ripple'
  | 'mirror' | 'wave' | 'spark' | 'mend' | 'recharge' | 'siphon'
const tau = 2 * Math.PI
const rate = 24000

/** One mono source per timbre, shared by the whole screening. Loops use
 * integer cycles so a long hold never clicks at a buffer boundary. */
export function weaponTone(ctx: AudioContext, name: WeaponTone): AudioBuffer {
  const seconds = {
    laser: tau / opticalPulse.laser, beam: tau / opticalPulse.beam, mine: tau / minePulse,
    coil: .25, smartbomb: .5, autocannon: .086, gauss: .072, repeater: .088,
    missile: .52, torpedo: .94, kinetic: .42, flak: .48, railgun: .71,
    plasma: .64, disruptor: .44, exotic: .93, arc: .36, collapse: .74, shield: .64, ricochet: .105, ripple: .12,
    mirror: .43, wave: 1.34, spark: .17, mend: .86, recharge: .86, siphon: .86,
  }[name]
  const length = Math.round(seconds * rate)
  const buffer = ctx.createBuffer(1, length, rate)
  const data = buffer.getChannelData(0)
  let seed = 73, low = 0, mid = 0, phase = 0
  const sin = Math.sin, exp = Math.exp
  for (let i = 0; i < length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    const noise = seed / 2147483648 - 1
    low += .045 * (noise - low)
    mid += .4 * (noise - mid)
    const t = i / rate, a = tau * t, cycle = tau * i / length
    // The sustained weapons have their own pulse and harmonic structure.
    if (name === 'laser') {
      const flare = exp(5 * (Math.cos(cycle) - 1))
      const carrier = 172*cycle + 15*sin(cycle) + 2.8*sin(31*cycle) + .35*sin(75*cycle)
      data[i] = (.48 + .52 * flare) * (.19*sin(carrier) + .13*sin(86*cycle - 7*sin(cycle)) + .18*mid + .06*sin(435*cycle + carrier))
    } else if (name === 'beam') {
      data[i] = (.78 + .22 * Math.cos(cycle)) * (.26*sin(67*cycle + sin(2*cycle)) + .17*sin(134*cycle + 1.7*sin(3*cycle)) + .09*sin(401*cycle + 2*sin(67*cycle)) + .38*low)
    } else if (name === 'coil') {
      data[i] = .25*sin(57*cycle + 2.8*sin(28*cycle)) + .12*sin(115*cycle)
    } else if (name === 'smartbomb') {
      data[i] = .31*sin(42*cycle + 1.5*sin(2*cycle)) + .19*sin(85*cycle) + .07*sin(174*cycle)
    } else if (name === 'mine') {
      data[i] = (.32*sin(456*cycle) + .18*sin(684*cycle)) * exp(16*(Math.cos(cycle)-1)) + .11*sin(39*cycle)
    } else {
      // A short pressure transient, followed by the mechanism or payload.
      const snap = (noise - mid) * exp(-145*t)
      const punch = sin(70*a + 9*(1-exp(-155*t)))
      let value: number
      switch (name) {
        case 'autocannon':
          value = .9*snap + (.52*punch + .45*mid)*exp(-43*t)
          break
        case 'gauss':
          value = .4*snap + .48*sin(380*a + 24*(1-exp(-240*t)))*exp(-62*t) + .36*punch*exp(-48*t)
          break
        case 'repeater':
          value = (.38*sin(176*a + 13*sin(32*a)*exp(-74*t)) + .6*low)*exp(-32*t)
          break
        case 'kinetic':
          value = .8*snap + (.6*punch + .65*mid)*exp(-23*t) + .09*sin(1020*a)*exp(-12*t)
          break
        case 'railgun':
          value = .9*snap + (.64*sin(51*a + 18*(1-exp(-80*t))) + .9*low)*exp(-7*t) + .24*sin(1420*a)*exp(-21*t)
          break
        case 'flak':
          value = (.86*mid + .43*punch)*exp(-15*t) + .38*noise*exp(-7*t)*Math.max(0,sin(47*a + 2*sin(18*a)))
          break
        case 'missile':
          value = .48*punch*exp(-32*t) + (.53*mid + .26*noise)*exp(-13*t)
            + (.15*sin(a*(570-434*t)) + 1.05*low + .14*mid)*sin(.5*cycle)*exp(-2*t)
          break
        case 'torpedo':
          value = .52*sin(46*a + 6*(1-exp(-70*t)))*exp(-6*t) + (1.15*low + .15*mid + .14*sin(a*(80+155*t)))*sin(cycle*.5)
          break
        case 'plasma':
          value = (.43*sin(104*a + 38*(1-exp(-32*t)) + 2*sin(19*a)) + mid*.35)*exp(-7*t)
          break
        case 'disruptor':
        case 'arc':
          phase += tau/rate * (name === 'arc' ? 730 + 470*low : 340 + 152*sin(29*a))
          value = (.32*sin(phase + 5*sin(137*a)) + .46*mid)*exp(-8*t)*(.68 + .32*sin(53*a))
          break
        case 'exotic':
          value = (.3*sin(83*a + 4*sin(31*a)) + .2*sin(a*(320-155*t)) + .1*sin(a*(130+250*t)))*exp(-3*t)
          break
        case 'collapse':
          value = (.29*sin(a*(410-260*t)) + .4*sin(a*(96-54*t)) + .7*low)*exp(-3.8*t)
          break
        case 'ricochet':
          value = .67*snap + (.4*mid + .21*sin(1710*a + 9*sin(42*a)))*exp(-39*t)
          break
        case 'ripple':
          value = (.33*sin(720*a + 3*sin(88*a)) + .32*mid)*exp(-33*t)
          break
        case 'mirror':
          // An upward glissando answers the laser's descending attack.
          value = .35*snap + .24*sin(1290*a - 230*(1-exp(-29*t)))*exp(-14*t)
            + (.15*sin(1511*a) + .12*sin(1530*a) + .23*sin(505*a))*exp(-8*t)
          break
        case 'spark':
          value = .94*snap + (.73*mid + .24*sin(930*a + 7*sin(89*a)))*exp(-23*t)*(.75+.25*sin(117*a))
          break
        case 'wave':
          // Sub-bass under the implosion, swelling as the field spreads.
          value = (.39*sin(43*a + 25*(1-exp(-9*t))) + .23*sin(a*(115-23*t)) + 1.05*low)
            * sin(.5*cycle)*exp(-.94*t)
          break
        case 'mend':
          value = (.19*sin(196*a + .7*sin(5*a)) + .11*sin(294*a) + .09*sin(392*a) + .26*low)
            * sin(.5*cycle)*(.8+.2*sin(13*a))
          break
        case 'recharge':
          value = (.13*sin(a*(320+140*t)) + .09*sin(a*(480+210*t)) + .065*sin(812*a)) * sin(.5*cycle)
          break
        case 'siphon':
          value = (.21*sin(a*(270-130*t) + 1.6*sin(21*a)) + .19*sin(74*a) + .48*low)
            * sin(.5*cycle)*(.69+.31*sin(7*a))
          break
        case 'shield':
          value = .34*snap + .30*sin(508*a+4*sin(23*a))*exp(-12*t) + (.125*sin(812*a) + .11*sin(824*a))*exp(-7*t)
          break
      }
      data[i] = Math.tanh(value) * Math.min(1, i/15, (length-i)/180)
    }
  }
  // Cross the noise floor at the loop seam without an abrupt step.
  if (name === 'laser' || name === 'beam') {
    for (let i=0;i<32;i++) { data[i] *= i/32; data[length-1-i] *= i/32 }
  }
  return buffer
}

/** Mix a ripple or burst into a single short voice, with sample-accurate
 * spacing even when several tracers leave during one animation frame. */
export function salvoBuffer(ctx: AudioContext, shot: AudioBuffer, count: number, spacing: number) {
  const step = Math.round(spacing * rate)
  if (count < 2 || step < rate * .006 || spacing > 1) return shot
  const buffer = ctx.createBuffer(1, shot.length + step * (count-1), rate)
  const out = buffer.getChannelData(0), sample = shot.getChannelData(0)
  for (let n = 0; n < count; n++) {
    const gain = (n % 2 ? .68 : .88) * Math.min(1, Math.sqrt(step / (rate * .032)))
    for (let j = 0; j < sample.length; j++) out[n*step+j] += gain * sample[j]
  }
  return buffer
}
