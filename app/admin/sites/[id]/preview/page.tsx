'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import ProjectLanding, {
  type SitePageData, type SiteType, type SitePhoto, type SitePrice,
} from '@/app/projects/[slug]/ProjectLanding';

export default function SitePreviewPage() {
  const params = useParams();
  const siteId = params?.id as string;
  const router = useRouter();
  const [authChecked, setAuthChecked] = useState(false);
  const [data, setData] = useState<SitePageData | null>(null);
  const [types, setTypes] = useState<SiteType[]>([]);
  const [photos, setPhotos] = useState<SitePhoto[]>([]);
  const [prices, setPrices] = useState<SitePrice[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!session) { router.replace('/login'); return; }
      setAuthChecked(true);
    });
  }, [router]);

  useEffect(() => {
    if (!authChecked || !siteId) return;
    (async () => {
      const [{ data: pageRow, error: pageErr }, { data: typeRows }, { data: photoRows }, { data: priceRows }] = await Promise.all([
        supabase.from('site_pages').select('*').eq('id', siteId).maybeSingle(),
        supabase.from('site_types').select('*').eq('site_id', siteId).order('sort'),
        supabase.from('site_photos').select('*').eq('site_id', siteId).order('sort'),
        supabase.from('site_prices').select('*').eq('site_id', siteId).order('sort'),
      ]);
      if (pageErr) { setErrorMsg(`불러오기 실패: ${pageErr.message}`); setLoading(false); return; }
      if (!pageRow) { setErrorMsg('현장을 찾을 수 없습니다.'); setLoading(false); return; }
      setData(pageRow as SitePageData);
      setTypes((typeRows ?? []) as SiteType[]);
      setPhotos((photoRows ?? []) as SitePhoto[]);
      setPrices((priceRows ?? []) as SitePrice[]);
      setLoading(false);
    })();
  }, [authChecked, siteId]);

  if (!authChecked) return null;

  return (
    <div>
      <div style={{ position: 'sticky', top: 0, zIndex: 1000, background: '#1a1a1a', color: '#fff', padding: '10px 16px', textAlign: 'center', fontSize: '13px', fontWeight: 700 }}>
        미리보기 — 방문자에게 공개되지 않습니다 {data && `(현재: ${data.is_published ? '게시 중' : '비공개'})`}
      </div>
      {loading ? (
        <p style={{ textAlign: 'center', color: '#aaa', padding: '60px 20px' }}>불러오는 중...</p>
      ) : errorMsg || !data ? (
        <p style={{ textAlign: 'center', color: '#888', padding: '60px 20px' }}>{errorMsg ?? '불러올 수 없습니다.'}</p>
      ) : (
        <ProjectLanding data={data} types={types} photos={photos} prices={prices} />
      )}
    </div>
  );
}
