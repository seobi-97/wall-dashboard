import { useMemo, useRef, useState } from 'react'
import WallCanvas from '../components/WallCanvas'
import { MAX_TEXT_LENGTH_LIMIT } from '../config'
import { useHashRoute } from '../hooks/useHashRoute'
import { signIn, signOut, useAdminAuth } from '../lib/auth'
import { useSyncStatus, useWall, wallActions } from '../lib/store'
import { normalize, toExportJson } from '../lib/storage'
import { countLinks, formatDateTime } from '../lib/wall'
import type { WallCard } from '../types'

type Tab = 'cards' | 'wall' | 'data' | 'settings'

const TABS: { id: Tab; label: string }[] = [
  { id: 'cards', label: '카드 목록' },
  { id: 'wall', label: '벽 배치 · 연결' },
  { id: 'data', label: '데이터' },
  { id: 'settings', label: '전시 설정' },
]

export default function AdminPage() {
  const auth = useAdminAuth()
  const [tab, setTab] = useState<Tab>('cards')
  const [, navigate] = useHashRoute()
  const state = useWall()
  const sync = useSyncStatus()

  if (auth.status === 'checking') return <GateShell title="확인 중…" />
  if (auth.status === 'signedOut') return <LoginGate />
  if (auth.status === 'notAdmin')
    return (
      <GateShell title="관리자 권한이 없는 계정">
        <p className="mt-2 text-sm text-ink/50">
          {auth.email} 계정은 관리자 명단(admins)에 없습니다. Supabase에서 명단에 추가한 뒤 다시 로그인해 주세요.
        </p>
        <button
          onClick={() => void signOut()}
          className="mt-6 w-full rounded-lg border border-ink/15 px-4 py-3 text-sm transition hover:bg-ink/5"
        >
          로그아웃
        </button>
      </GateShell>
    )

  return (
    <div className="min-h-full bg-wall text-ink">
      <header className="sticky top-0 z-10 border-b border-ink/10 bg-surface/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-4 px-6 py-4">
          <h1 className="text-lg font-semibold">품앗이 보드 · 관리자</h1>
          <span className="flex items-center gap-1.5 text-xs text-ink/40">
            <span
              className={['size-1.5 rounded-full', sync.live ? 'bg-emerald-500' : 'bg-danger'].join(' ')}
              aria-hidden
            />
            {sync.live ? '실시간 연결됨' : '연결 끊김'} · 카드 {state.cards.length} · 연결 {state.links.length}
          </span>
          <div className="ml-auto flex gap-2">
            <button
              onClick={() => navigate('wall')}
              className="rounded-md border border-ink/15 px-3 py-2 text-sm text-ink/70 transition hover:bg-ink/5"
            >
              벽 화면으로
            </button>
            <button
              onClick={() => void signOut()}
              title={auth.email}
              className="rounded-md border border-ink/15 px-3 py-2 text-sm text-ink/70 transition hover:bg-ink/5"
            >
              로그아웃
            </button>
          </div>
        </div>
        <nav className="mx-auto flex max-w-6xl gap-1 px-6">
          {TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={[
                'rounded-t-md px-4 py-2.5 text-sm transition',
                tab === t.id
                  ? 'border-b-2 border-ink text-ink'
                  : 'text-ink/45 hover:text-ink/75',
              ].join(' ')}
            >
              {t.label}
            </button>
          ))}
        </nav>
      </header>

      {sync.error && (
        <div className="border-b border-danger/20 bg-danger/5">
          <p className="mx-auto max-w-6xl px-6 py-2.5 text-sm text-danger">
            {sync.error} — 화면은 DB 기준으로 다시 맞췄습니다.
          </p>
        </div>
      )}

      <main className="mx-auto max-w-6xl px-6 py-8">
        {tab === 'cards' && <CardsTab />}
        {tab === 'wall' && <WallTab />}
        {tab === 'data' && <DataTab />}
        {tab === 'settings' && <SettingsTab />}
      </main>
    </div>
  )
}

function GateShell({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="flex h-full min-h-screen items-center justify-center bg-wall p-6">
      <div className="w-full max-w-sm rounded-xl border border-ink/10 bg-surface p-8">
        <h1 className="text-lg font-semibold text-ink">{title}</h1>
        {children}
      </div>
    </div>
  )
}

function LoginGate() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    const message = await signIn(email.trim(), password)
    setBusy(false)
    if (message) {
      setError(message)
      setPassword('')
    }
  }

  return (
    <GateShell title="관리자 로그인">
      <form onSubmit={submit}>
        <p className="mt-1 text-sm text-ink/40">전시 운영자만 들어오는 화면입니다.</p>
        <input
          autoFocus
          type="email"
          autoComplete="username"
          placeholder="이메일"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value)
            setError(null)
          }}
          className="mt-6 w-full rounded-lg border border-ink/15 bg-field px-4 py-3 text-ink focus:border-ink focus:outline-none"
        />
        <input
          type="password"
          autoComplete="current-password"
          placeholder="비밀번호"
          value={password}
          onChange={(e) => {
            setPassword(e.target.value)
            setError(null)
          }}
          className="mt-3 w-full rounded-lg border border-ink/15 bg-field px-4 py-3 text-ink focus:border-ink focus:outline-none"
        />
        {error && <p className="mt-2 text-sm text-danger">{error}</p>}
        <button
          disabled={busy || !email.trim() || !password}
          className="mt-5 w-full rounded-lg bg-primary px-4 py-3 font-medium text-white transition hover:brightness-110 disabled:bg-ink/25"
        >
          {busy ? '확인 중…' : '로그인'}
        </button>
      </form>
    </GateShell>
  )
}

function CardsTab() {
  const { cards, links } = useWall()
  const [query, setQuery] = useState('')

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase()
    return [...cards]
      .sort((a, b) => b.createdAt - a.createdAt)
      .filter((c) => !q || c.text.toLowerCase().includes(q) || c.author.toLowerCase().includes(q))
  }, [cards, query])

  return (
    <section>
      <div className="mb-4 flex items-center gap-3">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="내용 · 작성자 검색"
          className="w-72 rounded-lg border border-ink/15 bg-surface px-4 py-2.5 text-sm text-ink placeholder:text-ink/25 focus:border-ink focus:outline-none"
        />
        <span className="text-sm text-ink/40">{rows.length}개</span>
      </div>

      <div className="overflow-hidden rounded-lg border border-ink/10">
        <table className="w-full text-sm">
          <thead className="bg-ink/5 text-left text-xs tracking-wide text-ink/45 uppercase">
            <tr>
              <th className="px-4 py-3 font-medium">내용</th>
              <th className="w-40 px-4 py-3 font-medium">작성자</th>
              <th className="w-20 px-4 py-3 font-medium">연결</th>
              <th className="w-36 px-4 py-3 font-medium">작성 시각</th>
              <th className="w-56 px-4 py-3 font-medium">관리</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ink/8">
            {rows.map((card) => (
              <CardRow key={card.id} card={card} linkCount={countLinks(links, card.id)} />
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-10 text-center text-ink/35">
                  아직 카드가 없습니다.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function CardRow({ card, linkCount }: { card: WallCard; linkCount: number }) {
  const [text, setText] = useState(card.text)
  const [author, setAuthor] = useState(card.author)
  const dirty = text !== card.text || author !== card.author

  return (
    <tr className={card.hidden ? 'bg-ink/[0.02] opacity-50' : ''}>
      <td className="px-4 py-2">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && dirty) wallActions.updateCard(card.id, { text, author })
          }}
          className="w-full rounded border border-transparent bg-transparent px-2 py-1.5 text-base font-semibold text-ink hover:border-ink/15 focus:border-ink focus:outline-none"
        />
      </td>
      <td className="px-4 py-2">
        <input
          value={author}
          onChange={(e) => setAuthor(e.target.value)}
          placeholder="-"
          className="w-full rounded border border-transparent bg-transparent px-2 py-1.5 text-ink/70 placeholder:text-ink/20 hover:border-ink/15 focus:border-ink focus:outline-none"
        />
      </td>
      <td className="px-4 py-2 text-ink/50">{linkCount}</td>
      <td className="px-4 py-2 text-xs text-ink/40">{formatDateTime(card.createdAt)}</td>
      <td className="px-4 py-2">
        <div className="flex items-center gap-1.5">
          <button
            disabled={!dirty}
            onClick={() => wallActions.updateCard(card.id, { text: text.trim(), author: author.trim() })}
            className="rounded bg-primary px-2.5 py-1.5 text-xs whitespace-nowrap text-white transition hover:brightness-110 disabled:bg-ink/10 disabled:text-ink/30"
          >
            저장
          </button>
          <button
            onClick={() => wallActions.updateCard(card.id, { hidden: !card.hidden })}
            className="rounded border border-ink/15 px-2.5 py-1.5 text-xs whitespace-nowrap text-ink/70 transition hover:bg-ink/5"
          >
            {card.hidden ? '보이기' : '숨기기'}
          </button>
          <button
            onClick={() => {
              if (confirm(`"${card.text}" 카드를 지울까요? 연결된 선도 함께 사라집니다.`))
                wallActions.removeCard(card.id)
            }}
            className="rounded border border-danger/40 px-2.5 py-1.5 text-xs whitespace-nowrap text-danger transition hover:bg-danger/10"
          >
            삭제
          </button>
        </div>
      </td>
    </tr>
  )
}

function WallTab() {
  const { cards, links, settings } = useWall()
  // 기준 카드 하나를 고른 뒤, 다른 카드를 누를 때마다 그 카드와의 실을 바로 잇거나 끊는다.
  const [anchor, setAnchor] = useState<string | null>(null)

  const textOf = (id?: string | null) => cards.find((c) => c.id === id)?.text ?? ''
  const anchorCard = cards.find((c) => c.id === anchor)

  const unlinked = useMemo(
    () =>
      cards
        .filter((c) => !c.hidden && countLinks(links, c.id) === 0)
        .sort((x, y) => y.createdAt - x.createdAt),
    [cards, links],
  )

  const handleCard = (id: string) => {
    // 다른 탭에서 기준 카드가 지워졌으면 기준이 없는 것으로 보고, 누른 카드를 새 기준으로 잡는다.
    if (!anchorCard) return setAnchor(id)
    const base = anchorCard.id
    if (id === base) return setAnchor(null)
    const existing = links.find(
      (l) => (l.from === base && l.to === id) || (l.from === id && l.to === base),
    )
    if (existing) wallActions.removeLink(existing.id)
    else wallActions.addLink(base, id, 'admin')
  }

  return (
    <section>
      <div className="mb-4 flex flex-wrap items-center gap-3 text-sm">
        <p className="text-ink/50">
          카드를 끌어 옮길 수 있습니다. 카드 하나를 눌러 기준으로 잡고, 다른 카드를 누르면 실이 이어지고
          한 번 더 누르면 끊깁니다.
        </p>
        <button
          onClick={() => {
            if (confirm('모든 카드를 다시 흩뿌릴까요? 지금 배치는 사라집니다.'))
              wallActions.relayoutCards()
          }}
          className="ml-auto rounded-md border border-ink/15 px-3 py-2 text-ink/70 transition hover:bg-ink/5"
        >
          자동 재배치
        </button>
      </div>

      <div className="mb-3 flex min-h-12 flex-wrap items-center gap-3 rounded-lg border border-ink/10 bg-surface px-4 py-3 text-sm">
        {anchorCard ? (
          <>
            <span className="rounded bg-thread px-2 py-0.5 text-[11px] font-semibold tracking-wider text-white uppercase">
              기준
            </span>
            <b className="text-base font-semibold">{anchorCard.text}</b>
            <span className="text-ink/50">
              연결 {countLinks(links, anchorCard.id)}개 · 이을 카드를 누르세요
            </span>
            <button
              onClick={() => setAnchor(null)}
              className="ml-auto rounded-md border border-ink/15 px-3 py-2 text-ink/60 transition hover:bg-ink/5"
            >
              기준 해제
            </button>
          </>
        ) : (
          <span className="text-ink/45">벽에서 기준이 될 카드를 누르세요.</span>
        )}
      </div>

      {unlinked.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
          <span className="mr-1 text-ink/50">아직 안 이어진 카드 {unlinked.length}장</span>
          {unlinked.slice(0, 12).map((c) => (
            <button
              key={c.id}
              onClick={() => setAnchor(c.id)}
              className={[
                'rounded-full border px-3 py-1 text-sm font-semibold leading-tight transition',
                anchor === c.id ? 'border-thread bg-thread text-white' : 'border-ink/20 hover:border-ink',
              ].join(' ')}
            >
              {c.text}
            </button>
          ))}
        </div>
      )}

      <div className="wall-surface relative h-[62vh] overflow-hidden rounded-xl border border-ink/10">
        <WallCanvas
          cards={cards}
          links={links}
          cardHeader={settings.cardHeader}
          draggable
          onMoveCard={(id, x, y) => wallActions.updateCard(id, { x, y })}
          selectedIds={new Set(anchorCard ? [anchorCard.id] : [])}
          onSelectCard={handleCard}
        />
      </div>

      <h2 className="mt-8 mb-3 text-sm tracking-wide text-ink/45 uppercase">
        연결 목록 {links.length}개
      </h2>
      <ul className="divide-y divide-ink/8 overflow-hidden rounded-lg border border-ink/10">
        {links.map((link) => (
          <li key={link.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
            <span className="max-w-56 truncate font-semibold text-ink/85">{textOf(link.from)}</span>
            <span className="text-thread">—</span>
            <span className="max-w-56 truncate font-semibold text-ink/85">{textOf(link.to)}</span>
            <span className="ml-auto shrink-0 text-xs whitespace-nowrap text-ink/30">
              {link.source === 'admin' ? '관리자' : '관람객'} · {formatDateTime(link.createdAt)}
            </span>
            <button
              onClick={() => wallActions.removeLink(link.id)}
              className="shrink-0 rounded border border-ink/15 px-2 py-1 text-xs whitespace-nowrap text-ink/60 transition hover:bg-ink/5"
            >
              삭제
            </button>
          </li>
        ))}
        {links.length === 0 && <li className="px-4 py-8 text-center text-ink/35">아직 연결이 없습니다.</li>}
      </ul>
    </section>
  )
}

function DataTab() {
  const state = useWall()
  const fileRef = useRef<HTMLInputElement>(null)
  const [message, setMessage] = useState<string | null>(null)

  const download = () => {
    const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '')
    const blob = new Blob([toExportJson(state)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `expression-wall-${stamp}.json`
    a.click()
    URL.revokeObjectURL(url)
    setMessage('JSON 파일을 내려받았습니다.')
  }

  const importFile = (file: File) => {
    const reader = new FileReader()
    reader.onload = () => {
      try {
        const next = normalize(JSON.parse(String(reader.result)))
        if (
          !confirm(
            `카드 ${next.cards.length}개, 연결 ${next.links.length}개를 불러옵니다. 지금 기록은 덮어써집니다. 계속할까요?`,
          )
        )
          return
        setMessage('불러오는 중…')
        wallActions
          .replaceAll(next)
          .then(() => setMessage('불러왔습니다.'))
          .catch(() => setMessage('불러오지 못했습니다. 위의 오류 메시지를 확인해 주세요.'))
      } catch {
        setMessage('파일을 읽지 못했습니다. 내보내기로 만든 JSON인지 확인해 주세요.')
      }
    }
    reader.readAsText(file)
  }

  return (
    <section className="max-w-2xl space-y-6">
      <div className="rounded-lg border border-ink/10 bg-surface p-5">
        <h2 className="font-medium">지금 저장된 기록</h2>
        <dl className="mt-3 grid grid-cols-2 gap-y-2 text-sm text-ink/60 sm:grid-cols-4">
          <div>
            <dt className="text-ink/35">카드</dt>
            <dd>{state.cards.length}개</dd>
          </div>
          <div>
            <dt className="text-ink/35">연결</dt>
            <dd>{state.links.length}개</dd>
          </div>
          <div>
            <dt className="text-ink/35">숨긴 카드</dt>
            <dd>{state.cards.filter((c) => c.hidden).length}개</dd>
          </div>
          <div>
            <dt className="text-ink/35">마지막 동기화</dt>
            <dd>{state.savedAt ? formatDateTime(state.savedAt) : '-'}</dd>
          </div>
        </dl>
        <p className="mt-4 text-xs leading-relaxed text-ink/35">
          기록은 Supabase 데이터베이스에 저장되어 어느 기기에서 열어도 같은 벽이 보입니다. 만일을 위해
          전시 기간에는 하루 한 번 JSON으로 내보내 두는 것을 권합니다.
        </p>
      </div>

      <div className="flex flex-wrap gap-3">
        <button
          onClick={download}
          className="rounded-lg bg-primary px-5 py-3 text-sm font-medium text-white transition hover:brightness-110"
        >
          JSON 내보내기
        </button>
        <button
          onClick={() => fileRef.current?.click()}
          className="rounded-lg border border-ink/15 px-5 py-3 text-sm text-ink/75 transition hover:bg-ink/5"
        >
          JSON 가져오기
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0]
            if (file) importFile(file)
            e.target.value = ''
          }}
        />
      </div>

      {message && <p className="text-sm text-ink/60">{message}</p>}

      <div className="rounded-lg border border-danger/30 bg-danger/5 p-5">
        <h2 className="font-medium text-danger">전체 초기화</h2>
        <p className="mt-1 text-sm text-ink/50">
          모든 카드와 연결을 지웁니다. 되돌릴 수 없으니 먼저 내보내기를 하세요.
        </p>
        <button
          onClick={() => {
            if (!confirm('정말 모든 기록을 지울까요?')) return
            if (!confirm('마지막 확인입니다. 되돌릴 수 없습니다.')) return
            wallActions
              .resetAll()
              .then(() => setMessage('모든 기록을 지웠습니다.'))
              .catch(() => setMessage('지우지 못했습니다. 위의 오류 메시지를 확인해 주세요.'))
          }}
          className="mt-4 rounded-lg border border-danger px-5 py-3 text-sm text-danger transition hover:bg-danger/10"
        >
          전부 지우기
        </button>
      </div>
    </section>
  )
}

function SettingsTab() {
  const { settings } = useWall()

  return (
    <section className="max-w-2xl space-y-5">
      <Field label="부제 / 안내 문구">
        <input
          value={settings.subtitle}
          onChange={(e) => wallActions.updateSettings({ subtitle: e.target.value })}
          className="input"
        />
      </Field>
      <Field label="작성 화면 질문">
        <input
          value={settings.promptLabel}
          onChange={(e) => wallActions.updateSettings({ promptLabel: e.target.value })}
          className="input"
        />
      </Field>
      <Field label="카드 머리말 (종이 위 작은 글씨)">
        <input
          value={settings.cardHeader}
          onChange={(e) => wallActions.updateSettings({ cardHeader: e.target.value })}
          className="input"
        />
      </Field>
      <div className="grid grid-cols-2 gap-5">
        <Field label="글자 수 제한">
          <input
            type="number"
            min={4}
            max={MAX_TEXT_LENGTH_LIMIT}
            value={settings.maxTextLength}
            onChange={(e) => wallActions.updateSettings({
                maxTextLength: Math.min(MAX_TEXT_LENGTH_LIMIT, Math.max(4, Number(e.target.value) || 4)),
              })}
            className="input"
          />
        </Field>
      </div>
      <Field label="금칙어 (쉼표 또는 줄바꿈으로 구분)">
        <textarea
          rows={3}
          value={settings.bannedWords.join(', ')}
          onChange={(e) =>
            wallActions.updateSettings({
              bannedWords: e.target.value
                .split(/[,\n]/)
                .map((w) => w.trim())
                .filter(Boolean),
            })
          }
          className="input"
        />
      </Field>
      <p className="text-xs text-ink/35">설정은 입력을 멈추면 곧바로 저장되고, 열려 있는 모든 벽 화면에 반영됩니다.</p>
    </section>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm text-ink/55">{label}</span>
      {children}
    </label>
  )
}
