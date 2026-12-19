import { describe, expect, test } from 'bun:test'
import { Vector3 } from 'three'
import { weaponVisual } from './weaponVisuals'
import type { CinemaCue } from './types'
import type { CinemaWeaponFamily } from './weapons'
const families: CinemaWeaponFamily[]=['laser','beam','railgun','autocannon','flak','plasma','missile','torpedo','disruptor','exotic','mine','kinetic','smartbomb']
const from=new Vector3(-120,10,20),to=new Vector3(250,-5,40)
const cue: CinemaCue={id:'shot',kind:'weapon',time:2,tick:1,duration:2,from:'a',to:'b',hit:true,damageType:'energy',intensity:.6}
describe('weapon choreography',()=>{
  test('each family stays finite and within a bounded geometry budget at every phase',()=>{
    for(const family of families)for(const duration of [.015,.1,2,10])for(const age of [-1,0,duration*.25,duration*.6,duration,duration+.7,duration+1.3]){
      const frame=weaponVisual({...cue,weaponFamily:family,duration},age,from,to,80,120)
      expect(frame.lines.length).toBeLessThanOrEqual(24)
      expect(frame.projectiles.length).toBeLessThanOrEqual(3)
      expect(frame.rings.length).toBeLessThanOrEqual(2)
      expect(frame.glows.length).toBeLessThanOrEqual(6)
      for(const line of frame.lines){
        expect([...line.from.toArray(),...line.to.toArray(),line.width].every(Number.isFinite)).toBe(true)
        expect(line.width).toBeGreaterThanOrEqual(0)
        for(const value of [line.opacity??1,line.taper??0]){
          expect(value).toBeGreaterThanOrEqual(0)
          expect(value).toBeLessThanOrEqual(1)
        }
      }
      for(const light of [...frame.glows,...frame.rings]){
        expect([...light.position.toArray(),light.radius,light.opacity].every(Number.isFinite)).toBe(true)
        expect(light.opacity).toBeGreaterThanOrEqual(0)
        expect(light.opacity).toBeLessThanOrEqual(1)
      }
      for(const body of frame.projectiles){
        expect([...body.position.toArray(),body.size].every(Number.isFinite)).toBe(true)
        expect(body.direction.length()).toBeCloseTo(1)
      }
    }
  })
  test('rotary weapons and Gauss Gatlings fire ten staggered tracers',()=>{
    for(const weaponName of ['Gauss Gatling III','Rotary Autocannon II','Rotary Plasma Repeater I']){
      const burst=weaponVisual({...cue,weaponName},1.35,from,to,80,120)
      const rounds=burst.lines.filter(line=>line.taper)
      expect(new Set(rounds.map(line=>line.to.x)).size).toBe(10)
    }
  })
  test('burst tracers keep their spacing as the first round lands',()=>{
    const shot={...cue,weaponFamily:'autocannon' as const}
    const tracers=(age:number)=>weaponVisual(shot,age,from,to,80,120).lines.filter(line=>line.taper)
    const before=tracers(1), after=tracers(2.02)
    expect(after).toHaveLength(before.length-1)
    expect(after[0].to.distanceTo(after[1].to)).toBeCloseTo(before[0].to.distanceTo(before[1].to))
    expect(tracers(2.5)).toHaveLength(0)
  })
  test('lasers and beams always join the current muzzle and contact, even while fading',()=>{
    for(const weaponFamily of ['laser','beam'] as const){
      const shot={...cue,weaponFamily}
      const moved=from.clone().addScalar(22), contact=to.clone().subScalar(9)
      const at=(age:number)=>weaponVisual(shot,age,moved,contact,80,120)
      for(const age of [0,.01,.89,1.99,2,2.04]){
        const frame=at(age)
        expect(frame.lines.length).toBeGreaterThan(0)
        for(const ray of frame.lines){
          expect(ray.from).toEqual(moved)
          expect(ray.to).toEqual(contact)
        }
      }
      expect(at(2.04).lines[0].opacity!).toBeLessThan(at(2).lines[0].opacity!)
      expect(at(2.6).lines).toHaveLength(0)
    }
  })
  test('a missed ray extends past the off-hull aim point, stays attached and dies away',()=>{
    for(const weaponFamily of ['laser','beam'] as const){
      const shot={...cue,weaponFamily,hit:false}
      const at=(age:number)=>weaponVisual(shot,age,from,to,80,120)
      for(const age of [0,.4,1.96,2.04]){
        const ray=at(age).lines[0]
        expect(ray.from).toEqual(from)
        expect(ray.to.distanceTo(from)).toBeGreaterThan(to.distanceTo(from)*1.5)
        expect(ray.to.clone().sub(from).angleTo(to.clone().sub(from))).toBeLessThan(1e-6)
        expect(at(age).glows.some(g=>g.position.equals(to))).toBe(false)
      }
      expect(at(2.04).lines[0].opacity!).toBeLessThan(at(2).lines[0].opacity!)
      expect(at(2.6).lines).toHaveLength(0)
    }
  })
  test('missed projectiles coast past the target without dragging the muzzle along',()=>{
    const range=from.distanceTo(to)
    for(const weaponFamily of families.filter(f=>f!=='laser'&&f!=='beam')){
      const shot={...cue,weaponFamily,hit:false,duration:1}
      const reach=(age:number)=>{
        const f=weaponVisual(shot,age,from,to,80,120)
        const points=[...f.lines.map(l=>l.to),...f.projectiles.map(p=>p.position),...f.glows.map(g=>g.position)]
        return Math.max(0,...points.map(v=>v.distanceTo(from)))
      }
      expect(reach(1)).toBeLessThan(range*1.15)
      expect(reach(4)).toBeGreaterThan(range*3)
      expect(reach(5.1)).toBe(0)
    }
  })
  test('missiles fan out and reconverge while one heavier torpedo flies straight',()=>{
    const missiles=weaponVisual({...cue,weaponFamily:'missile'},.92,from,to,80,120)
    const torpedo=weaponVisual({...cue,weaponFamily:'torpedo'},.92,from,to,80,120)
    expect(missiles.projectiles).toHaveLength(3)
    expect(torpedo.projectiles).toHaveLength(1)
    const heavy=torpedo.projectiles[0]
    expect(heavy.size).toBeGreaterThan(missiles.projectiles[0].size)
    expect(heavy.direction.angleTo(to.clone().sub(from))).toBeLessThan(1e-6)
    const [first,second,third]=missiles.projectiles
    expect(first.position.distanceTo(second.position)).toBeGreaterThan(15)
    expect(second.position.distanceTo(third.position)).toBeGreaterThan(15)
    expect(first.direction.angleTo(to.clone().sub(first.position))).toBeGreaterThan(.03)
    for(const frame of [missiles,torpedo])for(const projectile of frame.projectiles){
      const nozzle=projectile.position.clone().addScaledVector(projectile.direction,-1.4*projectile.size)
      expect(frame.lines.some(line=>line.to.distanceTo(nozzle)<1e-6)).toBe(true)
      expect(frame.glows.some(glow=>glow.position.distanceTo(nozzle)<1e-6)).toBe(true)
    }
    const close=weaponVisual({...cue,weaponFamily:'missile'},1.99999,from,to,80,120)
    for(const missile of close.projectiles)expect(missile.position.distanceTo(to)).toBeLessThan(.1)
  })
  test('cannon bursts stay in line while flak opens into a cone',()=>{
    const axis=to.clone().sub(from)
    const angles=(weaponFamily:CinemaWeaponFamily)=>weaponVisual({...cue,weaponFamily},1,from,to,80,120).lines
      .map(line=>line.to.clone().sub(from).angleTo(axis))
    const burst=angles('autocannon')
    expect(burst.length).toBeGreaterThan(angles('kinetic').length)
    expect(Math.max(...burst)).toBeLessThan(1e-6)
    expect(Math.max(...angles('flak'))).toBeGreaterThan(.01)
  })
  test('a missed missile or torpedo coasts through arrival with no jump in speed or direction',()=>{
    for(const weaponFamily of ['missile','torpedo'] as const){
      const at=(age:number)=>weaponVisual({...cue,weaponFamily,hit:false},age,from,to,80,120).projectiles
      const before=at(1.99999), arrival=at(2), later=at(2.5)
      for(const [i,shot] of arrival.entries()){
        expect(shot.position.distanceTo(to)).toBeLessThan(1e-6)
        const velocity=shot.position.clone().sub(before[i].position).multiplyScalar(1e5)
        expect(later[i].position.distanceTo(to.clone().addScaledVector(velocity,.5))).toBeLessThan(.02)
        expect(later[i].direction.angleTo(shot.direction)).toBeLessThan(1e-6)
      }
    }
  })
  test('charge, release and the fading rail trace agree with the audio clock',()=>{
    const at=(age:number)=>weaponVisual({...cue,weaponFamily:'railgun'},age,from,to,80,120)
    expect(at(.9).lines).toHaveLength(0)
    expect(at(.9).glows[0].opacity).toBeGreaterThan(at(.2).glows[0].opacity)
    expect(at(1.5).lines[0].to).toEqual(from.clone().lerp(to,.5))
    expect(at(2.1).lines[0].to).toEqual(to)
    expect(at(2.4).lines).toHaveLength(0)
  })
  test('seek order and reduced motion do not alter the original cue or endpoint vectors',()=>{
    const muzzle=from.clone(),contact=to.clone()
    for(const weaponFamily of families){
      const shot=Object.freeze({...cue,weaponFamily})
      const before=weaponVisual(shot,1.4,muzzle,contact,80,120)
      weaponVisual(shot,2.1,muzzle,contact,80,120)
      const reduced=weaponVisual(shot,1.4,muzzle,contact,80,120,true)
      expect(reduced.lines.length).toBeLessThanOrEqual(before.lines.length)
      expect(reduced.projectiles.length).toBeLessThanOrEqual(before.projectiles.length)
      expect(reduced.glows.every(light=>light.opacity<=.55)).toBe(true)
      expect(weaponVisual(shot,1.4,muzzle,contact,80,120)).toEqual(before)
    }
    expect(muzzle).toEqual(from)
    expect(contact).toEqual(to)
  })
  test('missed shots never produce impact explosions or collateral effects',()=>{
    // No new impact glow or ring appears after a miss.
    for(const family of families){
      const shot={...cue,hit:false,weaponFamily:family}
      const frame=weaponVisual(shot,2.3,from,to,80,120), arrival=weaponVisual(shot,1.999,from,to,80,120)
      expect(frame.glows.length).toBeLessThanOrEqual(arrival.glows.length);expect(frame.rings.length).toBeLessThanOrEqual(arrival.rings.length)
    }
  })
  test('chain and splash use the recorded parent impact rather than the firing ship',()=>{
    const origin=new Vector3(170,5,12)
    const chain=weaponVisual({...cue,parentId:'parent',secondaryKind:'chain'},2.2,from,to,80,120,false,origin)
    expect(chain.lines[0].from).toEqual(origin);expect(chain.lines.at(-1)?.to).toEqual(to)
    const splash=weaponVisual({...cue,parentId:'parent',secondaryKind:'ammo_splash'},2.2,from,to,80,120,false,origin)
    expect(splash.lines).toHaveLength(0);expect(splash.rings[0].position).toEqual(origin)
    expect(weaponVisual({...cue,parentId:'missing',secondaryKind:'chain'},2.2,from,to,80,120).lines).toHaveLength(0)
  })
  test('absorbed explosive hits and contact defenses cannot become penetrating gunfire',()=>{
    for(const family of ['missile','torpedo','smartbomb','mine','plasma'] as const){
      const absorbed=weaponVisual({...cue,weaponFamily:family,hullDamage:0,shieldDamage:10},2.2,from,to,80,120)
      expect(absorbed.glows).toHaveLength(0);expect(absorbed.rings).toHaveLength(0)
    }
    const contact=weaponVisual({...cue,weaponName:'Galvanic Hull Grid',secondaryKind:'retaliation'},1,from,to,80,120)
    expect(contact.lines).toHaveLength(0);expect(contact.projectiles).toHaveLength(0)
  })
  test('internal hits glow locally without a gun or projectile', () => {
    const self=weaponVisual({...cue,from:'b'},2.1,from,to,80,120)
    expect(self.lines).toHaveLength(0)
    expect(self.projectiles).toHaveLength(0)
    expect(self.glows[0].position).toEqual(to)
  })
  test('only reflected energy lights a return beam, beginning at contact', () => {
    const reflected = {...cue,secondaryKind:'retaliation',reflectedEnergy:3}
    expect(weaponVisual(reflected,1.99,from,to,80,120).lines).toHaveLength(0)
    const pulse = weaponVisual(reflected,2.1,from,to,80,120)
    expect(pulse.lines[0]).toMatchObject({from,to})
    expect(pulse.rings).toHaveLength(0)
    const mixed = weaponVisual({...reflected,shockDamage:4},2.1,from,to,80,120)
    expect(mixed.rings).toHaveLength(1)
    expect(weaponVisual({...reflected,reflectedEnergy:0,shockDamage:4},2.1,from,to,80,120).lines).toHaveLength(0)
  })
  test('a smartbomb detonates around its target and a mine never invents a direct beam',()=>{
    const bomb=weaponVisual({...cue,weaponFamily:'smartbomb',hullDamage:10},2.2,from,to,80,120)
    expect(bomb.lines).toHaveLength(0);expect(bomb.rings[0].position).toEqual(to)
    const mine=weaponVisual({...cue,weaponFamily:'mine'},1,from,to,80,120)
    expect(mine.lines).toHaveLength(0);expect(mine.projectiles).toHaveLength(1)
  })
})
