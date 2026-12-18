import type { ShipAppearance } from './appearance'
import { roundLoft, type Ring } from './ship-plates'
import type { SpecialHullContext, SpecialHullMaterial } from './ship-recipes'

// Curved sections split away from the spine, cross, and rejoin at the
// prow. Gaps between branches go all the way through the ship.
export function buildVoidbornHull({ family, recipe }: ShipAppearance, c: SpecialHullContext) {
  const { add, engine, hero, w, h } = c
  const apotheosis = recipe === 'apotheosis'
  const swollen = family === 'industrial' || family === 'carrier'
  const swept = family === 'fighter' || family === 'scout'
  const crown = family === 'capital' || family === 'support'
  const width = w * (apotheosis ? .44 : swollen ? .81 : swept ? .43 : .58)
  const height = h * (swollen ? 1.20 : swept ? .91 : 1.06)
  const shell = (rings: Ring[], paint: SpecialHullMaterial, segments: number) =>
    add(roundLoft(rings, segments), paint)
  shell([
    [-.48,.012,.013,h*.32],[-.42,width*.6,height*.54,h*.47],[-.31,width*.86,height*.85,h*.31],
    [-.14,width,height,h*.26],[.06,width*.98,height*.95,h*.05],[.22,width*.83,height*.79,-h*.06],
    [.38,width*.49,height*.51,-h*.24],[.49,.009,.008,-h*.48],
  ],'hull',hero ? 16 : 10)
  // Each rib tapers independently in height and beam. The small crests
  // reverse their lean at the waist, like the lattice on Parallax.
  for (const side of [-1,1]) {
    const rib = (path: [number, number, number, number][], paint: SpecialHullMaterial = 'armor') => {
      const rings: Ring[] = []
      for (let i = 0; i < path.length; i++) {
        const [x,y,z,r] = path[i]
        rings.push([x,w*r,h*r*1.55,h*y,side*w*z])
        if (!hero || i === path.length-1) continue
        // Catmull-Rom midpoint. Only the close model needs this curvature.
        const at = (axis: number) => (9*(path[i][axis]+path[i+1][axis])
          - (path[i-1] ?? path[i])[axis] - (path[i+2] ?? path[i+1])[axis])/16
        rings.push([at(0),w*at(3),h*at(3)*1.55,h*at(1),side*w*at(2)])
      }
      shell(rings,paint,hero ? 8 : 6)
    }
    const reach = apotheosis ? 1.26 : swept ? 1.17 : swollen ? 1.09 : .97
    const peak = crown ? 2.25 : swept ? 1.68 : 1.38
    rib([
      [-.49,swollen ? .32 : 1.56,.74,.014],[-.40,1.09,.65,.134],[-.29,.58,.59,.24],
      [-.16,.34,reach*.83,.19],[.02,.53,reach,.133],[.16,.71,reach*.89,.118],
      [.26,.32,.63,.15],[.37,-.28,.34,.095],[.48,-.50,family === 'warship' ? .37 : .04,.018],
    ])
    rib([
      [-.455,.21,.47,.168],[-.35,-.26,.60,.23],[-.21,-.51,reach*.86,.135],
      [-.08,-.42,reach,.078],[.11,-.16,reach*.87,.103],[.22,.25,.67,.133],[.31,.27,.32,.035],
    ])
    rib([
      [-.39,.95,.59,.055],[-.30,peak*.84,.46,.116],[-.18,peak,.36,.18],
      [-.06,1.31,.45,.105],[.06,.71,.62,.085],[.17,.64,reach*.86,.06],
    ])
    rib([
      [-.32,.74,.23,.052],[-.12,1.12,.22,.138],[.04,1.18,.34,.127],
      [.15,.99,.36,.1],[.32,.31,.27,.101],[.43,-.24,.12,.02],
    ])
    if (apotheosis) {
      // Copper arches sweep down from the crown to the pointed keel.
      rib([[-.47,1.43,.73,.025],[-.34,1.10,.95,.17],[-.23,.41,1.22,.21],
        [-.11,-.19,1.15,.16],[.06,-.38,.75,.14],[.27,-.35,.39,.063],[.47,-.48,.04,.015]])
      rib([[-.42,.57,.56,.083],[-.29,1.29,.44,.17],[-.18,1.58,.4,.12],
        [.01,.93,.25,.18],[.21,.53,.28,.16],[.46,-.34,.10,.015]])
    }
    if (swollen) {
      rib([[-.34,-.06,.52,.07],[-.2,-.24,.75,.28],[.04,-.54,.81,.31],[.18,-.61,.71,.23],[.31,-.31,.34,.015]],'hull')
    }
    if (family === 'carrier') {
      rib([[-.47,-.28,.72,.02],[-.32,-.77,.83,.12],[-.04,-1.26,.74,.18],[.19,-.97,.64,.12],[.33,-.39,.29,.03]])
    }
    if (hero) {
      rib([[-.32,.77,.58,.06],[-.20,1.21,.76,.075],[-.1,1.07,.76,.049],[.04,.46,reach,.035]])
      rib([[-.22,-.48,.8,.038],[-.03,-.91,.58,.068],[.1,-.83,.49,.11],[.21,-.36,.66,.069],[.32,-.18,.46,.02]])
      rib([[-.39,.08,.62,.07],[-.29,.49,.81,.043],[-.11,.40,reach*.92,.035],[.06,-.08,reach*.90,.03]])
    }
    // Glass pockets sit inside the branching ribs.
    rib([[-.29,.72,.49,.03],[-.18,.84,.54,.16],[-.06,.55,.63,.13],[.03,.38,.78,.02]],'glass')
    engine(-.445,h*.17,side*w*.49,swept ? .029 : .04)
  }
  shell([[-.31,h*.1,h*.06,h],[-.12,h*.58,h*.40,h*1.13],[.02,h*.38,h*.28,h*.98],[.18,.006,.008,h*.64]],'glass',hero ? 12 : 8)
}
