import { Vector3 } from 'three'
import { MISS_FLIGHT } from './playback'
import type { CinemaCue } from './types'
import { resolveWeaponFamily, getWeaponColor, minePulse, isRotary, opticalPulse, opticalFade, railRelease, weaponSalvo } from './weapons'

export interface WeaponLine {
  from: Vector3
  to: Vector3
  /** Radius in world units at the head. */
  width: number
  color: number
  opacity?: number
  /** Zero keeps both ends equal. One tapers the tail at from to a point. */
  taper?: number
}
export interface WeaponGlow { position: Vector3; radius: number; color: number; opacity: number }
export interface WeaponRing { position: Vector3; radius: number; color: number; opacity: number }
export interface WeaponProjectile { position: Vector3; direction: Vector3; size: number }
export interface WeaponVisualFrame { lines: WeaponLine[]; glows: WeaponGlow[]; rings: WeaponRing[]; projectiles: WeaponProjectile[] }
const clamp = (value: number) => Math.max(0,Math.min(1,value))

/** Bounded, deterministic choreography. Misses use the caller's off-hull endpoint. */
export function weaponVisual(cue: CinemaCue, age: number, from: Vector3, to: Vector3, sourceSize: number, targetSize: number, reduced = false, collateralOrigin?: Vector3): WeaponVisualFrame {
  const frame: WeaponVisualFrame = {lines:[],glows:[],rings:[],projectiles:[]}
  const travel=Math.max(.015,cue.duration), impact=age-travel
  const missed=cue.hit===false
  if(!Number.isFinite(impact) || age<0 || impact>(missed ? MISS_FLIGHT : 1.2))return frame
  const family=cue.weaponFamily ?? resolveWeaponFamily(cue.weaponName,cue.damageType)
  const color=getWeaponColor(family,cue.damageType)
  const unit=Math.max(.35,Math.min(3,sourceSize*.012))
  const strength=cue.critical ? 1.3 : 1
  const glow=(position:Vector3,radius:number,opacity:number,tint=color)=>{
    if(opacity>0)frame.glows.push({position:position.clone(),radius,color:tint,opacity:clamp(opacity)*(reduced ? .55 : 1)})
  }
  const line=(a:Vector3,b:Vector3,width:number,tint=color,opacity=1,taper=0)=>{
    if(opacity>0)frame.lines.push({from:a.clone(),to:b.clone(),width:width*strength,color:tint,opacity:clamp(opacity)*(reduced ? .72 : 1),taper})
  }
  const ring=(position:Vector3,radius:number,opacity:number,tint=color)=>{
    if(opacity>0)frame.rings.push({position:position.clone(),radius,color:tint,opacity:clamp(opacity)*(reduced ? .35 : 1)})
  }

  if (cue.from && cue.from === cue.to && !cue.parentId) {
    // Internal damage flares locally. No projectile can leave the ship.
    if (cue.hit && impact >= 0 && impact < .45) {
      glow(to,targetSize*.65,1-impact/.45,0xff7938)
      ring(to,targetSize*(.12+impact),.58*(1-impact/.45),0xff9242)
    }
    return frame
  }
  if(cue.secondaryKind==='retaliation' || /galvanic hull grid/i.test(cue.weaponName ?? '')){
    if (!cue.hit || impact < 0 || impact >= .7) return frame
    if (cue.reflectedEnergy && impact < .42) {
      const fade = (1-impact/.42)**2
      line(from,to,unit*.88,0x7efaff,fade)
      line(from,to,unit*1.9,0xb79aff,.42*fade)
      glow(from,sourceSize*.48,fade,0xe8fcff)
      if (!reduced) {
        const tip = Math.min(1,impact/.18)
        line(from.clone().lerp(to,Math.max(0,tip-.26)),from.clone().lerp(to,tip),unit*1.45,0xf3ffff,fade,1)
      }
    }
    if (!cue.reflectedEnergy || cue.shockDamage) {
      ring(from,sourceSize*(.3+impact*.3),(.7-impact)*.6,0xa0baff)
      glow(to,targetSize*.3,(.7-impact)*.4,0xa0baff)
    }
    return frame
  }
  if(cue.parentId){
    // Secondary rows are propagation from the first victim, never another gun.
    if(cue.hit && impact>=0 && impact<.75 && collateralOrigin){
      if(cue.secondaryKind==='chain'){
        let previous=collateralOrigin.clone()
        for(let j=1;j<=7;j++){
          const next=collateralOrigin.clone().lerp(to,j/7)
          if(j<7)next.y+=Math.sin(j*9+(reduced ? 0 : impact*30))*unit*(reduced ? 1 : 4)
          line(previous,next,unit*.3*(1-impact/.75),0xacbcff);previous=next
        }
      }else if(cue.secondaryKind==='aoe'||cue.secondaryKind==='ammo_splash'){
        ring(collateralOrigin,Math.max(targetSize*.5,collateralOrigin.distanceTo(to))*(.25+impact),(.7-impact)*.55)
      }
    }
    return frame
  }

  // A ray illuminates the complete path immediately. Only the envelope
  // changes. Reuse the current muzzle and contact through the afterglow.
  if(family==='laser'||family==='beam'){
    const beam=family==='beam'
    const fade=1-clamp(impact/opticalFade[family])
    if(!fade)return frame
    const end=missed ? from.clone().lerp(to,3) : to
    const pulse=reduced ? 1 : .78+.22*Math.cos(Math.min(age,travel)*opticalPulse[family])
    // A capital beam can otherwise engulf a small defender in close-up.
    const radius=Math.min(unit,targetSize*.011)
    const width=radius*(beam ? 1.2 : .45)*(.65+.35*pulse)
    line(from,end,width,color,pulse*fade)
    glow(from,unit*(beam ? 12 : 6),pulse*fade*.78)
    glow(from,unit*(beam ? 4 : 2.4),fade,0xf4fcff)
    if(!missed)glow(to,radius*(beam ? 8 : 4),fade*pulse*.55)
    if(beam && !reduced){
      // Two light pulses flow along the unbroken lance.
      for(let i=0;i<2;i++){
        const t=(Math.min(age,travel)*1.6+i*.5)%1
        glow(from.clone().lerp(end,t),radius*7,.42*fade*Math.sin(t*Math.PI))
      }
    }
    return frame
  }

  const salvo=weaponSalvo(family,cue.weaponName,travel,reduced)
  const burst=family!=='missile' && salvo
  if(impact>=0 && !missed && !burst){
    if(!cue.hit)return frame
    const fade=1-impact/1.2
    if(family==='railgun'&&impact<.3)line(from,to,unit*.12,0x94b7e9,.66*(1-impact/.3))
    if((cue.hullDamage ?? 0)>0 && ['missile','torpedo','plasma','smartbomb','mine','flak'].includes(family)){
      const scale=family==='torpedo' ? 1.1 : family==='flak' ? .4 : .7
      glow(to,targetSize*scale*(.6+impact),fade*.5)
      if(!reduced)ring(to,targetSize*scale*(.2+impact*1.5),fade*.5)
    }
    if(family==='disruptor'||family==='exotic'){
      const ion=family==='disruptor'
      ring(to,targetSize*(ion ? .26+impact*.55 : .54*fade),fade*.6)
      if(!reduced && impact<.58 && (cue.hullDamage ?? 0)>0){
        // Streamers crawl out from an EM strike. Void filaments collapse inward.
        const phase=impact/.58
        for(let arm=0;arm<4;arm++){
          let previous=to
          for(let j=1;j<=5;j++){
            const t=j/5, theta=arm*Math.PI/2+(ion ? .26*Math.sin(arm+j*2+phase*14) : t*2.8+phase*4)
            const radius=targetSize*t*(ion ? .13+.36*phase : .43*(1-phase))
            const next=to.clone().addScaledVector(new Vector3(Math.cos(theta),Math.sin(theta),Math.cos(theta+arm)*.67),radius)
            line(previous,next,unit*(ion ? .25 : .43),color,(1-phase)*(1-.62*t))
            previous=next
          }
        }
      }
    }
    return frame
  }

  // Sample flight analytically, including the continuation beyond a miss.
  // No integration or saved trail state is needed when the replay seeks.
  const delta=to.clone().sub(from), distance=delta.length()
  const axis=distance>0 ? delta.clone().divideScalar(distance) : new Vector3(1,0,0)
  const side=new Vector3(-axis.z,0,axis.x)
  if(side.lengthSq()<1e-8)side.set(1,0,0)
  else side.normalize()
  const up=side.clone().cross(axis)
  const along=(t:number)=>from.clone().addScaledVector(delta,Math.max(0,t))
  const p=age/travel
  const phase=reduced ? 0 : age
  const flash=(time:number)=>{
    if(time>=0 && time<.11 && impact<0){
      glow(from,unit*8,1-time/.11)
      glow(from,unit*3,1-time/.11,0xfff4e0)
    }
  }
  if(family==='missile'||family==='torpedo'){
    const heavy=family==='torpedo', count=salvo?.count ?? 1
    const size=unit*(heavy ? 3.8 : 2.1)
    for(let i=0;i<count;i++){
      const delay=i*(salvo?.spacing ?? 0)/travel
      if(p<delay)continue
      const progress=(p-delay)/(1-delay)
      // The guided flight peels away into three lanes with zero lateral
      // speed at launch and contact. The torpedo burns straight, then coasts.
      const angle=i*2*Math.PI/3+.34
      const lane=side.clone().multiplyScalar(Math.cos(angle)).addScaledVector(up,Math.sin(angle))
        .multiplyScalar(count===1 ? 0 : Math.min(distance*.11,unit*48))
      const position=(t:number)=>{
        if(heavy)return along(t<1 ? t*(.35+.65*t) : 1+(t-1)*1.65)
        return along(t).addScaledVector(lane,Math.sin(Math.PI*clamp(t))**2)
      }
      const tangent=(t:number)=>heavy || !distance ? axis
        : delta.clone().addScaledVector(lane,Math.PI*Math.sin(2*Math.PI*clamp(t))).normalize()
      const head=position(progress), direction=tangent(progress)
      frame.projectiles.push({position:head,direction,size})
      const nozzle=head.clone().addScaledVector(direction,-1.4*size)
      glow(nozzle,size*3.8,.88,0xff8b45)
      glow(nozzle,size*1.6,.98,0xfff2c3)
      const steps=heavy||reduced ? 1 : 4
      const span=Math.min(progress,heavy ? .11 : .21)
      const nozzleAt=(t:number)=>position(t).addScaledVector(tangent(t),-1.4*size)
      let previous=nozzleAt(progress-span)
      for(let j=1;j<=steps;j++){
        const next=j===steps ? nozzle : nozzleAt(progress-span+span*j/steps)
        line(previous,next,size*.19*j/steps,0xff802a,.12+.68*j/steps,j===1 ? 1 : 0)
        previous=next
      }
    }
  }else if(family==='railgun'){
    // Audio releases the slug halfway through the cue, after the coil contracts.
    const charge=clamp(p/railRelease)
    if(p<railRelease){
      glow(from,unit*(4+charge*12),charge*.85,0x83bcff)
      glow(from,unit*4,charge,0xecfdff)
      if(!reduced)ring(from,unit*(16-13*charge),charge*.56)
    }else{
      const flight=(p-railRelease)/(1-railRelease), head=along(flight)
      flash(age-travel*railRelease)
      line(along(flight-.48),head,unit*.37,0xe1f5ff,.98,1)
      if(!missed || flight<1)line(from,head,unit*.12,0x94b7e9,.66)
      glow(head,unit*5,.8,0xfffeff)
    }
  }else if(burst){
    // Stagger the tracers. During fast cuts only the most recent flash
    // contributes, so a compressed burst cannot white out the muzzle.
    const gauss=/gauss/i.test(cue.weaponName ?? '')
    const plasma=family==='plasma'
    const { count, spacing }=burst
    const rotary=isRotary(cue.weaponName)
    // Keep the rate of travel constant. The first round lands at the
    // recorded impact and the others cross the remaining distance in order.
    let lastFlash=0, lastHit=-Infinity
    for(let i=0;i<count;i++){
      const delay=i*spacing
      if(age<delay)break
      if(i%2===0)lastFlash=delay
      const t=(age-delay)/travel
      if(t>=1 && !missed){lastHit=delay;continue}
      const head=along(t)
      line(along(t-Math.min(spacing/travel*.68, rotary ? .029 : .063)),head,unit*(plasma ? .78 : .24),gauss ? 0x7bbdff : color,.94,.84)
      if(i%2===0)line(along(t-.011),head,unit*.18,gauss ? 0xcdedff : 0xfff3ce)
    }
    flash(age-lastFlash)
    if(cue.hit && lastHit>=0)glow(to,unit*9,1-(impact-lastHit)/.065)
  }else if(family==='kinetic'){
    flash(age)
    const head=along(p)
    line(along(p-.14),head,unit*.34,color,.88,1)
    line(along(p-.027),head,unit*.31,0xffecd3)
    glow(head,unit*3,.62)
  }else if(family==='flak'){
    flash(age)
    // A loose cone of fragments opens around a brighter central tracer.
    const spread=Math.min(targetSize*.17,distance*.064)
    for(let i=0;i<(reduced ? 3 : 9);i++){
      const angle=i*2.4
      const radius=spread*Math.sqrt(i/8)
      const path=delta.clone().addScaledVector(side,Math.cos(angle)*radius)
        .addScaledVector(up,Math.sin(angle)*radius)
      const t=p*(1-(i%4)*.024)
      const head=from.clone().addScaledVector(path,t)
      line(from.clone().addScaledVector(path,Math.max(0,t-.037)),head,unit*(i ? .2 : .4),i%3 ? color : 0xffe1ac,.9,.8)
      if(i%3===0)glow(head,unit*3,.55)
    }
  }else if(family==='plasma'){
    flash(age)
    const head=along(p)
    glow(head,unit*15,.81)
    glow(head,unit*5,.98,0xfff0cb)
    line(along(p-.18),head,unit*1.32,color,.95,1)
    // Curled edges of the hot wake. Keep both wisps pinned to the core.
    if(!reduced){
      const width=Math.min(unit*3,distance*.02)*clamp(p*10)
      for(const sign of [-1,1]){
        const bend=along(p-.045).addScaledVector(side,Math.cos(phase*11)*sign*width)
          .addScaledVector(up,Math.sin(phase*11)*sign*width)
        line(along(p-.113),bend,unit*.39,color,.52,1)
        line(bend,head,unit*.64,0xffb052,.84,.4)
      }
    }
  }else if(family==='mine'){
    // The log records one deployed charge, not a persistent minefield.
    const head=along(p), armed=clamp(p)
    const pulse=.76+.24*Math.cos(phase*minePulse)
    frame.projectiles.push({position:head,direction:axis,size:unit*2.7})
    glow(head,unit*(3+armed*5),pulse*.73)
    ring(head,unit*(3+armed*5),pulse*.55)
    if(!reduced)glow(head,unit*2,pulse,0xff5834)
  }else if(family==='smartbomb'){
    // Contracting shells lead into the target-centered detonation.
    const head=along(p), charge=clamp(p)
    ring(head,unit*(16-12*charge),.63)
    if(!reduced)ring(head,unit*(8-5*charge),.47,0xffe3b3)
    glow(head,unit*(5+6*charge),.4+.46*charge)
    glow(head,unit*3,charge,0xfff4e2)
  }else if(family==='disruptor'){
    flash(age)
    const steps=reduced ? 6 : 12, span=Math.min(p,.55)
    const width=Math.min(unit*6,distance*span*.066)*(reduced ? .32 : 1)
    let previous=along(p-span)
    for(let i=1;i<=steps;i++){
      const f=i/steps
      const next=along(p-span*(1-f))
      if(i<steps){
        next.addScaledVector(up,Math.sin(i*17+phase*19)*width)
        next.addScaledVector(side,Math.cos(i*7+phase*15)*width)
        if(!reduced && i%3===0){
          const fork=next.clone().addScaledVector(up,Math.cos(i+phase*13)*width*1.8).addScaledVector(axis,-width)
          line(fork,next,unit*.19,0xb4dfff,.55,1)
        }
      }
      line(previous,next,unit*.3,color,.38+.62*f)
      previous=next
    }
    glow(previous,unit*7,.78)
  }else if(family==='exotic'){
    flash(age)
    const span=Math.min(p,.49), steps=reduced ? 7 : 12
    const radius=Math.min(unit*7,distance*span*.06)
    // Opposite helices pinch together at both ends of the travelling packet.
    for(let strand=0;strand<(reduced ? 1 : 2);strand++){
      let previous=along(p-span)
      for(let j=1;j<=steps;j++){
        const t=j/steps, angle=t*Math.PI*3-phase*6+strand*Math.PI
        const r=radius*Math.sin(Math.PI*t)
        const next=along(p-span*(1-t)).addScaledVector(side,Math.sin(angle)*r).addScaledVector(up,Math.cos(angle)*r)
        line(previous,next,unit*.25,strand ? 0xe6c8ff : color,.44+.56*t)
        previous=next
      }
    }
    const head=along(p)
    glow(head,unit*6,.66)
    ring(head,unit*4,.55)
  }
  return frame
}
