import { useId } from 'react'
import type { Pitch } from '@/domain/board/types'
import { pitchFrame } from '@/domain/board/geometry'

export const GRASS = '#2F7D3A'
const GRASS_DARK = '#2A7334'
const RUNOFF = 3

/** One goal end (penalty area, goal area, spot, arc, goal) at x = 0, facing +x. */
function GoalEnd({ widthM, flip, lengthM }: { widthM: number; flip?: boolean; lengthM: number }) {
  const cy = widthM / 2
  const box = Math.min(40.32, widthM - 2)
  const six = Math.min(18.32, box - 4)
  const arc = Math.sqrt(Math.max(0, 9.15 ** 2 - (16.5 - 11) ** 2))
  return (
    <g transform={flip ? `translate(${lengthM} 0) scale(-1 1)` : undefined}>
      <rect x={0} y={cy - box / 2} width={16.5} height={box} />
      <rect x={0} y={cy - six / 2} width={5.5} height={six} />
      <circle cx={11} cy={cy} r={0.22} fill="currentColor" />
      <path d={`M16.5 ${cy - arc} A9.15 9.15 0 0 1 16.5 ${cy + arc}`} />
      <rect x={-2} y={cy - 3.66} width={2} height={7.32} />
    </g>
  )
}

/** Pitch markings in pitch metres, turned for vertical boards. `background={false}`: lines only (transparent export). */
export function PitchView({ pitch, background = true }: { pitch: Pitch; background?: boolean }) {
  const frame = pitchFrame(pitch)
  const { lengthM: L, widthM: W, type } = pitch
  const grass = pitch.surface === 'grass' && background
  const line = grass ? 'rgba(255,255,255,0.85)' : '#94A3B8'
  const stripes = Math.floor(L / 5)
  const clipId = useId()
  return (
    <g data-pitch transform={frame.vertical ? `matrix(0 1 -1 0 ${W} 0)` : undefined}>
      {background && <rect x={-RUNOFF} y={-RUNOFF} width={L + RUNOFF * 2} height={W + RUNOFF * 2} fill={grass ? GRASS : '#FFFFFF'} />}
      {grass &&
        Array.from({ length: stripes }, (_, i) =>
          i % 2 ? <rect key={i} x={i * 5} y={0} width={5} height={W} fill={GRASS_DARK} /> : null,
        )}
      <clipPath id={clipId}>
        <rect x={0} y={0} width={L} height={W} />
      </clipPath>
      <g fill="none" stroke={line} strokeWidth={0.12} color={line}>
        <rect x={0} y={0} width={L} height={W} />
        {type === 'full' && (
          <>
            <line x1={L / 2} y1={0} x2={L / 2} y2={W} />
            <circle cx={L / 2} cy={W / 2} r={9.15} />
            <circle cx={L / 2} cy={W / 2} r={0.25} fill={line} />
            <GoalEnd widthM={W} lengthM={L} />
            <GoalEnd widthM={W} lengthM={L} flip />
            <g clipPath={`url(#${clipId})`}>
              {[
                [0, 0],
                [L, 0],
                [0, W],
                [L, W],
              ].map(([x, y]) => (
                <circle key={`${x}-${y}`} cx={x} cy={y} r={1} />
              ))}
            </g>
          </>
        )}
        {type === 'half' && (
          <>
            <GoalEnd widthM={W} lengthM={L} />
            <path d={`M${L} ${W / 2 - 9.15} A9.15 9.15 0 0 0 ${L} ${W / 2 + 9.15}`} />
          </>
        )}
        {(type === 'third' || type === 'penalty') && <GoalEnd widthM={W} lengthM={L} />}
      </g>
    </g>
  )
}
