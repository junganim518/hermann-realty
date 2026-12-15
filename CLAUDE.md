# 헤르만부동산 프로젝트

부천 원미구 헤르만공인중개사사무소의 상가/사무실 매물 관리 웹 서비스.

## 기본 정보

- **도메인**: hermann-realty.com / hermann-realty.vercel.app
- **GitHub**: junganim518/hermann-realty
- **배포**: Vercel
- **사장님 연락처**: 010-8680-8151

## 기술 스택

- Next.js 14.2.29 (App Router)
- Supabase (PostgreSQL, ID: foekadrgwbbautitcbsq)
- Cloudflare R2 (이미지 저장)
- 카카오맵 API (지도)
- Daum Postcode (주소검색)
- 건축물대장 API

## 디렉토리 구조

```
app/
├── page.tsx                          # 메인
├── properties/page.tsx               # 전체매물
├── map/page.tsx                      # 지도검색
├── item/view/[id]/page.tsx           # 매물 상세 (클라이언트 컴포넌트)
├── item/view/[id]/layout.tsx         # 매물 상세 레이아웃 — generateMetadata + schema.org JSON-LD (RealEstateListing)
├── recent/page.tsx                   # 최근 본 매물
├── favorites/page.tsx                # 즐겨찾기
└── admin/
    ├── page.tsx                      # 관리자 대시보드
    ├── analytics/page.tsx            # 방문자 통계
    ├── properties/[new|edit]/        # 매물 등록/수정
    ├── customers/                    # 손님 관리
    ├── contracts/                    # 계약 관리
    ├── landlords/[new|edit|page]     # 임대인 관리
    ├── trash/page.tsx                # 휴지통 (소프트 삭제된 매물 복구/영구삭제)
    ├── agents/page.tsx               # 담당자 관리 (추가/수정/비활성화)
    ├── prospects/page.tsx            # 임장 후보 매물 리스트 (구글시트형 테이블, 인라인 편집)
    └── account/page.tsx              # 내 계정 — 비밀번호 변경 (로그인 필요, 현재 비밀번호 재인증 후 변경)
├── login/page.tsx                    # 로그인 (하단에 "비밀번호를 잊으셨나요?" 링크)
├── login/reset/page.tsx              # 비밀번호 재설정 — 이메일 입력 → supabase.auth.resetPasswordForEmail()
└── login/reset/confirm/page.tsx      # 재설정 확인 — 메일 링크 클릭 후 새 비밀번호 설정 (PASSWORD_RECOVERY 이벤트 감지)

components/
├── PropertyCard.tsx                  # 매물 카드 (즐겨찾기 하트) — showPrivateBusinessName prop: 관리자 화면에서 비공개 상호명도 🔒 회색으로 표시
├── FavoriteButton.tsx
├── PageViewTracker.tsx               # 방문자 추적 (봇 필터)
└── MobileTabBar.tsx                  # 모바일 하단 탭

lib/
├── supabase.ts
├── favorites.ts                      # 즐겨찾기 (localStorage)
├── recentlyViewed.ts                 # 최근 본 매물
├── phoneFormat.ts                    # 전화번호 자동 하이픈
├── isBot.ts                          # 봇 감지 (35개 패턴)
└── propertyFilter.ts                 # 매물 필터 함수 (matchRange, matchAreaRange, matchFloor)
```

## DB 스키마 (Supabase)

### properties (매물)

- id (UUID, PK)
- property_number (TEXT) — 매물번호
- address, building_name, dong_ho (TEXT)
- business_name (TEXT), business_name_public (BOOLEAN)
- transaction_type (TEXT) — 월세/전세/매매
- deposit, monthly_rent, sale_price, maintenance_fee, premium (BIGINT)
- current_deposit, current_rent (BIGINT) — 매매 매물의 현재 임차 보증금/월세 (기보증금/월세)
- land_area, total_floor_area, building_area (FLOAT) — 대지/연면적/건축면적 (㎡)
- floor_area_ratio, building_coverage_ratio (FLOAT) — 용적률/건폐율 (%)
- agent_id (UUID, FK → agents) — 담당 직원
- theme_type (TEXT) — 콤마 구분 (26개: 추천매물·사옥형및통임대·대형상가·대형사무실·무권리상가·프랜차이즈양도양수·1층상가·2층이상상가·역세권매물·신축매물·저렴한매물·코너매물·메인상권·즉시입주·대로변매물·노출좋음·인기매물·카페·사무실·음식점·병원·학원·뷰티·편의점·헬스장·유흥/주류)
  - 검색 필터 목록(17개): `FILTER_THEMES` 상수 (lib/themeUtils.ts) — properties/map 페이지 공용
  - 새 테마 추가 시 `ALL_THEMES` + `FILTER_THEMES` 둘 다 확인 필요
- status (TEXT) — 거래중/보류/거래완료
- is_sold (BOOLEAN) — 하위호환용
- deleted_at (TIMESTAMPTZ, NULL 허용) — 소프트 삭제 (NULL=정상, 값 있음=휴지통)
- view_count (INTEGER)
- last_contacted_at (TIMESTAMPTZ) — 마지막 통화 체크일
- landlord_id (UUID, FK)
- landlord_name, landlord_phone (TEXT) — 하위호환
- tenant_name, tenant_phone (TEXT)
- extra_contacts (JSONB)
- created_at, updated_at (TIMESTAMPTZ)

**매물 상태별 검색엔진 노출 정책**
- **거래중**: 검색엔진 색인 허용 (sitemap 포함, JSON-LD 생성, robots 기본값)
- **보류/공동중개매물**: 제목·가격·주소 등을 일반 문구로 대체 + `robots: { index: false, follow: false }`(JSON-LD 미생성)
- **거래완료(is_sold 포함)**: 페이지는 정상 표시(매물 정보 그대로) + `robots: { index: false, follow: true }` — 링크는 따라가되 색인만 제외. JSON-LD 미생성(OG 태그는 유지)
- 적용 위치: `app/item/view/[id]/layout.tsx` — `isIndexable()` 함수로 판별

**사이트맵 / IndexNow 자동 알림**
- `app/sitemap.ts`: 메인·프리센트 등 고정 항목 + `public_properties` 뷰에서 `status = '거래중'`인 매물만 `range()`로 전량 페이지네이션 조회(1000행 제한 대응) + `site_pages_public` 뷰에서 게시된 현장(`/projects/<slug>`)도 함께 포함. 각각 조회 실패해도 try/catch로 나머지 항목은 정상 응답. `revalidate = 3600`.
- `lib/indexnow.ts`(서버 전용): 네이버(`searchadvisor.naver.com/indexnow`, 자체 공식 문서 미확인·형식은 표준과 동일하게 미검증 상태로 사용) + 공용(`api.indexnow.org/indexnow`, 공식 문서로 검증됨) 두 엔드포인트에 `{host, key, keyLocation, urlList}` POST. 키 파일은 `public/8yp0adFTophcGAde21Q61cYp689didhL.txt`(키 문자열 그대로). `VERCEL_ENV === 'production'`에서만 실제 전송, 그 외엔 로그만.
- `app/api/indexnow/route.ts`: 매물 id 배열(property_number 숫자 또는 properties.id UUID, 최대 50개) 받아 DB 조회 없이 URL만 만들어 알림. 인증 없으면 401(`lib/apiAuth.ts` 재사용).
- `lib/triggerIndexNow.ts`(클라이언트): 매물 등록/수정/상태변경(공개·거래완료 전환 포함)/삭제 후 호출 — `app/admin/properties/new`, `[id]/edit`, `app/admin/page.tsx`(`changeStatus`/`deleteProperty`), `PropertyDetailClient.tsx`(상세 화면 관리자 삭제), `app/admin/properties/bulk-upload`(일괄 등록 종료 후 50건씩). await하지 않고 실패해도 저장 결과엔 영향 없음.
  - `triggerIndexNowForSite(slug)`: 아래 "범용 현장 분양 페이지" 게시/수정/비공개 전환 후 호출 — 같은 `/api/indexnow`를 `{ slugs: [...] }`로 호출(서버에서 `/projects/<slug>` URL 생성).

**범용 현장 분양 페이지** (`/projects/[slug]`, 관리자 `/admin/sites`)
- 분양 현장(JS타워 등)을 입력만으로 만드는 템플릿. DB: `site_pages`(현장 1건당 1행, chips/stats/core_items/overview_items/lease_items/location_items/faqs는 jsonb 배열) / `site_types`(타입별 평면도, area_rows jsonb) / `site_photos` / `site_prices`(공개 범위 문구만) / `site_price_exact`(정확한 분양가 — **공개 뷰 없음, authenticated만 조회 가능**, `site_prices.id` FK). 설정 SQL: `site_pages_setup.sql`(git 미추적, 패턴은 `.gitignore`의 `site_pages_*.sql`).
- 공개 조회는 `site_pages_public`/`site_types_public`/`site_photos_public`/`site_prices_public` 뷰(`is_published = true`인 현장만, anon 허용)로만 — 원본 테이블은 anon 접근 불가. `site_price_exact`는 어느 공개 뷰에도 join하지 않음(화면에서 숨기는 게 아니라 데이터 자체를 분리).
- 공개 페이지(`app/projects/[slug]/page.tsx`)는 매물 상세·오피스텔 특별분양과 같은 이유로 `dynamic = 'force-dynamic'` — 비공개/미존재는 `notFound()`(404). 값에 `[... 입력]` 형태(대괄호로 시작·끝)가 들어오면 `lib/sitePageUtils.ts`가 빈 값으로 취급해 공개 화면에서 숨김.
- 관리자 편집 화면(`app/admin/sites/[id]/page.tsx`)은 탭(기본/정보/타입·분양가/사진) + 한 줄 항목 + 드래그 순서 변경 구성. 탭 전환은 언마운트 없이 `display:none`으로만 숨겨 미저장 입력을 보존하고, 선택한 탭은 URL 해시(`#info` 등)에 반영. 탭/섹션 제목 옆에는 내용 유무를 나타내는 점(●주황=채워짐/○회색=비어있음)이 표시됨(`lib/sitePageUtils.ts`의 `isPlaceholder` 기준). 배열형 필드는 `ArrayFieldEditor.tsx`(행 추가/삭제, dnd-kit 드래그로 순서 변경, blur 시 전체 배열 저장) 공용 컴포넌트로 편집. 사진(`PhotosManager.tsx`)·타입별 평면도(`TypesManager.tsx`)·분양가(`PricesManager.tsx`) 전부 같은 dnd-kit 드래그 패턴(핸들 ⠿, `touchAction:'none'`). 타입(`TypesManager.tsx`)은 타입마다 평면도 이미지 2장 업로드. 분양가(`PricesManager.tsx`)는 행마다 공개 범위 문구 + 관리자 전용 정확한 금액(`site_price_exact`, 방문자에겐 절대 노출 안 됨) 두 칸.
- 현장 삭제 API(`app/api/site-delete/route.ts`): **게시 중인 현장은 삭제 불가**(먼저 비게시 전환 필요) + 삭제 확인 모달에 현장 이름을 정확히 재입력해야 삭제 버튼이 활성화됨. `site_types`/`site_photos`/`site_prices`/`site_price_exact`는 `site_pages` 삭제 시 on delete cascade로 함께 제거(`site_pages_setup.sql` 참고), 연결된 R2 이미지(히어로·위치도·타입 평면도·사진)와 `special_projects`의 `site:<slug>` 카드도 같은 요청에서 함께 정리.
- **홈 "특별 프로젝트" 연동**: `special_projects` 테이블(손으로 등록한 카드 + 자동 동기화된 행이 공존) / `special_projects_public` 뷰(`visible=true`만, anon 허용, 홈에서 조회). `source_key` 규칙 — `precent`(프리센트 상가) · `precent_officetel`(프리센트 오피스텔) · `site:<slug>`(현장 템플릿) · 그 외 `null`은 손으로 등록한 일반 링크 카드. `lib/siteProjectSync.ts`의 `toggleSitePublished()`가 현장 게시 전환 시 IndexNow 알림 + `special_projects` 행의 `visible`을 자동 동기화(없으면 생성, `ensureSpecialProjectRowsForAllSites()`로 누락분 보강)하고, `lib/officetelPublishSync.ts`가 프리센트 오피스텔 게시 전환과 확인창 문구를 공용으로 관리 — 둘 다 각자의 편집 화면(`/admin/sites/[id]`, `/admin/precent-officetel`)과 `/admin/projects`의 통합 토글이 함께 재사용(중복 구현 금지).
- **통합 프로젝트 목록**(`/admin/projects`): 원래 현장 템플릿·프리센트 상가·프리센트 오피스텔·수동 링크 카드가 각자 다른 관리 화면/섹션에 흩어져 있던 것을 한 목록으로 통합. 행마다 게시 스위치(라벨은 종류 불문 "게시"/"게시 중"/"비게시"로 통일)와 ⠿ dnd-kit 드래그 순서 변경(`sort_order` 저장)이 있음. 프리센트 상가·링크 카드 행에는 "비게시해도 페이지 주소는 열려 있고, 홈 카드만 사라집니다"라는 작은 회색 안내가 표시됨. `app/admin/sites/page.tsx`(현장 목록)는 순서 변경 기능 없음.
- 신길 JS타워(slug=`singil-js-tower`)는 게시 중 — 최초 등록 시 오타로 `sinsil-js-tower`였던 것을 2026-12에 정정. `next.config.js`의 `redirects()`로 옛 주소를 308 영구 리다이렉트, DB는 Supabase SQL Editor에서 수동 SQL(`site_pages_rename_singil.sql`, git 미추적, `.gitignore`의 `site_pages_*.sql` 패턴)로 `site_pages.slug`와 `special_projects.source_key`/`href`를 함께 변경.

**매물 삭제 정책 (중요)**
- 삭제는 항상 소프트 삭제: `update({ deleted_at: new Date().toISOString() })`
- 완전 삭제 금지 — 휴지통(/admin/trash)에서만 영구 삭제 가능
- **모든 매물 조회 쿼리에 `.is('deleted_at', null)` 필수** — 빠뜨리면 휴지통 매물이 사용자에게 노출됨
- 휴지통 페이지(app/admin/trash/page.tsx): 복구(deleted_at=null) / 영구 삭제(이미지 정리 후 DELETE)
- 매물 복사 시 payload에 `deleted_at: null` 명시적으로 포함

**가격 컬럼**: deposit, monthly_rent, sale_price, maintenance_fee, premium
- **매매**: `sale_price` 사용 (deposit/monthly_rent는 null) + current_deposit/current_rent (기존 임차 조건)
- **전세**: `deposit` 사용 (monthly_rent는 null, sale_price는 null)
- **월세**: `deposit` + `monthly_rent` 사용 (sale_price는 null)
- 등록/수정 폼에서 거래유형 변경 시 입력 칸 즉시 분기 (조건부 렌더링)

### landlords (임대인)

- id (UUID, PK)
- name (TEXT, NULL 허용) — 이름 없이도 등록 가능
- phone (TEXT) — 매칭 기준
- email, address, business_number, memo (TEXT)
- property_address (TEXT) — 직접 등록 임대인의 보유 건물 주소
- property_building_name (TEXT)
- property_dong_ho (TEXT)
- created_at, updated_at

### contracts (계약)

- property_address, property_building_name, property_unit_number (TEXT) — 매물 주소 직접 입력 (property_id FK 미사용, 공동중개 등 시스템 외 매물 대응)
- property_type (TEXT) — 매물종류 (상가/사무실/오피스텔/아파트/건물/기타); properties 테이블과 동일 목록
- landlord_id (FK, nullable) — 임대인 직접 입력 + 자동 매칭 (매물 등록과 동일한 resolveLandlord 로직)
- landlord_name, landlord_phone (TEXT) — 텍스트 직접 저장 (전화번호 없는 임대인 정보 보존용; landlord_id 있어도 함께 저장)
- contract_type (TEXT) — 월세/전세/매매
- tenant_name, tenant_phone, tenant_business_name
- status (TEXT) — **수동 선택 6개**: 진행중/입주완료/만기임박/종료/재계약/묵시적갱신
  - **자동 전환 상태** (진행중/입주완료/만기임박): 날짜 기반 자동 계산 (`effectiveStatus` in lib/contracts.ts)
    - 오늘 < move_in_date → 진행중
    - move_in_date ≤ 오늘 < end_date-60일 → 입주완료
    - end_date-60일 ≤ 오늘 (만기 전후 포함) → 만기임박
  - **수동 고정 상태** (종료/재계약/묵시적갱신): DB 값 그대로 표시 (자동 전환 안 함)
  - DB의 status 값은 그대로, 화면 표시 시에만 `effectiveStatus()` 계산값 사용
  - '만기' 옵션 제거 (기존 데이터는 '종료'로 마이그레이션 완료)
- start_date 컬럼은 DB에 유지되나 UI에서 미사용 (잔금/입주일과 중복으로 제거); formatPeriod는 move_in_date 기준

### agents (담당자)

- id (UUID, PK)
- name (TEXT) — 이름
- title (TEXT) — 직책 (예: 공인중개사, 중개보조원)
- license (TEXT) — 자격증 번호
- phone (TEXT) — 연락처
- kakao_url (TEXT) — 카카오톡 오픈채팅 링크
- is_active (BOOLEAN) — 활성 여부 (비활성 시 드롭다운에서 숨김)
- created_at, updated_at

### prospect_properties (임장 후보 매물)

- id (UUID, PK)
- dong (TEXT) — 동
- lot_number (TEXT) — 번지
- business_name (TEXT) — 상호/업종
- phone (TEXT) — 연락처
- floor_info (TEXT) — 층/호수
- area_m2 (FLOAT) — 전용면적(㎡), 평수는 ÷3.3058 자동계산
- deposit, monthly_rent (BIGINT) — 보증금/월세
- is_advertised (BOOLEAN) — 광고 여부
- memo (TEXT) — 비고
- agent_id (UUID, FK → agents)
- status (TEXT) — prospect(예정) / registered(매물 등록 완료)
- created_at

**임장리스트 → 매물 등록 연동**
- "매물 등록" 버튼 클릭 → `sessionStorage['prospect_prefill']`에 데이터 저장 → `status='registered'` 업데이트 → `/admin/properties/new` 이동
- `/admin/properties/new` 마운트 시 sessionStorage 읽어 address/business_name/landlord_phone/current_floor/exclusive_area/deposit/monthly_rent 자동 채움

### customers (손님)

- desired_conditions (JSONB) — 원하는 조건/테마

### customer_recommendations (손님 추천 이력)

### page_views (방문자 통계)

- PageViewTracker.tsx로 자동 기록
- 봇 필터링: lib/isBot.ts 사용
- referrer 분류 우선순위 (PageViewTracker.tsx):
  1. utm_source 파라미터 최우선 — 자기 도메인이어도 utm_source 있으면 그걸로 분류
     (AI가 답변에 utm_source=chatgpt.com 붙여서 링크 제공하는 경우 처리)
  2. utm_source 없고 referrer가 자기 도메인(hermann-realty.com/vercel.app/localhost)이면 → 직접접속
  3. 그 외 referrer 키워드로 분류
  - 저장 라벨: `direct` / `naver` / `google` / `kakao` / `daum` / `ai:chatgpt` / `ai:gemini` / `ai:perplexity` / `ai:copilot` / `ai:claude` / `ai:기타` / 원본URL(기타)
  - 표시 라벨 (analyticsUtils.ts): 직접접속 / 네이버 / 구글 / 카카오 / 다음 / AI 검색 / 기타
  - AI 검색 세부: analyticsUtils.getReferrerDetail() → ChatGPT / Gemini / Perplexity / Copilot / Claude
    대시보드 유입경로 모달에서 "AI 검색 · ChatGPT" 형태로 표시. analytics 파이차트는 "AI 검색"으로 묶음
  - 분류 함수 단일화: `categorizeReferrer` (lib/analyticsUtils.ts) → analytics 페이지 + 대시보드 모달 공용

## 임대인 매칭 룰 (중요)

매물 등록/수정 시 임대인을 자동 매칭하는 로직:

**1순위: 주소+동호수 매칭**
- 같은 address + dong_ho를 가진 다른 매물 검색
- 발견 시 confirm: "{주소} {동호수} / {전화번호} 같은 임대인이 있습니다. 보유 매물에 추가할까요?"
- [확인] → 기존 임대인 ID 연결
- [취소] → 2순위로

**2순위: 전화번호 매칭**
- 같은 전화번호 임대인 landlords에서 검색 (정규화: 숫자만 추출)
- 발견 시 confirm: 동일한 문구
- [확인] → 기존 임대인 ID 연결
- [취소] → 신규 등록

**신규 등록**
- 전화번호 있음 → landlords INSERT, ID 연결 + 계약 주소를 landlords.property_address/building_name/dong_ho에도 저장
- 전화번호 없음 → landlords 안 건드림, properties.landlord_name에 텍스트만 저장

**매칭 확정 시 주소 보완**
- 기존 임대인에 매칭 확정 후 → 해당 임대인의 property_address가 비어 있고 계약에 주소 있으면 주소 채워넣기
- 기존 임대인의 property_address가 있으면 덮어쓰지 않음

**매물 수정 시**
- 기존 임대인 정보 변경 없으면 매칭 로직 스킵
- 변경 있으면 위 매칭 로직 다시 실행
- 임대인이 변경되어 기존 임대인의 매물이 0건이 되면 자동 삭제

## 사장님 선호도 (중요)

### 답변 스타일

- **짧고 명료하게** — 길게 설명하면 "간단하게 좀 말해" 라고 함
- **이모지보다 이미지** 선호
- ask_user_input_v0 같은 선택지 형식 사용 안 함, 텍스트로 직접 응답

### 코드/명령어 스타일

- 클로드 코드 명령어는 **한 박스(코드블록)로 정리해서** 제공
- **Git 커밋/푸시 명령어를 명령 끝에 항상 포함**
- 사장님이 직접 터미널에서 git 명령 실행 (클로드 코드가 자동 커밋도 가능)

### 시스템 철학

- **시스템 단순함 추구** — 공동중개 별도 처리 X, 메모 활용
- 관리자 대시보드가 세로로 길어지는 것 싫어함
- 디자인 통일성과 일관성 중시
- 실용성 우선 — 사용자가 안 쓸 기능은 거부

### 결정 사항

- **블로그**: 프롬프트만 생성, 다른 AI(제미나이/ChatGPT)에 복사해서 사용 (Claude API 사용 X)
- **인스타그램**: 안 함
- **유튜브**: 보류
- **호스팅**: Vercel 무료 유지
- **PWA**: 적용 중
- **임대인 매칭**: 전화번호 없는 임대인(회사보유분/관리사무실)도 허용

## 디자인

- **메인 색상**: 블랙 / 골드 (#c47c30 계열)
- **모바일 우선** — 사장님 실무는 주로 모바일에서
- 푸터 좌우 비율: 2:1 (주소 한 줄 표시)

### 관리자 매물 관리 필터 (app/admin/page.tsx)

- **매물종류**: 드롭다운 체크박스 다중 선택 (상가/사무실/오피스텔/아파트/건물/기타) — URL 키 `types=상가,사무실`
- **테마**: 드롭다운 체크박스 다중 선택 (AND 조건) — ALL_THEMES 26개 / 3그룹(매물 특성·위치·조건·업종) — URL 키 `theme=추천매물,카페`
  - **관리자**: ALL_THEMES (26개) / **손님(검색·지도)**: FILTER_THEMES (17개)
  - THEME_GROUPS: 매물 특성(slice 0..8) · 위치·조건(slice 8..17) · 업종(slice 17..)
  - THEME_DISPLAY: 한글 표시명 다른 경우만 별도 매핑 (사옥형및통임대→사옥형 및 통임대 등)
- **거래유형/층수**: 단일 select — URL 키 `tx`, `floor`
- **보증금/월세/면적/권리금**: min~max 직접 입력 (만원/평) — URL 키 `deposit_min`, `deposit_max`, `rent_min`, `rent_max`, `area_min`, `area_max`, `premium_min`, `premium_max`
- 필터 함수: `lib/propertyFilter.ts` (`matchRange`, `matchAreaRange`, `matchFloor`)
  - 면적: DB는 ㎡, 입력은 평 — `matchAreaRange` 내부에서 변환 (÷ 3.3058)
- 드롭다운 바깥 클릭 시 자동 닫힘 (useEffect + ref), Portal 불필요

### 홈/전체매물 배너 정리

- 홈 우측 패널·모바일 배너, 전체매물(`/properties`) 페이지의 중복 홍보 배너(프리센트·대형매장부지 등) 제거 — 각 페이지에 따로 있던 홍보를 홈의 "특별 프로젝트"(`special_projects`) 한 곳으로 통합
- `components/LargeStoreBanner.tsx`, `components/PrecentBanner.tsx`는 이 정리 이후 어디서도 import하지 않는 미사용 컴포넌트로 남아있음 (삭제해도 git 히스토리에서 복구 가능)

### 매물 상세 이동 (공통)

- 매물 상세 이동은 Next.js `<Link href>` 사용 — `<a href>`는 프리페치 없어서 느림
- 카드 수 많은 페이지(관리자 대시보드, 지도 모바일 드로어): `<Link prefetch={false}>`
- 카드 수 적은 페이지(비슷한 매물 3개, 전체매물, PropertyCard): `<Link>` 기본값(prefetch=true)

### 관리자 매물 카드 (app/admin/page.tsx)

- **모바일**: 썸네일(`admin-prop-thumbnail`) + 매물제목(`admin-prop-title`) 숨김, 가로 컴팩트 레이아웃
- **액션 버튼**: 데스크톱은 전체 노출(`admin-prop-desktop-btns`), 모바일은 통화 체크 + ⋮ 더보기(`admin-prop-mobile-btns`)
- **⋮ 더보기 메뉴**: 복사/블로그 글/수정/삭제 — Portal(`createPortal`)로 body에 렌더링 (드롭업/다운 자동)
- **상태 드롭다운**(`거래중 ▼`): 마찬가지로 Portal로 렌더링 — overflow:hidden 부모에 가려지지 않음
- **매물번호/주소 클릭**: `router.push`로 상세 페이지 이동 (cursor: pointer)
- **매물 수정 후 스크롤 복원**: 수정 링크 클릭 시 `sessionStorage.setItem('admin_scroll_position', scrollY)` 저장, 돌아온 후 `properties` + `propImages` 로드 완료 시 복원 (50ms setTimeout)

### 지도 페이지 줌 레벨 (app/map/page.tsx)

- 초기 줌: `level: 7` (세션 저장값 없을 때 기본)
- 최대 확대 한계 `minLevel`: **관리자(로그인) 1 / 손님(비로그인) 5**
  - 맵 초기화는 `minLevel: 5`로 고정, `isAdmin` resolve 후 `map.setMinLevel(isAdmin ? 1 : 5)` 동적 갱신
  - useEffect deps: `[isAdmin, mapReady]`

### 지도 페이지 뒤로가기 상태 복원 (app/map/page.tsx)

- sessionStorage 키: `MAP_STATE_KEY = 'hermann-map-state-v1'`
- 저장 항목: 지도 중심/줌, 드로어 상태, 필터, **클러스터 visibleIds**
- **navigation type 체크 없음** — sessionStorage에 데이터 있으면 무조건 복원 (Next.js 클라이언트 라우팅에서 back_forward 미감지 문제로 제거)
- **메뉴 클릭 시 리셋**: `components/Header.tsx`의 "지도검색" 링크 onClick에서 `sessionStorage.removeItem(MAP_STATE_KEY)` 호출 → 메뉴로 들어오면 초기 상태, 뒤로가기로 돌아오면 이전 상태 복원
- 클러스터 선택 상태(`visibleIds`): 매물 데이터 로드 후 `savedVisibleIdsRef`로 복원
- 매물 목록 스크롤: `listRef`(데스크톱) + `mobileListRef`(모바일) sessionStorage 저장/복원, `scrollRestoredRef`로 중복 방지

### 매물 상세 페이지 하단 영역 (app/item/view/[id]/page.tsx)

- **PC/태블릿**: `detail-aside`가 우측 sticky 패널 — 매물정보+CTA+관리자버튼 모두 표시
- **모바일**: `detail-aside`가 하단 fixed 바 — 매물번호는 하단 액션 바 위에 골드(`#c47c30`) 강조로 표시 (`.mobile-aside-pnum`), 그 아래 **문의하기/공유/즐겨찾기 3개** 버튼
- **관리자 버튼 4개** (매물수정/계약등록/인쇄/삭제): 모바일에서는 aside 숨기고 본문 최하단 `admin-mobile-tools`에 ⋮ 드롭업 메뉴로 표시
  - PC/태블릿은 기존 aside 안 그대로 유지
  - 삭제 로직은 `handleDeleteProperty` 함수로 추출 (aside + 모바일 공용)
  - `showAdminMenu` state로 드롭업 열기/닫기, 바깥 클릭 시 닫힘

### 상호명(business_name) 표시 정책

- **외부(손님용) PropertyCard**: `business_name_public === true`일 때만 🏪 표시
- **관리자 화면(손님 상세 페이지)**: 공개/비공개 무관 항상 표시
  - 공개: 🏪 상호명 `#374151` (진한 색)
  - 비공개: 🔒 상호명 `#92400e` (갈색 — 회색 아님)
  - 적용 위치: 매물 추가 모달 / 맞춤 매물 섹션 / 픽 매물(PropertyCard에 `showPrivateBusinessName` prop)

### 손님 목록 정보 위계 (customers/page.tsx)

- **`name` 컬럼은 UI에서 "찾는 매물"로 표시** (DB 컬럼명은 그대로 `name`)
  - 등록/수정 폼 라벨도 "찾는 매물 *", placeholder "예: 중동 카페자리 찾는 분"
- **데스크톱 테이블 위계**: 찾는매물(16px bold #1a1a1a) > 메모(14px #444) > 연락처(#c47c30 tel:링크) > 나머지(13px #666)
- **모바일 카드 순서**: 찾는매물(16px bold) → 전화번호(15px bold 골드 tel:링크) → 메모(14px #444 3줄) → 관심매물·예산·지역(12px) → 날짜(12px #aaa) → 상세/삭제 버튼
- **연락처**: `formatPhone()` (lib/phoneFormat.ts) 로 표시, `href="tel:숫자만"`

## 담당자 시스템 (agents)

- **관리**: `/admin/agents` — 담당자 추가/수정/비활성화
- **매물 연결**: `properties.agent_id` (FK → agents) — 매물별 담당 직원 지정
- **관리자 대시보드**: 매물 카드에서 담당자 인라인 변경 가능
- **드롭다운 표시**: `is_active = true`인 담당자만 노출 (`eq('is_active', true)`)
- **문의 연결**: 매물 상세 페이지에서 담당자 카카오톡(`kakao_url`) 연결

## 사진 워터마크

- **적용 대상**: `/api/upload`의 `folder` 값이 `properties`(매물 사진) 또는 `precent/units/`로 시작(프리센트 호실 사진)할 때만 자동 적용
  - 담당자 프로필/배너/로고/뉴스 등 다른 용도는 미적용 (`app/api/upload/route.ts`의 `WATERMARK_FOLDER_PREFIXES`)
  - 프리센트 건물 갤러리(`precent_gallery`)는 현재 `/api/upload`를 거치는 업로드 UI가 없음 (최초 등록은 `scripts/upload-precent-gallery.mjs`로 일회성 처리됨)
- **모양**: 금색(`#e2a06e`) "HERMANN REALTY"(세리프, 넓은 자간) + 아래 "헤르만부동산" 두 줄. 화면에 떠 있는 기존 사진 오버레이(매물 상세 `app/item/view/[id]/page.tsx`의 `.detail-watermark`/`.lightbox-watermark`, `PropertyCard.tsx` 썸네일)와 같은 디자인 언어 — 단, 서버에 영구 합성하는 버전은 더 연하게(불투명도 25%) 적용
  - 화면 오버레이 참고값(가장 큰 원본 스타일 기준): 영문 `font-size 40px / font-weight 300 / letter-spacing 8px / Georgia,"Times New Roman",serif`, 한글 `font-size 20px / font-weight 400 / letter-spacing 4px`, 줄간격 `margin-top 8px`, 컨테이너 `opacity 0.55`, 가운데 정렬. 썸네일류는 같은 비율을 `clamp()`로 축소(opacity 0.45~0.7)
- **텍스트 PNG**: `assets/watermark.png` — `scripts/make-watermark-png.js`로 로컬에서 1회 생성해 커밋해둔 투명 PNG (서버 sharp는 한글 글꼴이 없어 SVG 텍스트를 직접 그리면 한글이 깨지므로, 텍스트는 미리 이미지로 만들어 합성만 함)
  - 생성에 쓰는 글꼴(OFL, `assets/fonts/`에 커밋): 영문 `PlayfairDisplay-Regular.ttf`, 한글 `Pretendard-Medium.otf` — 둘 다 생성 스크립트 전용, 런타임에는 불필요
  - PNG 재생성 시: `npm install --save-dev @napi-rs/canvas` 필요(글꼴 파일을 직접 읽어 렌더링 — OS에 폰트 설치 여부와 무관), `node scripts/make-watermark-png.js`
- **합성 로직**: `lib/watermark.js` (CommonJS, `/api/upload`와 `scripts/watermark-existing-photos.js`가 공용) — `assets/watermark.png`을 사진 가로폭의 60%로 리사이즈 후 불투명도 55%로 가운데 합성(화면 오버레이와 동일 수준 — 처음엔 25%로 했다가 밝은 사진에서 거의 안 보여 올림. 폭도 처음 48%에서 60%로 확대). 비율/불투명도는 파일 상단 `WATERMARK_WIDTH_RATIO`/`WATERMARK_OPACITY` 상수. 워터마크 PNG가 가로로 긴 배너형이라 60%로 키워도 세로 사진에서 넘치지 않음. 결과는 WebP
  - `assets/watermark.png` 자체에도 밝은/흰 벽 사진 대비용 약한 그림자 포함 — 글자 알파로 만든 검은 실루엣을 25% 불투명도로 깐 뒤 blur(sigma 2.5)만 준 것(방향성 없는 halo). `scripts/make-watermark-png.js`의 `SHADOW_BLUR_SIGMA`/`SHADOW_OPACITY` 상수로 조정
  - Vercel 배포 시 `assets/watermark.png`이 `/api/upload` 서버리스 번들에 포함되도록 `next.config.js`의 `experimental.outputFileTracingIncludes`에 명시 (빌드 후 `.next/server/app/api/upload/route.js.nft.json`에 포함 여부로 확인됨)
- **기존 사진 일괄 적용**: `scripts/watermark-existing-photos.js` (`--dry-run`, `--limit N`, `--only 테이블명`)
  - 대상: `property_images.image_url`, `precent_gallery.url`, `precent_unit_photos.url`
  - 원본 R2 키에 `-wm.webp`를 붙인 새 키로 "추가" 업로드 후 DB의 url만 교체 — 원본 파일은 삭제/덮어쓰기하지 않음
  - 이미 `-wm.`이 붙은 주소는 재실행해도 건너뜀 (중복 적용 방지)
  - 실행 기록: `scripts/watermark-log.csv` (옛 주소→새 주소 누적) / 되돌리기용 SQL: `scripts/watermark-rollback.sql` (실행할수록 append됨) — 둘 다 로컬 전용, `.gitignore`에 등록되어 있어 git에는 올라가지 않음
  - 진행 상황은 `[n/전체]` 카운터로, 끝나면 테이블별 `대상/완료/건너뜀/실패` 요약 출력. 중단 후 같은 명령 재실행 시 이미 `-wm`인 주소는 자동으로 건너뛰고 이어서 처리됨(동시성 없이 한 장씩 순차 처리)
  - 샘플 미리보기(R2/DB 미반영, 파일만): `scripts/watermark-samples/`

## 비밀번호 관련

- **비밀번호 변경**: `/admin/account` (로그인 필요, 현재 비밀번호 재인증 후 변경)
- **비밀번호 재설정**: `/login/reset` (이메일로 재설정 메일 발송)
- **재설정 메일 한국어 템플릿**: Supabase 대시보드 → Authentication → Email Templates에서 수정 필요 (사장님 직접 작업)
- 재설정 완료 후 리다이렉트: `/login/reset/confirm` — `PASSWORD_RECOVERY` 이벤트 감지 후 비밀번호 변경

## 자주 발생하는 이슈

### 400 에러 (column does not exist)

- 원인: properties에 없는 컬럼 select
- 가격 컬럼 목록: deposit, monthly_rent, sale_price, maintenance_fee, premium, current_deposit, current_rent

### 임대인 매칭 디버깅

- F12 콘솔에 `[임대인매칭]` 로그 찍힘 (1순위/2순위/신규/최종 결과)
- `[임대인삭제]` 로그도 확인 가능

### 봇 카운팅

- PageViewTracker와 매물 view_count 모두 lib/isBot.ts 사용
- 35개 봇 패턴 (Googlebot, Bingbot, Yeti, 헤드리스 브라우저, HTTP 클라이언트 등)

## 환경 변수 (Vercel)

```
NEXT_PUBLIC_SUPABASE_URL=https://foekadrgwbbautitcbsq.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=...
KAKAO_MAP_JS_KEY=8a478b4b6ea5e02722a33f6ac2fa34b6
NEXT_PUBLIC_KAKAO_JS_KEY=...
CLOUDFLARE_R2_BUCKET_NAME=hermann-realty-images
CLOUDFLARE_R2_ACCESS_KEY_ID=...
CLOUDFLARE_R2_SECRET_ACCESS_KEY=...
CLOUDFLARE_R2_PUBLIC_URL=...
NEXT_PUBLIC_BUILDING_API_KEY=...
```

## 작업 시 주의사항

1. **새 기능 작업 시 CLAUDE.md도 같이 업데이트**
   - DB 스키마 변경
   - 새 결정 사항
   - 새 컴포넌트/유틸 추가

2. **마이그레이션이 필요한 작업은 SQL을 먼저 제공**
   - 사용자가 Supabase SQL Editor에서 실행
   - 그 후 코드 작업 진행

3. **코드 변경 후 항상 커밋**
   - git add (변경한 파일)
   - git commit -m "타입: 설명" (feat/fix/refactor)
   - git push

4. **테스트는 사용자가 직접**
   - 사이트(`npm run dev` 또는 prod)에서 실제 동작 확인
   - F12 콘솔 로그 활용

5. **순서 변경 기능은 항상 dnd-kit 드래그앤드롭** — ▲▼ 버튼 등 다른 방식 금지, 현장/프로젝트 포함 앞으로 만드는 기능에도 동일 원칙 적용

## 코드 밖 작업 · 보류 사항

- 신길 JS타워 분양 페이지 시안과 블로그 썸네일/본문 이미지는 Claude Design 캔버스(코드 저장소 밖)에서 제작
- 신길 JS타워 페이지는 2026-12-14 게시됨
- **보류**: "100평+ 대형 매장 찾기" 링크 카드가 `/admin/projects`에 아직 미등록 — 제목 "100평+ 대형 매장 찾기", 부제 "창고형 약국 · 식자재마트 · 아울렛", 배지 "대형 매장 전문", href `/properties/large-store`, source_key 비움
- **보류**: 신길 JS타워 페이지 이미지 업로드·내용 점검, 사이트맵에 새 슬러그 반영 재확인(안 바뀌면 `app/sitemap.ts`의 `revalidate` 점검), 선택 사항으로 IndexNow 호출
- **보류**: 전화/문자 버튼 클릭 추적 — 제안만 했고 결정되지 않음
- **마케팅**: JS타워 네이버 블로그는 독자별로 여러 편 작성 예정(출퇴근 직장인 / 투자·임대 고려자 / 사업자 거점 / 자녀 독립 부모). 글마다 다른 제목·도입·첫 이미지 사용. hermann-realty.com 주소는 블로그 프로필에 넣고, 본문에는 일부 글에만 넣음
- **광고 표시 주의**: 시행사 자료의 "선임대 완료"/"전 호실 임차 완료"는 자료 기준 문구로만 사용, "공실 부담 제로"/"수익 보장"/"수익률" 같은 단정 표현은 쓰지 않음. 선임대 범위(개별/일괄 임대), 임대차 기간, 계약 승계 조건, 현재 유효 여부를 시행사에서 서면으로 확인한 뒤 게시
