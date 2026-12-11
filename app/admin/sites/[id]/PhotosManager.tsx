'use client';

import { useEffect, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { uploadImage } from '@/lib/uploadImage';
import {
  DndContext, closestCenter, PointerSensor, TouchSensor, useSensor, useSensors, type DragEndEvent,
} from '@dnd-kit/core';
import { SortableContext, arrayMove, rectSortingStrategy, useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';

type Photo = { id: string; site_id: string; image_url: string; label: string | null; is_image_cut: boolean; sort: number };

function SortablePhotoCard({
  photo, index, onDelete, onUpdateField,
}: {
  photo: Photo;
  index: number;
  onDelete: (photo: Photo) => void;
  onUpdateField: (photo: Photo, patch: Partial<Photo>) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: photo.id });
  const [labelDraft, setLabelDraft] = useState(photo.label ?? '');
  useEffect(() => { setLabelDraft(photo.label ?? ''); }, [photo.label]);

  const style: React.CSSProperties = {
    position: 'relative', borderRadius: '10px', overflow: 'hidden', background: '#fff', border: '1px solid #eee',
    display: 'flex', flexDirection: 'column', transform: CSS.Transform.toString(transform), transition,
    opacity: isDragging ? 0.6 : 1, boxShadow: isDragging ? '0 6px 16px rgba(0,0,0,0.25)' : undefined, zIndex: isDragging ? 1 : undefined,
  };

  return (
    <div ref={setNodeRef} style={style}>
      <div style={{ position: 'relative', aspectRatio: '4 / 3', background: '#f3f4f6', flexShrink: 0 }}>
        <img src={photo.image_url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
        <span {...attributes} {...listeners} aria-label="순서 변경 손잡이" style={{
          position: 'absolute', top: '4px', left: '4px', width: '26px', height: '26px', borderRadius: '50%',
          background: 'rgba(0,0,0,0.5)', color: '#fff', fontSize: '15px', lineHeight: 1,
          display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'grab', touchAction: 'none',
        }}>⠿</span>
        {index === 0 && (
          <span style={{ position: 'absolute', top: '4px', right: '4px', background: '#c47c30', color: '#fff', fontSize: '10px', fontWeight: 700, padding: '2px 6px', borderRadius: '4px' }}>대표</span>
        )}
        <button onClick={() => onDelete(photo)} aria-label="삭제" style={{
          position: 'absolute', bottom: '4px', right: '4px', width: '26px', height: '26px', borderRadius: '50%',
          border: 'none', background: 'rgba(0,0,0,0.5)', color: '#fff', fontSize: '13px', cursor: 'pointer',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>✕</button>
      </div>
      <div style={{ padding: '8px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
        <input
          type="text"
          value={labelDraft}
          onChange={e => setLabelDraft(e.target.value.slice(0, 40))}
          onBlur={() => { if (labelDraft !== (photo.label ?? '')) onUpdateField(photo, { label: labelDraft || null }); }}
          placeholder="이름표(선택, 최대 40자)"
          maxLength={40}
          style={{ width: '100%', height: '30px', fontSize: '12px', border: '1px solid #ddd', borderRadius: '5px', padding: '0 8px', boxSizing: 'border-box' }}
        />
        <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', color: '#666', cursor: 'pointer' }}>
          <input type="checkbox" checked={photo.is_image_cut} onChange={e => onUpdateField(photo, { is_image_cut: e.target.checked })} />
          이미지컷
        </label>
      </div>
    </div>
  );
}

export default function PhotosManager({ siteId, onError, onFilledChange }: { siteId: string; onError: (msg: string | null) => void; onFilledChange?: (filled: boolean) => void }) {
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<{ current: number; total: number } | null>(null);

  const load = async () => {
    const { data, error } = await supabase.from('site_photos').select('*').eq('site_id', siteId).order('sort');
    if (error) { onError(`사진 목록을 불러오지 못했습니다: ${error.message}`); setLoading(false); return; }
    setPhotos((data ?? []) as Photo[]);
    setLoading(false);
  };

  useEffect(() => { load(); }, [siteId]);
  useEffect(() => { onFilledChange?.(photos.length > 0); }, [photos]);

  const handleUpload = async (files: File[]) => {
    if (files.length === 0) return;
    onError(null);
    setUploading(true);
    setUploadProgress({ current: 0, total: files.length });
    let nextSort = photos.length > 0 ? Math.max(...photos.map(p => p.sort)) + 1 : 0;

    for (let i = 0; i < files.length; i++) {
      setUploadProgress({ current: i + 1, total: files.length });
      try {
        const url = await uploadImage(files[i], `sites/${siteId}/photos`);
        const { error } = await supabase.from('site_photos').insert({ site_id: siteId, image_url: url, sort: nextSort });
        if (error) throw error;
        nextSort++;
      } catch (err: any) {
        onError(`업로드 실패: ${files[i].name} — ${err?.message ?? err}`);
      }
    }
    setUploading(false);
    setUploadProgress(null);
    await load();
  };

  const handleDelete = async (photo: Photo) => {
    if (!confirm('이 사진을 삭제하시겠습니까?')) return;
    try {
      const path = new URL(photo.image_url).pathname.replace(/^\//, '');
      const { data: { session } } = await supabase.auth.getSession();
      await fetch('/api/delete-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {}) },
        body: JSON.stringify({ path }),
      });
    } catch (err) {
      console.error('[현장 사진] R2 삭제 실패:', err);
    }
    const { error } = await supabase.from('site_photos').delete().eq('id', photo.id);
    if (error) { onError(`삭제 실패: ${error.message}`); return; }
    await load();
  };

  const handleUpdateField = async (photo: Photo, patch: Partial<Photo>) => {
    setPhotos(prev => prev.map(p => p.id === photo.id ? { ...p, ...patch } : p));
    const { error } = await supabase.from('site_photos').update(patch).eq('id', photo.id);
    if (error) { onError(`저장 실패: ${error.message}`); return; }
    onError(null);
  };

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 0, tolerance: 5 } })
  );

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = photos.findIndex(p => p.id === active.id);
    const newIndex = photos.findIndex(p => p.id === over.id);
    if (oldIndex === -1 || newIndex === -1) return;

    const previous = photos;
    const reordered = arrayMove(photos, oldIndex, newIndex);
    setPhotos(reordered);
    onError(null);
    try {
      const results = await Promise.all(
        reordered.map((p, i) => (p.sort === i ? Promise.resolve({ error: null }) : supabase.from('site_photos').update({ sort: i }).eq('id', p.id)))
      );
      const failed = results.find((r: any) => r.error);
      if (failed?.error) throw failed.error;
      setPhotos(reordered.map((p, i) => ({ ...p, sort: i })));
    } catch (err: any) {
      setPhotos(previous);
      onError(`순서 변경 저장 실패: ${err?.message ?? err}`);
    }
  };

  return (
    <div>
      <label style={{ display: 'block', marginBottom: '12px' }}>
        <div style={{ border: '2px dashed #ddd', borderRadius: '8px', padding: '18px', textAlign: 'center', cursor: uploading ? 'not-allowed' : 'pointer', color: '#888', fontSize: '13px' }}>
          {uploading && uploadProgress ? `업로드 중... (${uploadProgress.current}/${uploadProgress.total})` : '+ 사진 올리기 (여러 장 선택 가능)'}
        </div>
        <input type="file" accept="image/*" multiple disabled={uploading} onChange={e => { const files = Array.from(e.target.files ?? []); e.target.value = ''; handleUpload(files); }} style={{ display: 'none' }} />
      </label>

      {loading ? (
        <p style={{ textAlign: 'center', color: '#aaa', padding: '20px' }}>불러오는 중...</p>
      ) : photos.length === 0 ? (
        <p style={{ textAlign: 'center', color: '#aaa', padding: '20px' }}>등록된 사진이 없습니다.</p>
      ) : (
        <>
          <p style={{ fontSize: '12px', color: '#999', margin: '0 0 10px' }}>⠿ 손잡이를 잡고 끌어서 순서를 바꿉니다. 1번째 사진이 대표(큰) 사진입니다.</p>
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
            <SortableContext items={photos.map(p => p.id)} strategy={rectSortingStrategy}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: '10px' }}>
                {photos.map((p, i) => (
                  <SortablePhotoCard key={p.id} photo={p} index={i} onDelete={handleDelete} onUpdateField={handleUpdateField} />
                ))}
              </div>
            </SortableContext>
          </DndContext>
        </>
      )}
    </div>
  );
}
