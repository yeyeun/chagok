# 차곡 — 계획·습관 체크 PWA

카테고리(깊이 제한 없음)별로 단기 계획과 장기 계획(습관)을 정리하고, 매일 실천을 체크하는 앱입니다.
휴대폰 홈 화면에 설치해 앱처럼 쓰고, 구글 로그인으로 폰·PC 데이터를 동기화합니다.

## 화면
- **오늘**: 오늘 달성률, 가장 긴 연속 실천, 7일 안의 단기 계획, 오늘의 습관 체크리스트
- **전체 계획**: 카테고리 트리(⋯ 메뉴로 하위 추가·이름/색상 수정·삭제), 카테고리별 계획 목록과 전체/단기/장기/완료 필터
- **캘린더**: 날짜별 습관 달성률(색 농도), 단기 계획 기한(점), 습관 하나만 골라 보기, 지난 날짜 체크 수정
- **통계**: 이번 주/이번 달/최근 3개월, 대분류별 달성률, 습관별 연속 실천일(현재·최고)과 달성률
- **설정**(오늘 탭 ⚙️): 계정, 동기화, 한 주의 시작 요일, 설치, JSON 내보내기

반복 주기: 매일 / 특정 요일 / 주 N회 / 매월 N일 / N일마다

## 파일 구성
```
index.html            앱 화면 틀
styles.css            디자인
config.js             ← Supabase 주소와 키를 넣는 곳
manifest.webmanifest  PWA 설치 정보
sw.js                 오프라인용 서비스 워커
js/app.js             화면과 동작
js/store.js           저장·동기화(오프라인 대기열 포함)
js/logic.js           반복 주기·연속일·달성률 계산
icons/                앱 아이콘
supabase/schema.sql   DB 테이블과 보안 정책
```

## 0. 먼저 데모 모드로 보기 (선택)
`config.js`가 비어 있으면 로그인 없이 이 기기 브라우저에만 저장되는 데모 모드로 돌아갑니다.

```bash
cd chagok
python -m http.server 8000
```
브라우저에서 http://localhost:8000 을 여세요. (파일을 더블클릭해서 열면 모듈 로딩이 막혀 동작하지 않아요.)

## 1. Supabase 프로젝트 만들기
1. https://supabase.com 에서 새 프로젝트를 만듭니다. (무료 플랜으로 충분)
2. 왼쪽 메뉴 **SQL Editor** → `supabase/schema.sql` 내용을 통째로 붙여넣고 **Run**.
3. **Project Settings → API**(또는 API Keys)에서 **Project URL**과 **anon / publishable 키**를 복사해 `config.js`에 넣습니다.

```js
window.CHAGOK_CONFIG = {
  supabaseUrl: 'https://xxxxxxxx.supabase.co',
  supabaseAnonKey: '복사한 anon(publishable) 키',
};
```
> anon 키는 브라우저에 공개되는 용도의 키라 깃허브에 올려도 됩니다. `service_role`(secret) 키는 절대 넣지 마세요.
> 데이터는 RLS 정책으로 로그인한 본인만 읽고 쓸 수 있습니다.

## 2. 구글 로그인 설정
1. https://console.cloud.google.com → 새 프로젝트 → **OAuth 동의 화면** 설정(외부, 앱 이름·이메일 입력, 테스트 사용자에 본인 구글 계정 추가).
2. **사용자 인증 정보 → 사용자 인증 정보 만들기 → OAuth 클라이언트 ID** → 유형 **웹 애플리케이션**.
   - **승인된 리디렉션 URI**: `https://<프로젝트ID>.supabase.co/auth/v1/callback`
     (Supabase의 Google 제공자 설정 화면에 정확한 주소가 표시됩니다.)
3. 발급된 **클라이언트 ID / 클라이언트 보안 비밀번호**를 Supabase **Authentication → Sign In / Providers → Google**에 붙여넣고 켭니다.

## 3. 배포 (HTTPS 필요)
PWA 설치는 HTTPS 주소에서만 됩니다. 둘 중 편한 쪽으로:

- **GitHub Pages**: 새 저장소에 이 폴더 내용을 올림 → Settings → Pages → Branch `main` / `/ (root)` → 저장. 주소 예: `https://아이디.github.io/chagok/`
- **Netlify / Vercel**: 폴더를 드래그 앤 드롭하거나 저장소 연결. 빌드 설정 없음(정적 파일).

배포 후 Supabase **Authentication → URL Configuration**에서
- **Site URL**: 배포 주소 (예: `https://아이디.github.io/chagok/`)
- **Redirect URLs**: 배포 주소 추가 (로컬 테스트도 할 거면 `http://localhost:8000/`도 추가)

## 4. 휴대폰에 설치
- **안드로이드(Chrome)**: 배포 주소 접속 → 메뉴 ⋮ → **앱 설치**(또는 홈 화면에 추가)
- **아이폰(Safari)**: 공유 버튼 → **홈 화면에 추가**
- **PC(Chrome/Edge)**: 주소창 오른쪽 설치 아이콘

## 문제 해결
- **헤더에 '동기화 오류'**: ⚙️ 설정을 열면 원인이 적혀 있어요.
  - "테이블 접근 권한이 없어요" → SQL Editor에서 아래 GRANT 실행 (2026년 5월 이후 만든 Supabase 프로젝트는 필수)
    ```sql
    grant usage on schema public to authenticated;
    grant select, insert, update, delete on public.categories, public.plans, public.checks, public.settings to authenticated;
    ```
  - "테이블이 없어요" → `schema.sql` 실행
  - "키가 올바르지 않아요" → `config.js`의 anon 키 확인
- 오류가 나는 동안 바꾼 내용은 이 기기에 보관됐다가, 문제가 풀리면 자동으로 서버에 올라가요.

## 동기화와 오프라인
- 변경 사항은 바로 화면에 반영되고, 서버로는 순서대로 보냅니다.
- 인터넷이 끊기면 헤더에 `오프라인 · N건 대기`가 뜨고, 다시 연결되면 자동으로 보냅니다.
- 앱을 다시 열거나 다른 앱에서 돌아오면 서버의 최신 데이터를 받아옵니다.
- 두 기기에서 같은 항목을 동시에 고치면 나중에 저장된 쪽이 남습니다.

## 계산 규칙
- **연속 실천일**: 해야 하는 날을 빠짐없이 체크한 연속 횟수. 오늘 아직 체크하지 않은 것은 끊긴 걸로 보지 않습니다. 주 N회 습관은 목표를 채운 주를 **주 단위**로 셉니다.
- **달성률**: 체크 수 ÷ 해야 했던 날 수. 오늘 아직 안 한 습관은 계산에서 빠집니다. 주 N회는 (목표를 채운 주 ÷ 지난 주 수)로 계산합니다.
- **매월 N일**에서 그 달에 없는 날짜(예: 31일)는 말일로 맞춥니다.
- 습관을 **보관**하면 오늘 목록과 통계에서 빠지고 기록은 남습니다. **삭제**하면 체크 기록도 함께 지워집니다.

## 앱을 고쳐서 다시 배포할 때
`sw.js` 맨 위의 `VERSION`(예: `chagok-v1` → `chagok-v2`)을 올려주세요. 설치된 앱이 새 파일을 받아갑니다.

## 나중에 추가할 수 있는 것
- 매일 알림: Supabase Edge Function + Web Push(VAPID) 필요. 아이폰은 홈 화면에 설치한 경우에만 알림을 받을 수 있습니다.
