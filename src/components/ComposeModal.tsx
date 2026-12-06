import { useEffect, useRef, useState } from 'react'
import { IDLE_RESET_MS } from '../config'
import { findBannedWord } from '../lib/wall'
import type { WallSettings } from '../types'

type Props = {
  settings: WallSettings
  /** 이번에 붙을 카드 번호(№). 벽에 이미 걸린 카드 수 + 1 */
  nextIndex: number
  /** 저장에 실패하면 reject 한다 */
  onSubmit: (input: { text: string; author: string }) => Promise<void>
  onClose: () => void
}

/**
 * 관람객이 카드 한 장에 직접 적는 화면.
 * 벽에 붙는 것과 똑같은 모양의 카드를 크게 띄워 두고, 그 위에 바로 쓴다.
 * 실로 잇는 일은 관리자 화면에서만 한다.
 */
export default function ComposeModal({ settings, nextIndex, onSubmit, onClose }: Props) {
  const [text, setText] = useState('')
  const [author, setAuthor] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  // 붙인 순간의 번호를 잡아 둔다. 붙이고 나면 벽의 카드 수가 늘어 nextIndex가 하나 커지기 때문.
  const [postedIndex, setPostedIndex] = useState<number | null>(null)
  const posted = postedIndex !== null
  const inputRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    inputRef.current?.focus()
  }, [])

  // 키오스크: 누군가 쓰다 말고 가버려도 다음 사람을 위해 스스로 닫힌다.
  const idleRef = useRef<number | undefined>(undefined)
  useEffect(() => {
    if (posted) return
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
  }, [onClose, posted])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !posted) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, posted])

  const submit = async () => {
    if (posted || submitting) return
    const value = text.trim()
    if (!value) return setError('한 글자 이상 적어 주세요.')
    if (value.length > settings.maxTextLength)
      return setError(`${settings.maxTextLength}자까지만 적을 수 있어요.`)
    if (findBannedWord(value, settings.bannedWords))
      return setError('이 문구는 전시에 올릴 수 없어요. 다른 표현으로 적어 주세요.')
    setError(null)
    // 붙이기 전 번호를 잡아 둔다(낙관적 반영으로 벽의 카드 수가 먼저 늘어난다).
    const index = nextIndex
    setSubmitting(true)
    try {
      await onSubmit({ text: value, author: author.trim() })
    } catch {
      setError('지금은 벽에 붙일 수 없어요. 잠시 후 다시 시도해 주세요.')
      return
    } finally {
      setSubmitting(false)
    }
    setPostedIndex(index)
    window.setTimeout(onClose, 3000)
  }

  const number = `№${String(postedIndex ?? nextIndex).padStart(3, '0')}`

  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-white/75 p-4 backdrop-blur-md">
      {/* 질문 — 포스터의 검은 라벨 */}
      <h2
        className={[
          'mb-8 max-w-3xl text-center text-[clamp(17px,1.7vw,26px)] leading-[1.9] font-semibold transition-opacity duration-300',
          posted ? 'opacity-0' : 'animate-[rise-in_320ms_ease-out_both]',
        ].join(' ')}
      >
        <span className="label-box mr-2">Q.</span>
        <span className="label-box">{settings.promptLabel}</span>
      </h2>

      {/* 카드 한 장 — 벽에 붙는 카드와 같은 모양, 크기만 크다 */}
      <div
        className={[
          'w-full max-w-[min(560px,92vw)] border-2 bg-paper transition-[transform,border-color,box-shadow] duration-500',
          'shadow-[0_40px_70px_-36px_rgba(15,15,15,0.6)]',
          posted
            ? 'scale-[0.92] -rotate-2 border-thread'
            : 'animate-[rise-in_420ms_cubic-bezier(.2,.9,.3,1.15)_both] -rotate-1 border-ink',
        ].join(' ')}
      >
        <div
          className={[
            'flex items-center justify-between px-4 py-1.5 text-[11px] font-semibold tracking-[0.16em] text-white uppercase transition-colors duration-500',
            posted ? 'bg-thread' : 'bg-ink',
          ].join(' ')}
        >
          <span className="truncate">{settings.cardHeader}</span>
          <span className="tabular-nums">{number}</span>
        </div>

        <textarea
          ref={inputRef}
          value={text}
          readOnly={posted}
          onChange={(e) => {
            setText(e.target.value.slice(0, settings.maxTextLength).replace(/\n{2,}/g, '\n'))
            setError(null)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault()
              void submit()
            }
          }}
          rows={3}
          placeholder="여기에 적어 주세요"
          aria-label={settings.promptLabel}
          className="block w-full resize-none bg-transparent px-6 pt-5 pb-2 text-[clamp(26px,2.6vw,36px)] leading-[1.2] font-semibold tracking-[-0.03em] break-words break-keep text-ink placeholder:text-ink/18 focus:outline-none"
        />

        <div className="flex items-center gap-2 px-6 pb-4">
          <span className="text-lg text-ink/40">—</span>
          <input
            value={author}
            readOnly={posted}
            onChange={(e) => setAuthor(e.target.value.slice(0, 20))}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.nativeEvent.isComposing) void submit()
            }}
            placeholder={posted ? '' : '이름 또는 별명 (선택)'}
            aria-label="이름 또는 별명"
            className="min-w-0 flex-1 border-b border-dashed border-ink/20 bg-transparent py-1 text-right text-base font-medium text-ink/70 placeholder:text-ink/25 focus:border-ink/50 focus:outline-none"
          />
        </div>
      </div>

      {posted ? (
        <div className="mt-10 animate-[rise-in_400ms_ease-out_both] text-center">
          <p className="text-[clamp(20px,1.9vw,28px)] font-bold tracking-tight">벽에 붙였습니다. 고맙습니다.</p>
          <p className="mt-2 text-sm text-ink/50">당신의 단어가 품앗이 보드의 한 칸이 되었어요.</p>
          <div className="mx-auto mt-6 h-1 w-40 bg-ink/10">
            <div className="h-full origin-left animate-[countdown_3000ms_linear_both] bg-ink" />
          </div>
        </div>
      ) : (
        <div className="mt-5 w-full max-w-[min(560px,92vw)] animate-[rise-in_480ms_ease-out_both]">
          <div className="flex items-center justify-between text-xs">
            <span className={error ? 'text-danger' : 'text-ink/45'}>
              {error ?? '단어 하나도 좋아요 · Enter로 붙이기'}
            </span>
            <span className="text-ink/45 tabular-nums">
              {String(text.length).padStart(2, '0')} / {settings.maxTextLength}
            </span>
          </div>
          <div className="mt-6 flex gap-3">
            <button
              onClick={onClose}
              className="flex-1 border-[1.5px] border-ink bg-surface px-5 py-4 text-base font-medium transition hover:bg-ink/5"
            >
              그만두기
            </button>
            <button
              onClick={() => void submit()}
              disabled={!text.trim() || submitting}
              className="flex flex-[2] items-center justify-between bg-primary px-6 py-4 text-base font-bold text-white transition active:scale-[0.99] disabled:bg-ink/25"
            >
              {submitting ? '붙이는 중…' : '벽에 붙이기'}
              <span className="flex size-7 items-center justify-center bg-white text-ink">
                <svg viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth={2.2} aria-hidden>
                  <path d="M2 8h11M9 3.5 13.5 8 9 12.5" strokeLinecap="square" />
                </svg>
              </span>
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
