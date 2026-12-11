'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';

type SiteRow = {
  id: string;
  slug: string;
  name: string | null;
  is_published: boolean;
  updated_at: string;
};

function isMissingTableError(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  if (error.code === '42P01') return true;
  return /relation .* does not exist/i.test(error.message ?? '');
}

const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export default function SitesAdminPage() {
  const router = useRouter();
  const [authChecked, setAuthChecked] = useState(false);
  const [sites, setSites] = useState<SiteRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [tableMissing, setTableMissing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [newSlug, setNewSlug] = useState('');
  const [newName, setNewName] = useState('');
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!session) { router.replace('/login'); return; }
      setAuthChecked(true);
    });
  }, [router]);

  const load = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('site_pages')
      .select('id, slug, name, is_published, updated_at')
      .order('updated_at', { ascending: false });
    if (error) {
      if (isMissingTableError(error)) { setTableMissing(true); setLoading(false); return; }
      setErrorMsg(`불러오기 실패: ${error.message}`);
      setLoading(false);
      return;
    }
    setTableMissing(false);
    setSites((data ?? []) as SiteRow[]);
    setLoading(false);
  };

  useEffect(() => { if (authChecked) load(); }, [authChecked]);

  const handleCreate = async () => {
    const slug = newSlug.trim().toLowerCase();
    if (!slug) { alert('slug를 입력하세요.'); return; }
    if (!SLUG_PATTERN.test(slug)) { alert('slug는 영문 소문자·숫자·하이픈만 사용할 수 있습니다 (예: sinsil-js-tower).'); return; }

    setCreating(true);
    const { data: existing } = await supabase.from('site_pages').select('id').eq('slug', slug).maybeSingle();
    if (existing) {
      setCreating(false);
      alert('이미 사용 중인 slug입니다.');
      return;
    }
    const { data: inserted, error } = await supabase
      .from('site_pages')
      .insert({ slug, name: newName.trim() || null, is_published: false })
      .select('id')
      .single();
    setCreating(false);
    if (error) { alert(`생성 실패: ${error.message}`); return; }
    router.push(`/admin/sites/${inserted.id}`);
  };

  if (!authChecked) return null;

  return (
    <div style={{ minHeight: '100vh', background: '#f4f4f4', padding: '24px 16px' }}>
      <div style={{ maxWidth: '760px', margin: '0 auto' }}>
        <div style={{ marginBottom: '16px' }}>
          <a href="/admin/projects" style={{ fontSize: '13px', color: '#888', textDecoration: 'none' }}>← 프로젝트 목록</a>
          <h1 style={{ fontSize: '20px', fontWeight: 800, color: '#1a1a1a', margin: '4px 0 0' }}>현장 분양 페이지 관리</h1>
        </div>

        {errorMsg && (
          <div style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c', fontSize: '13px', borderRadius: '6px', padding: '10px 14px', marginBottom: '14px' }}>
            {errorMsg}
          </div>
        )}

        <div style={{ background: '#fff', border: '1px solid #e0e0e0', borderRadius: '8px', padding: '18px 20px', marginBottom: '16px' }}>
          <h2 style={{ fontSize: '14px', fontWeight: 800, margin: '0 0 12px' }}>새 현장 추가</h2>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <input
              value={newName}
              onChange={e => setNewName(e.target.value)}
              placeholder="현장명 (예: 신길 JS타워)"
              style={{ flex: '1 1 180px', height: '36px', border: '1px solid #ddd', borderRadius: '6px', padding: '0 10px', fontSize: '13px' }}
            />
            <input
              value={newSlug}
              onChange={e => setNewSlug(e.target.value)}
              placeholder="slug (예: sinsil-js-tower)"
              style={{ flex: '1 1 180px', height: '36px', border: '1px solid #ddd', borderRadius: '6px', padding: '0 10px', fontSize: '13px' }}
            />
            <button
              onClick={handleCreate}
              disabled={creating}
              style={{ height: '36px', padding: '0 16px', background: '#c47c30', color: '#fff', fontWeight: 700, fontSize: '13px', border: 'none', borderRadius: '6px', cursor: creating ? 'default' : 'pointer' }}
            >
              {creating ? '생성 중...' : '추가'}
            </button>
          </div>
          <p style={{ fontSize: '11px', color: '#999', margin: '8px 0 0' }}>공개 주소: hermann-realty.com/projects/[slug] — 새 현장은 비공개로 생성됩니다.</p>
        </div>

        {loading ? (
          <p style={{ textAlign: 'center', color: '#aaa', padding: '40px' }}>불러오는 중...</p>
        ) : tableMissing ? (
          <div style={{ background: '#fff', border: '1px solid #e0e0e0', borderRadius: '8px', padding: '40px 20px', textAlign: 'center', color: '#888', fontSize: '14px' }}>
            site_pages_setup.sql을 먼저 Supabase에서 실행하세요.
          </div>
        ) : sites.length === 0 ? (
          <p style={{ textAlign: 'center', color: '#aaa', padding: '40px' }}>등록된 현장이 없습니다.</p>
        ) : (
          <div style={{ background: '#fff', border: '1px solid #e0e0e0', borderRadius: '8px', overflow: 'hidden' }}>
            {sites.map(s => (
              <a
                key={s.id}
                href={`/admin/sites/${s.id}`}
                style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '14px 18px', borderBottom: '1px solid #f0f0f0', textDecoration: 'none', color: '#1a1a1a' }}
              >
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: '14px', fontWeight: 700 }}>{s.name || '(이름 없음)'}</div>
                  <div style={{ fontSize: '12px', color: '#999' }}>/projects/{s.slug}</div>
                </div>
                <span style={{
                  fontSize: '11px', fontWeight: 700, padding: '3px 10px', borderRadius: '999px',
                  background: s.is_published ? '#dcfce7' : '#f3f4f6', color: s.is_published ? '#16a34a' : '#888',
                }}>
                  {s.is_published ? '게시 중' : '비공개'}
                </span>
                <span style={{ fontSize: '12px', color: '#aaa', flexShrink: 0 }}>{new Date(s.updated_at).toLocaleDateString('ko-KR')}</span>
              </a>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
