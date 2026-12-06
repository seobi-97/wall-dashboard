import { useSyncExternalStore } from 'react'
import { DEFAULT_SETTINGS } from '../config'
import type { WallCard, WallLink, WallSettings, WallState } from '../types'
import { emptyState, normalizeSettings } from './storage'
import { supabase } from './supabase'
import { hasLink, pickSpot, relayout } from './wall'

/*
 * 벽의 상태는 Supabase(cards / links / settings 테이블)에 있다.
 * - 처음 열 때와 실시간 채널이 (다시) 연결될 때마다 전체를 한 번 읽는다.
 * - 이후 변경은 postgres_changes 실시간 이벤트로 받아 화면에 반영한다.
 * - 이 화면에서 한 변경은 먼저 화면에 보여 주고(낙관적 반영), 쓰기가 실패하면 DB 기준으로 다시 읽는다.
 */

// ---- DB 행 <-> 앱 타입 ----

type CardRow = {
  id: string
  text: string
  author: string
  x: number
  y: number
  rotation: number
  hidden: boolean
  created_at: string
  updated_at: string
}

type LinkRow = {
  id: string
  from_id: string
  to_id: string
  source: WallLink['source']
  created_at: string
}

const toCard = (r: CardRow): WallCard => ({
  id: r.id,
  text: r.text,
  author: r.author ?? '',
  x: r.x,
  y: r.y,
  rotation: r.rotation,
  hidden: r.hidden,
  createdAt: Date.parse(r.created_at),
  updatedAt: Date.parse(r.updated_at),
})

const toLink = (r: LinkRow): WallLink => ({
  id: r.id,
  from: r.from_id,
  to: r.to_id,
  source: r.source,
  createdAt: Date.parse(r.created_at),
})

/** created_at/updated_at은 DB가 정한다. 가져오기(replaceAll)처럼 순서를 지켜야 할 때만 created_at을 넣는다. */
const cardRow = (c: WallCard, withCreatedAt = false) => ({
  id: c.id,
  text: c.text,
  author: c.author,
  x: c.x,
  y: c.y,
  rotation: c.rotation,
  hidden: c.hidden,
  ...(withCreatedAt ? { created_at: new Date(c.createdAt).toISOString() } : {}),
})

const linkRow = (l: WallLink, withCreatedAt = false) => ({
  id: l.id,
  from_id: l.from,
  to_id: l.to,
  source: l.source,
  ...(withCreatedAt ? { created_at: new Date(l.createdAt).toISOString() } : {}),
})

// ---- 화면이 구독하는 상태 ----

export type SyncStatus = {
  /** 처음 한 번이라도 DB에서 읽어 왔는지 */
  loaded: boolean
  /** 실시간 채널이 연결돼 있는지 */
  live: boolean
  /** 마지막으로 실패한 쓰기/읽기 메시지 */
  error: string | null
}

let state: WallState = emptyState()
let sync: SyncStatus = { loaded: false, live: false, error: null }
let started = false
const listeners = new Set<() => void>()

function emit() {
  for (const l of listeners) l()
}

function setState(updater: (prev: WallState) => WallState) {
  state = { ...updater(state), savedAt: Date.now() }
  emit()
}

function setSync(patch: Partial<SyncStatus>) {
  sync = { ...sync, ...patch }
  emit()
}

const byCreatedAt = (a: { createdAt: number }, b: { createdAt: number }) => a.createdAt - b.createdAt

function upsertById<T extends { id: string; createdAt: number }>(list: T[], item: T): T[] {
  const i = list.findIndex((x) => x.id === item.id)
  if (i === -1) return [...list, item].sort(byCreatedAt)
  const next = list.slice()
  next[i] = item
  return next
}

// ---- 읽기와 실시간 구독 ----

let fetchSeq = 0

async function fetchAll() {
  const seq = ++fetchSeq
  const [cards, links, settings] = await Promise.all([
    supabase.from('cards').select('*').order('created_at'),
    supabase.from('links').select('*').order('created_at'),
    supabase.from('settings').select('data').eq('id', 1).maybeSingle(),
  ])
  if (seq !== fetchSeq) return // 더 나중에 시작한 읽기가 있으면 그 결과를 쓴다

  const error = cards.error ?? links.error ?? settings.error
  if (error) {
    console.error('[wall] 불러오기 실패', error)
    setSync({ error: `불러오기 실패: ${error.message}` })
    return
  }

  state = {
    ...state,
    cards: (cards.data as CardRow[]).map(toCard),
    links: (links.data as LinkRow[]).map(toLink),
    // 입력 중인 설정이 있으면 그 값을 지킨다.
    settings: settingsDirty() ? state.settings : normalizeSettings(settings.data?.data),
    savedAt: Date.now(),
  }
  sync = { ...sync, loaded: true, error: null }
  emit()
}

function start() {
  if (started) return
  started = true
  void fetchAll()

  supabase
    .channel('wall')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'cards' }, (p) => {
      if (p.eventType === 'DELETE') {
        const id = (p.old as Partial<CardRow>).id
        if (!id) return
        setState((prev) => ({
          ...prev,
          cards: prev.cards.filter((c) => c.id !== id),
          links: prev.links.filter((l) => l.from !== id && l.to !== id),
        }))
      } else {
        const card = toCard(p.new as CardRow)
        setState((prev) => ({ ...prev, cards: upsertById(prev.cards, card) }))
      }
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'links' }, (p) => {
      if (p.eventType === 'DELETE') {
        const id = (p.old as Partial<LinkRow>).id
        if (!id) return
        setState((prev) => ({ ...prev, links: prev.links.filter((l) => l.id !== id) }))
      } else {
        const link = toLink(p.new as LinkRow)
        setState((prev) => ({ ...prev, links: upsertById(prev.links, link) }))
      }
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'settings' }, (p) => {
      if (p.eventType === 'DELETE' || settingsDirty()) return
      const data = (p.new as { data?: unknown }).data
      setState((prev) => ({ ...prev, settings: normalizeSettings(data) }))
    })
    .subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        setSync({ live: true })
        // 끊겨 있던 동안 놓친 변경을 메우려고 다시 읽는다(처음 연결 때도 한 번 더 읽어 빈틈을 없앤다).
        void fetchAll()
      } else {
        setSync({ live: false })
      }
    })
}

function subscribe(listener: () => void) {
  start()
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useWall(): WallState {
  return useSyncExternalStore(subscribe, () => state, () => state)
}

export function useSyncStatus(): SyncStatus {
  return useSyncExternalStore(subscribe, () => sync, () => sync)
}

// ---- 쓰기 ----

/** 쓰기 실패 시: 오류를 남기고 DB 기준으로 다시 읽어 낙관적 반영을 되돌린다. */
async function write(label: string, op: PromiseLike<{ error: { message: string } | null }>) {
  const { error } = await op
  if (!error) return
  console.error(`[wall] ${label} 실패`, error)
  setSync({ error: `${label} 실패: ${error.message}` })
  await fetchAll()
  throw new Error(error.message)
}

/** 관리자 화면의 버튼처럼 결과를 기다리지 않는 쓰기. 오류는 sync.error로 보여 준다. */
const fire = (p: Promise<unknown>) => void p.catch(() => {})

// 설정은 글자를 칠 때마다 바뀌므로 잠깐 모았다가 한 번에 쓴다.
const SETTINGS_DEBOUNCE_MS = 500
let settingsTimer: number | undefined
let settingsInFlight = 0
const settingsDirty = () => settingsTimer !== undefined || settingsInFlight > 0

function flushSettings() {
  settingsTimer = undefined
  settingsInFlight++
  const data = state.settings
  fire(
    write('설정 저장', supabase.from('settings').update({ data }).eq('id', 1)).finally(() => {
      settingsInFlight--
    }),
  )
}

/** 모아 둔 설정 쓰기를 버린다(가져오기·초기화가 설정을 통째로 덮어쓸 때). */
function cancelPendingSettings() {
  window.clearTimeout(settingsTimer)
  settingsTimer = undefined
}

async function deleteAllCards() {
  // links는 on delete cascade로 함께 지워진다. delete에는 조건이 꼭 필요해서 '모든 id'를 조건으로 준다.
  await write('전체 삭제', supabase.from('cards').delete().neq('id', ''))
}

export const wallActions = {
  /**
   * 관람객이 카드를 한 장 붙인다. 실로 잇는 일은 관리자만 한다(addLink).
   * 실패하면 화면에서 다시 떼고 오류를 던진다(작성 화면에서 안내한다).
   */
  async addCard(input: { text: string; author?: string }): Promise<{ cardId: string }> {
    const now = Date.now()
    const card: WallCard = {
      id: crypto.randomUUID(),
      text: input.text.trim(),
      author: (input.author ?? '').trim(),
      ...pickSpot(state.cards),
      createdAt: now,
      updatedAt: now,
      hidden: false,
    }
    setState((prev) => ({ ...prev, cards: upsertById(prev.cards, card) }))
    await write('카드 붙이기', supabase.from('cards').insert(cardRow(card)))
    return { cardId: card.id }
  },

  updateCard(id: string, patch: Partial<Pick<WallCard, 'text' | 'author' | 'hidden' | 'x' | 'y' | 'rotation'>>) {
    setState((prev) => ({
      ...prev,
      cards: prev.cards.map((c) => (c.id === id ? { ...c, ...patch, updatedAt: Date.now() } : c)),
    }))
    fire(write('카드 수정', supabase.from('cards').update(patch).eq('id', id)))
  },

  removeCard(id: string) {
    setState((prev) => ({
      ...prev,
      cards: prev.cards.filter((c) => c.id !== id),
      links: prev.links.filter((l) => l.from !== id && l.to !== id),
    }))
    fire(write('카드 삭제', supabase.from('cards').delete().eq('id', id)))
  },

  addLink(from: string, to: string, source: WallLink['source'] = 'admin') {
    if (from === to) return
    if (hasLink(state.links, from, to)) return
    if (!state.cards.some((c) => c.id === from) || !state.cards.some((c) => c.id === to)) return
    const link: WallLink = { id: crypto.randomUUID(), from, to, createdAt: Date.now(), source }
    setState((prev) => ({ ...prev, links: upsertById(prev.links, link) }))
    fire(write('실 잇기', supabase.from('links').insert(linkRow(link))))
  },

  removeLink(id: string) {
    setState((prev) => ({ ...prev, links: prev.links.filter((l) => l.id !== id) }))
    fire(write('실 끊기', supabase.from('links').delete().eq('id', id)))
  },

  updateSettings(patch: Partial<WallSettings>) {
    setState((prev) => ({ ...prev, settings: { ...prev.settings, ...patch } }))
    window.clearTimeout(settingsTimer)
    settingsTimer = window.setTimeout(flushSettings, SETTINGS_DEBOUNCE_MS)
  },

  relayoutCards() {
    const cards = relayout(state.cards)
    setState((prev) => ({ ...prev, cards }))
    if (cards.length) fire(write('다시 배치', supabase.from('cards').upsert(cards.map((c) => cardRow(c)))))
  },

  /** JSON 가져오기: 지금 기록을 지우고 파일 내용으로 바꾼다. */
  async replaceAll(next: WallState) {
    cancelPendingSettings()
    setState(() => next)
    await deleteAllCards()
    if (next.cards.length)
      await write('카드 가져오기', supabase.from('cards').insert(next.cards.map((c) => cardRow(c, true))))
    if (next.links.length)
      await write('실 가져오기', supabase.from('links').insert(next.links.map((l) => linkRow(l, true))))
    await write('설정 가져오기', supabase.from('settings').update({ data: next.settings }).eq('id', 1))
  },

  async resetAll() {
    cancelPendingSettings()
    setState(() => emptyState())
    await deleteAllCards()
    await write('설정 초기화', supabase.from('settings').update({ data: { ...DEFAULT_SETTINGS } }).eq('id', 1))
  },
}
