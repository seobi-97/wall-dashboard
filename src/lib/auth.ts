import { useSyncExternalStore } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './supabase'

/*
 * 관리자 로그인은 Supabase Auth(이메일 + 비밀번호)로 한다.
 * 로그인만으로는 부족하고, public.admins 명단에 있어야(is_admin()) 쓰기 정책을 통과한다.
 * 세션은 Supabase가 이 브라우저의 localStorage에 보관하므로 새로고침해도 유지된다.
 */

export type AdminAuth =
  | { status: 'checking' }
  | { status: 'signedOut' }
  | { status: 'notAdmin'; email: string }
  | { status: 'admin'; email: string }

let auth: AdminAuth = { status: 'checking' }
let started = false
let checkSeq = 0
const listeners = new Set<() => void>()

function set(next: AdminAuth) {
  auth = next
  for (const l of listeners) l()
}

async function check(session: Session | null) {
  const seq = ++checkSeq
  if (!session) return set({ status: 'signedOut' })
  const email = session.user.email ?? ''
  const { data, error } = await supabase.rpc('is_admin')
  if (seq !== checkSeq) return
  if (error) console.error('[auth] is_admin 확인 실패', error)
  set(data === true ? { status: 'admin', email } : { status: 'notAdmin', email })
}

function start() {
  if (started) return
  started = true
  // 콜백 안에서 바로 Supabase를 다시 부르면 내부 잠금에 걸릴 수 있어 한 박자 미룬다.
  supabase.auth.onAuthStateChange((_event, session) => {
    window.setTimeout(() => void check(session), 0)
  })
}

function subscribe(listener: () => void) {
  start()
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useAdminAuth(): AdminAuth {
  return useSyncExternalStore(subscribe, () => auth, () => auth)
}

/** 성공하면 null, 실패하면 화면에 보여 줄 메시지를 돌려준다. */
export async function signIn(email: string, password: string): Promise<string | null> {
  const { error } = await supabase.auth.signInWithPassword({ email, password })
  if (!error) return null
  if (error.message.includes('Invalid login credentials')) return '이메일 또는 비밀번호가 맞지 않습니다.'
  return error.message
}

export async function signOut() {
  await supabase.auth.signOut()
}
