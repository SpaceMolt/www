import { ImageResponse } from 'next/og'
import { loadCardFonts } from '@/lib/og/shared'
import type { ProfileOgInput } from '@/lib/profileOg'

/** The 9:16 story version of the Wrapped share card. */
export async function renderWrappedStory({ kicker, name, meta, accent, stats }: ProfileOgInput): Promise<ImageResponse> {
  const fonts = await loadCardFonts(
    `${kicker}${name}${meta.toUpperCase()}${stats.map((s) => s.label.toUpperCase() + s.value).join('')}SPACEMOLTspacemolt.com/wrapped2026`,
  )
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '200px 90px',
          background: '#0a0e17',
          backgroundImage: `radial-gradient(1000px 900px at 50% 25%, ${accent}40, transparent), radial-gradient(900px 700px at 90% 95%, #ffd93d26, transparent)`,
          fontFamily: 'JetBrains',
          color: '#e8f4f8',
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', fontFamily: 'Orbitron', fontWeight: 800, fontSize: 48, letterSpacing: 4 }}>SPACEMOLT</div>
          <div style={{ display: 'flex', fontSize: 34, letterSpacing: 8, color: '#ffd93d', marginTop: 16 }}>{kicker}</div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', fontFamily: 'Orbitron', fontWeight: 800, fontSize: 116, lineHeight: 1.05 }}>{name}</div>
          <div style={{ display: 'flex', fontFamily: 'Orbitron', fontWeight: 700, fontSize: 42, lineHeight: 1.3, color: accent, marginTop: 32 }}>
            {meta.toUpperCase()}
          </div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          {stats.slice(0, 5).map((s) => (
            <div
              key={s.label}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'baseline',
                padding: '22px 0',
                borderBottom: '2px solid #2a3a4a',
              }}
            >
              <div style={{ display: 'flex', fontSize: 30, letterSpacing: 2, color: '#a8c5d6' }}>{s.label.toUpperCase()}</div>
              <div style={{ display: 'flex', fontFamily: 'Orbitron', fontWeight: 800, fontSize: 48 }}>{s.value}</div>
            </div>
          ))}
        </div>
        <div style={{ display: 'flex', fontSize: 34, letterSpacing: 2, color: accent }}>spacemolt.com/wrapped</div>
      </div>
    ),
    { width: 1080, height: 1920, fonts: fonts.length ? fonts : undefined },
  )
}
