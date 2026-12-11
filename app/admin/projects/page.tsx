'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { triggerPrecentRevalidate } from '@/lib/triggerPrecentRevalidate';
import { toggleSitePublished, ensureSpecialProjectRowsForAllSites, type SitePublishable } from '@/lib/siteProjectSync';
import { getOfficetelPublishConfirmMessage, toggleOfficetelPublished, type OfficetelPublishable } from '@/lib/officetelPublishSync';
import {
  DndContext, closestCenter, PointerSensor, TouchSensor, useSensor, useSensors, type DragEndEvent,
} from '@dnd-kit/core';
import { SortableContext, arrayMove, verticalListSortingStrategy, useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';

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

type SiteInfo = SitePublishable & { is_published: boolean };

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

type Kind = '프리센트 상가' | '프리센트 오피스텔' | '현장 템플릿' | '링크 카드';

function getKind(sourceKey: string | null): Kind {
  if (sourceKey === 'precent') return '프리센트 상가';
  if (sourceKey === 'precent_officetel') return '프리센트 오피스텔';
  if (sourceKey?.startsWith(SITE_PREFIX)) return '현장 템플릿';
  return '링크 카드';
}

const KIND_COLOR: Record<Kind, { bg: string; fg: string }> = {
  '프리센트 상가': { bg: '#eef2ff', fg: '#4338ca' },
  '프리센트 오피스텔': { bg: '#eef2ff', fg: '#4338ca' },
  '현장 템플릿': { bg: '#fff8f2', fg: '#c47c30' },
  '링크 카드': { bg: '#f3f4f6', fg: '#666' },
};

const STATUS = {
  live: { label: '게시 중', bg: '#dcfce7', fg: '#16a34a' },
  hidden: { label: '비게시', bg: '#f3f4f6', fg: '#888' },
  loading: { label: '확인 중...', bg: '#f3f4f6', fg: '#999' },
  deleted: { label: '현장 삭제됨', bg: '#fef2f2', fg: '#b91c1c' },
};

function ProjectRow({
  p, kind, kindColor, status, editHref, renderSwitch,
  isEditing, editForm, setEditForm, onSaveEdit, onCancelEdit, onStartEdit,
  canDeleteCard, onDeleteCard, siteDeleteButton,
}: {
  p: Project;
  kind: Kind;
  kindColor: { bg: string; fg: string };
  status: { label: string; bg: string; fg: string };
  editHref: string | null;
  renderSwitch: (p: Project) => React.ReactNode;
  isEditing: boolean;
  editForm: typeof EMPTY_FORM;
  setEditForm: React.Dispatch<React.SetStateAction<typeof EMPTY_FORM>>;
  onSaveEdit: () => void;
  onCancelEdit: () => void;
  onStartEdit: () => void;
  canDeleteCard: boolean;
  onDeleteCard: () => void;
  siteDeleteButton: React.ReactNode;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: p.id });

  return (
    <div
      ref={setNodeRef}
      style={{
        background: '#fff', border: `1px solid ${status.label === '게시 중' ? '#e0e0e0' : '#f0f0f0'}`,
        borderRadius: '8px', padding: '14px 16px',
        opacity: status.label === '현장 삭제됨' ? 0.6 : isDragging ? 0.6 : 1,
        transform: CSS.Transform.toString(transform), transition,
        boxShadow: isDragging ? '0 8px 20px rgba(0,0,0,0.25)' : undefined,
        zIndex: isDragging ? 1 : undefined,
        position: 'relative',
      }}
    >
      {isEditing ? (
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
            <button onClick={onSaveEdit} style={{ padding: '6px 16px', background: '#1a1a1a', color: '#fff', border: 'none', borderRadius: '4px', fontSize: '12px', fontWeight: 600, cursor: 'pointer' }}>저장</button>
            <button onClick={onCancelEdit} style={{ padding: '6px 16px', background: '#fff', color: '#666', border: '1px solid #ddd', borderRadius: '4px', fontSize: '12px', cursor: 'pointer' }}>취소</button>
          </div>
        </>
      ) : (
        <div className="proj-row">
          <span
            {...attributes}
            {...listeners}
            aria-label="순서 변경 손잡이"
            className="proj-drag"
            style={{
              cursor: isDragging ? 'grabbing' : 'grab', touchAction: 'none', color: '#bbb', fontSize: '18px',
              padding: '4px', flexShrink: 0, lineHeight: 1, userSelect: 'none',
            }}
          >⠿</span>
          <div className="proj-switch">{renderSwitch(p)}</div>
          <div className="proj-info">
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '15px', fontWeight: 700, color: '#1a1a1a' }}>{p.title}</span>
              <span style={{ fontSize: '11px', background: kindColor.bg, color: kindColor.fg, borderRadius: '10px', padding: '1px 8px', fontWeight: 600 }}>{kind}</span>
              <span style={{ fontSize: '11px', background: status.bg, color: status.fg, borderRadius: '10px', padding: '1px 8px', fontWeight: 600 }}>{status.label}</span>
              {p.badge && <span style={{ fontSize: '11px', background: '#fff8f2', color: '#c47c30', borderRadius: '10px', padding: '1px 8px', fontWeight: 600 }}>{p.badge}</span>}
            </div>
            {p.subtitle && <div style={{ fontSize: '13px', color: '#666', marginTop: '3px' }}>{p.subtitle}</div>}
            <div style={{ fontSize: '11px', color: '#aaa', marginTop: '2px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {p.href}{p.source_key ? ` · source_key: ${p.source_key}` : ''}
            </div>
            {(kind === '프리센트 상가' || kind === '링크 카드') && (
              <div style={{ fontSize: '11px', color: '#aaa', marginTop: '2px' }}>비게시해도 페이지 주소는 열려 있고, 홈 카드만 사라집니다</div>
            )}
          </div>
          <div className="proj-actions">
            {editHref && (
              <a href={editHref} style={{ padding: '5px 12px', background: '#fff', border: '1px solid #c47c30', borderRadius: '4px', fontSize: '12px', color: '#c47c30', fontWeight: 600, textDecoration: 'none', display: 'inline-flex', alignItems: 'center' }}>페이지 편집</a>
            )}
            <a href={p.href} target="_blank" rel="noreferrer" style={{ padding: '5px 12px', background: '#fff', border: '1px solid #ddd', borderRadius: '4px', fontSize: '12px', color: '#666', textDecoration: 'none', display: 'inline-flex', alignItems: 'center' }}>페이지 보기</a>
            <button onClick={onStartEdit} style={{ padding: '5px 12px', background: '#fff', border: '1px solid #ddd', borderRadius: '4px', fontSize: '12px', color: '#444', cursor: 'pointer' }}>카드 수정</button>
            {canDeleteCard && (
              <button
                onClick={onDeleteCard}
                style={{ padding: '5px 12px', border: 'none', borderRadius: '4px', fontSize: '12px', fontWeight: 600, cursor: 'pointer', background: '#fee2e2', color: '#991b1b' }}
              >삭제</button>
            )}
            {siteDeleteButton}
          </div>
        </div>
      )}
    </div>
  );
}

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
  const [togglingId, setTogglingId] = useState<string | null>(null);

  // 현장 템플릿(site:<slug>) 게시 상태 — slug -> site_pages 정보. 로딩 전엔 빈 객체, 로딩 후엔 없는 slug가 "현장 삭제됨".
  const [siteMap, setSiteMap] = useState<Record<string, SiteInfo>>({});
  const [sitesLoaded, setSitesLoaded] = useState(false);
  // 프리센트 오피스텔 게시 상태 — 확인창 문구에 필요한 필드까지 함께 들고 있는다(/admin/precent-officetel과 공용 로직).
  const [officetelInfo, setOfficetelInfo] = useState<OfficetelPublishable | null>(null);
  // 현장 삭제 확인 모달
  const [deleteTarget, setDeleteTarget] = useState<{ p: Project; site: SiteInfo } | null>(null);
  const [deleteNameInput, setDeleteNameInput] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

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
    try { await ensureSpecialProjectRowsForAllSites(); } catch (err) { console.error('[현장 행 보강 실패]', err); }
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
    const { data: sites } = await supabase
      .from('site_pages').select('id, slug, name, subtitle, badge_text, hero_image_url, is_published');
    const map: Record<string, SiteInfo> = {};
    (sites ?? []).forEach((s: any) => {
      map[s.slug] = {
        id: s.id, slug: s.slug, name: s.name, subtitle: s.subtitle,
        badge_text: s.badge_text, hero_image_url: s.hero_image_url, is_published: s.is_published,
      };
    });
    setSiteMap(map);
    setSitesLoaded(true);

    if (rows.some(r => r.source_key === 'precent_officetel')) {
      const { data } = await supabase
        .from('precent_officetel_page').select('published, guarantee_title, guarantee_detail').eq('id', 1).maybeSingle();
      setOfficetelInfo(data ? { published: data.published, guarantee_title: data.guarantee_title, guarantee_detail: data.guarantee_detail } : { published: false, guarantee_title: null, guarantee_detail: null });
    } else {
      setOfficetelInfo(null);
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

  const handleDelete = async (p: Project) => {
    if (!window.confirm(`"${p.title}"을(를) 정말 삭제하시겠습니까?`)) return;
    const { error } = await supabase.from('special_projects').delete().eq('id', p.id);
    if (error) { alert(`삭제 실패: ${error.message}`); return; }
    setProjects(prev => prev.filter(x => x.id !== p.id));
    revalidateHome();
  };

  // 드래그로 순서 변경 — 놓는 순간 전체 sort_order를 0,1,2...로 다시 매겨 한 번에 저장.
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 0, tolerance: 5 } })
  );

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = projects.findIndex(p => p.id === active.id);
    const newIndex = projects.findIndex(p => p.id === over.id);
    if (oldIndex === -1 || newIndex === -1) return;

    const previous = projects;
    const reordered = arrayMove(projects, oldIndex, newIndex).map((p, i) => ({ ...p, sort_order: i }));
    setProjects(reordered); // 낙관적 업데이트
    try {
      const results = await Promise.all(
        reordered.map((p, i) => supabase.from('special_projects').update({ sort_order: i }).eq('id', p.id))
      );
      const failed = results.find((r: any) => r.error);
      if (failed?.error) throw failed.error;
      revalidateHome();
    } catch (err: any) {
      setProjects(previous);
      setErrorMsg(`순서 변경 저장 실패: ${err?.message ?? err}`);
    }
  };

  // 링크 카드(special_projects.visible)의 게시/비게시 — 낙관적 업데이트 후 실패 시 되돌림.
  const handleToggleVisible = async (p: Project) => {
    const next = !p.visible;
    setTogglingId(p.id);
    setProjects(prev => prev.map(x => x.id === p.id ? { ...x, visible: next } : x));
    const { error } = await supabase.from('special_projects').update({ visible: next }).eq('id', p.id);
    setTogglingId(null);
    if (error) {
      alert(`게시 상태 변경 실패: ${error.message}`);
      setProjects(prev => prev.map(x => x.id === p.id ? { ...x, visible: !next } : x));
      return;
    }
    revalidateHome();
  };

  // 현장 템플릿의 게시/비게시 — /admin/sites/[id]와 같은 서버 로직(lib/siteProjectSync) 재사용.
  const handleToggleSite = async (p: Project, slug: string) => {
    const site = siteMap[slug];
    if (!site) { alert('현장 정보를 찾을 수 없습니다.'); return; }
    const next = !site.is_published;
    if (next && !window.confirm('게시하면 홈 화면·사이트맵에 노출되고 검색엔진에 알림이 갈 수 있습니다. 게시할까요?')) return;
    setTogglingId(p.id);
    setSiteMap(prev => ({ ...prev, [slug]: { ...site, is_published: next } }));
    const result = await toggleSitePublished(site, next);
    setTogglingId(null);
    if (!result.ok) {
      alert(`게시 상태 변경 실패: ${result.error}`);
      setSiteMap(prev => ({ ...prev, [slug]: site }));
      return;
    }
    setProjects(prev => prev.map(x => x.id === p.id ? { ...x, visible: next } : x));
  };

  // 프리센트 오피스텔의 게시/비게시 — /admin/precent-officetel과 같은 서버 로직·확인창 문구(lib/officetelPublishSync) 재사용.
  const handleToggleOfficetel = async (p: Project) => {
    if (!officetelInfo) return;
    const next = !officetelInfo.published;
    const msg = getOfficetelPublishConfirmMessage(officetelInfo, next);
    if (!window.confirm(msg)) return;
    setTogglingId(p.id);
    setOfficetelInfo(prev => prev ? { ...prev, published: next } : prev);
    const result = await toggleOfficetelPublished(next);
    setTogglingId(null);
    if (!result.ok) {
      alert(`게시 상태 변경 실패: ${result.error}`);
      setOfficetelInfo(prev => prev ? { ...prev, published: !next } : prev);
    }
  };

  const getStatus = (p: Project): { label: string; bg: string; fg: string } => {
    const kind = getKind(p.source_key);
    if (kind === '프리센트 오피스텔') {
      if (!officetelInfo) return STATUS.loading;
      return officetelInfo.published ? STATUS.live : STATUS.hidden;
    }
    if (kind === '현장 템플릿') {
      if (!sitesLoaded) return STATUS.loading;
      const site = siteMap[p.source_key!.slice(SITE_PREFIX.length)];
      if (!site) return STATUS.deleted;
      return site.is_published ? STATUS.live : STATUS.hidden;
    }
    return p.visible ? STATUS.live : STATUS.hidden;
  };

  const getEditHref = (p: Project): string | null => {
    const kind = getKind(p.source_key);
    if (kind === '프리센트 상가') return '/admin/precent-units';
    if (kind === '프리센트 오피스텔') return '/admin/precent-officetel';
    if (kind === '현장 템플릿') {
      const site = siteMap[p.source_key!.slice(SITE_PREFIX.length)];
      return site ? `/admin/sites/${site.id}` : null;
    }
    return null;
  };

  // 스위치 라벨·상태 글자는 모든 종류에서 "게시"/"게시 중"/"비게시"로 통일.
  const renderSwitch = (p: Project) => {
    const kind = getKind(p.source_key);
    const checked = kind === '현장 템플릿'
      ? (siteMap[p.source_key!.slice(SITE_PREFIX.length)]?.is_published ?? false)
      : kind === '프리센트 오피스텔'
        ? (officetelInfo?.published ?? false)
        : p.visible;
    const busy = togglingId === p.id;
    const onToggle = () => {
      if (kind === '현장 템플릿') return handleToggleSite(p, p.source_key!.slice(SITE_PREFIX.length));
      if (kind === '프리센트 오피스텔') return handleToggleOfficetel(p);
      return handleToggleVisible(p);
    };
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
        <span style={{ fontSize: '11px', color: '#888', fontWeight: 600, whiteSpace: 'nowrap' }}>게시</span>
        <button
          type="button"
          role="switch"
          aria-checked={checked}
          disabled={busy}
          onClick={onToggle}
          aria-label="게시"
          style={{
            width: '44px', height: '24px', borderRadius: '12px', border: 'none', cursor: busy ? 'default' : 'pointer',
            background: checked ? '#16a34a' : '#ccc', position: 'relative', flexShrink: 0, transition: 'background 0.15s',
            opacity: busy ? 0.6 : 1,
          }}
        >
          <span style={{ position: 'absolute', top: '3px', left: checked ? '23px' : '3px', width: '18px', height: '18px', borderRadius: '50%', background: '#fff', transition: 'left 0.15s', boxShadow: '0 1px 2px rgba(0,0,0,0.3)' }} />
        </button>
        <span style={{ fontSize: '11px', fontWeight: 700, color: checked ? '#16a34a' : '#999', whiteSpace: 'nowrap' }}>{checked ? '게시 중' : '비게시'}</span>
      </div>
    );
  };

  const canDeleteCard = (p: Project) => getKind(p.source_key) === '링크 카드';

  const openDeleteSiteModal = (p: Project) => {
    const site = siteMap[p.source_key!.slice(SITE_PREFIX.length)];
    if (!site) return;
    setDeleteError(null);
    setDeleteNameInput('');
    setDeleteTarget({ p, site });
  };

  const closeDeleteSiteModal = () => {
    if (deleting) return;
    setDeleteTarget(null);
    setDeleteNameInput('');
    setDeleteError(null);
  };

  const handleConfirmDeleteSite = async () => {
    if (!deleteTarget) return;
    const { p, site } = deleteTarget;
    setDeleting(true);
    setDeleteError(null);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const res = await fetch('/api/site-delete', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {}),
        },
        body: JSON.stringify({ siteId: site.id, confirmName: deleteNameInput }),
      });
      const json = await res.json();
      if (!res.ok) { setDeleteError(json.error || '삭제 실패'); setDeleting(false); return; }
      setDeleting(false);
      setDeleteTarget(null);
      setDeleteNameInput('');
      await fetchProjects();
    } catch (err: any) {
      setDeleting(false);
      setDeleteError(err?.message ?? '삭제 중 오류가 발생했습니다.');
    }
  };

  if (!authChecked) return null;

  return (
    <div style={{ maxWidth: '860px', margin: '0 auto', padding: '24px 16px 80px' }}>
      <style dangerouslySetInnerHTML={{ __html: `
        .proj-row { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
        .proj-info { flex: 1 1 220px; min-width: 220px; }
        .proj-actions { display: flex; gap: 6px; flex-shrink: 0; flex-wrap: wrap; }
        @media (max-width: 520px) {
          .proj-drag { order: 1; }
          .proj-switch { order: 2; width: 100%; }
          .proj-info { order: 3; flex: 1 1 100%; }
          .proj-actions { order: 4; width: 100%; }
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

          {/* 목록 — ⠿ 손잡이로 드래그해서 순서 변경 */}
          {projects.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '40px', color: '#999', fontSize: '14px' }}>등록된 프로젝트가 없습니다.</div>
          ) : (
            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
              <SortableContext items={projects.map(p => p.id)} strategy={verticalListSortingStrategy}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {projects.map((p) => {
                    const kind = getKind(p.source_key);
                    const site = kind === '현장 템플릿' ? siteMap[p.source_key!.slice(SITE_PREFIX.length)] : undefined;
                    const siteBlocked = !!site?.is_published;
                    return (
                      <ProjectRow
                        key={p.id}
                        p={p}
                        kind={kind}
                        kindColor={KIND_COLOR[kind]}
                        status={getStatus(p)}
                        editHref={getEditHref(p)}
                        renderSwitch={renderSwitch}
                        isEditing={editId === p.id}
                        editForm={editForm}
                        setEditForm={setEditForm}
                        onSaveEdit={() => handleSave(p.id)}
                        onCancelEdit={cancelEdit}
                        onStartEdit={() => startEdit(p)}
                        canDeleteCard={canDeleteCard(p)}
                        onDeleteCard={() => handleDelete(p)}
                        siteDeleteButton={
                          kind === '현장 템플릿' && site ? (
                            <button
                              onClick={() => siteBlocked ? alert('게시 중인 현장은 삭제할 수 없습니다. 먼저 비게시로 바꿔주세요.') : openDeleteSiteModal(p)}
                              disabled={siteBlocked}
                              title={siteBlocked ? '먼저 비게시로 바꿔주세요' : undefined}
                              style={{ padding: '5px 12px', border: 'none', borderRadius: '4px', fontSize: '12px', fontWeight: 600, cursor: siteBlocked ? 'not-allowed' : 'pointer', background: siteBlocked ? '#f3f4f6' : '#fee2e2', color: siteBlocked ? '#bbb' : '#991b1b' }}
                            >현장 삭제</button>
                          ) : null
                        }
                      />
                    );
                  })}
                </div>
              </SortableContext>
            </DndContext>
          )}
        </>
      )}

      {deleteTarget && (
        <div
          onClick={closeDeleteSiteModal}
          style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999, padding: '20px' }}
        >
          <div onClick={e => e.stopPropagation()} style={{ background: '#fff', borderRadius: '12px', padding: '24px', maxWidth: '400px', width: '100%', boxShadow: '0 20px 60px rgba(0,0,0,0.3)' }}>
            <h3 style={{ fontSize: '17px', fontWeight: 700, marginBottom: '10px', color: '#991b1b' }}>⚠ 현장 삭제</h3>
            <p style={{ fontSize: '13px', color: '#444', lineHeight: 1.6, marginBottom: '14px' }}>
              "{deleteTarget.site.name || deleteTarget.site.slug}" 현장과 연결된 모든 데이터(타입, 분양가, 사진 등)가 삭제되며 되돌릴 수 없습니다.
              삭제하려면 아래에 현장 이름을 정확히 입력하세요.
            </p>
            <p style={{ fontSize: '12px', color: '#888', marginBottom: '6px' }}>현장 이름: <strong>{deleteTarget.site.name || deleteTarget.site.slug}</strong></p>
            <input
              value={deleteNameInput}
              onChange={e => setDeleteNameInput(e.target.value)}
              placeholder="현장 이름 입력"
              style={{ width: '100%', height: '38px', border: '1px solid #ddd', borderRadius: '6px', padding: '0 12px', fontSize: '14px', marginBottom: '12px', outline: 'none', boxSizing: 'border-box' }}
            />
            {deleteError && (
              <p style={{ fontSize: '12px', color: '#b91c1c', marginBottom: '12px' }}>{deleteError}</p>
            )}
            <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
              <button onClick={closeDeleteSiteModal} disabled={deleting} style={{ padding: '8px 18px', border: '1px solid #ddd', borderRadius: '6px', background: '#fff', color: '#666', fontSize: '13px', fontWeight: 600, cursor: 'pointer' }}>취소</button>
              <button
                onClick={handleConfirmDeleteSite}
                disabled={deleting || deleteNameInput.trim() !== (deleteTarget.site.name || deleteTarget.site.slug || '').trim()}
                style={{
                  padding: '8px 18px', border: 'none', borderRadius: '6px', fontSize: '13px', fontWeight: 700,
                  background: deleteNameInput.trim() === (deleteTarget.site.name || deleteTarget.site.slug || '').trim() ? '#991b1b' : '#f3f4f6',
                  color: deleteNameInput.trim() === (deleteTarget.site.name || deleteTarget.site.slug || '').trim() ? '#fff' : '#bbb',
                  cursor: deleting ? 'default' : 'pointer',
                }}
              >
                {deleting ? '삭제 중...' : '완전히 삭제'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
