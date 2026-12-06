import {
  DEFAULT_SETTINGS,
  LEGACY_CARD_HEADERS,
  LEGACY_SUBTITLES,
  MAX_TEXT_LENGTH_LIMIT,
  SCHEMA_VERSION,
} from '../config'
import type { WallCard, WallLink, WallSettings, WallState } from '../types'

export function emptyState(): WallState {
  return {
    version: SCHEMA_VERSION,
    cards: [],
    links: [],
    settings: { ...DEFAULT_SETTINGS },
    savedAt: 0,
  }
}

const num = (v: unknown, fallback: number) =>
  typeof v === 'number' && Number.isFinite(v) ? v : fallback
const str = (v: unknown, fallback = '') => (typeof v === 'string' ? v : fallback)
const clamp01 = (v: number) => Math.min(0.97, Math.max(0.03, v))

/**
 * 가져온 JSON은 손상되거나 옛 버전일 수 있다. 통째로 버리는 대신
 * 살릴 수 있는 항목만 추려 낸다. DB 제약(글자 수 등)에도 맞춘다.
 */
export function normalize(raw: unknown): WallState {
  const base = emptyState()
  if (!raw || typeof raw !== 'object') return base

  const data = raw as Record<string, unknown>
  const cards: WallCard[] = Array.isArray(data.cards)
    ? data.cards
        .filter((c): c is Record<string, unknown> => !!c && typeof c === 'object')
        .map((c) => ({
          id: str(c.id) || crypto.randomUUID(),
          text: str(c.text).slice(0, MAX_TEXT_LENGTH_LIMIT),
          author: str(c.author).slice(0, 20),
          x: clamp01(num(c.x, Math.random())),
          y: clamp01(num(c.y, Math.random())),
          rotation: num(c.rotation, 0),
          createdAt: num(c.createdAt, Date.now()),
          updatedAt: num(c.updatedAt, num(c.createdAt, Date.now())),
          hidden: c.hidden === true,
        }))
        .filter((c) => c.text.trim().length > 0)
    : []

  const ids = new Set(cards.map((c) => c.id))
  const seen = new Set<string>()
  const links: WallLink[] = Array.isArray(data.links)
    ? data.links
        .filter((l): l is Record<string, unknown> => !!l && typeof l === 'object')
        .map((l) => ({
          id: str(l.id) || crypto.randomUUID(),
          from: str(l.from),
          to: str(l.to),
          createdAt: num(l.createdAt, Date.now()),
          source: l.source === 'admin' ? ('admin' as const) : ('visitor' as const),
        }))
        // 사라진 카드로 이어진 선, 자기 자신으로의 선, 중복 선은 버린다.
        .filter((l) => {
          if (!ids.has(l.from) || !ids.has(l.to) || l.from === l.to) return false
          const key = [l.from, l.to].sort().join('|')
          if (seen.has(key)) return false
          seen.add(key)
          return true
        })
    : []

  return {
    version: SCHEMA_VERSION,
    cards,
    links,
    settings: normalizeSettings(data.settings),
    savedAt: num(data.savedAt, 0),
  }
}

/** DB의 settings.data(jsonb)나 가져온 JSON의 settings를 빈 칸 없이 채운다. */
export function normalizeSettings(raw: unknown): WallSettings {
  const s = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  return {
    title: str(s.title, DEFAULT_SETTINGS.title),
    subtitle: LEGACY_SUBTITLES.includes(str(s.subtitle))
      ? DEFAULT_SETTINGS.subtitle
      : str(s.subtitle, DEFAULT_SETTINGS.subtitle),
    promptLabel: str(s.promptLabel, DEFAULT_SETTINGS.promptLabel),
    cardHeader: LEGACY_CARD_HEADERS.includes(str(s.cardHeader))
      ? DEFAULT_SETTINGS.cardHeader
      : str(s.cardHeader, DEFAULT_SETTINGS.cardHeader),
    maxLinksPerCard: Math.max(0, num(s.maxLinksPerCard, DEFAULT_SETTINGS.maxLinksPerCard)),
    maxTextLength: Math.min(
      MAX_TEXT_LENGTH_LIMIT,
      Math.max(4, num(s.maxTextLength, DEFAULT_SETTINGS.maxTextLength)),
    ),
    bannedWords: Array.isArray(s.bannedWords)
      ? s.bannedWords.filter((w): w is string => typeof w === 'string')
      : [],
  }
}

export function toExportJson(state: WallState): string {
  return JSON.stringify({ ...state, exportedAt: Date.now() }, null, 2)
}
