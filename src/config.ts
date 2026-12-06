import type { WallSettings } from './types'

export const SCHEMA_VERSION = 1

/** DB cards.text 제약(check)과 같은 값. 설정의 글자 수 제한은 이보다 클 수 없다. */
export const MAX_TEXT_LENGTH_LIMIT = 40

/** 작성 모달을 열어 둔 채 이만큼 가만히 있으면 자동으로 닫는다(키오스크용, ms). */
export const IDLE_RESET_MS = 90_000

/** 예전 기본 머리말. 저장된 값이 이것이면 새 기본값으로 바꿔 준다. */
export const LEGACY_CARD_HEADERS = ['FAVORITE FORM OF SELF-EXPRESSION?']
/** 관람객이 직접 실을 잇던 시절의 기본 부제. 저장된 값이 이것이면 새 기본값으로 바꿔 준다. */
export const LEGACY_SUBTITLES = ['당신의 단어를 한 장 남기고, 이미 걸린 단어와 실로 이어 보세요.']

export const DEFAULT_SETTINGS: WallSettings = {
  title: '품앗이 대시보드',
  subtitle: '당신의 단어를 카드 한 장에 적어 벽에 남겨 주세요. 단어들은 실로 이어집니다.',
  promptLabel: '당신을 표현하는 단어나 문장은 무엇인가요?',
  cardHeader: 'EXPRESSION',
  maxLinksPerCard: 3,
  maxTextLength: 40,
  bannedWords: [],
}
