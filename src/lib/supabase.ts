import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

if (!url || !anonKey) {
  throw new Error(
    'VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY 가 없습니다. 로컬은 .env.local, 배포는 Vercel 환경변수에 넣어 주세요.',
  )
}

/**
 * 브라우저에서 쓰는 Supabase 클라이언트.
 * anon 키는 공개 값이다. 실제로 누가 무엇을 할 수 있는지는 DB의 RLS 정책이 정한다.
 */
export const supabase = createClient(url, anonKey)
