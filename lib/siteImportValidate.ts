// 'use client' 가 없는 순수 함수 전용 파일 — app/api/site-import/route.ts(서버)에서만 사용한다.
// DB를 전혀 건드리지 않는 "형태 검사" 단계만 담당 — 기존 DB 값과 비교해 무엇이 덮어써질지
// 판단하는 건(fill/overwrite 모드별 분기) 호출부(API 라우트)의 책임이다.

import { CORE_ICON_KEYS } from './sitePageUtils';

export type ImportIssue = { key: string; reason: string; line?: number };

export type ImportStat = { value?: string; unit?: string; label?: string };
export type ImportCoreItem = { label?: string; value?: string; icon?: string };
export type ImportOverviewItem = { label?: string; value?: string };
export type ImportLeaseItem = { title?: string; desc?: string };
export type ImportLocationItem = { tag?: string; title?: string; desc?: string };
export type ImportFaq = { q?: string; a?: string };
export type ImportAreaRow = { label?: string; value?: string };
export type ImportType = { name: string; unit_count?: number; area_rows?: ImportAreaRow[]; plan_caption_1?: string; plan_caption_2?: string };
export type ImportPrice = { type_name: string; floor_label?: string; range_text?: string; exact_amount?: number };

export type ParsedImport = {
  name?: string; badge_text?: string; headline?: string; subtitle?: string;
  chips?: string[]; stats?: ImportStat[]; core_items?: ImportCoreItem[];
  overview_items?: ImportOverviewItem[]; lease_items?: ImportLeaseItem[];
  location_items?: ImportLocationItem[]; faqs?: ImportFaq[];
  cta_phone?: string; cta_hours?: string; meta_title?: string; meta_description?: string;
  types?: ImportType[]; prices?: ImportPrice[];
};

export type ImportSummary = {
  counts: Record<string, number>;
  ignoredKeys: string[];
};

export type ValidateResult = {
  data: ParsedImport | null;
  errors: ImportIssue[];
  warnings: ImportIssue[];
  summary: ImportSummary;
};

const MAX_ARRAY = 50;
const MAX_SHORT = 300;
const MAX_LONG = 2000;

const TOP_LEVEL_KEYS = [
  'name', 'badge_text', 'headline', 'subtitle', 'chips', 'stats', 'core_items',
  'overview_items', 'lease_items', 'location_items', 'faqs', 'cta_phone', 'cta_hours',
  'meta_title', 'meta_description', 'types', 'prices',
];

// 붙여넣은 텍스트 앞뒤에 ```json 코드펜스나 설명 문장이 섞여 있어도 JSON 부분만 추출.
export function extractJsonSnippet(raw: string): string {
  const trimmed = raw.trim();
  try { JSON.parse(trimmed); return trimmed; } catch { /* fall through */ }

  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch) {
    const inner = fenceMatch[1].trim();
    try { JSON.parse(inner); return inner; } catch { /* fall through */ }
  }

  const start = trimmed.indexOf('{');
  const end = trimmed.lastIndexOf('}');
  if (start !== -1 && end !== -1 && end > start) {
    return trimmed.slice(start, end + 1);
  }
  return trimmed;
}

// 최상위 키가 원문 텍스트의 몇 번째 줄에 처음 등장하는지 best-effort로 찾는다(정확한 JSON
// 파서 위치 추적 없이 간단한 문자열 검색만 사용 — 중첩 배열 항목 단위 줄 번호까지는 못 찾음).
function findLine(rawText: string, key: string): number | undefined {
  const lines = rawText.split(/\r?\n/);
  const needle = `"${key}"`;
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].includes(needle)) return i + 1;
  }
  return undefined;
}

function isNonEmptyString(v: unknown): v is string {
  return typeof v === 'string' && v.trim().length > 0;
}

function checkStringField(
  obj: Record<string, any>, key: string, maxLen: number, errors: ImportIssue[], path: string, required = false
): string | undefined {
  const v = obj[key];
  if (v === undefined || v === null) {
    if (required) errors.push({ key: `${path}.${key}`, reason: '필수 항목이 비어 있습니다.' });
    return undefined;
  }
  if (typeof v !== 'string') {
    errors.push({ key: `${path}.${key}`, reason: '문자열이어야 합니다.' });
    return undefined;
  }
  if (v.length > maxLen) {
    errors.push({ key: `${path}.${key}`, reason: `최대 ${maxLen}자까지 가능합니다(현재 ${v.length}자).` });
    return undefined;
  }
  if (required && !v.trim()) {
    errors.push({ key: `${path}.${key}`, reason: '필수 항목이 비어 있습니다.' });
    return undefined;
  }
  return v;
}

function checkIntField(
  obj: Record<string, any>, key: string, errors: ImportIssue[], path: string, max = 100_000_000_000
): number | undefined {
  const v = obj[key];
  if (v === undefined || v === null || v === '') return undefined;
  let n: number;
  if (typeof v === 'number') {
    n = v;
  } else if (typeof v === 'string') {
    const cleaned = v.trim().replace(/[^0-9-]/g, '');
    if (!/^-?\d+$/.test(cleaned)) {
      errors.push({ key: `${path}.${key}`, reason: '정수(숫자)여야 합니다.' });
      return undefined;
    }
    n = Number(cleaned);
  } else {
    errors.push({ key: `${path}.${key}`, reason: '정수(숫자)여야 합니다.' });
    return undefined;
  }
  if (!Number.isFinite(n) || !Number.isInteger(n)) {
    errors.push({ key: `${path}.${key}`, reason: '정수(숫자)여야 합니다.' });
    return undefined;
  }
  if (n < 0 || n > max) {
    errors.push({ key: `${path}.${key}`, reason: `0 ~ ${max} 범위를 벗어났습니다.` });
    return undefined;
  }
  return n;
}

function checkArray(value: unknown, key: string, errors: ImportIssue[]): any[] | undefined {
  if (!Array.isArray(value)) {
    errors.push({ key, reason: '배열(목록)이어야 합니다.' });
    return undefined;
  }
  if (value.length > MAX_ARRAY) {
    errors.push({ key, reason: `항목은 최대 ${MAX_ARRAY}개까지 가능합니다(현재 ${value.length}개).` });
    return undefined;
  }
  return value;
}

export function validateSiteImport(rawText: string): ValidateResult {
  const errors: ImportIssue[] = [];
  const warnings: ImportIssue[] = [];
  const counts: Record<string, number> = {};
  const ignoredKeys: string[] = [];

  const snippet = extractJsonSnippet(rawText);
  let parsed: unknown;
  try {
    parsed = JSON.parse(snippet);
  } catch (err: any) {
    errors.push({ key: '(root)', reason: `JSON 파싱에 실패했습니다: ${err?.message ?? err}` });
    return { data: null, errors, warnings, summary: { counts, ignoredKeys } };
  }

  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    errors.push({ key: '(root)', reason: '최상위는 객체({ ... }) 형태여야 합니다.' });
    return { data: null, errors, warnings, summary: { counts, ignoredKeys } };
  }

  const obj = parsed as Record<string, any>;
  for (const k of Object.keys(obj)) {
    if (!TOP_LEVEL_KEYS.includes(k)) ignoredKeys.push(k);
  }

  const result: ParsedImport = {};

  for (const key of ['name', 'badge_text', 'headline', 'subtitle'] as const) {
    if (obj[key] === undefined) continue;
    const v = checkStringField(obj, key, key === 'headline' || key === 'subtitle' ? MAX_LONG : MAX_SHORT, errors, '(root)');
    if (v !== undefined) result[key] = v;
  }
  for (const key of ['cta_phone', 'cta_hours', 'meta_title'] as const) {
    if (obj[key] === undefined) continue;
    const v = checkStringField(obj, key, MAX_SHORT, errors, '(root)');
    if (v !== undefined) result[key] = v;
  }
  if (obj.meta_description !== undefined) {
    const v = checkStringField(obj, 'meta_description', MAX_LONG, errors, '(root)');
    if (v !== undefined) result.meta_description = v;
  }

  if (obj.chips !== undefined) {
    const arr = checkArray(obj.chips, 'chips', errors);
    if (arr) {
      const out: string[] = [];
      arr.forEach((item, i) => {
        if (typeof item !== 'string') { errors.push({ key: `chips[${i}]`, reason: '문자열이어야 합니다.' }); return; }
        if (item.length > MAX_SHORT) { errors.push({ key: `chips[${i}]`, reason: `최대 ${MAX_SHORT}자까지 가능합니다.` }); return; }
        if (item.trim()) out.push(item);
      });
      result.chips = out;
      counts.chips = out.length;
    }
  }

  if (obj.stats !== undefined) {
    const arr = checkArray(obj.stats, 'stats', errors);
    if (arr) {
      const out: ImportStat[] = [];
      arr.forEach((item, i) => {
        if (typeof item !== 'object' || item === null) { errors.push({ key: `stats[${i}]`, reason: '객체여야 합니다.' }); return; }
        const value = checkStringField(item, 'value', MAX_SHORT, errors, `stats[${i}]`);
        const unit = checkStringField(item, 'unit', MAX_SHORT, errors, `stats[${i}]`);
        const label = checkStringField(item, 'label', MAX_SHORT, errors, `stats[${i}]`);
        out.push({ value, unit, label });
      });
      result.stats = out;
      counts.stats = out.length;
    }
  }

  if (obj.core_items !== undefined) {
    const arr = checkArray(obj.core_items, 'core_items', errors);
    if (arr) {
      const out: ImportCoreItem[] = [];
      arr.forEach((item, i) => {
        if (typeof item !== 'object' || item === null) { errors.push({ key: `core_items[${i}]`, reason: '객체여야 합니다.' }); return; }
        const label = checkStringField(item, 'label', MAX_SHORT, errors, `core_items[${i}]`);
        const value = checkStringField(item, 'value', MAX_SHORT, errors, `core_items[${i}]`);
        let icon = item.icon;
        if (icon !== undefined && icon !== null && icon !== '') {
          if (typeof icon !== 'string' || !CORE_ICON_KEYS.includes(icon)) {
            warnings.push({ key: `core_items[${i}].icon`, reason: `알 수 없는 아이콘("${icon}")이라 기본 아이콘으로 대체됩니다. 허용 목록: ${CORE_ICON_KEYS.join(', ')}` });
            icon = '';
          }
        } else {
          icon = '';
        }
        out.push({ label, value, icon });
      });
      result.core_items = out;
      counts.core_items = out.length;
    }
  }

  if (obj.overview_items !== undefined) {
    const arr = checkArray(obj.overview_items, 'overview_items', errors);
    if (arr) {
      const out: ImportOverviewItem[] = [];
      arr.forEach((item, i) => {
        if (typeof item !== 'object' || item === null) { errors.push({ key: `overview_items[${i}]`, reason: '객체여야 합니다.' }); return; }
        const label = checkStringField(item, 'label', MAX_SHORT, errors, `overview_items[${i}]`);
        const value = checkStringField(item, 'value', MAX_LONG, errors, `overview_items[${i}]`);
        out.push({ label, value });
      });
      result.overview_items = out;
      counts.overview_items = out.length;
    }
  }

  if (obj.lease_items !== undefined) {
    const arr = checkArray(obj.lease_items, 'lease_items', errors);
    if (arr) {
      const out: ImportLeaseItem[] = [];
      arr.forEach((item, i) => {
        if (typeof item !== 'object' || item === null) { errors.push({ key: `lease_items[${i}]`, reason: '객체여야 합니다.' }); return; }
        const title = checkStringField(item, 'title', MAX_SHORT, errors, `lease_items[${i}]`);
        const desc = checkStringField(item, 'desc', MAX_LONG, errors, `lease_items[${i}]`);
        out.push({ title, desc });
      });
      result.lease_items = out;
      counts.lease_items = out.length;
    }
  }

  if (obj.location_items !== undefined) {
    const arr = checkArray(obj.location_items, 'location_items', errors);
    if (arr) {
      const out: ImportLocationItem[] = [];
      arr.forEach((item, i) => {
        if (typeof item !== 'object' || item === null) { errors.push({ key: `location_items[${i}]`, reason: '객체여야 합니다.' }); return; }
        const tag = checkStringField(item, 'tag', MAX_SHORT, errors, `location_items[${i}]`);
        const title = checkStringField(item, 'title', MAX_SHORT, errors, `location_items[${i}]`);
        const desc = checkStringField(item, 'desc', MAX_LONG, errors, `location_items[${i}]`);
        out.push({ tag, title, desc });
      });
      result.location_items = out;
      counts.location_items = out.length;
    }
  }

  if (obj.faqs !== undefined) {
    const arr = checkArray(obj.faqs, 'faqs', errors);
    if (arr) {
      const out: ImportFaq[] = [];
      arr.forEach((item, i) => {
        if (typeof item !== 'object' || item === null) { errors.push({ key: `faqs[${i}]`, reason: '객체여야 합니다.' }); return; }
        const q = checkStringField(item, 'q', MAX_SHORT, errors, `faqs[${i}]`);
        const a = checkStringField(item, 'a', MAX_LONG, errors, `faqs[${i}]`);
        out.push({ q, a });
      });
      result.faqs = out;
      counts.faqs = out.length;
    }
  }

  if (obj.types !== undefined) {
    const arr = checkArray(obj.types, 'types', errors);
    if (arr) {
      const out: ImportType[] = [];
      arr.forEach((item, i) => {
        if (typeof item !== 'object' || item === null) { errors.push({ key: `types[${i}]`, reason: '객체여야 합니다.' }); return; }
        const name = checkStringField(item, 'name', MAX_SHORT, errors, `types[${i}]`, true);
        if (!name) return;
        const unit_count = checkIntField(item, 'unit_count', errors, `types[${i}]`, 100_000);
        const plan_caption_1 = checkStringField(item, 'plan_caption_1', MAX_SHORT, errors, `types[${i}]`);
        const plan_caption_2 = checkStringField(item, 'plan_caption_2', MAX_SHORT, errors, `types[${i}]`);
        let area_rows: ImportAreaRow[] | undefined;
        if (item.area_rows !== undefined) {
          const rowsArr = checkArray(item.area_rows, `types[${i}].area_rows`, errors);
          if (rowsArr) {
            area_rows = [];
            rowsArr.forEach((row: any, j: number) => {
              if (typeof row !== 'object' || row === null) { errors.push({ key: `types[${i}].area_rows[${j}]`, reason: '객체여야 합니다.' }); return; }
              const label = checkStringField(row, 'label', MAX_SHORT, errors, `types[${i}].area_rows[${j}]`);
              const value = checkStringField(row, 'value', MAX_SHORT, errors, `types[${i}].area_rows[${j}]`);
              area_rows!.push({ label, value });
            });
          }
        }
        out.push({ name, unit_count, area_rows, plan_caption_1, plan_caption_2 });
      });
      result.types = out;
      counts.types = out.length;
    }
  }

  if (obj.prices !== undefined) {
    const arr = checkArray(obj.prices, 'prices', errors);
    if (arr) {
      const out: ImportPrice[] = [];
      let exactCount = 0;
      arr.forEach((item, i) => {
        if (typeof item !== 'object' || item === null) { errors.push({ key: `prices[${i}]`, reason: '객체여야 합니다.' }); return; }
        const type_name = checkStringField(item, 'type_name', MAX_SHORT, errors, `prices[${i}]`, true);
        if (!type_name) return;
        const floor_label = checkStringField(item, 'floor_label', MAX_SHORT, errors, `prices[${i}]`);
        const range_text = checkStringField(item, 'range_text', MAX_SHORT, errors, `prices[${i}]`);
        const exact_amount = checkIntField(item, 'exact_amount', errors, `prices[${i}]`);
        if (exact_amount !== undefined) exactCount++;
        out.push({ type_name, floor_label, range_text, exact_amount });
      });
      result.prices = out;
      counts.prices = out.length;
      counts.prices_with_exact_amount = exactCount;
    }
  }

  // 오류가 있는 최상위 키에 한해 best-effort로 줄 번호를 붙인다(이미 key에 경로가 있으므로 보조 정보).
  for (const issue of [...errors, ...warnings]) {
    const topKey = issue.key.split(/[.\[]/)[0];
    if (TOP_LEVEL_KEYS.includes(topKey)) {
      const line = findLine(rawText, topKey);
      if (line) issue.line = line;
    }
  }

  return { data: errors.length === 0 ? result : null, errors, warnings, summary: { counts, ignoredKeys } };
}
