import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { armorPlateGeometry, loft } from './ship-plates'
import type { ShipAppearance } from './appearance'
import type { SpecialHullContext, SpecialHullMaterial } from './ship-recipes'

/** Station construction shares the hull material batches. Dimensions stay in a
 * fixed envelope; LOD removes fittings rather than changing the architecture. */
export function buildStationHull(appearance:ShipAppearance,c:Pick<SpecialHullContext, 'add' | 'hero'>):void {
  const {hero}=c, empire=appearance.hullEmpire??appearance.empire
  const salvage=empire==='outerrim'||empire==='pirate'
  const facets=empire==='crimson'||empire==='solarian'?8:hero?28:16
  // Distant lamps replace the trim batch, or the glass on the Exchange.
  // Fold trim into metal to avoid an extra draw.
  const add:SpecialHullContext['add']=(g,m,...pose)=>{
    if(!hero&&m==='accent'&&empire!=='nebula')m='metal'
    c.add(g,m,...pose)
  }
  const point=(r:number,y:number,a:number)=>new THREE.Vector3(Math.cos(a)*r,y,Math.sin(a)*r)
  const part=(a:number,r:number,y:number,l:number,w:number,h:number,m:SpecialHullMaterial='armor')=>{
    const short=Math.min(l,w,h)
    const g=short<.012?new THREE.BoxGeometry(l,h,w):
      !hero||short<.022?loft([[-l/2,w/2,h/2],[l/2,w/2,h/2]],.54):
      empire==='crimson'||salvage?armorPlateGeometry(l,w,h,.30,.12):
      new RoundedBoxGeometry(l,h,w,1,short*(empire==='solarian'?.13:.07))
    const p=point(r,y,a);add(g,m,p.x,p.y,p.z,new THREE.Euler(0,-a,0))
  }
  const cylinder=(radius:number,height:number,y:number,m:SpecialHullMaterial='armor',bottom=radius)=>add(new THREE.CylinderGeometry(radius,bottom,height,facets),m,0,y,0)
  const ring=(radius:number,tube:number,y:number,m:SpecialHullMaterial='metal',arc=Math.PI*2,start=0)=>{
    const g=new THREE.TorusGeometry(radius,tube,hero?6:4,Math.max(6,Math.ceil((hero?52:28)*arc/(Math.PI*2))),arc)
    g.rotateX(Math.PI/2);g.rotateY(-start);add(g,m,0,y,0)
  }
  const segment=(radius:number,width:number,height:number,y:number,start:number,arc:number,m:SpecialHullMaterial='armor')=>{
    const shape=new THREE.Shape(),steps=hero?9:4
    for(let i=0;i<=steps;i++){const a=start+arc*i/steps,x=Math.cos(a)*(radius+width/2),z=Math.sin(a)*(radius+width/2);if(i===0)shape.moveTo(x,z);else shape.lineTo(x,z)}
    for(let i=steps;i>=0;i--){const a=start+arc*i/steps;shape.lineTo(Math.cos(a)*(radius-width/2),Math.sin(a)*(radius-width/2))}
    shape.closePath()
    const g=new THREE.ExtrudeGeometry(shape,{depth:height,bevelEnabled:hero,bevelSize:.0025,bevelThickness:.0025,bevelSegments:1,steps:1,curveSegments:steps})
    g.rotateX(Math.PI/2);add(g,m,0,y+height/2,0)
  }
  const beam=(a:THREE.Vector3,b:THREE.Vector3,r=.007,m:SpecialHullMaterial='metal')=>{
    const d=b.clone().sub(a),g=new THREE.CylinderGeometry(r,r,d.length(),hero?6:4)
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),d.normalize()))
    const p=a.clone().add(b).multiplyScalar(.5);add(g,m,p.x,p.y,p.z)
  }
  const windows=(a:number,r:number,y:number,count=5)=>{
    part(a,r-.0025,y,.011,.095,.023,'dark')
    if(!hero)part(a,r+.004,y,.004,.035,.006,'windows')
    else for(let i=0;i<count;i++){
      const p=point(r+.004,y,a).add(new THREE.Vector3(-Math.sin(a),0,Math.cos(a)).multiplyScalar((i-(count-1)/2)*.016))
      add(new THREE.BoxGeometry(.003,.005,.009),'windows',p.x,p.y,p.z,new THREE.Euler(0,-a,0))
    }
  }
  const dock=(a:number,r=.46,y=.04)=>{
    // Recessed cavity, projecting side jaws, inset door and approach lights.
    part(a,r-.02,y-.034,.20,.106,.008,'dark')
    part(a,r-.056,y+.040,.132,.124,.016,'armor')
    part(a,r-.060,y+.051,.104,.101,.006,'hull')
    for(const side of [-1,1]){
      const p=point(r,y,a).add(new THREE.Vector3(-Math.sin(a),0,Math.cos(a)).multiplyScalar(side*.058))
      const g=loft([[-.08,.01,.0325],[.052,.01,.0325],[.08,.008,.023]])
      add(g,'armor',p.x,p.y,p.z,new THREE.Euler(0,-a,0))
      if(hero)for(let j=0;j<3;j++){
        const q=p.clone().addScaledVector(point(1,0,a),(j-1)*.045)
        add(new THREE.BoxGeometry(.005,.003,.004),'windows',q.x,q.y+.033,q.z,new THREE.Euler(0,-a,0))
        const rib=q.clone().addScaledVector(new THREE.Vector3(-Math.sin(a),0,Math.cos(a)),-side*.012)
        add(new THREE.BoxGeometry(.004,.057,.005),'metal',rib.x,rib.y,rib.z,new THREE.Euler(0,-a,0))
      }
    }
    part(a,r+.071,y-.029,.004,.075,.004,'windows')
    part(a,r-.116,y,.012,.092,.072,'hull')
    part(a,r-.108,y,.005,.066,.043,'dark')
    if(hero){
      part(a,r-.104,y+.004,.003,.047,.002,'metal')
      for(let j=0;j<4;j++)part(a,r-.06+j*.039,y-.030,.012,.003,.002,'accent')
      // Smaller freight-door cutouts and a vented roof supply a human-scale
      // reference inside the much larger open arrival bay.
      part(a,r-.105,y-.015,.003,.008,.014,'metal')
      for(let j=0;j<5;j++)part(a,r-.094+j*.015,y+.055,.007,.034,.003,'dark')
    }
  }
  const radiator=(a:number,r:number,y:number)=>{
    part(a,r,y,.15,.10,.012,'metal');part(a,r,y+.008,.137,.087,.005,'dark')
    if(hero)for(let i=0;i<7;i++)part(a,r-.056+i*.018,y+.012,.007,.081,.003,'hull')
  }
  const hub=(radius=.12)=>{
    // The core tapers inside the top section; at .84 its wall grazed that section's wall and z-fought.
    cylinder(radius*.8,.51,-.015,'dark',radius)
    for(const [y,r,h] of [[-.25,radius*.67,.07],[-.16,radius*1.13,.08],[.01,radius,.23],[.20,radius*.83,.10],[.285,radius*.55,.045]]){
      cylinder(r,h,y,'hull',r*1.05);cylinder(r*1.03,.009,y+h/2,'armor')
    }
    ring(radius*1.03,.007,-.115,'metal');ring(radius*.86,.008,.242,'accent')
    if(hero)for(let i=0;i<12;i++){
      const a=i*Math.PI/6
      windows(a,radius*.88,.202,3)
      for(const y of [-.038,.009,.056])windows(a,radius*1.03,y,4)
      part(a,radius*1.04,.124,.009,.026,.047,'metal')
      part(a,radius*1.087,.124,.003,.018,.032,'dark')
    }
    cylinder(radius*.48,.024,.256,'metal')
    cylinder(.012,.074,.335,'metal')
    if(hero){
      for(const side of [-1,1]){
        const p=point(.028,.346,side*Math.PI/2)
        add(new THREE.BoxGeometry(.018,.035,.006),'dark',p.x,p.y,p.z)
        beam(new THREE.Vector3(0,.31,0),p,.002)
      }
      cylinder(.003,.065,.370,'metal')
    }
  }
  const spokes=(count:number,radius:number,y:number)=>{
    for(let i=0;i<count;i++){
      const a=i*Math.PI*2/count
      part(a,(radius+.10)/2,y,radius-.10,.047,.039,'hull')
      part(a,(radius+.10)/2,y+.022,radius-.12,.022,.006,'metal')
      if(hero)for(const side of [-1,1])beam(point(.13,y-.022,a+side*.05),point(radius,y-.022,a+side*.016),.003)
      if(hero)for(let j=0;j<(radius>.3?4:2);j++){
        part(a,.16+j*.043,y+.029,.018,.016,.008,j%2?'dark':'armor')
        part(a+.025,.16+j*.043,y+.028,.025,.003,.003,'metal')
      }
    }
  }

  if(empire==='voidborn'){
    // A grown spindle and three overlapping shell crescents enclose real gaps.
    const profile=[[-.31,.016],[-.23,.065],[-.10,.105],[.07,.092],[.21,.060],[.34,.012]]
    const spindleRadius=(y:number)=>{
      const upper=profile.findIndex(([height])=>height>=y)
      if(upper<=0)return profile[upper<0?profile.length-1:0][1]
      const [lowY,lowR]=profile[upper-1],[highY,highR]=profile[upper]
      return THREE.MathUtils.lerp(lowR,highR,(y-lowY)/(highY-lowY))
    }
    add(new THREE.LatheGeometry(profile.map(([y,r])=>new THREE.Vector2(r,y)),hero?32:16),'hull')
    for(let i=0;i<3;i++){
      const a=i*Math.PI*2/3
      ring(.31,.026,.04,'dark',Math.PI*.53,a+.10)
      segment(.32,.070,.030,.065,a,Math.PI*.54)
      segment(.29,.050,.024,-.10,a+.26,Math.PI*.48,'hull')
      // Taper the crown and keel into the spindle. A second curling rib
      // supports each lower crescent across what was an empty air gap.
      const keel=new THREE.CatmullRomCurve3([point(.04,-.242,a),point(.17,-.202,a+.32),point(.30,-.10,a+.7),point(.314,-.096,a+1.08)])
      add(new THREE.TubeGeometry(keel,hero?16:8,.024,hero?7:5,false),'armor')
      const curve=new THREE.CatmullRomCurve3([point(.043,.231,a),point(.20,.176,a+.17),point(.34,.06,a+.31),point(.37,-.02,a+.56)])
      add(new THREE.TubeGeometry(curve,hero?18:9,.023,hero?8:5,false),'armor')
      const shard=new THREE.SphereGeometry(1,hero?12:7,hero?7:5);shard.scale(.053,.202,.062);shard.rotateZ(-.58)
      const p=point(.23,-.14,a+.65);add(shard,'hull',p.x,p.y,p.z,new THREE.Euler(0,-a,0))
      dock(a+.57,.43,.025)
      part(a+.32,.335,.103,.07,.072,.022,'hull')
      if(hero){
        // Curving blades grow out of the spindle. Paired lips curl toward
        // each other around a living seam, with the last section nearly closed.
        for(const up of [-1,1]){
          for(let j=0;j<3;j++){
            const angle=a+.24*j+(up<0?.28:0)
            const points=[
              point(.029,up*.135,angle),
              point(.104+j*.018,up*(.247-j*.035),angle+.13),
              point(.216+j*.028,up*(.212-j*.023),angle+.42),
              point(.275+j*.014,up>0?.065:-.10,angle+.81),
            ]
            const path=new THREE.CatmullRomCurve3(points)
            const blade=new THREE.TubeGeometry(path,16,.042-j*.005,8,false)
            const positions=blade.getAttribute('position'), v=new THREE.Vector3()
            for(let k=0;k<=16;k++){
              const center=path.getPointAt(k/16)
              const width=.045+.94*Math.pow(1-k/16,.52)
              for(let n=0;n<=8;n++){
                const index=k*9+n
                v.fromBufferAttribute(positions,index).sub(center)
                v.y*=.66
                v.multiplyScalar(width).add(center)
                positions.setXYZ(index,v.x,v.y,v.z)
              }
            }
            blade.computeVertexNormals()
            add(blade,j===1?'hull':'armor')
            const lip=new THREE.CatmullRomCurve3(points.map((p,k)=>p.clone().addScaledVector(point(1,0,angle+Math.PI/2),[.033,.03,.021,0][k])))
            add(new THREE.TubeGeometry(lip,16,.0035,5,false),'glass')
            const bud=path.getPointAt(.71)
            add(new THREE.IcosahedronGeometry(.018,1),'glass',bud.x,bud.y,bud.z)
          }
          // A fan of crystals breaks the crown and lower spindle into facets.
          for(let j=0;j<5;j++){
            const angle=a+j*.31
            const crystal=new THREE.OctahedronGeometry(1)
            crystal.scale(.022,.053+(j%3)*.024,.019)
            crystal.rotateZ(-up*(.1+j*.09))
            const at=point(.034+.004*j,up*.284,angle)
            add(crystal,j%2?'armor':'hull',at.x,at.y,at.z,new THREE.Euler(0,-angle,0))
          }
        }
        for(const tip of [keel.getPoint(1),curve.getPoint(1)]){
          add(new THREE.IcosahedronGeometry(.029,1),'armor',tip.x,tip.y,tip.z)
        }
        ring(.080,.003,.12,'glass',Math.PI*.42,a)
        part(a+.7,.26,-.065,.07,.025,.008,'glass')
        // Evaluate the shell radius at every path sample: interpolating radial
        // control points can pull an otherwise surface-bound vein into the hull.
        const vein=new class extends THREE.Curve<THREE.Vector3>{
          constructor(){super()}
          getPoint(t:number,target=new THREE.Vector3()){
            const y=THREE.MathUtils.lerp(.27,-.26,t),r=spindleRadius(y)+.0025
            const angle=a+.4*t+.025*Math.sin(t*Math.PI*2)
            return target.set(Math.cos(angle)*r,y,Math.sin(angle)*r)
          }
        }()
        add(new THREE.TubeGeometry(vein,36,.003,5,false),'glass')
        const node=point(.092,.075,a+.1)
        add(new THREE.SphereGeometry(.017,12,8),'glass',node.x,node.y,node.z)
        for(let j=0;j<7;j++){
          const b=a+.13+j*.19,p=point(.356,.055,b)
          add(new THREE.BoxGeometry(.003,.003,.005),'windows',p.x,p.y,p.z,new THREE.Euler(0,-b,0))
        }
      }
    }
    for(const y of [-.31,.34])add(new THREE.OctahedronGeometry(.018),'windows',0,y,0)
  }else if(empire==='solarian'){
    // Central Command. A stepped octagonal drum, twin piers with transverse
    // gantries, a reactor arm and eight open slips down the naval yard.
    for(const [y,r,h] of [[-.123,.124,.094],[-.065,.176,.052],[.005,.192,.082],[.073,.135,.059],[.122,.086,.043]]){
      cylinder(r,h,y,'hull',r*.94)
      cylinder(r*1.03,.011,y+h/2,'armor')
      cylinder(r*1.02,.005,y+h/2-.008,'accent')
    }
    for(let i=0;i<8;i++){
      const a=(i+.5)*Math.PI/4
      windows(a,.175,.011)
      part(a,.113,.113,.027,.033,.026)
      if(hero)windows(a,.124,.078,4)
    }
    part(0,0,.188,.069,.068,.099,'hull')
    part(0,0,.242,.06,.06,.013,'accent')
    for(const side of [-1,1]){
      part(0,.058*side,.169,.035,.043,.074,'hull')
      part(0,.058*side,.206,.036,.046,.008,'accent')
      const mast=new THREE.Vector3(.058*side,.208,0)
      beam(mast,mast.clone().setY(.306+side*.036),.003)
    }
    if(hero){
      // Paired signal towers stand above a stepped skyline on the roof.
      for(let i=0;i<4;i++)part(0,0,.162+i*.017,.073,.071,.005,'metal')
      for(let i=0;i<8;i++){
        const a=(i+.5)*Math.PI/4
        const top=.164+.01*(i%3)
        part(a,.109,(top+.111)/2,.031,.032,top-.111,'hull')
        part(a,.109,top,.038,.039,.009,'accent')
        part(a,.124,top-.01,.006,.022,.005,'windows')
        beam(point(.109,top,a),point(.109,top+.045+i%2*.033,a),.002)
        for(const offset of [-1,1]){
          const b=a+offset*.24
          part(b,.156,.054,.029,.033,.014,'hull')
          part(b,.156,.062,.017,.022,.004,'metal')
          beam(point(.099,-.117,b),point(.159,-.06,b),.008,'armor')
        }
      }
      for(const y of [.26,.29,.32])cylinder(.015,.005,y,'accent')
      for(const side of [-1,1]){
        const tip=new THREE.Vector3(.058*side,.306+side*.036,0)
        add(new THREE.OctahedronGeometry(.006),'windows',tip.x,tip.y,0)
        beam(tip,new THREE.Vector3(0,.26,0),.0015)
      }
    }
    cylinder(.009,.14,.315,'metal')
    cylinder(.011,.009,.386,'windows')
    for(const side of [-1,1]){
      const a=side>0?0:Math.PI
      part(a,.318,-.005,.373,.122,.087,'hull')
      part(a,.318,.039,.369,.118,.008,'accent')
      part(a,.318,.046,.335,.076,.009,'dark')
      part(a,.497,.005,.064,.167,.125)
      windows(a,.53,.012)
      for(let i=0;i<4;i++){
        const x=side*(.222+i*.069)
        part(0,x,.058,.06,.059,.02)
        for(const z of [-1,1]){
          add(new THREE.BoxGeometry(.022,.027,.105),'hull',x,-.021,z*.106)
          add(new THREE.BoxGeometry(.012,.008,.10),'accent',x,-.004,z*.106)
          add(new THREE.BoxGeometry(.012,.009,.009),'windows',x,.004,z*.153)
          if(hero){
            add(armorPlateGeometry(.05,.045,.063),'armor',x,.009,z*.066)
            // Travelling gantry, supported by the dock wall and a cable.
            const root=new THREE.Vector3(x,.038,z*.06)
            const tip=new THREE.Vector3(x,.072,z*.062)
            const nose=new THREE.Vector3(x,.041,z*.153)
            beam(root,tip,.004)
            beam(root,nose,.004,'accent')
            beam(tip,nose,.0016)
            beam(nose,new THREE.Vector3(x,.007,z*.153),.0015)
            add(new THREE.BoxGeometry(.018,.012,.019),'hull',x,.04,z*.128)
            for(let j=0;j<3;j++)add(new THREE.BoxGeometry(.005,.006,.031),'metal',x+(j-1)*.012,.042,z*.066)
            const brace=new THREE.Vector3(x,-.043,z*.044)
            beam(brace,new THREE.Vector3(x,-.026,z*.152),.003,'metal')
          }
        }
      }
    }
    // Reinforced diagonal reactor buttresses give the aft batteries a full
    // bearing surface on both sides of the deck.
    for(const side of [-1,1]){
      const a=-Math.PI/2+side*Math.PI/4
      part(a,.246,-.027,.202,.054,.046,'hull')
      part(a,.322,-.013,.095,.111,.086)
      part(a,.322,.031,.079,.09,.006,'accent')
      if(hero)windows(a,.369,-.012,4)
    }
    part(-Math.PI/2,.322,0,.362,.17,.082,'hull')
    part(-Math.PI/2,.322,.044,.356,.17,.009,'accent')
    if(hero){
      // Exposed reactor plumbing and a louvered end cap.
      part(-Math.PI/2,.502,0,.014,.14,.061,'dark')
      for(let i=-3;i<=3;i++)add(new THREE.BoxGeometry(.009,.051,.014),'metal',i*.018,0,-.51)
      for(const side of [-1,1]){
        for(let j=-1;j<=1;j++){
          const p=new THREE.Vector3(side*.087,j*.015,-.17)
          beam(p,new THREE.Vector3(p.x,p.y,-.479),.006,j===0?'accent':'metal')
        }
        for(let j=0;j<5;j++)add(new THREE.BoxGeometry(.024,.062,.013),'hull',side*.085,0,-.207-j*.062)
        for(let j=0;j<4;j++){
          const p=new THREE.Vector3(side*(.238+j*.065),-.043,0)
          add(armorPlateGeometry(.054,.098,.035),'armor',p.x,p.y,p.z)
          for(const z of [-1,1])add(new THREE.BoxGeometry(.027,.006,.016),'dark',p.x,-.061,z*.023)
        }
      }
    }
    for(let i=0;i<5;i++){
      const r=.221+i*.058
      part(-Math.PI/2,r,.063,.046,.154,.034)
      part(-Math.PI/2,r,.082,.006,.127,.005,'windows')
    }
    part(Math.PI/2,.344,-.036,.39,.218,.031,'hull')
    part(Math.PI/2,.344,.016,.387,.056,.077,'dark')
    for(let i=0;i<5;i++){
      const z=.18+i*.088
      for(const side of [-1,1]){
        add(new THREE.BoxGeometry(.098,.08,.016),'armor',side*.069,0,z)
        add(new THREE.BoxGeometry(.022,.104,.027),'hull',side*.114,.006,z)
        add(new THREE.BoxGeometry(.047,.009,.029),'accent',side*.104,.058,z)
        if(i===4)continue
        add(new THREE.BoxGeometry(.006,.005,.061),'windows',side*.052,-.019,z+.044)
        if(hero){
          // Each bay has a crane running on two rails. The pair of hulls in
          // the slips are yard equipment and never join the actor list.
          for(const x of [.098,.124]){
            const foot=new THREE.Vector3(side*x,.058,z)
            const head=new THREE.Vector3(side*x,.103,z)
            beam(foot,head,.003,'hull')
            beam(head,new THREE.Vector3(side*x,.103,z+.088),.003,'accent')
            beam(head,new THREE.Vector3(side*x,.058,z+.088),.002)
          }
          add(new THREE.BoxGeometry(.054,.016,.023),'armor',side*.107,.111,z+.037)
          add(new THREE.BoxGeometry(.011,.062,.009),'metal',side*.086,.074,z+.037)
          add(new THREE.BoxGeometry(.018,.006,.013),'windows',side*.086,.046,z+.037)
          if(i===(side>0?1:3)){
            const pose=new THREE.Euler(0,side>0?0:Math.PI,0)
            add(new THREE.BoxGeometry(.052,.014,.038),'dark',side*.069,-.015,z+.044)
            add(loft([[-.062,.016,.014],[-.02,.025,.018],[.041,.016,.011],[.085,.005,.005]]),
              'armor',side*.094,.006,z+.044,pose)
            add(loft([[-.046,.013,.006],[0,.012,.009],[.04,.006,.004]]),'hull',side*.094,.019,z+.044,pose)
            add(new THREE.BoxGeometry(.006,.004,.014),'windows',side*.133,.022,z+.044)
          }
        }
      }
    }
    if(hero)for(const x of [-.098,.098])beam(new THREE.Vector3(x,.058,.532),new THREE.Vector3(x,.106,.532),.004)
  }else if(empire==='crimson'){
    // The Citadel's stepped keep sits above two banks of armored heat sinks.
    part(0,0,-.172,.39,.286,.161,'armor')
    part(0,0,-.045,.824,.406,.154,'hull')
    part(0,0,.048,.695,.286,.079,'dark')
    part(0,0,.117,.334,.277,.105,'armor')
    part(0,0,.195,.239,.197,.08,'hull')
    for(const x of [-.251,0,.251]){
      const base=x===0?.23:.082
      part(0,x,base+.041,.123,.113,.104,'hull')
      part(0,x,base+.089,.146,.127,.027,'armor')
      part(0,x,base+.116,.106,.089,.035,'dark')
      part(0,x,base+.143,.126,.115,.021,'armor')
      for(const side of [-1,1]){
        add(new THREE.BoxGeometry(.084,.007,.005),'windows',x,base+.117,side*.045)
        const p=new THREE.Vector3(x+side*.041,base+.15,0)
        beam(p,p.clone().setY(base+.218),.003)
        if(hero){
          for(const edge of [-1,1]){
            const z=edge*.041
            add(armorPlateGeometry(.027,.038,.092),'armor',x+side*.053,base+.045,z)
            add(new THREE.BoxGeometry(.011,.052,.006),'metal',x+side*.053,base+.041,z*1.47)
            const heel=new THREE.Vector3(x+side*.049,base+.152,z)
            beam(heel,p.clone().setY(base+.188),.002)
          }
          add(new THREE.OctahedronGeometry(.005),'windows',p.x,base+.218,0)
          if(side===1)add(new THREE.BoxGeometry(.086,.011,.019),'metal',x,base+.195,0)
          for(let i=0;i<5;i++)add(new THREE.BoxGeometry(.006,.012,.007),'metal',x+(i-2)*.016,base+.116,side*.048)
        }
      }
    }
    for(const side of [-1,1]){
      // A narrow chevron shield hangs from the central bridge.
      add(armorPlateGeometry(.106,.051,.23),'dark',0,.124,side*.137)
      add(armorPlateGeometry(.085,.019,.137),'armor',0,.145,side*.162)
      for(const flank of [-1,1]){
        const bar=new THREE.BoxGeometry(.012,.075,.008)
        bar.rotateZ(-flank*.43)
        add(bar,'metal',flank*.016,.151,side*.173)
      }
      dock(side>0?0:Math.PI,.49,-.037)
      if(hero){
        // Cantilevered watch decks and armored communication pylons at
        // opposite ends of the keep. The weapons still come from the fit.
        part(0,side*.376,.049,.086,.244,.068,'armor')
        part(0,side*.376,.084,.070,.24,.007,'metal')
        for(const edge of [-1,1]){
          const x=side*.38,z=edge*.081
          add(armorPlateGeometry(.052,.060,.115),'hull',x,.135,z)
          add(armorPlateGeometry(.064,.068,.018),'armor',x,.195,z)
          add(new THREE.BoxGeometry(.006,.011,.042),'windows',x+side*.026,.163,z)
          const foot=new THREE.Vector3(x,.199,z)
          beam(foot,foot.clone().setY(.267),.003)
          beam(foot,foot.clone().setY(.218),.010,'metal')
          add(new THREE.OctahedronGeometry(.005),'windows',x,.267,z)
          const anchor=new THREE.Vector3(x,-.05,edge*.16)
          beam(anchor,new THREE.Vector3(x,-.21,edge*.108),.009,'metal')
          beam(new THREE.Vector3(side*.18,-.21,edge*.108),new THREE.Vector3(x,-.21,edge*.108),.011,'metal')
        }
        for(let i=0;i<6;i++){
          const x=(i-2.5)*.043
          add(armorPlateGeometry(.037,.052,.141),i%2?'armor':'hull',x,-.192,side*.136)
          add(new THREE.BoxGeometry(.018,.068,.007),'dark',x,-.21,side*.161)
          add(new THREE.BoxGeometry(.008,.018,.004),'windows',x,-.205,side*.165)
        }
      }
      for(let i=0;i<4;i++){
        const x=(i-1.5)*.184
        add(armorPlateGeometry(.171,.138,.203,.29,.19),i===0||i===3?'armor':'hull',x,-.049,side*.177)
        add(armorPlateGeometry(.129,.101,.024),'armor',x,.055,side*.154)
        if(hero)for(let j=-2;j<=2;j++)add(new THREE.BoxGeometry(.013,.006,.068),'dark',x+j*.021,.068,side*.154)
        add(new THREE.BoxGeometry(.123,.105,.016),'dark',x,-.054,side*.245)
        if(hero){
          // Projecting side casemates, narrow observation slits and gussets.
          for(const edge of [-1,1]){
            const flank=x+edge*.073
            add(armorPlateGeometry(.023,.055,.14),'hull',flank,-.046,side*.237)
            add(new THREE.BoxGeometry(.008,.089,.007),'metal',flank,-.046,side*.264)
            const root=new THREE.Vector3(flank,-.106,side*.254)
            beam(root,new THREE.Vector3(x+edge*.049,-.198,side*.125),.008,'hull')
          }
          add(armorPlateGeometry(.132,.037,.027),'armor',x,.016,side*.241)
          add(new THREE.BoxGeometry(.094,.007,.006),'dark',x,.017,side*.26)
          for(let j=0;j<5;j++)add(new THREE.BoxGeometry(.009,.004,.004),'windows',x+(j-2)*.018,.017,side*.264)
          add(armorPlateGeometry(.15,.12,.052),'hull',x,-.155,side*.168)
        }
        for(const up of [-1,1]){
          add(new THREE.BoxGeometry(.101,.009,.007),'windows',x,-.054+up*.024,side*.254)
          if(hero)for(let j=0;j<3;j++)add(new THREE.BoxGeometry(.115,.006,.011),'metal',x,-.054+up*(.009+j*.016),side*.256)
        }
      }
    }
    part(0,0,-.249,.258,.23,.042,'dark')
    part(0,0,-.274,.217,.205,.016,'accent')
    if(hero){
      // The keel carries the underside observation gallery.
      part(0,0,-.29,.192,.175,.026,'hull')
      for(let j=0;j<4;j++){
        const a=j*Math.PI/2
        windows(a,j%2?.088:.096,-.29,4)
        part(a,.060,-.314,.039,.064,.043,'armor')
        beam(point(.06,-.33,a),point(.06,-.368,a),.004)
      }
    }
  }else if(empire==='nebula'){
    // Grand Exchange. Green promenade decks flare out to gold cornices.
    for(let level=0;level<4;level++){
      const y=.064-.074*level,r=.37-.057*level
      cylinder(r,.077,y,'accent',r-.043)
      cylinder(r+.008,.013,y+.032,'armor')
      if(hero)for(let i=0;i<16;i++)windows(i*Math.PI/8,r-.014,y+.012,4)
    }
    cylinder(.081,.125,-.249,'armor',.052)
    for(let i=0;i<7;i++){
      const a=i*Math.PI/3, r=i===6?0:.226
      const radius=r===0?.102:i%2?.041:.057
      const top=r===0?.284:i%2?.177:.226
      const p=point(r,0,a)
      add(new THREE.CylinderGeometry(radius,radius*1.16,top-.096,hero?20:10),'armor',p.x,(top+.096)/2,p.z)
      if(hero)for(let j=0;j<8;j++){
        const b=j*Math.PI/4
        const pane=point(radius*1.02,top-.016,b).add(p)
        add(new THREE.BoxGeometry(.006,.008,radius*.35),'windows',pane.x,pane.y,pane.z,new THREE.Euler(0,-b,0))
      }
      for(const y of [top-.03,top])add(new THREE.CylinderGeometry(radius*1.17,radius*1.17,.012,hero?20:10),'accent',p.x,y,p.z)
      const dome=new THREE.SphereGeometry(radius,hero?20:10,hero?7:4,0,2*Math.PI,0,Math.PI/2)
      dome.scale(1,.85,1)
      add(dome,hero?'glass':'hull',p.x,top,p.z)
      add(new THREE.OctahedronGeometry(.009),'windows',p.x,top+radius*.85,p.z)
      if(hero){
        // Gilded glasshouse ribs meet at the roof lantern. Narrow vertical
        // columns follow the same bays down to the promenade.
        for(let j=0;j<8;j++){
          const b=j*Math.PI/4
          const rib=new THREE.TorusGeometry(radius,.0018,4,6,Math.PI/2)
          rib.scale(1,.85,1)
          add(rib,'armor',p.x,top,p.z,new THREE.Euler(0,-b,0))
          beam(point(radius*1.15,.103,b).add(p),point(radius*1.04,top-.031,b).add(p),.003,'hull')
        }
        if(r>0){
          const b=a+Math.PI/6
          part(b,.228,.111,.184,.052,.022,'hull')
          part(b,.228,.122,.187,.044,.008,'accent')
          part(b,.228,.127,.164,.008,.004,'metal')
          for(const side of [-1,1]){
            const pillar=point(.227,.103,b+side*.085)
            beam(pillar,pillar.clone().setY(.162),.005,'armor')
            add(new THREE.OctahedronGeometry(.009),'windows',pillar.x,.162,pillar.z)
          }
        }
      }
    }
    for(let i=0;i<6;i++){
      const a=i*Math.PI/3,r=i%2?.40:.425
      const g=new THREE.CapsuleGeometry(i%2?.044:.061,i%2?.09:.12,hero?5:2,hero?14:8)
      g.rotateZ(Math.PI/2);g.rotateY(-a);const p=point(r,-.01,a);add(g,'armor',p.x,p.y,p.z)
      for(const axial of [-.04,.04]){
        const q=point(r+axial,-.01,a),collar=new THREE.TorusGeometry(i%2?.045:.062,.004,4,hero?18:10)
        collar.rotateY(Math.PI/2);collar.rotateY(-a);add(collar,'hull',q.x,q.y,q.z)
      }
      part(a,.315,.112,.075,.093,.024,'hull');part(a,.315,.128,.058,.07,.009,'accent')
      if(hero){
        const ventY=i%2?.035:.052
        part(a,r,ventY,.068,.025,.005,'dark')
        for(let j=0;j<4;j++)part(a,r-.025+j*.016,ventY+.003,.005,.021,.003,'metal')
      }
      part(a,.32,.002,.139,.066,.047,'hull')
      if(i%2===0){
        part(a+Math.PI/6,.302,-.037,.127,.106,.081,'armor')
        dock(a+Math.PI/6,.44,-.048)
      }
    }
  }else{
    // Open utility wheel: the Rim and pirate branches retain the same load-
    // bearing frame, with different fitted pressure modules and replacement skins.
    hub(salvage?.10:.115)
    const count=salvage?6:8, radius=.33
    spokes(count,radius,.025)
    for(let i=0;i<count;i++){
      const a=i*Math.PI*2/count,b=(i+1)*Math.PI*2/count
      beam(point(radius,.062,a),point(radius,.062,b),.010,'hull')
      beam(point(radius,-.042,a),point(radius,-.042,b),.007)
      beam(point(radius,.062,a),point(radius,-.042,b),.004)
      beam(point(radius,-.042,a),point(radius,.062,b),.004)
      if(hero){
        // Individual cross-braced service bays, with running lights and
        // alternating pressure locks along the top of the perimeter truss.
        for(let k=1;k<=3;k++){
          const at=(y:number)=>point(radius,y,a).lerp(point(radius,y,b),k/4)
          const post=at(.062)
          beam(at(-.042),post,.003)
          add(new THREE.BoxGeometry(.012,.009,.012),'windows',post.x,.074,post.z)
          if(k===2){
            const middle=at(.014)
            const orientation=new THREE.Euler(0,-(a+b)/2,0)
            add(armorPlateGeometry(.038,.047,.108),'hull',middle.x,middle.y,middle.z,orientation)
            add(new THREE.BoxGeometry(.042,.014,.051),'armor',middle.x,.039,middle.z,orientation)
          }
        }
        // Short lines return coolant from each radiator to the wheel.
        if(i%2)for(const side of [-1,1]){
          const bend=point(.393,.021,a+side*.085)
          beam(point(.35,.021,a+side*.08),bend,.005)
          beam(bend,point(.42,-.018,a+side*.08),.005)
        }
      }
      const uneven=salvage?(i%3-1)*.012:0
      part(a,radius,.027,.10,.13+uneven,.078,i%3===1?'hull':'armor')
      windows(a,radius+.053,.034,4)
      if(i%2===0)dock(a,.46,.002)
      else radiator(a,.44,-.02)
      part(a,radius,.070,.075,.083,.014,'dark')
      part(a,radius,.081,.064,.074,.010,salvage&&i%2?'metal':'armor')
      if(hero)for(const side of [-1,1])part(a+side*.075,radius,.087,.047,.003,.005,'metal')
      if(salvage){
        part(a+.11,.225,-.14,.20,.080,.063,i%2?'hull':'armor')
        if(hero){
          for(let j=0;j<7;j++)part(a+.11,.15+j*.023,-.108,.004,.076,.006,'metal')
          for(const side of [-1,1]){
            beam(point(.20,-.115,a+.11+side*.07),point(.29,-.035,a+side*.10),.003,'metal')
            beam(point(.18,.063,a+side*.06),point(.285,.063,a+side*.038),.003,'metal')
          }
          part(a+.11,.21,-.105,.035,.037,.009,'dark')
          part(a+.11,.21,-.100,.025,.027,.007,i%2?'armor':'hull')
        }
      }
    }
    ring(.205,.015,-.165,'dark');spokes(4,.205,-.165)
    if(hero){
      // Two tipped dishes look away from the antenna mast.
      for(const side of [-1,1]){
        const a=side*.86+Math.PI
        const dish=point(.111,.302,a)
        beam(point(.041,.284,a),dish,.008)
        beam(point(.061,.211,a),dish,.005)
        const axis=point(.74,.67,a).normalize()
        const orientation=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),axis)
        const shell=new THREE.LatheGeometry([[.001,0],[.021,.004],[.049,.023],[.049,.019],[.023,0],[.001,-.004]].map(([x,y])=>new THREE.Vector2(x,y)),18)
        shell.applyQuaternion(orientation)
        add(shell,'metal',dish.x,dish.y,dish.z)
        const focus=dish.clone().addScaledVector(axis,.046)
        beam(dish,focus,.002)
        add(new THREE.OctahedronGeometry(.006),'windows',focus.x,focus.y,focus.z)
      }
      for(let i=0;i<8;i++){
        const a=i*Math.PI/4
        beam(point(.209,-.159,a),point(.105,-.084,a+.19),.004)
        part(a,.205,-.183,.053,.036,.018,'hull')
        part(a,.205,-.193,.036,.025,.004,'metal')
      }
    }
    if(empire==='pirate'){
      // Off-axis salvage gantry, improvised armored command annex, and a
      // replacement ring section read as conversion rather than a red repaint.
      for(const side of [-1,1]){
        const a=side*Math.PI/2
        part(a,.17,.102,.106,.105,.263,'hull')
        for(let i=0;i<5;i++){
          part(a,.17,.096+i*.033,.133,.123,.012,'metal')
          part(a,.224,.104+i*.033,.009,.071,.007,'windows')
        }
        part(a,.17,.237,.093,.095,.024,'armor')
      }
      part(.35,.18,.23,.24,.11,.09,'hull');part(.35,.18,.280,.19,.095,.018,'armor')
      for(const side of [-1,1])beam(point(.20,-.174,2.1+side*.13),point(.48,-.19,2.1+side*.13),.006)
      beam(point(.48,-.19,1.97),point(.48,-.19,2.23),.007)
      segment(.33,.10,.028,.097,Math.PI*.95,.43,'metal')
      for(let i=0;i<3;i++)part(.35,.13+i*.035,.290,.012,.089,.006,'dark')
      if(hero){
        // A welded crane spans the salvage rails, over three patched holds.
        for(const side of [-1,1]){
          const a=2.1+side*.13
          beam(point(.282,-.183,a),point(.282,-.077,a),.008)
          beam(point(.282,-.077,a),point(.473,-.19,a),.005,'armor')
          beam(point(.282,-.077,a),point(.444,-.077,a),.007)
          beam(point(.444,-.077,a),point(.444,-.19,a),.005)
        }
        for(let i=0;i<3;i++){
          const r=.329+i*.046
          part(2.1,r,-.16,.043,.113,.060,i===1?'hull':'armor')
          for(const offset of [-1,1])part(2.1,r+offset*.013,-.129,.004,.115,.005,'metal')
        }
        part(2.1,.418,-.078,.049,.139,.022,'armor')
        part(2.1,.418,-.049,.04,.055,.041,'hull')
        windows(2.1,.438,-.049,3)
        windows(.35,.306,.237,4)
        for(let j=0;j<3;j++)part(.35+(j-1)*.10,.299,.202,.006,.022,.026,j%2?'metal':'armor')
      }
    }else if(empire==='outerrim'){
      // A loading derrick and two counterweight tanks over the far axle.
      for(const side of [-1,1]){
        const at=.9+side*.10
        beam(point(.14,.04,at),point(.45,.19,at),.007)
        beam(point(.30,.076,at),point(.45,.19,at),.006)
        beam(point(.45,.19,at),point(.45,.105,at),.003)
        const p=point(.264,.106,Math.PI+.9+side*.205)
        add(new THREE.CapsuleGeometry(.048,.134,hero?5:2,hero?14:8),'armor',p.x,p.y,p.z)
        for(const y of [.058,.146])add(new THREE.CylinderGeometry(.051,.051,.016,hero?14:8),'metal',p.x,y,p.z)
      }
      part(.9,.45,.10,.053,.104,.023,'hull')
      if(hero){
        const apex=point(.272,.219,.9)
        const base=point(.272,.047,.9)
        for(const side of [-1,1]){
          const a=.9+side*.1
          beam(point(.249,.089,a),apex,.006,'hull')
          beam(point(.45,.19,a),apex,.003,'metal')
          beam(point(.105,.203,a),apex,.004,'metal')
          const tank=Math.PI+.9+side*.205
          for(const y of [.019,.087,.184]){
            const p=point(.264,y,tank)
            add(new THREE.CylinderGeometry(.050,.050,.011,12),'hull',p.x,p.y,p.z)
          }
          beam(point(.264,.212,tank),point(.136,.174,tank),.006)
          beam(point(.136,.174,tank),point(.065,.174,tank),.006)
        }
        beam(base,apex,.008,'armor')
        part(.9,.272,.218,.042,.083,.038,'hull')
        windows(.9,.293,.218,3)
        part(.9,.45,.073,.046,.079,.035,'armor')
        for(let j=0;j<4;j++)part(.9,.437+j*.009,.053,.004,.078,.007,'metal')
      }
      beam(point(.45,.19,.8),point(.45,.19,1.0),.008)
      beam(point(.20,-.16,3.6),point(.20,-.23,3.6),.011)
      radiator(3.6,.19,-.23)
    }else{
      ring(.33,.007,.08,'accent');ring(.205,.006,-.146,'metal')
      for(let i=0;i<4;i++)part(i*Math.PI/2,.205,-.17,.095,.079,.058,'armor')
    }
  }
}
