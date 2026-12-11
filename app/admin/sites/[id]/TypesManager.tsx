'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { uploadImage } from '@/lib/uploadImage';
import AutoField from './AutoField';
import ArrayFieldEditor from './ArrayFieldEditor';
import {
  DndContext, closestCenter, PointerSensor, TouchSensor, useSensor, useSensors, type DragEndEvent,
} from '@dnd-kit/core';
import { SortableContext, arrayMove, verticalListSortingStrategy, useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';

type SiteType = {
  id: string;
  site_id: string;
  name: string | null;
  unit_count: number | null;
  area_rows: { label: string; value: string }[];
  plan_image_1: string | null;
  plan_image_2: string | null;
  plan_caption_1: string | null;
  plan_caption_2: string | null;
  sort: number;
};

function PlanImageSlot({
  label, imageUrl, caption, uploading, onUpload, onCaptionCommit, onRemove,
}: {
  label: string;
  imageUrl: string | null;
  caption: string | null;
  uploading: boolean;
  onUpload: (file: File) => void;
  onCaptionCommit: (v: string) => Promise<boolean>;
  onRemove: () => void;
}) {
  return (
    <div style={{ flex: 1, minWidth: '180px' }}>
      <div style={{ fontSize: '11px', color: '#999', marginBottom: '4px' }}>{label}</div>
      {imageUrl ? (
        <div style={{ position: 'relative', marginBottom: '6px' }}>
          <img src={imageUrl} alt="" style={{ width: '100%', aspectRatio: '4/3', objectFit: 'cover', borderRadius: '6px', display: 'block' }} />
          <button onClick={onRemove} style={{ position: 'absolute', top: '4px', right: '4px', width: '24px', height: '24px', borderRadius: '50%', border: 'none', background: 'rgba(0,0,0,0.5)', color: '#fff', cursor: 'pointer' }}>✕</button>
        </div>
      ) : (
        <label style={{ border: '2px dashed #ddd', borderRadius: '6px', aspectRatio: '4/3', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#aaa', fontSize: '12px', cursor: 'pointer', marginBottom: '6px' }}>
          {uploading ? '업로드 중...' : '+ 이미지'}
          <input type="file" accept="image/*" disabled={uploading} style={{ display: 'none' }} onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onUpload(f); }} />
        </label>
      )}
      <AutoField value={caption ?? ''} commit={onCaptionCommit} placeholder="캡션 (분양완료 시 끝에 (분양완료))" />
    </div>
  );
}

function isTypeFilled(t: SiteType): boolean {
  const hasText = (v: unknown) => typeof v === 'string' && v.trim().length > 0;
  return hasText(t.name) || t.unit_count != null || !!t.plan_image_1 || !!t.plan_image_2
    || t.area_rows.some(r => hasText(r.label) || hasText(r.value));
}

function SortableTypeCard({
  t, idx, total, uploadingKey, onUpdateField, onUpload, onRemoveType,
}: {
  t: SiteType;
  idx: number;
  total: number;
  uploadingKey: string | null;
  onUpdateField: (t: SiteType, patch: Partial<SiteType>) => Promise<boolean>;
  onUpload: (t: SiteType, slot: 1 | 2, file: File) => void;
  onRemoveType: (t: SiteType) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: t.id });
  const style: React.CSSProperties = {
    border: '1px solid #e0e0e0', borderRadius: '8px', padding: '14px', marginBottom: '12px', background: '#fff',
    transform: CSS.Transform.toString(transform), transition,
    opacity: isDragging ? 0.6 : 1, boxShadow: isDragging ? '0 6px 16px rgba(0,0,0,0.2)' : undefined, zIndex: isDragging ? 1 : undefined,
  };

  return (
    <div ref={setNodeRef} style={style}>
      <div style={{ display: 'flex', gap: '8px', marginBottom: '10px', alignItems: 'flex-end' }}>
        <span {...attributes} {...listeners} aria-label="순서 변경 손잡이" style={{ cursor: isDragging ? 'grabbing' : 'grab', touchAction: 'none', fontSize: '16px', color: '#bbb', padding: '0 2px 8px 0', flexShrink: 0 }}>⠿</span>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: '11px', color: '#999', marginBottom: '3px' }}>타입명</div>
          <AutoField value={t.name ?? ''} commit={v => onUpdateField(t, { name: v })} placeholder="예: 29㎡형" />
        </div>
        <div style={{ width: '90px' }}>
          <div style={{ fontSize: '11px', color: '#999', marginBottom: '3px' }}>세대수</div>
          <AutoField type="number" value={t.unit_count != null ? String(t.unit_count) : ''} commit={v => onUpdateField(t, { unit_count: v ? parseInt(v, 10) : null })} placeholder="0" />
        </div>
        <button onClick={() => onRemoveType(t)} style={{ ...moveBtnSt, color: '#c0392b' }}>삭제</button>
      </div>

      <div style={{ display: 'flex', gap: '10px', marginBottom: '12px' }}>
        <PlanImageSlot
          label="평면도 1 (1층 등)"
          imageUrl={t.plan_image_1}
          caption={t.plan_caption_1}
          uploading={uploadingKey === `${t.id}-1`}
          onUpload={f => onUpload(t, 1, f)}
          onCaptionCommit={v => onUpdateField(t, { plan_caption_1: v || null })}
          onRemove={() => onUpdateField(t, { plan_image_1: null })}
        />
        <PlanImageSlot
          label="평면도 2 (복층 등, 선택)"
          imageUrl={t.plan_image_2}
          caption={t.plan_caption_2}
          uploading={uploadingKey === `${t.id}-2`}
          onUpload={f => onUpload(t, 2, f)}
          onCaptionCommit={v => onUpdateField(t, { plan_caption_2: v || null })}
          onRemove={() => onUpdateField(t, { plan_image_2: null })}
        />
      </div>

      <div style={{ fontSize: '11px', color: '#999', marginBottom: '6px' }}>면적 구성 (예: 전용면적 / 29.09㎡)</div>
      <ArrayFieldEditor
        items={t.area_rows}
        fields={[{ key: 'label', label: '항목', placeholder: '전용면적' }, { key: 'value', label: '값', placeholder: '29.09㎡' }]}
        emptyItem={{ label: '', value: '' }}
        onSave={rows => onUpdateField(t, { area_rows: rows as any })}
        addLabel="+ 면적 항목 추가"
      />
    </div>
  );
}

export default function TypesManager({ siteId, onError, onFilledChange }: { siteId: string; onError: (msg: string | null) => void; onFilledChange?: (filled: boolean) => void }) {
  const [types, setTypes] = useState<SiteType[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);

  const load = async () => {
    const { data, error } = await supabase.from('site_types').select('*').eq('site_id', siteId).order('sort');
    if (error) { onError(`타입 목록을 불러오지 못했습니다: ${error.message}`); setLoading(false); return; }
    setTypes(((data ?? []) as any[]).map(t => ({ ...t, area_rows: Array.isArray(t.area_rows) ? t.area_rows : [] })));
    setLoading(false);
  };

  useEffect(() => { load(); }, [siteId]);
  useEffect(() => { onFilledChange?.(types.some(isTypeFilled)); }, [types]);

  const addType = async () => {
    const nextSort = types.length > 0 ? Math.max(...types.map(t => t.sort)) + 1 : 0;
    const { error } = await supabase.from('site_types').insert({ site_id: siteId, name: '', sort: nextSort, area_rows: [] });
    if (error) { onError(`타입 추가 실패: ${error.message}`); return; }
    await load();
  };

  const removeType = async (t: SiteType) => {
    if (!confirm('이 타입을 삭제하시겠습니까?')) return;
    const { error } = await supabase.from('site_types').delete().eq('id', t.id);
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
    const oldIndex = types.findIndex(t => t.id === active.id);
    const newIndex = types.findIndex(t => t.id === over.id);
    if (oldIndex === -1 || newIndex === -1) return;
    const previous = types;
    const reordered = arrayMove(types, oldIndex, newIndex);
    setTypes(reordered);
    onError(null);
    try {
      const results = await Promise.all(
        reordered.map((t, i) => (t.sort === i ? Promise.resolve({ error: null }) : supabase.from('site_types').update({ sort: i }).eq('id', t.id)))
      );
      const failed = results.find((r: any) => r.error);
      if (failed?.error) throw failed.error;
      setTypes(reordered.map((t, i) => ({ ...t, sort: i })));
    } catch (err: any) {
      setTypes(previous);
      onError(`순서 변경 저장 실패: ${err?.message ?? err}`);
    }
  };

  const updateField = async (t: SiteType, patch: Partial<SiteType>): Promise<boolean> => {
    const { error } = await supabase.from('site_types').update(patch).eq('id', t.id);
    if (error) { onError(`저장 실패: ${error.message}`); return false; }
    onError(null);
    setTypes(prev => prev.map(x => x.id === t.id ? { ...x, ...patch } : x));
    return true;
  };

  const handleUpload = async (t: SiteType, slot: 1 | 2, file: File) => {
    const key = `${t.id}-${slot}`;
    setUploadingKey(key);
    try {
      const url = await uploadImage(file, `sites/${siteId}/types`);
      await updateField(t, slot === 1 ? { plan_image_1: url } : { plan_image_2: url });
    } catch (err: any) {
      onError(`이미지 업로드 실패: ${err?.message ?? err}`);
    } finally {
      setUploadingKey(null);
    }
  };

  if (loading) return <p style={{ color: '#aaa', fontSize: '13px' }}>불러오는 중...</p>;

  return (
    <div>
      {types.length > 0 && (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          <SortableContext items={types.map(t => t.id)} strategy={verticalListSortingStrategy}>
            {types.map((t, idx) => (
              <SortableTypeCard key={t.id} t={t} idx={idx} total={types.length} uploadingKey={uploadingKey} onUpdateField={updateField} onUpload={handleUpload} onRemoveType={removeType} />
            ))}
          </SortableContext>
        </DndContext>
      )}
      <button onClick={addType} style={{ width: '100%', padding: '12px', fontSize: '13px', fontWeight: 700, color: '#c47c30', background: '#fff', border: '1px dashed #c47c30', borderRadius: '8px', cursor: 'pointer' }}>
        + 타입 추가
      </button>
    </div>
  );
}

const moveBtnSt: React.CSSProperties = {
  height: '36px', padding: '0 8px', fontSize: '12px', border: '1px solid #ddd', borderRadius: '6px', background: '#fff', color: '#666', cursor: 'pointer', flexShrink: 0,
};
