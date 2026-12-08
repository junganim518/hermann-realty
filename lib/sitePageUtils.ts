// 'use client' 가 없는 순수 함수 전용 파일 — 서버(app/sitemap.ts, app/projects/[slug]/page.tsx)와
// 클라이언트(ProjectLanding.tsx) 양쪽에서 같이 import해서 쓴다. 서버 컴포넌트가 'use client' 파일의
// 함수를 직접 호출하면 production에서 "x is not a function" 오류가 나는 문제를 피하기 위한 분리다.

// 관리자가 아직 입력하지 않은 자리표시 문구("[... 입력]" 등)는 방문자 화면에 절대 노출하지 않음 —
// 대괄호로 시작하고 끝나는 값은 비어있는 것으로 취급한다.
export function isPlaceholder(value: unknown): boolean {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  return trimmed.startsWith('[') && trimmed.endsWith(']');
}

// 자리표시 문구/빈 문자열/null을 전부 null로 정규화.
export function cleanText(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed || isPlaceholder(trimmed)) return null;
  return trimmed;
}

// 핵심 정보(core_items) 아이콘 허용 목록 — 공개 페이지(app/projects/[slug]/ProjectLanding.tsx의
// CORE_ICON_MAP)·관리자 편집 화면(app/admin/sites/[id]/page.tsx)·JSON 가져오기(lib/siteImportValidate.ts)
// 셋이 전부 이 목록을 같이 쓴다 — 하나만 늘리고 다른 곳을 깜빡하는 일을 막기 위함.
export const CORE_ICON_OPTIONS: { value: string; label: string }[] = [
  { value: 'type', label: '타입' }, { value: 'area', label: '면적' }, { value: 'price', label: '분양가' },
  { value: 'movein', label: '입주' }, { value: 'option', label: '옵션' }, { value: 'parking', label: '주차' },
  { value: 'room', label: '방/욕실' }, { value: 'maintenance', label: '관리비' }, { value: 'approval', label: '사용승인' },
  { value: 'location', label: '위치' }, { value: 'building', label: '건물' },
];
export const CORE_ICON_KEYS: string[] = CORE_ICON_OPTIONS.map(o => o.value);

export type ChipItem = string;
export type StatItem = { value?: string; unit?: string; label?: string };
export type CoreItem = { label?: string; value?: string; icon?: string };
export type OverviewItem = { label?: string; value?: string };
export type LeaseItem = { title?: string; desc?: string };
export type LocationItem = { tag?: string; title?: string; desc?: string };
export type FaqItem = { q?: string; a?: string };
export type AreaRow = { label?: string; value?: string };

// jsonb 배열 필드를 항상 배열로 안전하게 반환(null/비배열/깨진 값 방어).
function asArray<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

export function cleanChips(value: unknown): string[] {
  return asArray<unknown>(value).map(v => cleanText(v)).filter((v): v is string => !!v);
}

export function cleanStats(value: unknown): Required<StatItem>[] {
  return asArray<StatItem>(value)
    .map(s => ({ value: cleanText(s?.value) ?? '', unit: cleanText(s?.unit) ?? '', label: cleanText(s?.label) ?? '' }))
    .filter(s => s.value);
}

export function cleanCoreItems(value: unknown): Required<CoreItem>[] {
  return asArray<CoreItem>(value)
    .map(c => ({ label: cleanText(c?.label) ?? '', value: cleanText(c?.value) ?? '', icon: cleanText(c?.icon) ?? '' }))
    .filter(c => c.label && c.value);
}

export function cleanOverviewItems(value: unknown): Required<OverviewItem>[] {
  return asArray<OverviewItem>(value)
    .map(o => ({ label: cleanText(o?.label) ?? '', value: cleanText(o?.value) ?? '' }))
    .filter(o => o.label && o.value);
}

export function cleanLeaseItems(value: unknown): { title: string; desc: string }[] {
  return asArray<LeaseItem>(value)
    .map(l => ({ title: cleanText(l?.title) ?? '', desc: cleanText(l?.desc) ?? '' }))
    .filter(l => l.title);
}

export function cleanLocationItems(value: unknown): { tag: string; title: string; desc: string }[] {
  return asArray<LocationItem>(value)
    .map(l => ({ tag: cleanText(l?.tag) ?? '', title: cleanText(l?.title) ?? '', desc: cleanText(l?.desc) ?? '' }))
    .filter(l => l.title);
}

export function cleanFaqs(value: unknown): { q: string; a: string }[] {
  return asArray<FaqItem>(value)
    .map(f => ({ q: cleanText(f?.q) ?? '', a: cleanText(f?.a) ?? '' }))
    .filter(f => f.q && f.a);
}

export function cleanAreaRows(value: unknown): { label: string; value: string }[] {
  return asArray<AreaRow>(value)
    .map(r => ({ label: cleanText(r?.label) ?? '', value: cleanText(r?.value) ?? '' }))
    .filter(r => r.label && r.value);
}
