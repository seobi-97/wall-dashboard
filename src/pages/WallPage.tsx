import { useEffect, useMemo, useRef, useState } from 'react'
import ComposeModal from '../components/ComposeModal'
import PixelScatter from '../components/PixelScatter'
import WallCanvas from '../components/WallCanvas'
import { useHashRoute } from '../hooks/useHashRoute'
import { useSyncStatus, useWall, wallActions } from '../lib/store'

export default function WallPage() {
  const { cards, links, settings } = useWall()
  const { loaded } = useSyncStatus()
  const [, navigate] = useHashRoute()
  const [composing, setComposing] = useState(false)
  const [highlightCardId, setHighlightCardId] = useState<string | null>(null)

  const visibleCards = useMemo(() => cards.filter((c) => !c.hidden), [cards])
  const visibleIds = useMemo(() => new Set(visibleCards.map((c) => c.id)), [visibleCards])
  const visibleLinks = useMemo(
    () => links.filter((l) => visibleIds.has(l.from) && visibleIds.has(l.to)),
    [links, visibleIds],
  )

  const handleSubmit = async (input: { text: string; author: string }) => {
    const { cardId } = await wallActions.addCard(input)
    setHighlightCardId(cardId)
    window.setTimeout(() => setHighlightCardId(null), 6000)
  }

  // 관리자 진입: 오른쪽 아래 작은 영역을 3번 연달아 눌러야 열린다(관람객 오진입 방지).
  const tapsRef = useRef<number[]>([])
  const openAdmin = () => {
    const now = Date.now()
    tapsRef.current = [...tapsRef.current, now].filter((t) => now - t < 1500)
    if (tapsRef.current.length >= 3) {
      tapsRef.current = []
      navigate('admin')
    }
  }

  useEffect(() => {
    document.title = '품앗이 보드'
  }, [])

  const pad = (n: number) => String(n).padStart(3, '0')

  return (
    <main className="kiosk-lock wall-surface relative h-full w-full overflow-hidden">
      <WallCanvas
        cards={visibleCards}
        links={visibleLinks}
        cardHeader={settings.cardHeader}
        highlightCardId={highlightCardId}
      >
        <PixelScatter />
        <div className="pointer-events-none absolute inset-x-0 top-0 z-10 h-[30vh] bg-gradient-to-b from-wall via-wall/85 to-transparent" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-[20vh] bg-gradient-to-t from-wall via-wall/85 to-transparent" />

        <header className="pointer-events-none absolute inset-x-0 top-0 z-20">
          <div className="flex items-start justify-between px-[3vw] pt-[3vh]">
            <p className="text-[clamp(9px,0.75vw,12px)] font-semibold tracking-[0.16em] text-ink/70 uppercase">
              <span className="label-box mr-2">③</span>품앗이 보드
            </p>
            <img
              src="/artiwork-logo.png"
              alt="ARTIWORK"
              draggable={false}
              className="h-[clamp(12px,1.05vw,18px)] w-auto select-none"
            />
          </div>

          <div className="mt-[1.5vh] flex flex-col items-center px-8 text-center">
            {/* 포스터 타이틀: '품'을 '앗이' 위에 쌓고, 오른쪽에 ①② 뜻풀이를 붙인다 */}
            <h1
              aria-label="품앗이"
              className="relative flex flex-col items-center text-[clamp(48px,6vw,104px)] leading-[0.92] font-semibold tracking-[-0.04em]"
            >
              <span aria-hidden>품</span>
              <span aria-hidden>앗이</span>
              <ol className="absolute top-[14%] left-full ml-[0.18em] hidden space-y-[0.35em] text-left text-[clamp(11px,0.95vw,17px)] leading-snug font-medium tracking-[-0.01em] whitespace-nowrap md:block">
                <li>① 서로의 일손을 보태던 오래된 나눔의 방식.</li>
                <li>② 각자의 재능과 경험을 기꺼이 나누는 일.</li>
              </ol>
            </h1>
            {settings.subtitle.trim() && (
              <p className="mt-[2.2vh] max-w-3xl text-[clamp(12px,1.05vw,17px)] leading-[2] font-medium">
                <span className="label-box mr-1.5">Q.</span>
                <span className="label-box">{settings.subtitle}</span>
              </p>
            )}
          </div>
        </header>

        {loaded && visibleCards.length === 0 && (
          <div className="pointer-events-none absolute inset-0 z-0 flex items-center justify-center">
            <div className="animate-[rise-in_600ms_ease-out_both] text-center">
              <div className="mx-auto mb-4 grid w-max grid-cols-3 gap-[3px]" aria-hidden>
                {[1, 0, 1, 0, 1, 0, 1, 0, 1].map((on, i) => (
                  <span key={i} className={on ? 'size-2.5 bg-ink' : 'size-2.5'} />
                ))}
              </div>
              <p className="text-[clamp(14px,1.3vw,20px)] font-semibold tracking-tight">아직 비어 있는 벽이에요.</p>
              <p className="mt-1 text-[clamp(12px,1vw,15px)] text-ink/50">첫 단어를 붙여 이 벽을 시작해 주세요.</p>
            </div>
          </div>
        )}
      </WallCanvas>

      <footer className="pointer-events-none absolute inset-x-0 bottom-0 z-20 grid grid-cols-[1fr_auto_1fr] items-end gap-6 px-[3vw] pb-[3.5vh]">
        {/* 가운데 버튼을 화면 중앙에 두기 위한 빈 칸 */}
        <div aria-hidden />

        <button
          onClick={() => setComposing(true)}
          className="group pointer-events-auto flex items-center gap-5 bg-primary py-[clamp(14px,1.6vh,22px)] pr-[clamp(18px,1.6vw,28px)] pl-[clamp(22px,2vw,34px)] text-[clamp(15px,1.25vw,21px)] font-bold tracking-tight text-white transition active:scale-[0.98]"
        >
          내 단어 붙이기
          <span className="flex size-[1.9em] items-center justify-center bg-white text-ink transition-transform group-hover:translate-x-1">
            <svg viewBox="0 0 16 16" className="size-[0.85em]" fill="none" stroke="currentColor" strokeWidth={2.2} aria-hidden>
              <path d="M2 8h11M9 3.5 13.5 8 9 12.5" strokeLinecap="square" />
            </svg>
          </span>
        </button>

        <dl className="flex justify-end gap-[clamp(16px,2vw,36px)] uppercase">
          <div className="text-right">
            <dt className="text-[clamp(8px,0.62vw,10px)] tracking-[0.18em] text-ink/45">Words</dt>
            <dd className="text-[clamp(18px,1.9vw,32px)] leading-none font-medium tabular-nums">{pad(visibleCards.length)}</dd>
          </div>
          <div className="text-right">
            <dt className="flex items-center justify-end gap-1.5 text-[clamp(8px,0.62vw,10px)] tracking-[0.18em] text-ink/45">
              <span className="size-1.5 animate-[pixel-blink_2.4s_steps(1,end)_infinite] bg-ink/30" />
              Threads
            </dt>
            <dd className="text-[clamp(18px,1.9vw,32px)] leading-none font-medium tabular-nums text-ink/30">
              {pad(visibleLinks.length)}
            </dd>
          </div>
        </dl>
      </footer>

      <button
        onClick={openAdmin}
        aria-label="관리자"
        className="absolute right-0 bottom-0 z-30 h-14 w-14 opacity-0"
      />

      {composing && (
        <ComposeModal
          settings={settings}
          nextIndex={visibleCards.length + 1}
          onSubmit={handleSubmit}
          onClose={() => setComposing(false)}
        />
      )}
    </main>
  )
}
