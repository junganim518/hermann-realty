'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import AutoField from './AutoField';

type PriceRow = {
  id: string;
  site_id: string;
  type_name: string | null;
  floor_label: string | null;
  range_text: string | null;
  sort: number;
  exact_amount: number | null;
};

export default function PricesManager({ siteId, onError }: { siteId: string; onError: (msg: string | null) => void }) {
  const [rows, setRows] = useState<PriceRow[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    const { data: prices, error } = await supabase.from('site_prices').select('*').eq('site_id', siteId).order('sort');
    if (error) { onError(`분양가 목록을 불러오지 못했습니다: ${error.message}`); setLoading(false); return; }
    const ids = (prices ?? []).map((p: any) => p.id);
    let exactMap: Record<string, number | null> = {};
    if (ids.length > 0) {
      const { data: exacts } = await supabase.from('site_price_exact').select('price_id, exact_amount').in('price_id', ids);
      exactMap = Object.fromEntries((exacts ?? []).map((e: any) => [e.price_id, e.exact_amount]));
    }
    setRows((prices ?? []).map((p: any) => ({ ...p, exact_amount: exactMap[p.id] ?? null })));
    setLoading(false);
  };

  useEffect(() => { load(); }, [siteId]);

  const add = async () => {
    const nextSort = rows.length > 0 ? Math.max(...rows.map(r => r.sort)) + 1 : 0;
    const { error } = await supabase.from('site_prices').insert({ site_id: siteId, sort: nextSort });
    if (error) { onError(`추가 실패: ${error.message}`); return; }
    await load();
  };

  const remove = async (row: PriceRow) => {
    if (!confirm('이 행을 삭제하시겠습니까?')) return;
    const { error } = await supabase.from('site_prices').delete().eq('id', row.id);
    if (error) { onError(`삭제 실패: ${error.message}`); return; }
    await load();
  };

  const move = async (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= rows.length) return;
    const a = rows[idx], b = rows[target];
    const next = [...rows];
    [next[idx], next[target]] = [next[target], next[idx]];
    setRows(next);
    await Promise.all([
      supabase.from('site_prices').update({ sort: b.sort }).eq('id', a.id),
      supabase.from('site_prices').update({ sort: a.sort }).eq('id', b.id),
    ]);
  };

  const updateField = async (row: PriceRow, patch: Partial<Pick<PriceRow, 'type_name' | 'floor_label' | 'range_text'>>): Promise<boolean> => {
    const { error } = await supabase.from('site_prices').update(patch).eq('id', row.id);
    if (error) { onError(`저장 실패: ${error.message}`); return false; }
    onError(null);
    setRows(prev => prev.map(r => r.id === row.id ? { ...r, ...patch } : r));
    return true;
  };

  const updateExact = async (row: PriceRow, raw: string): Promise<boolean> => {
    const amount = raw.trim() ? parseInt(raw.replace(/[^0-9]/g, ''), 10) : null;
    const { error } = await supabase.from('site_price_exact').upsert({ price_id: row.id, exact_amount: amount });
    if (error) { onError(`정확한 금액 저장 실패: ${error.message}`); return false; }
    onError(null);
    setRows(prev => prev.map(r => r.id === row.id ? { ...r, exact_amount: amount } : r));
    return true;
  };

  if (loading) return <p style={{ color: '#aaa', fontSize: '13px' }}>불러오는 중...</p>;

  return (
    <div>
      {rows.map((row, idx) => (
        <div key={row.id} style={{ border: '1px solid #e0e0e0', borderRadius: '8px', padding: '12px', marginBottom: '10px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '8px', marginBottom: '8px' }}>
            <div>
              <div style={{ fontSize: '11px', color: '#999', marginBottom: '3px' }}>타입명</div>
              <AutoField value={row.type_name ?? ''} commit={v => updateField(row, { type_name: v || null })} placeholder="예: 29㎡형" />
            </div>
            <div>
              <div style={{ fontSize: '11px', color: '#999', marginBottom: '3px' }}>층</div>
              <AutoField value={row.floor_label ?? ''} commit={v => updateField(row, { floor_label: v || null })} placeholder="예: 3~5층" />
            </div>
            <div>
              <div style={{ fontSize: '11px', color: '#999', marginBottom: '3px' }}>공개 범위 문구</div>
              <AutoField value={row.range_text ?? ''} commit={v => updateField(row, { range_text: v || null })} placeholder="예: 약 3억 중반" />
            </div>
          </div>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'flex-end' }}>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: '11px', color: '#c0392b', marginBottom: '3px' }}>정확한 금액(만원) — 방문자에게 공개되지 않습니다</div>
              <AutoField type="number" value={row.exact_amount != null ? String(row.exact_amount) : ''} commit={v => updateExact(row, v)} placeholder="관리자만 조회 가능" />
            </div>
            <button onClick={() => move(idx, -1)} disabled={idx === 0} style={moveBtnSt}>▲</button>
            <button onClick={() => move(idx, 1)} disabled={idx === rows.length - 1} style={moveBtnSt}>▼</button>
            <button onClick={() => remove(row)} style={{ ...moveBtnSt, color: '#c0392b' }}>삭제</button>
          </div>
        </div>
      ))}
      <button onClick={add} style={{ width: '100%', padding: '10px', fontSize: '13px', fontWeight: 700, color: '#c47c30', background: '#fff', border: '1px dashed #c47c30', borderRadius: '6px', cursor: 'pointer' }}>
        + 분양가 행 추가
      </button>
    </div>
  );
}

const moveBtnSt: React.CSSProperties = {
  height: '36px', padding: '0 8px', fontSize: '12px', border: '1px solid #ddd', borderRadius: '6px', background: '#fff', color: '#666', cursor: 'pointer', flexShrink: 0,
};
