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

type SiteStatus = { id: string; is_published: boolean } | null;

const EMPTY_FORM = { title: '', subtitle: '', badge: '', href: '', image_url: '', source_key: '' };

const inputSt: React.CSSProperties = {
  width: '100%', height: '36px', border: '1px solid #ddd', borderRadius: '4px',
  padding: '0 10px', fontSize: '13px', outline: 'none', boxSizing: 'border-box',
};

// special_projects 테이블 자체가 아직 없을 때(SQL 미실행) Supabase가 돌려주는 에러 식별
function isMissingTableError(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  if (error.code === '42P01') return true;
  return /relation .* does not exist/i.test(error.message ?? '');
}

const SITE_PREFIX = 'site:';

function getKind(sourceKey: string | null): '프리센트 상가' | '프리센트 오피스텔' | '현장 템플릿' | '링크 카드' {
  if (sourceKey === 'precent') return '프리센트 상가';
  if (sourceKey === 'precent_officetel') return '프리센트 오피스텔';
  if (sourceKey?.startsWith(SITE_PREFIX)) return '현장 템플릿';
  return '링크 카드';
}

const KIND_COLOR: Record<string, { bg: string; fg: string }> = {
  '프리센트 상가': { bg: '#eef2ff', fg: '#4338ca' },
  '프리센트 오피스텔': { bg: '#eef2ff', fg: '#4338ca' },
  '현장 템플릿': { bg: '#fff8f2', fg: '#c47c30' },
  '링크 카드': { bg: '#f3f4f6', fg: '#666' },
};

export default function ProjectsAdminPage() {
  const router = useRouter();
  const [authChecked, setAuthChecked] = useState(false);
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [tableMissing, setTableMissing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [addForm, setAddForm] = useState(EMPTY_FORM);
  const [showAddForm, setShowAddForm] = useState(false);
  const [adding, setAdding] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState(EMPTY_FORM);

  // 현장 템플릿(site:<slug>) 게시 상태 — slug -> {id, is_published}
  const [siteStatus, setSiteStatus] = useState<Record<string, SiteStatus>>({});
  // 프리센트 오피스텔 게시 상태
  const [officetelPublished, setOfficetelPublished] = useState<boolean | null>(null);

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
    const rows = (data ?? []) as Project[];
    setProjects(rows);
    setLoading(false);
    loadStatuses(rows);
  };

  const loadStatuses = async (rows: Project[]) => {
    const slugs = Array.from(new Set(
      rows.map(r => r.source_key).filter((k): k is string => !!k && k.startsWith(SITE_PREFIX)).map(k => k.slice(SITE_PREFIX.length))
    ));
    if (slugs.length > 0) {
      const { data } = await supabase.from('site_pages').select('id, slug, is_published').in('slug', slugs);
      const map: Record<string, SiteStatus> = {};
      slugs.forEach(slug => { map[slug] = null; }); // 못 찾으면 "현장 삭제됨"으로 표시
      (data ?? []).forEach((s: any) => { map[s.slug] = { id: s.id, is_published: s.is_published }; });
      setSiteStatus(map);
    } else {
      setSiteStatus({});
    }

    if (rows.some(r => r.source_key === 'precent_officetel')) {
      const { data } = await supabase.from('precent_officetel_page').select('published').eq('id', 1).maybeSingle();
      setOfficetelPublished(data?.published ?? false);
    } else {
      setOfficetelPublished(null);
    }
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
    setShowAddForm(false);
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

  // 종류별 상태 배지 — 프리센트 오피스텔/현장 템플릿만 게시 여부 표시, 나머지는 "—"
  const getStatus = (p: Project): { label: string; bg: string; fg: string } => {
    if (p.source_key === 'precent_officetel') {
      if (officetelPublished === null) return { label: '확인 중...', bg: '#f3f4f6', fg: '#999' };
      return officetelPublished
        ? { label: '게시 중', bg: '#dcfce7', fg: '#16a34a' }
        : { label: '비공개', bg: '#f3f4f6', fg: '#888' };
    }
    if (p.source_key?.startsWith(SITE_PREFIX)) {
      const slug = p.source_key.slice(SITE_PREFIX.length);
      const status = siteStatus[slug];
      if (status === undefined) return { label: '확인 중...', bg: '#f3f4f6', fg: '#999' };
      if (status === null) return { label: '현장 삭제됨', bg: '#fef2f2', fg: '#b91c1c' };
      return status.is_published
        ? { label: '공개', bg: '#dcfce7', fg: '#16a34a' }
        : { label: '비공개', bg: '#f3f4f6', fg: '#888' };
    }
    return { label: '—', bg: '#f3f4f6', fg: '#bbb' };
  };

  const getEditHref = (p: Project): string | null => {
    if (p.source_key === 'precent') return '/admin/precent-units';
    if (p.source_key === 'precent_officetel') return '/admin/precent-officetel';
    if (p.source_key?.startsWith(SITE_PREFIX)) {
      const slug = p.source_key.slice(SITE_PREFIX.length);
      const status = siteStatus[slug];
      return status ? `/admin/sites/${status.id}` : null;
    }
    return null;
  };

  if (!authChecked) return null;

  return (
    <div style={{ maxWidth: '820px', margin: '0 auto', padding: '24px 16px 80px' }}>
      <style dangerouslySetInnerHTML={{ __html: `
        .proj-row { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
        .proj-info { flex: 1 1 220px; min-width: 220px; }
        .proj-actions { display: flex; gap: 6px; flex-shrink: 0; flex-wrap: wrap; }
        @media (max-width: 480px) {
          .proj-move { flex-direction: row !important; order: -1; }
          .proj-actions { width: 100%; }
          .proj-actions a, .proj-actions button { flex: 1 1 auto; }
        }
      ` }} />
      {/* 헤더 */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px', marginBottom: '24px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <button
            onClick={() => router.push('/admin')}
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#666', fontSize: '20px', padding: '0', lineHeight: 1 }}
          >←</button>
          <div>
            <h1 style={{ fontSize: '20px', fontWeight: 700, color: '#1a1a1a', margin: 0 }}>프로젝트 관리</h1>
            <a href="/" target="_blank" rel="noreferrer" style={{ fontSize: '12px', color: '#c47c30', textDecoration: 'none', fontWeight: 600 }}>
              메인 페이지에서 보기 →
            </a>
          </div>
        </div>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <a
            href="/admin/sites"
            style={{ padding: '8px 14px', background: '#c47c30', color: '#fff', borderRadius: '4px', fontSize: '13px', fontWeight: 700, textDecoration: 'none' }}
          >
            + 새 현장 추가
          </a>
          <button
            onClick={() => setShowAddForm(v => !v)}
            style={{ padding: '8px 14px', background: showAddForm ? '#f3f4f6' : '#1a1a1a', color: showAddForm ? '#444' : '#e2a06e', border: 'none', borderRadius: '4px', fontSize: '13px', fontWeight: 700, cursor: 'pointer' }}
          >
            {showAddForm ? '취소' : '+ 링크 카드 등록'}
          </button>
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
          {/* 링크 카드 수동 등록 폼 */}
          {showAddForm && (
            <div style={{ background: '#fff', border: '1px solid #e0e0e0', borderRadius: '8px', padding: '16px', marginBottom: '20px' }}>
              <p style={{ fontSize: '13px', fontWeight: 600, color: '#c47c30', marginBottom: '12px' }}>+ 링크 카드 등록</p>
              <p style={{ fontSize: '11px', color: '#999', margin: '0 0 12px' }}>
                프리센트·현장 템플릿처럼 자동 연동되지 않는 일반 페이지(예: 대형매장)를 홈 "특별 프로젝트"에 직접 등록할 때 사용합니다.
              </p>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginBottom: '8px' }}>
                <div>
                  <label style={{ fontSize: '11px', color: '#888', display: 'block', marginBottom: '4px' }}>제목 *</label>
                  <input style={inputSt} placeholder="예: 대형 매장 전문" value={addForm.title}
                    onChange={e => setAddForm(f => ({ ...f, title: e.target.value }))} />
                </div>
                <div>
                  <label style={{ fontSize: '11px', color: '#888', display: 'block', marginBottom: '4px' }}>배지</label>
                  <input style={inputSt} placeholder="예: 대형 매장 중개 전문" value={addForm.badge}
                    onChange={e => setAddForm(f => ({ ...f, badge: e.target.value }))} />
                </div>
                <div style={{ gridColumn: '1 / -1' }}>
                  <label style={{ fontSize: '11px', color: '#888', display: 'block', marginBottom: '4px' }}>한 줄 설명</label>
                  <input style={inputSt} placeholder="예: 100평+ 대형 매장 찾기" value={addForm.subtitle}
                    onChange={e => setAddForm(f => ({ ...f, subtitle: e.target.value }))} />
                </div>
                <div style={{ gridColumn: '1 / -1' }}>
                  <label style={{ fontSize: '11px', color: '#888', display: 'block', marginBottom: '4px' }}>링크(href) *</label>
                  <input style={inputSt} placeholder="/properties/large-store" value={addForm.href}
                    onChange={e => setAddForm(f => ({ ...f, href: e.target.value }))} />
                </div>
                <div style={{ gridColumn: '1 / -1' }}>
                  <label style={{ fontSize: '11px', color: '#888', display: 'block', marginBottom: '4px' }}>이미지 URL (선택)</label>
                  <input style={inputSt} placeholder="비워두면 어두운 남색 배경" value={addForm.image_url}
                    onChange={e => setAddForm(f => ({ ...f, image_url: e.target.value }))} />
                </div>
                <div style={{ gridColumn: '1 / -1' }}>
                  <label style={{ fontSize: '11px', color: '#888', display: 'block', marginBottom: '4px' }}>source_key (선택, 보통 비워둠)</label>
                  <input style={inputSt} placeholder="비워두면 항상 노출" value={addForm.source_key}
                    onChange={e => setAddForm(f => ({ ...f, source_key: e.target.value }))} />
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
          )}

          {/* 목록 */}
          {projects.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '40px', color: '#999', fontSize: '14px' }}>등록된 프로젝트가 없습니다.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {projects.map((p, index) => {
                const kind = getKind(p.source_key);
                const kindColor = KIND_COLOR[kind];
                const status = getStatus(p);
                const editHref = getEditHref(p);
                return (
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
                            <input style={inputSt} value={editForm.image_url} onChange={e => setEditForm(f => ({ ...f, image_url: e.target.value }))} placeholder="비워두면 종류별 자동 사용" />
                          </div>
                          <div style={{ gridColumn: '1 / -1' }}>
                            <label style={{ fontSize: '11px', color: '#888', display: 'block', marginBottom: '3px' }}>source_key (선택)</label>
                            <input style={inputSt} value={editForm.source_key} onChange={e => setEditForm(f => ({ ...f, source_key: e.target.value }))} placeholder="precent_officetel / precent / site:slug" />
                          </div>
                        </div>
                        <div style={{ display: 'flex', gap: '8px' }}>
                          <button onClick={() => handleSave(p.id)} style={{ padding: '6px 16px', background: '#1a1a1a', color: '#fff', border: 'none', borderRadius: '4px', fontSize: '12px', fontWeight: 600, cursor: 'pointer' }}>저장</button>
                          <button onClick={cancelEdit} style={{ padding: '6px 16px', background: '#fff', color: '#666', border: '1px solid #ddd', borderRadius: '4px', fontSize: '12px', cursor: 'pointer' }}>취소</button>
                        </div>
                      </>
                    ) : (
                      <div className="proj-row">
                        <div className="proj-move" style={{ display: 'flex', flexDirection: 'column', gap: '2px', flexShrink: 0 }}>
                          <button onClick={() => handleMove(index, -1)} disabled={index === 0} style={{ background: 'none', border: 'none', cursor: index === 0 ? 'default' : 'pointer', color: index === 0 ? '#ddd' : '#666', fontSize: '14px', padding: '0', lineHeight: 1 }} aria-label="위로">▲</button>
                          <button onClick={() => handleMove(index, 1)} disabled={index === projects.length - 1} style={{ background: 'none', border: 'none', cursor: index === projects.length - 1 ? 'default' : 'pointer', color: index === projects.length - 1 ? '#ddd' : '#666', fontSize: '14px', padding: '0', lineHeight: 1 }} aria-label="아래로">▼</button>
                        </div>
                        <div className="proj-info">
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                            <span style={{ fontSize: '15px', fontWeight: 700, color: '#1a1a1a' }}>{p.title}</span>
                            <span style={{ fontSize: '11px', background: kindColor.bg, color: kindColor.fg, borderRadius: '10px', padding: '1px 8px', fontWeight: 600 }}>{kind}</span>
                            <span style={{ fontSize: '11px', background: status.bg, color: status.fg, borderRadius: '10px', padding: '1px 8px', fontWeight: 600 }}>{status.label}</span>
                            {p.badge && <span style={{ fontSize: '11px', background: '#fff8f2', color: '#c47c30', borderRadius: '10px', padding: '1px 8px', fontWeight: 600 }}>{p.badge}</span>}
                            {!p.visible && <span style={{ fontSize: '11px', background: '#f3f4f6', color: '#999', borderRadius: '10px', padding: '1px 8px' }}>비노출</span>}
                          </div>
                          {p.subtitle && <div style={{ fontSize: '13px', color: '#666', marginTop: '3px' }}>{p.subtitle}</div>}
                          <div style={{ fontSize: '11px', color: '#aaa', marginTop: '2px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {p.href}{p.source_key ? ` · source_key: ${p.source_key}` : ''}
                          </div>
                        </div>
                        <div className="proj-actions">
                          {editHref && (
                            <a href={editHref} style={{ padding: '5px 12px', background: '#fff', border: '1px solid #c47c30', borderRadius: '4px', fontSize: '12px', color: '#c47c30', fontWeight: 600, textDecoration: 'none', display: 'inline-flex', alignItems: 'center' }}>페이지 편집</a>
                          )}
                          <a href={p.href} target="_blank" rel="noreferrer" style={{ padding: '5px 12px', background: '#fff', border: '1px solid #ddd', borderRadius: '4px', fontSize: '12px', color: '#666', textDecoration: 'none', display: 'inline-flex', alignItems: 'center' }}>페이지 보기</a>
                          <button onClick={() => startEdit(p)} style={{ padding: '5px 12px', background: '#fff', border: '1px solid #ddd', borderRadius: '4px', fontSize: '12px', color: '#444', cursor: 'pointer' }}>카드 수정</button>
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
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}
