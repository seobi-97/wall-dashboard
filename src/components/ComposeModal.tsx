import { useEffect, useMemo, useRef, useState } from 'react'
import { IDLE_RESET_MS } from '../config'
import { findBannedWord } from '../lib/wall'
import type { WallCard, WallSettings } from '../types'

type Props = {
  settings: WallSettings
  cards: WallCard[]
  onSubmit: (input: { text: string; author: string; linkTo: string[] }) => void
  onClose: () => void
}

type Step = 'write' | 'link' | 'done'

export default function ComposeModal({ settings, cards, onSubmit, onClose }: Props) {
  const [step, setStep] = useState<Step>('write')
  const [text, setText] = useState('')
  const [author, setAuthor] = useState('')
  const [picked, setPicked] = useState<string[]>([])
  const [query, setQuery] = useState('')
  const [error, setError] = useState<string | null>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    inputRef.current?.focus()
  }, [])

  // 키오스크: 누군가 쓰다 말고 가버려도 다음 사람을 위해 스스로 닫힌다.
  const idleRef = useRef<number | undefined>(undefined)
  useEffect(() => {
    if (step === 'done') return
    const reset = () => {
      window.clearTimeout(idleRef.current)
      idleRef.current = window.setTimeout(onClose, IDLE_RESET_MS)
    }
    reset()
    const events: (keyof WindowEventMap)[] = ['pointerdown', 'keydown']
    for (const ev of events) window.addEventListener(ev, reset)
    return () => {
      window.clearTimeout(idleRef.current)
      for (const ev of events) window.removeEventListener(ev, reset)
    }
  }, [onClose, step])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && step !== 'done') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, step])

  const candidates = useMemo(() => {
    const q = query.trim().toLowerCase()
    return [...cards]
      .reverse()
      .filter((c) => !q || c.text.toLowerCase().includes(q))
      .slice(0, 120)
  }, [cards, query])

  const goNext = () => {
    const value = text.trim()
    if (!value) return setError('한 글자 이상 적어 주세요.')
    if (value.length > settings.maxTextLength)
      return setError(`${settings.maxTextLength}자까지만 적을 수 있어요.`)
    const banned = findBannedWord(value, settings.bannedWords)
    if (banned) return setError('이 문구는 전시에 올릴 수 없어요. 다른 표현으로 적어 주세요.')
    setError(null)
    if (cards.length === 0) return submit([])
    setStep('link')
  }

  const submit = (linkTo: string[]) => {
    onSubmit({ text: text.trim(), author: author.trim(), linkTo })
    setStep('done')
    window.setTimeout(onClose, 3200)
  }

  const toggle = (id: string) => {
    setPicked((prev) => {
      if (prev.includes(id)) return prev.filter((p) => p !== id)
      if (prev.length >= settings.maxLinksPerCard) return prev
      return [...prev, id]
    })
  }

  const stepNo = step === 'write' ? 1 : 2

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-white/70 p-4 backdrop-blur-md">
      <div className="w-full max-w-2xl animate-[rise-in_320ms_cubic-bezier(.2,.8,.3,1)_both] border-[1.5px] border-ink bg-surface shadow-[0_40px_80px_-40px_rgba(15,15,15,0.55)]">
        {/* 포스터 머리처럼 검은 띠: 단계 · 프로젝트 이름 */}
        <div className="flex items-center justify-between bg-ink px-5 py-2.5 font-mono text-[11px] tracking-[0.16em] text-white uppercase">
          <span className="flex items-center gap-3">
            {step === 'done' ? (
              'Posted'
            ) : (
              <>
                <span className="tabular-nums">Step 0{stepNo} / 02</span>
                <span className="flex gap-1" aria-hidden>
                  <span className={'h-1.5 w-6 ' + (stepNo >= 1 ? 'bg-white' : 'bg-white/25')} />
                  <span className={'h-1.5 w-6 ' + (stepNo >= 2 ? 'bg-white' : 'bg-white/25')} />
                </span>
              </>
            )}
          </span>
          <span className="font-sans font-black tracking-[-0.01em] normal-case">ARTIWORK</span>
        </div>

        {step === 'write' && (
          <div className="p-7 sm:p-10">
            <h2 className="text-xl leading-[1.9] font-semibold sm:text-2xl">
              <span className="label-box mr-2 font-mono">Q.</span>
              <span className="label-box">{settings.promptLabel}</span>
            </h2>

            <textarea
              ref={inputRef}
              value={text}
              onChange={(e) => {
                setText(e.target.value.slice(0, settings.maxTextLength))
                setError(null)
              }}
              rows={2}
              placeholder="예: 춤추기, 조용한 산책, 매일 쓰는 일기"
              className="mt-8 w-full resize-none border-0 border-b-2 border-ink bg-transparent px-1 pb-3 font-hand text-[44px] leading-[1.1] text-ink placeholder:text-ink/20 focus:border-thread focus:outline-none"
            />
            <div className="mt-2 flex items-center justify-between font-mono text-[11px] tracking-wide">
              <span className={error ? 'text-danger' : 'text-ink/45'}>{error ?? '단어 하나도 좋아요.'}</span>
              <span className="text-ink/45 tabular-nums">
                {String(text.length).padStart(2, '0')} / {settings.maxTextLength}
              </span>
            </div>

            <label className="mt-7 flex items-center gap-4 border-b border-ink/20 pb-2 focus-within:border-ink">
              <span className="shrink-0 font-mono text-[11px] tracking-[0.16em] text-ink/45 uppercase">Name</span>
              <input
                value={author}
                onChange={(e) => setAuthor(e.target.value.slice(0, 20))}
                placeholder="이름 또는 별명 (선택)"
                className="w-full bg-transparent py-1.5 text-base text-ink placeholder:text-ink/25 focus:outline-none"
              />
            </label>

            <div className="mt-10 flex gap-3">
              <button
                onClick={onClose}
                className="flex-1 border-[1.5px] border-ink px-5 py-4 text-base font-medium transition hover:bg-ink/5"
              >
                그만두기
              </button>
              <button
                onClick={goNext}
                className="flex flex-[2] items-center justify-between bg-primary px-6 py-4 text-base font-bold text-white transition active:scale-[0.99]"
              >
                다음
                <span className="font-mono text-sm text-white/60">→</span>
              </button>
            </div>
          </div>
        )}

        {step === 'link' && (
          <div className="flex max-h-[85vh] flex-col p-7 sm:p-10">
            <h2 className="text-xl leading-[1.5] font-semibold tracking-tight sm:text-2xl">
              당신의 <span className="font-hand text-[1.5em] text-thread">{text}</span> 와(과)
              <br />
              이어질 단어를 골라 주세요.
            </h2>
            <div className="mt-3 flex items-center gap-3 font-mono text-[11px] tracking-wide text-ink/50">
              <span className="flex gap-1" aria-hidden>
                {Array.from({ length: settings.maxLinksPerCard }, (_, i) => (
                  <span key={i} className={'size-2.5 border border-ink ' + (i < picked.length ? 'bg-thread border-thread' : '')} />
                ))}
              </span>
              최대 {settings.maxLinksPerCard}개 · 고르지 않고 넘어가도 괜찮아요.
            </div>

            <label className="mt-6 flex items-center gap-3 border-b border-ink/20 pb-2 focus-within:border-ink">
              <svg viewBox="0 0 16 16" className="size-4 shrink-0 text-ink/45" fill="none" stroke="currentColor" strokeWidth={1.6} aria-hidden>
                <circle cx="7" cy="7" r="4.5" />
                <path d="m10.5 10.5 3.5 3.5" strokeLinecap="square" />
              </svg>
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="벽에 걸린 단어 검색"
                className="w-full bg-transparent py-1.5 text-sm text-ink placeholder:text-ink/30 focus:outline-none"
              />
            </label>

            <div className="scrollbar-thin mt-5 flex min-h-24 flex-wrap content-start gap-2 overflow-y-auto pr-1">
              {candidates.map((c) => {
                const on = picked.includes(c.id)
                const full = !on && picked.length >= settings.maxLinksPerCard
                return (
                  <button
                    key={c.id}
                    onClick={() => toggle(c.id)}
                    disabled={full}
                    className={[
                      'flex max-w-full items-center gap-2 border-[1.5px] px-4 py-2 font-hand text-[22px] leading-tight transition',
                      on
                        ? 'border-thread bg-thread text-white'
                        : 'border-ink/80 bg-surface text-ink hover:bg-ink hover:text-white',
                      full ? 'opacity-30' : '',
                    ].join(' ')}
                  >
                    {on && <span className="font-mono text-xs">✓</span>}
                    <span className="block truncate">{c.text}</span>
                  </button>
                )
              })}
              {candidates.length === 0 && (
                <p className="py-6 font-mono text-xs text-ink/40">검색 결과가 없어요.</p>
              )}
            </div>

            <div className="mt-8 flex gap-3">
              <button
                onClick={() => setStep('write')}
                className="flex-1 border-[1.5px] border-ink px-5 py-4 text-base font-medium transition hover:bg-ink/5"
              >
                뒤로
              </button>
              <button
                onClick={() => submit(picked)}
                className={[
                  'flex flex-[2] items-center justify-between px-6 py-4 text-base font-bold text-white transition active:scale-[0.99]',
                  picked.length > 0 ? 'bg-thread' : 'bg-primary',
                ].join(' ')}
              >
                {picked.length > 0 ? `${picked.length}개와 실로 잇기` : '그냥 붙이기'}
                <span className="font-mono text-sm text-white/60">→</span>
              </button>
            </div>
          </div>
        )}

        {step === 'done' && (
          <div className="relative overflow-hidden px-10 pt-14 pb-12 text-center">
            <div className="mx-auto w-max max-w-full -rotate-2 animate-[rise-in_500ms_cubic-bezier(.2,.9,.3,1.2)_both] border-[1.5px] border-thread bg-surface text-left paper-shadow">
              <div className="bg-thread px-3 py-1 font-mono text-[10px] tracking-[0.16em] text-white uppercase">
                {settings.cardHeader}
              </div>
              <p className="px-6 pt-3 pb-4 font-hand text-6xl leading-none text-ink">{text}</p>
            </div>
            <p className="mt-9 text-2xl font-bold tracking-tight">벽에 붙였습니다. 고맙습니다.</p>
            <p className="mt-2 text-sm text-ink/50">당신의 단어가 품앗이 보드의 한 칸이 되었어요.</p>
            <div className="absolute inset-x-0 bottom-0 h-1 bg-ink/10">
              <div className="h-full origin-left animate-[countdown_3200ms_linear_both] bg-ink" />
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
