import { useMemo } from 'react'

/** 시드가 같으면 늘 같은 수열을 내는 작은 난수기(화면을 새로 열어도 무늬가 그대로다). */
function rng(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

type Cluster = {
  /** 무리 중심(화면 비율 %) */
  x: number
  y: number
  /** 칸 개수(가로·세로 반경) */
  spread: number
  seed: number
}

const CELL = 12

/** 위아래 흰 그라데이션(제목·버튼 영역)을 피해 벽 가운데 띠의 양 끝에 둔다. */
const DEFAULT_CLUSTERS: Cluster[] = [
  { x: 3.5, y: 44, spread: 4, seed: 11 },
  { x: 96.5, y: 38, spread: 4, seed: 23 },
  { x: 95.5, y: 66, spread: 3, seed: 37 },
  { x: 4.5, y: 70, spread: 3, seed: 41 },
]

/**
 * 포스터 사진 가장자리에 흩어진 픽셀 조각을 벽 모서리에 깐다.
 * 중심에서 멀어질수록 드문드문해지고, 몇 개는 천천히 깜빡인다.
 */
export default function PixelScatter({ clusters = DEFAULT_CLUSTERS }: { clusters?: Cluster[] }) {
  const pixels = useMemo(() => {
    const out: { key: string; x: number; y: number; dx: number; dy: number; size: number; light: boolean; blink: number | null }[] = []
    for (const c of clusters) {
      const rand = rng(c.seed)
      for (let gx = -c.spread; gx <= c.spread; gx += 1) {
        for (let gy = -c.spread; gy <= c.spread; gy += 1) {
          const d = Math.hypot(gx, gy) / c.spread
          if (rand() > 0.68 * Math.max(0, 1 - d) ** 1.2) continue
          const big = rand() > 0.86
          out.push({
            key: `${c.seed}:${gx}:${gy}`,
            x: c.x,
            y: c.y,
            dx: gx * CELL,
            dy: gy * CELL,
            size: big ? CELL * 2 : CELL,
            light: rand() > 0.94,
            blink: rand() > 0.88 ? 2.4 + rand() * 3 : null,
          })
        }
      }
    }
    return out
  }, [clusters])

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      {pixels.map((p) => (
        <span
          key={p.key}
          className={p.light ? 'absolute bg-white' : 'absolute bg-ink'}
          style={{
            left: `calc(${p.x}% + ${p.dx}px)`,
            top: `calc(${p.y}% + ${p.dy}px)`,
            width: p.size,
            height: p.size,
            animation: p.blink ? `pixel-blink ${p.blink}s steps(1, end) infinite` : undefined,
          }}
        />
      ))}
    </div>
  )
}
