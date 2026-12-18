import * as THREE from 'three'
import { loft, roundLoft, type Ring } from './ship-plates'
import type { SpecialHullContext, SpecialHullMaterial } from './ship-recipes'

// Independent builders share neither an empire silhouette nor a standard
// finish. Use the catalog name only, leaving unknown recordings on the
// generic class model. Dimensions are half-width and half-height.
export const independentHulls = new Map<string, [number, number, number, number, number]>([
  //                             beam   rise   structure  armor     trim
  ['runner',                    [.157, .061, 0x31363c, 0xeeb52e, 0xffdf75]],
  ['canteen',                   [.133, .146, 0x5a6973, 0xc0bcb3, 0xb75f2e]],
  ['workhorse',                 [.184, .112, 0x454f5a, 0x657386, 0x899aaa]],
  ['ledger',                    [.160, .112, 0x536d86, 0xb4c0c8, 0x264762]],
  ['watchkeeper',               [.130, .107, 0x455a70, 0x6b8194, 0xc4c6bb]],
  ['beachhead',                 [.198, .121, 0x353838, 0x646a63, 0xafa878]],
  ['homeward',                  [.140, .109, 0x57727a, 0xd9d4c6, 0x246f77]],
  ['nightcap',                  [.161, .118, 0x60363a, 0xb7aea0, 0x916442]],
  ['repatriator',               [.160, .107, 0x4f4e4b, 0x9f988b, 0xab762b]],
  ['lone_star',                 [.138, .099, 0x53657a, 0xa3b5c3, 0x6c7982]],
  ['larder',                    [.180, .095, 0x4b4b42, 0xa49a8d, 0x6c7458]],
  ['write_off',                 [.151, .128, 0x474546, 0xc28834, 0xe0a140]],
  ['magnate',                   [.169, .101, 0x433846, 0x952e30, 0xdfae4d]],
  ['palisade',                  [.126, .078, 0x433539, 0x853235, 0xa34b40]],
  ['privateer',                 [.105, .072, 0x40474f, 0x888984, 0xb9a98a]],
  ['small_claims',              [.172, .073, 0x28262a, 0x484442, 0xb13224]],
  ['counterexample',            [.115, .098, 0x423d39, 0x71655d, 0xac7440]],
])

export function buildIndependentHull(id: string, c: SpecialHullContext) {
  const { add, hero, w, h, engine, rod, slab } = c
  const shell = (rings: Ring[], paint: SpecialHullMaterial, z = 0, exponent = .46) =>
    add(roundLoft(rings, hero ? 20 : 8, exponent), paint, 0, 0, z)
  const bridge = (x: number, y: number, span: number) => {
    shell([[-.085, .54, .011],[-.056, 1, .029],[.044, .87, .026],[.089, .65, .012]]
      .map(([dx,r,t]) => [x+dx,span*r,t,y]), 'hull')
    slab(x,y+.025,0,.113,span*1.63,.019,'glass')
    slab(x-.007,y+.038,0,.112,span*1.79,.009,'armor')
    if (!hero) return
    for (const s of [-1,1]) for(let i=0;i<5;i++)
      slab(x-.044+i*.022,y+.026,s*span*.82,.014,.002,.004,'windows')
    for (let i=-2;i<=2;i++) slab(x+.057,y+.026,i*span*.32,.003,span*.21,.005,'windows')
  }
  // The courier is a low, fork-tailed yellow lifting body.
  if (id === 'runner') {
    add(loft([[-.31,.088,.023],[-.12,w,.045],[.23,.113,.042],[.46,.071,.022],[.497,.038,.009]]),'armor')
    add(loft([[-.33,.055,.029],[-.09,.054,.044],[.28,.031,.043],[.46,.026,.023]]),'hull')
    add(loft([[-.115,.047,.018,.04],[-.036,.048,.038,.04],[.117,.038,.008,.04]]),'glass')
    for(const s of [-1,1]) {
      const z=s*.092
      shell([[-.46,.06,.057],[-.385,.066,.067],[-.2,.064,.065],[.095,.048,.039],[.19,.026,.024]],'armor',z)
      engine(-.46,0,z,.044)
      if (!hero) continue
      for (const x of [-.417,-.234]) shell([[x,.067,.068],[x+.014,.067,.068]],'hull',z)
      slab(-.34,.066,z,.11,.051,.005,'dark')
      for(let i=0;i<7;i++) slab(-.385+i*.015,.069,z,.006,.05,.003,'metal')
      slab(.39,.003,s*.099,.042,.07,.009,'armor')
      slab(.436,.004,s*.077,.025,.012,.007,'windows')
    }
    return
  }
  if (id === 'counterexample') {
    // An axial accelerator is integral to the monitor's reinforced spine.
    shell([[-.47,.075,.065],[-.37,w,h],[-.14,w,h],[-.046,.067,.06]],'armor')
    shell([[-.18,.081,.07],[-.012,.067,.057],[.14,.05,.048],[.18,.032,.029],[.489,.017,.017]],'metal',0,1)
    for(const s of [-1,1]) {
      rod(-.085,-.046,s*.067,.022,.46,'hull')
      engine(-.47,0,s*.041,.03)
    }
    bridge(-.313,h,.057)
    if (hero) for(let i=0;i<12;i++){
      const x=-.137+i*.054,r=x<.16 ? .076-x*.096 : .04-x*.043
      shell([[x,r,r],[x+.012,r,r]],i%3?'hull':'accent',0,1)
    }
    return
  }
  if (id === 'canteen') {
    shell([[-.47,.08,.07,-.035],[-.26,.126,.057,-.075],[.33,.115,.063,-.07],[.49,.055,.041,-.075]],'armor')
    shell([[-.406,.061,.061],[-.36,.11,.11],[-.27,.131,.131],[.156,.131,.131],[.23,.114,.114],[.28,.062,.062],[.294,.014,.014]],'armor',0,1)
    for (const x of [-.307,-.155,.028,.189]) {
      const r = x<-.29 || x>.18 ? .128 : .136
      shell([[x-.009,r,r],[x+.009,r,r]],'accent',0,1)
      if(hero) shell([[x-.004,r+.003,r+.003],[x+.004,r+.003,r+.003]],'metal',0,1)
    }
    bridge(.359,-.014,.081)
    // The tender has an open intake shoe under its cab, with a jointed
    // collection arm anchored to the far tank saddle.
    add(loft([[.329,.084,.023,-.124],[.439,.077,.017,-.155],[.515,.055,.005,-.162]]),'metal')
    slab(.488,-.08,0,.009,.085,.047,'dark')
    for (const s of [-1,1]) {
      add(loft([[.353,.016,.034,-.114],[.432,.012,.041,-.123],[.506,.009,.008,-.162]]),'hull',0,0,s*.061)
      slab(.483,-.065,s*.05,.015,.015,.01,'windows')
      slab(.312,-.041,s*.092,.208,.008,.012,'hull')
    }
    if (hero) {
      const joints = [[.138,.018],[.246,.143],[.391,.103],[.482,.032]]
      for(const [i,[x,y]] of joints.entries()){
        add(new THREE.CylinderGeometry(.022,.022,.039,10).rotateX(Math.PI/2),'metal',x,y,.129)
        add(new THREE.CylinderGeometry(.014,.014,.043,10).rotateX(Math.PI/2),'hull',x,y,.129)
        if (!i) continue
        const [a,b]=joints[i-1]
        const roll = new THREE.Euler(0,0,Math.atan2(y-b,x-a))
        for(const z of [.119,.139]) {
          add(new THREE.BoxGeometry(Math.hypot(x-a,y-b),.021,.009),'accent',(x+a)/2,(y+b)/2,z,roll)
          add(new THREE.BoxGeometry(Math.hypot(x-a,y-b)*.69,.009,.012),'hull',(x+a)/2,(y+b)/2,z,roll)
        }
      }
    }
    for (const s of [-1,1]) {
      engine(-.462,-.034,s*.057,.037)
      if (hero) {
        rod(-.093,-.056,s*.125,.008,.571,'metal')
        rod(-.093,-.08,s*.12,.007,.54,'accent')
        for(let i=0;i<4;i++) slab(-.28+i*.143,-.072,s*.12,.018,.02,.062,'hull')
      }
    }
    return
  }

  const cutter = id==='small_claims' || id==='privateer' || id==='palisade'
  const split = id==='small_claims', flagship=id==='magnate'
  const tug = id==='write_off', carrier = id==='repatriator'
  const wide = id==='beachhead' || tug
  const cap = wide ? .72 : cutter ? .21 : flagship ? .41 : .54
  const nose = split ? .25 : .487
  const mid = cutter ? -.02 : .206
  const beam=w*(split ? .60:cutter ? .87:.76)
  // Wide cargo frames terminate in a flat loading gate. Patrol craft taper
  // from the bridge to a narrow chin with a shallow ventral step.
  const core: Ring[] = [[-.473,beam*.84,h*.76],[-.397,beam,h*.94],[mid,beam,h],
    [nose-.086,beam*(cap+.14),h*.79],[nose,beam*cap,h*.58,-h*.12]]
  add(loft(core),'hull')
  add(loft(core.map(([x,b,t,y=0])=>[x,b*1.025,t*.38,y+t*.61+.004])),'armor')
  add(loft(core.map(([x,b,t,y=0])=>[x,b*.83,t*.29,y-t*.73])),'hull')
  const forward = ['ledger','palisade','larder','nightcap','watchkeeper','homeward','beachhead','repatriator'].includes(id)
  const deckX=forward ? (cutter ? .04:.234) : split ? -.052 : -.22
  bridge(deckX,h*.97,beam*.68)
  if (flagship || id==='workhorse' || id==='privateer') {
    slab(-.24,h+.071,0,.107,.076,.106,'hull')
    bridge(-.24,h+.13,.092)
    if(hero) for(const s of [-1,1]) rod(-.25,h+.197,s*.042,.002,.068,'metal',false)
  }
  for(const s of [-1,1]) {
    const z=s*w
    const r=cutter ? h*.56 : h*.365
    const driveZ = split ? s*.079 : beam*s*.55
    if (cutter) {
      const wing = split ? .27 : .19
      add(loft([[-.417,.012,.006,-.016,s*wing],[-.342,.071,.009,-.013,s*(wing-.076)],
        [-.10,.054,.019,0,s*.087],[.04,.03,.007,0,s*.053]]),'hull')
      if (id==='palisade') add(loft([[-.45,.007,.004,.17],[-.386,.009,.075,.092],[-.21,.005,.012,.04]]),'armor',0,0,s*.052)
      if (split) {
        add(loft([[.04,.054,.048],[.24,.049,.055],[.42,.039,.043],[.498,.027,.026,-.012]]),'armor',0,0,s*.058)
        slab(.347,.003,s*.101,.17,.005,.015,'accent')
      }
    }
    shell([[-.47,r*1.29,r*1.29],[-.38,r*1.45,r*1.45],[-.192,r*1.12,r*1.12]],'metal',driveZ,1)
    engine(-.472,0,driveZ,r)
    if (hero) {
      for (const x of [-.441,-.381,-.354]) shell([[x,r*1.48,r*1.48],[x+.013,r*1.48,r*1.48]],'dark',driveZ,1)
      for(let i=0;i<5;i++) slab(-.398+i*.023,h*.98,z*.31,.011,w*.245,.009,'metal')
    }
    if (carrier) {
      for(const up of [-1,1]) {
        const y=up*h*.43
        shell([[-.375,.04,.036,y],[-.33,.044,.044,y],[.207,.044,.044,y],[.26,.03,.024,y]],'metal',z*.74,1)
        for(const x of [-.283,-.052,.183]) slab(x,y,z*.74,.03,.101,.097,'hull')
      }
    } else {
      const count = cutter ? 2 : id==='ledger' || id==='larder' ? 1 : id==='nightcap' ? 3 : 4
      const step=(cutter ? .355:.627)/count
      const rows=id==='nightcap' ? 2 : 1
      for(let i=0;i<count;i++) for(let row=0;row<rows;row++) {
        const x=-.405+(i+.5)*step, y=rows===2 ? (row-.5)*h*.94 : 0
        const depth=h*(cutter ? .64:rows===2 ? .42:.825)
        const width=w*(cutter ? .19:.234)
        const paint = (id==='watchkeeper' || cutter) ? 'hull' : 'armor'
        const pod=z*.805
        slab(x,y,pod,step*.99,width*1.8,depth*1.95,'dark')
        add(loft([[-step*.472,width*.88,depth*.88],[-step*.38,width,depth],[step*.38,width,depth],[step*.473,width*.87,depth*.91]],.65),paint,x,y,pod)
        if (!hero) continue
        const face=pod+s*width
        slab(x,y,face,step*.76,.004,depth*.73,'dark')
        slab(x,y,face+s*.002,step*.706,.005,depth*.6,id==='homeward'||flagship?'accent':paint)
        const cabins = id==='watchkeeper' ? 5 : id==='homeward'||flagship ? 2 : 0
        for(let j=0;j<cabins;j++) slab(x,(j-(cabins-1)*.5)*.022,face+s*.005,step*.58,.002,.004,'windows')
        if (!cabins) for(let j=0;j<5;j++) slab(x-step*.27+j*.009,y,face+s*.005,.004,.003,depth*.46,'metal')
        for (const e of [-1,1]) slab(x+step*.37*e,y,pod,.009,width*2.025,depth*1.86,'hull')
      }
    }
    if (wide || flagship) {
      const front = s*beam*cap*.48
      slab(.488,-.012,front,.012,beam*cap*.86,h*.86,'dark')
      if(hero) {
        for(let j=0;j<7;j++) slab(.496,-.012+(j-3)*h*.093,front,.005,beam*cap*.74,h*.056,flagship?'windows':'metal')
        for (const y of [-.038,.017]) slab(.497,y,front+s*.032,.005,.007,.008,'windows')
      }
    }
    if(tug) {
      // Tow booms cant outwards behind the stern.
      const boom=new THREE.Euler(0,s*.29,0)
      add(new THREE.BoxGeometry(.425,.026,.029),'armor',-.304,.018,s*.19,boom)
      slab(-.136,.018,z,.092,.09,.07,'hull')
      if(hero) for(let j=0;j<6;j++) slab(-.14-j*.064,.019,s*(.143+j*.019),.017,.038,.037,'metal')
    }
  }
  if(id==='lone_star') {
    add(new THREE.BoxGeometry(.26,.04,.049),'hull',.016,-.154,0,new THREE.Euler(0,0,-.57))
    slab(.189,-.229,0,.163,.055,.043,'metal')
    for(const s of [-1,1]) slab(.298,-.225,s*.029,.099,.014,.018,'armor')
  }
}
