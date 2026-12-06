import { forwardRef } from 'react'
import type { WallCard } from '../types'

type Props = {
  card: WallCard
  header: string
  /** 벽에 붙은 순서(1부터). 카드 머리에 번호로 찍힌다. */
  index?: number
  /** 방금 붙은 카드 강조 */
  highlighted?: boolean
  selected?: boolean
  draggable?: boolean
  onPointerDown?: (e: React.PointerEvent<HTMLDivElement>) => void
  onClick?: () => void
}

/** 벽에 붙은 라벨 한 장. 위치는 부모 캔버스 기준 비율 좌표로 잡는다. */
const CardNote = forwardRef<HTMLDivElement, Props>(function CardNote(
  { card, header, index, highlighted, selected, draggable, onPointerDown, onClick },
  ref,
) {
  return (
    <div
      ref={ref}
      onPointerDown={onPointerDown}
      onClick={onClick}
      style={
        {
          left: `${card.x * 100}%`,
          top: `${card.y * 100}%`,
          '--rot': `${card.rotation}deg`,
          transform: `translate(-50%, -50%) rotate(${card.rotation}deg)`,
        } as React.CSSProperties
      }
      className={[
        'absolute w-max min-w-[clamp(140px,12vw,200px)] max-w-[clamp(220px,19vw,320px)] origin-center border-[1.5px] bg-paper paper-shadow',
        'transition-[box-shadow,border-color] duration-300',
        highlighted || selected ? 'border-thread' : 'border-ink',
        draggable ? 'cursor-grab touch-none active:cursor-grabbing' : '',
        onClick ? 'cursor-pointer' : '',
        highlighted ? 'z-30 animate-[pop-in_520ms_cubic-bezier(.2,.9,.3,1.2)_both,glow-pulse_1.6s_ease-in-out_2]' : '',
        selected ? 'z-30 ring-4 ring-thread/25' : '',
      ].join(' ')}
    >
      <div
        className={[
          'flex items-center justify-between gap-2 px-2 py-[3px] text-[8px] leading-none font-semibold tracking-[0.14em] text-white uppercase',
          highlighted || selected ? 'bg-thread' : 'bg-ink',
        ].join(' ')}
      >
        <span className="truncate">{header}</span>
        {index ? <span className="shrink-0 tabular-nums">№{String(index).padStart(3, '0')}</span> : null}
      </div>
      <p className="px-3 pt-2 pb-2.5 text-[clamp(14px,1.2vw,19px)] leading-[1.3] font-semibold tracking-[-0.02em] break-words break-keep whitespace-pre-wrap text-ink">
        {card.text}
      </p>
      {card.author ? (
        <p className="-mt-1 truncate px-3 pb-2 text-right text-[10px] font-medium text-ink/50">
          — {card.author}
        </p>
      ) : null}
    </div>
  )
})

export default CardNote
