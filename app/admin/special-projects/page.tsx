'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { triggerPrecentRevalidate } from '@/lib/triggerPrecentRevalidate';

type Project = {
  id: string;
  title: string;
  subtitle: string | null;
  badge: string | null;
  href: string;
  image_url: string | null;
  source_key: string | null;
  sort_order: number;
  visible: boolean;
  created_at: string;
};

const EMPTY_FORM = { title: '', subtitle: '', badge: '', href: '', image_url: '', source_key: '' };

const inputSt: React.CSSProperties = {
  width: '100%', height: '36px', border: '1px solid #ddd', borderRadius: '4px',
  padding: '0 10px', fontSize: '13px', outline: 'none', boxSizing: 'border-box',
};

// special_projects 테이블 자체가 아직 없을 때(SQL 미실행) Supabase가 돌려주는 에러 식별 —
// precentOfficetelTags.ts의 isMissingColumnError와 같은 목적, 대상이 "테이블"이라는 점만 다름.
function isMissingTableError(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  if (error.code === '42P01') return true;
  return /relation .* does not exist/i.test(error.message ?? '');
}

export default function SpecialProjectsAdminPage() {
  const router = useRouter();
  const [authChecked, setAuthChecked] = useState(false);
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [tableMissing, setTableMissing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [addForm, setAddForm] = useState(EMPTY_FORM);
  const [adding, setAdding] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState(EMPTY_FORM);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!session) { router.replace('/login'); return; }
      setAuthChecked(true);
    });
  }, [router]);

  useEffect(() => {
    if (!authChecked) return;
    fetchProjects();
  }, [authChecked]);

  const fetchProjects = async () => {
    setLoading(true);
    const { data, error } = await supabase.from('special_projects').select('*').order('sort_order');
    if (error) {
      if (isMissingTableError(error)) { setTableMissing(true); setLoading(false); return; }
      setErrorMsg(`불러오기 실패: ${error.message}`);
      setLoading(false);
      return;
    }
    setTableMissing(false);
    setProjects((data ?? []) as Project[]);
    setLoading(false);
  };

  const revalidateHome = () => triggerPrecentRevalidate('/');

  const handleAdd = async () => {
    if (!addForm.title.trim()) { alert('제목을 입력하세요.'); return; }
    if (!addForm.href.trim()) { alert('링크(href)를 입력하세요.'); return; }
    setAdding(true);
    const nextOrder = projects.length > 0 ? Math.max(...projects.map(p => p.sort_order)) + 10 : 10;
    const { error } = await supabase.from('special_projects').insert({
      title: addForm.title.trim(),
      subtitle: addForm.subtitle.trim() || null,
      badge: addForm.badge.trim() || null,
      href: addForm.href.trim(),
      image_url: addForm.image_url.trim() || null,
      source_key: addForm.source_key.trim() || null,
      sort_order: nextOrder,
      visible: true,
    });
    setAdding(false);
    if (error) { alert(`등록 실패: ${error.message}`); return; }
    setAddForm(EMPTY_FORM);
    await fetchProjects();
    revalidateHome();
  };

  const startEdit = (p: Project) => {
    setEditId(p.id);
    setEditForm({
      title: p.title, subtitle: p.subtitle ?? '', badge: p.badge ?? '',
      href: p.href, image_url: p.image_url ?? '', source_key: p.source_key ?? '',
    });
  };

  const cancelEdit = () => { setEditId(null); setEditForm(EMPTY_FORM); };

  const handleSave = async (id: string) => {
    if (!editForm.title.trim()) { alert('제목을 입력하세요.'); return; }
    if (!editForm.href.trim()) { alert('링크(href)를 입력하세요.'); return; }
    const { error } = await supabase.from('special_projects').update({
      title: editForm.title.trim(),
      subtitle: editForm.subtitle.trim() || null,
      badge: editForm.badge.trim() || null,
      href: editForm.href.trim(),
      image_url: editForm.image_url.trim() || null,
      source_key: editForm.source_key.trim() || null,
      updated_at: new Date().toISOString(),
    }).eq('id', id);
    if (error) { alert(`수정 실패: ${error.message}`); return; }
    setEditId(null);
    await fetchProjects();
    revalidateHome();
  };

  const toggleVisible = async (id: string, current: boolean) => {
    const { error } = await supabase.from('special_projects').update({ visible: !current }).eq('id', id);
    if (error) { alert(`노출 상태 변경 실패: ${error.message}`); return; }
    setProjects(prev => prev.map(p => p.id === id ? { ...p, visible: !current } : p));
    revalidateHome();
  };

  const handleDelete = async (p: Project) => {
    if (!window.confirm(`"${p.title}"을(를) 정말 삭제하시겠습니까?`)) return;
    const { error } = await supabase.from('special_projects').delete().eq('id', p.id);
    if (error) { alert(`삭제 실패: ${error.message}`); return; }
    setProjects(prev => prev.filter(x => x.id !== p.id));
    revalidateHome();
  };

  // 정렬 순서 위/아래 — 목록(정렬된 순서) 안에서 인접한 항목과 sort_order를 맞바꾼다.
  const handleMove = async (index: number, dir: -1 | 1) => {
    const targetIndex = index + dir;
    if (targetIndex < 0 || targetIndex >= projects.length) return;
    const a = projects[index];
    const b = projects[targetIndex];
    const reordered = [...projects];
    [reordered[index], reordered[targetIndex]] = [reordered[targetIndex], reordered[index]];
    setProjects(reordered); // 낙관적 업데이트
    const [{ error: errA }, { error: errB }] = await Promise.all([
      supabase.from('special_projects').update({ sort_order: b.sort_order }).eq('id', a.id),
      supabase.from('special_projects').update({ sort_order: a.sort_order }).eq('id', b.id),
    ]);
    if (errA || errB) {
      alert(`순서 변경 저장 실패: ${(errA ?? errB)?.message}`);
      await fetchProjects();
      return;
    }
    await fetchProjects();
    revalidateHome();
  };

  if (!authChecked) return null;

  return (
    <div style={{ maxWidth: '760px', margin: '0 auto', padding: '24px 16px 80px' }}>
      {/* 헤더 */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '24px' }}>
        <button
          onClick={() => router.push('/admin')}
          style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#666', fontSize: '20px', padding: '0', lineHeight: 1 }}
        >←</button>
        <div>
          <h1 style={{ fontSize: '20px', fontWeight: 700, color: '#1a1a1a', margin: 0 }}>특별 프로젝트 관리</h1>
          <a href="/" target="_blank" rel="noreferrer" style={{ fontSize: '12px', color: '#c47c30', textDecoration: 'none', fontWeight: 600 }}>
            메인 페이지에서 보기 →
          </a>
        </div>
      </div>

      {errorMsg && (
        <div style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c', fontSize: '13px', borderRadius: '6px', padding: '10px 14px', marginBottom: '14px', lineHeight: 1.5, display: 'flex', justifyContent: 'space-between', gap: '10px' }}>
          <span>{errorMsg}</span>
          <button onClick={() => setErrorMsg(null)} style={{ background: 'none', border: 'none', color: '#b91c1c', cursor: 'pointer', fontWeight: 700, flexShrink: 0 }}>✕</button>
        </div>
      )}

      {loading ? (
        <p style={{ textAlign: 'center', color: '#aaa', padding: '40px' }}>불러오는 중...</p>
      ) : tableMissing ? (
        <div style={{ background: '#fff', border: '1px solid #e0e0e0', borderRadius: '8px', padding: '40px 20px', textAlign: 'center', color: '#888', fontSize: '14px' }}>
          SQL을 먼저 실행하세요 (special_projects.sql)
        </div>
      ) : (
        <>
          {/* 추가 폼 */}
          <div style={{ background: '#fff', border: '1px solid #e0e0e0', borderRadius: '8px', padding: '16px', marginBottom: '20px' }}>
            <p style={{ fontSize: '13px', fontWeight: 600, color: '#c47c30', marginBottom: '12px' }}>+ 프로젝트 추가</p>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginBottom: '8px' }}>
              <div>
                <label style={{ fontSize: '11px', color: '#888', display: 'block', marginBottom: '4px' }}>제목 *</label>
                <input style={inputSt} placeholder="예: 보라매역 프리센트 오피스텔" value={addForm.title}
                  onChange={e => setAddForm(f => ({ ...f, title: e.target.value }))} />
              </div>
              <div>
                <label style={{ fontSize: '11px', color: '#888', display: 'block', marginBottom: '4px' }}>배지</label>
                <input style={inputSt} placeholder="예: 특별분양" value={addForm.badge}
                  onChange={e => setAddForm(f => ({ ...f, badge: e.target.value }))} />
              </div>
              <div style={{ gridColumn: '1 / -1' }}>
                <label style={{ fontSize: '11px', color: '#888', display: 'block', marginBottom: '4px' }}>한 줄 설명</label>
                <input style={inputSt} placeholder="예: 특별분양 · 7호선·신림선 더블역세권" value={addForm.subtitle}
                  onChange={e => setAddForm(f => ({ ...f, subtitle: e.target.value }))} />
              </div>
              <div style={{ gridColumn: '1 / -1' }}>
                <label style={{ fontSize: '11px', color: '#888', display: 'block', marginBottom: '4px' }}>링크(href) *</label>
                <input style={inputSt} placeholder="/properties/boramae-precent-officetel" value={addForm.href}
                  onChange={e => setAddForm(f => ({ ...f, href: e.target.value }))} />
              </div>
              <div style={{ gridColumn: '1 / -1' }}>
                <label style={{ fontSize: '11px', color: '#888', display: 'block', marginBottom: '4px' }}>이미지 URL (선택)</label>
                <input style={inputSt} placeholder="비워두면 source_key로 대표 사진 자동 사용" value={addForm.image_url}
                  onChange={e => setAddForm(f => ({ ...f, image_url: e.target.value }))} />
                <p style={{ fontSize: '11px', color: '#999', margin: '4px 0 0' }}>
                  비우면 source_key가 'precent_officetel'일 때 오피스텔 대표 사진, 'precent'일 때 상가 대표 사진을 자동으로 씁니다. 둘 다 없으면 남색 배경.
                </p>
              </div>
              <div style={{ gridColumn: '1 / -1' }}>
                <label style={{ fontSize: '11px', color: '#888', display: 'block', marginBottom: '4px' }}>source_key (선택)</label>
                <input style={inputSt} placeholder="precent_officetel / precent / 비워두면 항상 노출" value={addForm.source_key}
                  onChange={e => setAddForm(f => ({ ...f, source_key: e.target.value }))} />
                <p style={{ fontSize: '11px', color: '#999', margin: '4px 0 0' }}>
                  'precent_officetel'이면 오피스텔 특별분양 페이지가 게시 상태일 때만 메인에 노출됩니다.
                </p>
              </div>
            </div>
            <button
              onClick={handleAdd}
              disabled={adding}
              style={{ padding: '8px 20px', background: '#1a1a1a', color: '#fff', border: 'none', borderRadius: '4px', fontSize: '13px', fontWeight: 600, cursor: adding ? 'not-allowed' : 'pointer', opacity: adding ? 0.6 : 1 }}
            >
              {adding ? '등록 중...' : '등록'}
            </button>
          </div>

          {/* 목록 */}
          {projects.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '40px', color: '#999', fontSize: '14px' }}>등록된 프로젝트가 없습니다.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {projects.map((p, index) => (
                <div
                  key={p.id}
                  style={{
                    background: '#fff', border: `1px solid ${p.visible ? '#e0e0e0' : '#f0f0f0'}`,
                    borderRadius: '8px', padding: '14px 16px',
                    opacity: p.visible ? 1 : 0.55,
                  }}
                >
                  {editId === p.id ? (
                    <>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginBottom: '10px' }}>
                        <div>
                          <label style={{ fontSize: '11px', color: '#888', display: 'block', marginBottom: '3px' }}>제목</label>
                          <input style={inputSt} value={editForm.title} onChange={e => setEditForm(f => ({ ...f, title: e.target.value }))} />
                        </div>
                        <div>
                          <label style={{ fontSize: '11px', color: '#888', display: 'block', marginBottom: '3px' }}>배지</label>
                          <input style={inputSt} value={editForm.badge} onChange={e => setEditForm(f => ({ ...f, badge: e.target.value }))} />
                        </div>
                        <div style={{ gridColumn: '1 / -1' }}>
                          <label style={{ fontSize: '11px', color: '#888', display: 'block', marginBottom: '3px' }}>한 줄 설명</label>
                          <input style={inputSt} value={editForm.subtitle} onChange={e => setEditForm(f => ({ ...f, subtitle: e.target.value }))} />
                        </div>
                        <div style={{ gridColumn: '1 / -1' }}>
                          <label style={{ fontSize: '11px', color: '#888', display: 'block', marginBottom: '3px' }}>링크(href)</label>
                          <input style={inputSt} value={editForm.href} onChange={e => setEditForm(f => ({ ...f, href: e.target.value }))} />
                        </div>
                        <div style={{ gridColumn: '1 / -1' }}>
                          <label style={{ fontSize: '11px', color: '#888', display: 'block', marginBottom: '3px' }}>이미지 URL (선택)</label>
                          <input style={inputSt} value={editForm.image_url} onChange={e => setEditForm(f => ({ ...f, image_url: e.target.value }))} placeholder="비워두면 source_key로 자동 사용" />
                        </div>
                        <div style={{ gridColumn: '1 / -1' }}>
                          <label style={{ fontSize: '11px', color: '#888', display: 'block', marginBottom: '3px' }}>source_key (선택)</label>
                          <input style={inputSt} value={editForm.source_key} onChange={e => setEditForm(f => ({ ...f, source_key: e.target.value }))} placeholder="precent_officetel / precent" />
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: '8px' }}>
                        <button onClick={() => handleSave(p.id)} style={{ padding: '6px 16px', background: '#1a1a1a', color: '#fff', border: 'none', borderRadius: '4px', fontSize: '12px', fontWeight: 600, cursor: 'pointer' }}>저장</button>
                        <button onClick={cancelEdit} style={{ padding: '6px 16px', background: '#fff', color: '#666', border: '1px solid #ddd', borderRadius: '4px', fontSize: '12px', cursor: 'pointer' }}>취소</button>
                      </div>
                    </>
                  ) : (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', flexShrink: 0 }}>
                        <button onClick={() => handleMove(index, -1)} disabled={index === 0} style={{ background: 'none', border: 'none', cursor: index === 0 ? 'default' : 'pointer', color: index === 0 ? '#ddd' : '#666', fontSize: '14px', padding: '0', lineHeight: 1 }} aria-label="위로">▲</button>
                        <button onClick={() => handleMove(index, 1)} disabled={index === projects.length - 1} style={{ background: 'none', border: 'none', cursor: index === projects.length - 1 ? 'default' : 'pointer', color: index === projects.length - 1 ? '#ddd' : '#666', fontSize: '14px', padding: '0', lineHeight: 1 }} aria-label="아래로">▼</button>
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                          <span style={{ fontSize: '15px', fontWeight: 700, color: '#1a1a1a' }}>{p.title}</span>
                          {p.badge && <span style={{ fontSize: '11px', background: '#fff8f2', color: '#c47c30', borderRadius: '10px', padding: '1px 8px', fontWeight: 600 }}>{p.badge}</span>}
                          {!p.visible && <span style={{ fontSize: '11px', background: '#f3f4f6', color: '#999', borderRadius: '10px', padding: '1px 8px' }}>비노출</span>}
                        </div>
                        {p.subtitle && <div style={{ fontSize: '13px', color: '#666', marginTop: '3px' }}>{p.subtitle}</div>}
                        <div style={{ fontSize: '11px', color: '#aaa', marginTop: '2px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {p.href}{p.source_key ? ` · source_key: ${p.source_key}` : ''}
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: '6px', flexShrink: 0 }}>
                        <button onClick={() => startEdit(p)} style={{ padding: '5px 12px', background: '#fff', border: '1px solid #ddd', borderRadius: '4px', fontSize: '12px', color: '#444', cursor: 'pointer' }}>수정</button>
                        <button
                          onClick={() => toggleVisible(p.id, p.visible)}
                          style={{ padding: '5px 12px', border: 'none', borderRadius: '4px', fontSize: '12px', fontWeight: 600, cursor: 'pointer', background: p.visible ? '#fee2e2' : '#dcfce7', color: p.visible ? '#991b1b' : '#166534' }}
                        >
                          {p.visible ? '비노출' : '노출'}
                        </button>
                        <button
                          onClick={() => handleDelete(p)}
                          style={{ padding: '5px 12px', border: 'none', borderRadius: '4px', fontSize: '12px', fontWeight: 600, cursor: 'pointer', background: '#fee2e2', color: '#991b1b' }}
                        >삭제</button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
