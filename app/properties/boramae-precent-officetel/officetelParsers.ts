// 'use client' 가 없는 순수 함수 전용 파일.
// OfficetelLanding.tsx('use client')에 같이 있던 비컴포넌트 함수를 분리한 것 —
// 서버 컴포넌트(page.tsx)가 'use client' 파일의 함수 export를 직접 호출하면
// 운영 빌드에서 "x is not a function" 오류가 나기 때문에(클라이언트 레퍼런스로 처리됨),
// 서버/클라이언트 양쪽이 이 파일에서 import해서 쓴다.

import { parsePhotoCaption } from '@/lib/precentOfficetelTags';

// 여러 줄 텍스트(한 줄에 항목 하나씩) → 체크 아이콘 목록용 배열. 빈 줄/공백 줄은 제거.
export function splitLines(text?: string | null): string[] {
  if (!text) return [];
  return text.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
}

export type OverviewRow = { label: string | null; value: string };

// "항목: 내용" 한 줄씩 → {label, value} 배열. ':' 가 없거나 라벨/내용 중 하나가 비면
// label을 null로 두어 한 줄 전체를 value로만 보여준다(안전한 예외 처리).
export function parseOverviewRows(text?: string | null): OverviewRow[] {
  return splitLines(text).map(line => {
    const idx = line.indexOf(':');
    if (idx === -1) return { label: null, value: line };
    const label = line.slice(0, idx).trim();
    const value = line.slice(idx + 1).trim();
    if (!label || !value) return { label: null, value: line };
    return { label, value };
  });
}

export type FaqItem = { question: string; answer: string };

// 빈 줄로 묶음을 나누고, 묶음의 첫 줄을 질문, 나머지 줄을 답으로 삼는다.
// 질문만 있고 답이 없는(비정상) 묶음은 건너뛴다 — 화면/JSON-LD 모두 같은 함수를 써서 항상 일치시킴.
export function parseFaq(text?: string | null): FaqItem[] {
  if (!text) return [];
  const blocks = text.split(/\r?\n[ \t]*\r?\n/);
  const result: FaqItem[] = [];
  for (const block of blocks) {
    const lines = block.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    if (lines.length < 2) continue;
    const [question, ...rest] = lines;
    result.push({ question, answer: rest.join('\n') });
  }
  return result;
}

export type StatItem = { value: string; label: string };

// "값 | 설명" 한 줄씩 → {value, label} 배열(첫 '|' 기준). '|' 없는 줄은 값만, 설명은 빈 문자열.
export function parseStats(text?: string | null): StatItem[] {
  return splitLines(text).map(line => {
    const idx = line.indexOf('|');
    if (idx === -1) return { value: line, label: '' };
    return { value: line.slice(0, idx).trim(), label: line.slice(idx + 1).trim() };
  });
}

export type TargetItem = { title: string; desc: string | null };

// "제목 | 설명" 한 줄씩 → {title, desc} 배열(첫 '|' 기준). '|' 없는 줄은 제목만(설명 없음).
export function parseTargetItems(text?: string | null): TargetItem[] {
  return splitLines(text).map(line => {
    const idx = line.indexOf('|');
    if (idx === -1) return { title: line, desc: null };
    const title = line.slice(0, idx).trim();
    const desc = line.slice(idx + 1).trim();
    return { title: title || line, desc: desc || null };
  });
}

export type LocationGroup = 'transport' | 'school' | 'infra';

const TRANSPORT_KEYS = ['지하철', '역', '호선', '버스', '환승', '도로', 'IC', '고속'];
const SCHOOL_KEYS = ['학교', '학군', '초', '중', '고', '학원'];

// 입지·교통 각 줄을 교통/교육/생활 인프라 세 그룹으로 자동 분류(그 외 전부는 생활 인프라).
export function classifyLocationLine(line: string): LocationGroup {
  if (TRANSPORT_KEYS.some(k => line.includes(k))) return 'transport';
  if (SCHOOL_KEYS.some(k => line.includes(k))) return 'school';
  return 'infra';
}

export type AreaRow = { label: string; value: string };

// 평면도 카드의 면적 구성 표 — "항목 | 값" 한 줄씩. 구분자('|')가 없거나 라벨/값 중 하나가
// 비는 줄은 무시한다(parseOverviewRows의 ':' 구분과 달리 데이터가 "전용면적 | 29.09㎡" 형식이라 '|' 사용).
export function parseAreaRows(text?: string | null): AreaRow[] {
  const rows: AreaRow[] = [];
  for (const line of splitLines(text)) {
    const idx = line.indexOf('|');
    if (idx === -1) continue;
    const label = line.slice(0, idx).trim();
    const value = line.slice(idx + 1).trim();
    if (!label || !value) continue;
    rows.push({ label, value });
  }
  return rows;
}

export type FloorplanCaption = { text: string | null; isImageCut: boolean; isSoldOut: boolean };

// 평면도 사진 전용 캡션 파서 — "(분양완료)"가 들어 있으면 분양 완료 타입으로 처리하고 화면
// 설명에서는 그 문구를 지운다("이미지컷"과 같은 처리 방식). 방문자 화면(OfficetelLanding)과
// 라이트박스(PhotoLightbox)가 이 함수 하나만 써서 판정 기준이 항상 일치하게 한다.
export function parseFloorplanCaption(caption?: string | null): FloorplanCaption {
  if (!caption) return { text: null, isImageCut: false, isSoldOut: false };
  const isSoldOut = /\(?\s*분양완료\s*\)?/.test(caption);
  const stripped = caption.replace(/\(?\s*분양완료\s*\)?/g, '').trim();
  const { text, isImageCut } = parsePhotoCaption(stripped || null);
  return { text, isImageCut, isSoldOut };
}
