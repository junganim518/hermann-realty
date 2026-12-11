'use client';

import { useEffect, useState } from 'react';
import {
  DndContext, closestCenter, PointerSensor, TouchSensor, useSensor, useSensors, type DragEndEvent,
} from '@dnd-kit/core';
import { SortableContext, arrayMove, verticalListSortingStrategy, useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';

export type FieldDef = {
  key: string;
  label: string;
  placeholder?: string;
  type?: 'text' | 'textarea' | 'select';
  options?: { value: string; label: string }[];
};

function Row<T extends Record<string, any>>({
  id, row, idx, fields, onChange, onBlurCommit, onRemove,
}: {
  id: string;
  row: T;
  idx: number;
  fields: FieldDef[];
  onChange: (idx: number, key: string, value: string, autoCommit?: boolean) => void;
  onBlurCommit: () => void;
  onRemove: (idx: number) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });
  const lineFields = fields.filter(f => f.type !== 'textarea');
  const textareaFields = fields.filter(f => f.type === 'textarea');

  const style: React.CSSProperties = {
    background: '#fafafa', border: '1px solid #eee', borderRadius: '6px', padding: '8px', marginBottom: '6px',
    transform: CSS.Transform.toString(transform), transition,
    opacity: isDragging ? 0.6 : 1, boxShadow: isDragging ? '0 6px 16px rgba(0,0,0,0.2)' : undefined, zIndex: isDragging ? 1 : undefined,
    position: 'relative',
  };

  return (
    <div ref={setNodeRef} style={style}>
      <div className="afe-row">
        <span {...attributes} {...listeners} aria-label="순서 변경 손잡이" className="afe-handle" style={{ cursor: isDragging ? 'grabbing' : 'grab', touchAction: 'none' }}>⠿</span>
        <div className="afe-fields">
          {lineFields.map(f => (
            <div key={f.key} className={f.type === 'select' ? 'afe-field afe-field-select' : 'afe-field'}>
              {fields.length > 1 && <div className="afe-field-label">{f.label}</div>}
              {f.type === 'select' ? (
                <select
                  className="sp-field afe-select-compact"
                  value={row[f.key] ?? ''}
                  onChange={e => onChange(idx, f.key, e.target.value, true)}
                >
                  <option value="">선택 안 함</option>
                  {(f.options ?? []).map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              ) : (
                <input
                  type="text"
                  className="sp-field"
                  value={row[f.key] ?? ''}
                  onChange={e => onChange(idx, f.key, e.target.value)}
                  onBlur={onBlurCommit}
                  placeholder={f.placeholder}
                  style={{ width: '100%', boxSizing: 'border-box' }}
                />
              )}
            </div>
          ))}
        </div>
        <button type="button" onClick={() => onRemove(idx)} className="afe-del" aria-label="삭제">✕</button>
      </div>
      {textareaFields.map(f => (
        <div key={f.key} className="afe-textarea-wrap">
          {fields.length > 1 && <div className="afe-field-label">{f.label}</div>}
          <textarea
            className="sp-field"
            value={row[f.key] ?? ''}
            onChange={e => onChange(idx, f.key, e.target.value)}
            onBlur={onBlurCommit}
            placeholder={f.placeholder}
            rows={2}
            style={{ width: '100%', boxSizing: 'border-box', resize: 'vertical' }}
          />
        </div>
      ))}
    </div>
  );
}

// chips/stats/core_items/overview_items/lease_items/location_items/faqs 공용 행 편집기 —
// 행 추가/삭제/드래그 순서 변경 지원. 텍스트 입력은 blur 시 전체 배열을 한 번에 저장,
// select는 변경 즉시 저장(AutoField와 같은 blur-commit 원칙, select는 Enter/blur 개념이 없어 즉시 반영).
// 순서 자체가 저장 단위(onSave로 넘기는 배열의 순서)라 드래그 드롭 시 onSave(reordered)만 호출하면 됨.
export default function ArrayFieldEditor<T extends Record<string, any>>({
  items, fields, emptyItem, onSave, addLabel = '+ 추가', renderLabel, onRowsChange,
}: {
  items: T[];
  fields: FieldDef[];
  emptyItem: T;
  onSave: (items: T[]) => Promise<boolean> | void;
  addLabel?: string;
  renderLabel?: (item: T, index: number) => string;
  onRowsChange?: (rows: T[]) => void; // 탭 점(●) 표시용 — 저장 전 현재 행 상태를 부모에 실시간 보고
}) {
  const [rows, setRows] = useState<T[]>(items);
  useEffect(() => { setRows(items); }, [items]);
  useEffect(() => { onRowsChange?.(rows); }, [rows]);

  // dnd-kit은 안정적인 id 문자열이 필요 — 배열 자체엔 id가 없어 인덱스 기반 키를 만들어 사용
  const [rowKeys, setRowKeys] = useState<string[]>(() => rows.map((_, i) => `k${i}`));
  useEffect(() => {
    setRowKeys(prev => {
      if (prev.length === rows.length) return prev;
      if (rows.length > prev.length) return [...prev, ...Array.from({ length: rows.length - prev.length }, (_, i) => `k${prev.length + i}-${Date.now()}`)];
      return prev.slice(0, rows.length);
    });
  }, [rows.length]);

  const handleChange = (idx: number, key: string, value: string, autoCommit?: boolean) => {
    const next = rows.map((r, i) => (i === idx ? { ...r, [key]: value } : r));
    setRows(next);
    if (autoCommit) onSave(next);
  };

  const commitCurrent = () => onSave(rows);

  const remove = (idx: number) => {
    const next = rows.filter((_, i) => i !== idx);
    setRowKeys(keys => keys.filter((_, i) => i !== idx));
    setRows(next);
    onSave(next);
  };

  const add = () => {
    setRowKeys(keys => [...keys, `k${keys.length}-${Date.now()}`]);
    const next = [...rows, { ...emptyItem }];
    setRows(next);
    onSave(next);
  };

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 0, tolerance: 5 } })
  );

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = rowKeys.indexOf(active.id as string);
    const newIndex = rowKeys.indexOf(over.id as string);
    if (oldIndex === -1 || newIndex === -1) return;
    const reorderedRows = arrayMove(rows, oldIndex, newIndex);
    const reorderedKeys = arrayMove(rowKeys, oldIndex, newIndex);
    setRows(reorderedRows);
    setRowKeys(reorderedKeys);
    onSave(reorderedRows);
  };

  return (
    <div>
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
        <SortableContext items={rowKeys} strategy={verticalListSortingStrategy}>
          {rows.map((row, idx) => (
            <Row key={rowKeys[idx] ?? idx} id={rowKeys[idx] ?? `k${idx}`} row={row} idx={idx} fields={fields} onChange={handleChange} onBlurCommit={commitCurrent} onRemove={remove} />
          ))}
        </SortableContext>
      </DndContext>
      <button type="button" onClick={add} style={addBtnSt}>{addLabel}</button>
    </div>
  );
}

const addBtnSt: React.CSSProperties = {
  width: '100%', padding: '8px', fontSize: '13px', fontWeight: 600, color: '#c47c30',
  background: '#fff', border: '1px dashed #c47c30', borderRadius: '6px', cursor: 'pointer',
};
