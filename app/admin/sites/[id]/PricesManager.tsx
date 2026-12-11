'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import AutoField from './AutoField';
import {
  DndContext, closestCenter, PointerSensor, TouchSensor, useSensor, useSensors, type DragEndEvent,
} from '@dnd-kit/core';
import { SortableContext, arrayMove, verticalListSortingStrategy, useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';

type PriceRow = {
  id: string;
  site_id: string;
  type_name: string | null;
  floor_label: string | null;
  range_text: string | null;
  sort: number;
  exact_amount: number | null;
};

function isPriceRowFilled(r: PriceRow): boolean {
  const hasText = (v: unknown) => typeof v === 'string' && v.trim().length > 0;
  return hasText(r.type_name) || hasText(r.floor_label) || hasText(r.range_text) || r.exact_amount != null;
}

function SortablePriceRow({
  row, onUpdateField, onUpdateExact, onRemove,
}: {
  row: PriceRow;
  onUpdateField: (row: PriceRow, patch: Partial<Pick<PriceRow, 'type_name' | 'floor_label' | 'range_text'>>) => Promise<boolean>;
  onUpdateExact: (row: PriceRow, raw: string) => Promise<boolean>;
  onRemove: (row: PriceRow) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: row.id });
  const style: React.CSSProperties = {
    border: '1px solid #e0e0e0', borderRadius: '8px', padding: '10px', marginBottom: '8px', background: '#fff',
    transform: CSS.Transform.toString(transform), transition,
    opacity: isDragging ? 0.6 : 1, boxShadow: isDragging ? '0 6px 16px rgba(0,0,0,0.2)' : undefined, zIndex: isDragging ? 1 : undefined,
  };

  return (
    <div ref={setNodeRef} style={style}>
      <div className="pm-row">
        <span {...attributes} {...listeners} aria-label="순서 변경 손잡이" style={{ cursor: isDragging ? 'grabbing' : 'grab', touchAction: 'none', fontSize: '16px', color: '#bbb', flexShrink: 0, alignSelf: 'center' }}>⠿</span>
        <div className="pm-field">
          <div style={{ fontSize: '11px', color: '#999', marginBottom: '3px' }}>타입명</div>
          <AutoField value={row.type_name ?? ''} commit={v => onUpdateField(row, { type_name: v || null })} placeholder="예: 29㎡형" />
        </div>
        <div className="pm-field">
          <div style={{ fontSize: '11px', color: '#999', marginBottom: '3px' }}>층</div>
          <AutoField value={row.floor_label ?? ''} commit={v => onUpdateField(row, { floor_label: v || null })} placeholder="예: 3~5층" />
        </div>
        <div className="pm-field">
          <div style={{ fontSize: '11px', color: '#999', marginBottom: '3px' }}>공개 범위 문구</div>
          <AutoField value={row.range_text ?? ''} commit={v => onUpdateField(row, { range_text: v || null })} placeholder="예: 약 3억 중반" />
        </div>
        <div className="pm-field">
          <div style={{ fontSize: '11px', color: '#c0392b', marginBottom: '3px' }}>정확한 금액(만원) — 비공개</div>
          <AutoField type="number" value={row.exact_amount != null ? String(row.exact_amount) : ''} commit={v => onUpdateExact(row, v)} placeholder="관리자만 조회" />
        </div>
        <button onClick={() => onRemove(row)} style={{ ...moveBtnSt, color: '#c0392b', alignSelf: 'center' }}>삭제</button>
      </div>
    </div>
  );
}

export default function PricesManager({ siteId, onError, onFilledChange }: { siteId: string; onError: (msg: string | null) => void; onFilledChange?: (filled: boolean) => void }) {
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
  useEffect(() => { onFilledChange?.(rows.some(isPriceRowFilled)); }, [rows]);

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

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 0, tolerance: 5 } })
  );

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = rows.findIndex(r => r.id === active.id);
    const newIndex = rows.findIndex(r => r.id === over.id);
    if (oldIndex === -1 || newIndex === -1) return;
    const previous = rows;
    const reordered = arrayMove(rows, oldIndex, newIndex);
    setRows(reordered);
    onError(null);
    try {
      const results = await Promise.all(
        reordered.map((r, i) => (r.sort === i ? Promise.resolve({ error: null }) : supabase.from('site_prices').update({ sort: i }).eq('id', r.id)))
      );
      const failed = results.find((r: any) => r.error);
      if (failed?.error) throw failed.error;
      setRows(reordered.map((r, i) => ({ ...r, sort: i })));
    } catch (err: any) {
      setRows(previous);
      onError(`순서 변경 저장 실패: ${err?.message ?? err}`);
    }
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
      {rows.length > 0 && (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          <SortableContext items={rows.map(r => r.id)} strategy={verticalListSortingStrategy}>
            {rows.map(row => (
              <SortablePriceRow key={row.id} row={row} onUpdateField={updateField} onUpdateExact={updateExact} onRemove={remove} />
            ))}
          </SortableContext>
        </DndContext>
      )}
      <button onClick={add} style={{ width: '100%', padding: '10px', fontSize: '13px', fontWeight: 700, color: '#c47c30', background: '#fff', border: '1px dashed #c47c30', borderRadius: '6px', cursor: 'pointer' }}>
        + 분양가 행 추가
      </button>
    </div>
  );
}

const moveBtnSt: React.CSSProperties = {
  height: '36px', padding: '0 8px', fontSize: '12px', border: '1px solid #ddd', borderRadius: '6px', background: '#fff', color: '#666', cursor: 'pointer', flexShrink: 0,
};
