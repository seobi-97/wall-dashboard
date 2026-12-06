# 표현의 벽 (expression-wall)

관람객이 카드 한 장에 단어·문구를 적어 벽에 붙이고, 운영자가 단어들을 **검은 실**로 이어 가는 전시용 웹페이지(품앗이 보드).
기록은 Supabase에 저장되어 어느 기기·브라우저에서 열어도 같은 벽이 실시간으로 보인다.

- 벽 화면 `/` — 관람객이 보는 화면
- 관리자 화면 `/#/admin` — 운영자가 잘못된 문구를 고치고, 선을 잇고, 기록을 내보내는 화면

## 실행

```bash
pnpm install
cp .env.example .env.local   # Supabase 주소와 anon 키를 채운다
pnpm dev     # http://localhost:5180
pnpm build   # dist/ 로 정적 빌드
pnpm preview # 빌드 결과 확인
```

전시장에서는 `pnpm build` 후 `dist/`를 그대로 띄우고, 브라우저를 전체화면(F11)으로 둔다.

## 배포 (Vercel)

```
feature 작업 ──▶ develop ──(PR · CI 통과)──▶ main
                   │                         │
            Vercel 미리보기 URL          Vercel 운영 배포
```

- `develop`에 푸시하면 Vercel이 **미리보기 URL**을 만든다. 여기서 먼저 확인한다.
- `develop → main` PR을 열면 GitHub Actions(`.github/workflows/ci.yml`)가 린트·빌드를 돌린다.
- PR을 `main`에 머지하면 Vercel이 **운영 사이트를 자동으로 다시 배포**한다.
- 그 밖의 브랜치는 배포하지 않는다(`vercel.json`의 `git.deploymentEnabled`).

### 처음 한 번만 하는 설정

1. [vercel.com/new](https://vercel.com/new)에서 GitHub 저장소 `wall-dashboard`를 Import 한다.
   빌드 설정은 `vercel.json`에 있으니 기본값 그대로 Deploy.
2. Project → Settings → Environments → **Production** 의 Branch Tracking이 `main`인지 확인한다.
3. Project → Settings → Environment Variables 에 `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`를
   넣는다(Production · Preview 둘 다, 유형은 Config). 값을 바꾼 뒤에는 다시 배포해야 반영된다.
4. (권장) GitHub → Settings → Branches 에서 `main`에 규칙을 걸어 PR과 `CI / check` 통과를 필수로 한다.

## 저장 방식 (Supabase)

모든 기록은 Supabase Postgres에 들어간다. 스키마·권한·실시간 설정은 [`supabase/schema.sql`](supabase/schema.sql)
한 파일에 있다. 새 프로젝트라면 SQL Editor에서 이 파일을 한 번 실행하면 된다.

| 테이블 | 내용 |
| --- | --- |
| `cards` | 카드 한 장 = 한 줄 (글자 40자 제한은 DB에서도 검사) |
| `links` | 실. 카드를 지우면 이어진 실도 함께 지워진다 (`on delete cascade`) |
| `settings` | 전시 설정 한 줄 (`data` jsonb) |
| `admins` | 관리자 계정 명단 (Supabase Auth 사용자 id) |

동작 방식:

- 화면을 열면 세 테이블을 한 번 읽고, 이후 변경은 **Realtime**으로 받아 바로 반영한다.
  연결이 끊겼다 다시 붙으면 전체를 다시 읽어 빠진 변경을 메운다.
- 이 화면에서 한 변경은 먼저 보여 주고, DB 쓰기가 실패하면 DB 기준으로 되돌린다.
  관람객이 카드를 붙이다 실패하면 작성 화면에 다시 시도하라는 안내가 뜬다.
- 권한은 RLS로 막는다. **누구나** 읽기와 카드 붙이기만 할 수 있고,
  수정·숨기기·삭제·실 잇기·설정 변경은 `admins` 명단에 있는 로그인 사용자만 할 수 있다.
  anon 키는 공개 값이라 브라우저에 그대로 들어가도 괜찮다.

> 만일을 위해 전시 기간에는 하루 한 번 관리자 → 데이터 → `JSON 내보내기`로 백업 파일을 받아 두기를 권한다.

## 관람객 흐름

1. 아래 **내 단어 붙이기** 버튼
2. 벽에 붙는 것과 같은 모양의 카드가 크게 뜨고, 그 카드에 바로 단어나 문장을 적는다
   (기본 40자 제한, 이름은 선택). Enter 또는 **벽에 붙이기**로 끝낸다
3. 카드가 빈자리를 찾아 붙고 잠시 강조된다. 열려 있는 다른 벽 화면에도 바로 나타난다
4. 실로 잇는 일은 관람객이 하지 않는다 — 운영자가 관리자 화면에서 잇는다

키오스크를 염두에 둔 동작:

- 작성 창을 열어 둔 채 90초간 아무 조작이 없으면 스스로 닫힌다 (`IDLE_RESET_MS`)
- 길게 눌러 생기는 텍스트 선택·확대를 막아 두었다

## 관리자 화면

주소창에 `#/admin`을 붙이거나, 벽 화면 **오른쪽 아래 구석을 1.5초 안에 3번** 누르면 열린다.

**Supabase Auth 이메일 로그인**으로 들어간다. 계정 만들기:

1. Supabase → Authentication → Users → **Add user**로 이메일·비밀번호 계정을 만든다.
2. SQL Editor에서 그 계정을 관리자 명단에 넣는다.
   ```sql
   insert into public.admins (user_id)
   select id from auth.users where email = '관리자이메일';
   ```
3. Authentication → Sign In / Providers에서 **Allow new users to sign up**은 꺼 둔다.

로그인은 이 브라우저에 유지되며, 관리자 화면의 **로그아웃**으로 끝낸다.
명단에 없는 계정으로 로그인하면 "관리자 권한이 없는 계정" 안내가 뜬다.

| 탭 | 할 수 있는 일 |
| --- | --- |
| 카드 목록 | 문구·작성자 수정, 숨기기(벽에서만 감춤), 삭제, 검색 |
| 벽 배치 · 연결 | 카드를 끌어 옮기기, 기준 카드를 고른 뒤 다른 카드를 눌러 실 잇기/끊기, 아직 안 이어진 카드 목록, 자동 재배치, 연결 목록 관리 |
| 데이터 | JSON 내보내기·가져오기(지금 기록을 덮어씀), 전체 초기화 |
| 전시 설정 | 부제·질문·카드 머리말, 글자 수 제한, 금칙어 (큰 제목은 포스터 타이틀로 고정) |

관리자 화면에서 고친 내용은 열려 있는 모든 벽 화면에 실시간으로 반영된다. 헤더의 점이 초록색이면 실시간 연결 중이다.

## 구조

```
supabase/schema.sql      테이블 · RLS · Realtime 설정
src/
  config.ts              전시 상수(기본 설정, 글자 수 한도)
  types.ts               카드 · 연결 · 설정 타입
  lib/
    supabase.ts          Supabase 클라이언트
    store.ts             전역 상태 + 모든 변경 동작 (Supabase 읽기/쓰기, Realtime 구독)
    auth.ts              관리자 로그인 상태 (Supabase Auth + is_admin)
    storage.ts           가져온 JSON 정리, 내보내기
    wall.ts              빈자리 찾기, 재배치, 금칙어 검사
  components/
    WallCanvas.tsx       카드 위치 측정 · 드래그 · 실 레이어 조립
    CardNote.tsx         포스트잇 한 장
    LinkLayer.tsx        카드 중심을 잇는 검은 곡선 SVG
    ComposeModal.tsx     관람객이 카드 한 장에 직접 적는 화면
  pages/
    WallPage.tsx         벽 화면
    AdminPage.tsx        관리자 화면
```

실의 양 끝은 실제로 렌더된 카드의 중심을 직접 재서 잡는다. 글자 수에 따라 카드 높이가
달라지거나 화면 크기가 바뀌어도 선이 어긋나지 않는다.
