'use client';

import { useState } from 'react';
import { supabase } from '@/lib/supabase';
import { CORE_ICON_OPTIONS } from '@/lib/sitePageUtils';

type Issue = { key: string; reason: string; line?: number };
type CheckResult = {
  ok: boolean;
  errors: Issue[];
  warnings: Issue[];
  summary: { counts: Record<string, number>; ignoredKeys: string[]; existingConflicts: string[] };
};

const SECTION_LABEL: Record<string, string> = {
  chips: '히어로 칩', stats: '숫자 띠', core_items: '핵심 정보', overview_items: '단지 개요',
  lease_items: '임대차 현황', location_items: '입지·주거 환경', faqs: 'FAQ', types: '타입',
  prices: '분양가', prices_with_exact_amount: '정확한 금액 입력됨',
};

const TEMPLATE = JSON.stringify({
  name: '현장명',
  badge_text: '신규 분양 · 준공 완료',
  headline: '서울 OO역\nOO타워 오피스텔',
  subtitle: '한 줄 소개',
  chips: ['준공 완료', '총 150실'],
  stats: [{ value: '150', unit: '실', label: '총 호실' }],
  core_items: [{ label: '타입', value: '오피스 전용 29㎡', icon: 'type' }],
  overview_items: [{ label: '주소', value: '서울 OO구 OO동' }],
  lease_items: [{ title: '1층 상가 임대 중', desc: '설명' }],
  location_items: [{ tag: '교통', title: '7호선 OO역 도보 5분', desc: '설명' }],
  faqs: [{ q: '분양가는 어떻게 되나요?', a: '상담 시 안내' }],
  cta_phone: '010-8680-8151',
  cta_hours: '평일 09:00~18:00',
  meta_title: '',
  meta_description: '',
  types: [
    { name: '29㎡형', unit_count: 106, area_rows: [{ label: '전용면적', value: '29.50㎡' }], plan_caption_1: '1층', plan_caption_2: '복층' },
  ],
  prices: [
    { type_name: '29㎡형', floor_label: '7~14층', range_text: '약 3억 중반', exact_amount: 357000000 },
  ],
}, null, 2);

function IssueList({ title, items, color }: { title: string; items: Issue[]; color: string }) {
  if (items.length === 0) return null;
  return (
    <div style={{ marginBottom: '8px' }}>
      <div style={{ fontSize: '12px', fontWeight: 700, color, marginBottom: '4px' }}>{title} ({items.length})</div>
      <ul style={{ margin: 0, paddingLeft: '18px', fontSize: '12px', color: '#444', lineHeight: 1.6 }}>
        {items.map((it, i) => (
          <li key={i}>
            <code style={{ background: '#f3f3f3', padding: '1px 4px', borderRadius: '3px' }}>{it.key}</code>
            {it.line ? ` (약 ${it.line}번째 줄)` : ''} — {it.reason}
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function ImportPanel({ siteId, onApplied }: { siteId: string; onApplied: () => void }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [mode, setMode] = useState<'fill' | 'overwrite'>('fill');
  const [checking, setChecking] = useState(false);
  const [applying, setApplying] = useState(false);
  const [result, setResult] = useState<CheckResult | null>(null);
  const [checkedSignature, setCheckedSignature] = useState<string | null>(null);
  const [applyMsg, setApplyMsg] = useState<string | null>(null);

  const signature = `${mode}::${text}`;
  const canApply = !!result && result.errors.length === 0 && checkedSignature === signature;

  const callApi = async (dryRun: boolean) => {
    const { data: { session } } = await supabase.auth.getSession();
    const res = await fetch('/api/site-import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {}) },
      body: JSON.stringify({ siteId, text, mode, dryRun }),
    });
    const json = await res.json();
    return { res, json };
  };

  const handleCheck = async () => {
    setChecking(true);
    setApplyMsg(null);
    try {
      const { res, json } = await callApi(true);
      if (!res.ok) {
        setResult({ ok: false, errors: [{ key: '(요청)', reason: json.error ?? '검사 요청이 실패했습니다.' }], warnings: [], summary: { counts: {}, ignoredKeys: [], existingConflicts: [] } });
        setCheckedSignature(null);
        return;
      }
      setResult(json);
      setCheckedSignature(signature);
    } catch (err: any) {
      setResult({ ok: false, errors: [{ key: '(요청)', reason: err?.message ?? String(err) }], warnings: [], summary: { counts: {}, ignoredKeys: [], existingConflicts: [] } });
      setCheckedSignature(null);
    } finally {
      setChecking(false);
    }
  };

  const handleApply = async () => {
    if (!canApply) return;
    if (mode === 'overwrite' && !window.confirm('전체 덮어쓰기 모드입니다. 기존 입력이 대체됩니다. 계속할까요?')) return;

    setApplying(true);
    setApplyMsg(null);
    try {
      const { res, json } = await callApi(false);
      if (!res.ok) {
        setApplyMsg(`적용 실패: ${json.error ?? '알 수 없는 오류'}`);
        return;
      }
      const c = json.applied ?? {};
      setApplyMsg(`적용되었습니다. (필드 ${c.fields ?? 0}개, 타입 추가 ${c.types_added ?? 0}/수정 ${c.types_updated ?? 0}, 분양가 추가 ${c.prices_added ?? 0}/수정 ${c.prices_updated ?? 0})`);
      setResult(null);
      setCheckedSignature(null);
      onApplied();
    } catch (err: any) {
      setApplyMsg(`적용 실패: ${err?.message ?? err}`);
    } finally {
      setApplying(false);
    }
  };

  const handleCopyTemplate = async () => {
    try {
      await navigator.clipboard.writeText(TEMPLATE);
      setApplyMsg('예시 JSON을 클립보드에 복사했습니다.');
    } catch {
      setApplyMsg('클립보드 복사에 실패했습니다.');
    }
  };

  return (
    <div style={{ background: '#fff', border: '1px solid #e0e0e0', borderRadius: '8px', marginBottom: '16px', overflow: 'hidden' }}>
      <button
        onClick={() => setOpen(o => !o)}
        style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 20px', background: 'none', border: 'none', cursor: 'pointer', textAlign: 'left' }}
      >
        <span style={{ fontSize: '15px', fontWeight: 800, color: '#1a1a1a' }}>📥 내용 가져오기</span>
        <span style={{ color: '#999', fontSize: '13px' }}>{open ? '접기 ▾' : '펼치기 ▸'}</span>
      </button>
      {open && (
        <div style={{ padding: '0 20px 20px' }}>
          <p style={{ fontSize: '12px', color: '#999', margin: '0 0 10px', lineHeight: 1.6 }}>
            현장 자료를 정리한 JSON을 붙여넣으면 텍스트 항목을 한 번에 채울 수 있습니다. 이미지(히어로·평면도·사진)는 이 기능으로 채워지지 않으며, 아래 각 섹션에서 직접 업로드해야 합니다.
            허용 아이콘: {CORE_ICON_OPTIONS.map(o => o.value).join(', ')}
          </p>
          <button type="button" onClick={handleCopyTemplate} style={{ fontSize: '12px', color: '#c47c30', background: 'none', border: '1px solid #c47c30', borderRadius: '6px', padding: '6px 12px', cursor: 'pointer', marginBottom: '10px' }}>
            JSON 예시 복사
          </button>
          <textarea
            value={text}
            onChange={e => { setText(e.target.value); setApplyMsg(null); }}
            placeholder="여기에 JSON을 붙여넣으세요 (```json 코드펜스나 설명 문장이 섞여 있어도 괜찮습니다)"
            rows={10}
            style={{ width: '100%', boxSizing: 'border-box', border: '1px solid #e3e3e3', borderRadius: '6px', padding: '10px', fontSize: '12px', fontFamily: 'monospace', resize: 'vertical', marginBottom: '10px' }}
          />
          <div style={{ display: 'flex', gap: '16px', marginBottom: '12px', fontSize: '13px' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
              <input type="radio" checked={mode === 'fill'} onChange={() => setMode('fill')} /> 빈 칸만 채우기
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
              <input type="radio" checked={mode === 'overwrite'} onChange={() => setMode('overwrite')} /> 전체 덮어쓰기
            </label>
          </div>

          <div style={{ display: 'flex', gap: '10px', marginBottom: '14px' }}>
            <button onClick={handleCheck} disabled={checking || !text.trim()} style={btnOutlineSt}>
              {checking ? '검사 중...' : '검사하기'}
            </button>
            <button onClick={handleApply} disabled={!canApply || applying} style={{ ...btnPrimarySt, opacity: canApply && !applying ? 1 : 0.5 }}>
              {applying ? '적용 중...' : '적용하기'}
            </button>
          </div>

          {applyMsg && (
            <div style={{ fontSize: '13px', color: applyMsg.startsWith('적용되었습니다') || applyMsg.includes('복사') ? '#16a34a' : '#c0392b', marginBottom: '12px', fontWeight: 600 }}>
              {applyMsg}
            </div>
          )}

          {result && (
            <div style={{ background: '#fafafa', border: '1px solid #eee', borderRadius: '6px', padding: '14px' }}>
              <div style={{ fontSize: '13px', fontWeight: 700, marginBottom: '8px', color: result.errors.length === 0 ? '#16a34a' : '#c0392b' }}>
                {result.errors.length === 0 ? '✓ 오류 없음 — 적용할 수 있습니다.' : `✕ 오류 ${result.errors.length}건 — 적용할 수 없습니다.`}
              </div>

              {Object.keys(result.summary.counts).length > 0 && (
                <div style={{ fontSize: '12px', color: '#444', marginBottom: '8px' }}>
                  인식된 항목: {Object.entries(result.summary.counts).map(([k, v]) => `${SECTION_LABEL[k] ?? k} ${v}개`).join(', ')}
                </div>
              )}

              {result.summary.ignoredKeys.length > 0 && (
                <div style={{ fontSize: '12px', color: '#999', marginBottom: '8px' }}>
                  무시된 키: {result.summary.ignoredKeys.join(', ')}
                </div>
              )}

              {result.summary.existingConflicts.length > 0 && (
                <div style={{ fontSize: '12px', color: '#a8642a', marginBottom: '8px' }}>
                  이미 값이 있는 항목({mode === 'overwrite' ? '덮어쓰기 적용 시 대체됨' : '빈 칸만 채우기라 건너뜀'}): {result.summary.existingConflicts.join(', ')}
                </div>
              )}

              <IssueList title="오류" items={result.errors} color="#c0392b" />
              <IssueList title="경고" items={result.warnings} color="#a8642a" />
            </div>
          )}
        </div>
      )}
    </div>
  );
}

const btnOutlineSt: React.CSSProperties = {
  padding: '9px 18px', fontSize: '13px', fontWeight: 700, color: '#666', background: '#fff',
  border: '1px solid #ddd', borderRadius: '6px', cursor: 'pointer',
};
const btnPrimarySt: React.CSSProperties = {
  padding: '9px 18px', fontSize: '13px', fontWeight: 700, color: '#fff', background: '#c47c30',
  border: 'none', borderRadius: '6px', cursor: 'pointer',
};
