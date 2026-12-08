'use client';

import { useEffect, useState } from 'react';

export type FieldDef = {
  key: string;
  label: string;
  placeholder?: string;
  type?: 'text' | 'textarea' | 'select';
  options?: { value: string; label: string }[];
};

// chips/stats/core_items/overview_items/lease_items/location_items/faqs 공용 행 편집기 —
// 행 추가/삭제/순서 변경(위·아래 버튼) 지원. 텍스트 입력은 blur 시 전체 배열을 한 번에 저장,
// select는 변경 즉시 저장(AutoField와 같은 blur-commit 원칙, select는 Enter/blur 개념이 없어 즉시 반영).
export default function ArrayFieldEditor<T extends Record<string, any>>({
  items, fields, emptyItem, onSave, addLabel = '+ 추가', renderLabel,
}: {
  items: T[];
  fields: FieldDef[];
  emptyItem: T;
  onSave: (items: T[]) => Promise<boolean> | void;
  addLabel?: string;
  renderLabel?: (item: T, index: number) => string;
}) {
  const [rows, setRows] = useState<T[]>(items);
  useEffect(() => { setRows(items); }, [items]);

  const handleChange = (idx: number, key: string, value: string, autoCommit?: boolean) => {
    const next = rows.map((r, i) => (i === idx ? { ...r, [key]: value } : r));
    setRows(next);
    if (autoCommit) onSave(next);
  };

  const commitCurrent = () => onSave(rows);

  const remove = (idx: number) => {
    const next = rows.filter((_, i) => i !== idx);
    setRows(next);
    onSave(next);
  };

  const move = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= rows.length) return;
    const next = [...rows];
    [next[idx], next[target]] = [next[target], next[idx]];
    setRows(next);
    onSave(next);
  };

  const add = () => {
    const next = [...rows, { ...emptyItem }];
    setRows(next);
    onSave(next);
  };

  return (
    <div>
      {rows.map((row, idx) => (
        <div key={idx} style={{ display: 'flex', gap: '8px', alignItems: 'flex-start', marginBottom: '8px', padding: '10px', background: '#fafafa', border: '1px solid #eee', borderRadius: '6px' }}>
          <span style={{ fontSize: '11px', color: '#aaa', paddingTop: '8px', width: '16px', flexShrink: 0 }}>{idx + 1}</span>
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {fields.map(f => (
              <div key={f.key}>
                {fields.length > 1 && <div style={{ fontSize: '11px', color: '#999', marginBottom: '2px' }}>{f.label}</div>}
                {f.type === 'textarea' ? (
                  <textarea
                    className="sp-field"
                    value={row[f.key] ?? ''}
                    onChange={e => handleChange(idx, f.key, e.target.value)}
                    onBlur={commitCurrent}
                    placeholder={f.placeholder}
                    rows={2}
                    style={{ width: '100%', boxSizing: 'border-box', resize: 'vertical' }}
                  />
                ) : f.type === 'select' ? (
                  <select
                    className="sp-field"
                    value={row[f.key] ?? ''}
                    onChange={e => handleChange(idx, f.key, e.target.value, true)}
                    style={{ width: '100%', boxSizing: 'border-box' }}
                  >
                    <option value="">선택 안 함</option>
                    {(f.options ?? []).map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                ) : (
                  <input
                    type="text"
                    className="sp-field"
                    value={row[f.key] ?? ''}
                    onChange={e => handleChange(idx, f.key, e.target.value)}
                    onBlur={commitCurrent}
                    placeholder={f.placeholder}
                    style={{ width: '100%', boxSizing: 'border-box' }}
                  />
                )}
              </div>
            ))}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', flexShrink: 0 }}>
            <button type="button" onClick={() => move(idx, -1)} disabled={idx === 0} style={iconBtnSt}>▲</button>
            <button type="button" onClick={() => move(idx, 1)} disabled={idx === rows.length - 1} style={iconBtnSt}>▼</button>
            <button type="button" onClick={() => remove(idx)} style={{ ...iconBtnSt, color: '#c0392b' }}>✕</button>
          </div>
        </div>
      ))}
      <button type="button" onClick={add} style={addBtnSt}>{addLabel}</button>
    </div>
  );
}

const iconBtnSt: React.CSSProperties = {
  width: '26px', height: '22px', fontSize: '11px', border: '1px solid #ddd', borderRadius: '4px',
  background: '#fff', color: '#666', cursor: 'pointer',
};

const addBtnSt: React.CSSProperties = {
  width: '100%', padding: '10px', fontSize: '13px', fontWeight: 600, color: '#c47c30',
  background: '#fff', border: '1px dashed #c47c30', borderRadius: '6px', cursor: 'pointer',
};
