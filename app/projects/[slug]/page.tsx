import type { Metadata } from 'next';
import { createClient } from '@supabase/supabase-js';
import { notFound } from 'next/navigation';
import ProjectLanding, { type SitePageData, type SiteType, type SitePhoto, type SitePrice } from './ProjectLanding';
import { cleanText } from '@/lib/sitePageUtils';

// 매물 상세페이지(app/item/view/[id])·오피스텔 특별분양 페이지와 같은 이유 — 게시 스위치를 끄면
// 즉시 내려가야 하고, CSR로만 그려서 서버 HTML이 비어 Soft 404로 판정되는 문제를 피하기 위해
// 서버에서 먼저 데이터를 읽는다.
export const dynamic = 'force-dynamic';

const supabaseNoStore = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  { global: { fetch: (url, options) => fetch(url, { ...(options ?? {}), cache: 'no-store' }) } }
);

const BASE_URL = 'https://hermann-realty.com';
const FALLBACK_IMAGE = `${BASE_URL}/og-image.png`;

async function fetchSitePage(slug: string): Promise<SitePageData | null> {
  const { data } = await supabaseNoStore
    .from('site_pages_public')
    .select('*')
    .eq('slug', slug)
    .maybeSingle();
  return data as SitePageData | null;
}

async function fetchSiteTypes(siteId: string): Promise<SiteType[]> {
  const { data } = await supabaseNoStore
    .from('site_types_public')
    .select('*')
    .eq('site_id', siteId)
    .order('sort');
  return (data ?? []) as SiteType[];
}

async function fetchSitePhotos(siteId: string): Promise<SitePhoto[]> {
  const { data } = await supabaseNoStore
    .from('site_photos_public')
    .select('*')
    .eq('site_id', siteId)
    .order('sort');
  return (data ?? []) as SitePhoto[];
}

async function fetchSitePrices(siteId: string): Promise<SitePrice[]> {
  const { data } = await supabaseNoStore
    .from('site_prices_public')
    .select('*')
    .eq('site_id', siteId)
    .order('sort');
  return (data ?? []) as SitePrice[];
}

export async function generateMetadata(
  { params }: { params: Promise<{ slug: string }> | { slug: string } }
): Promise<Metadata> {
  const { slug } = await Promise.resolve(params);
  const page = await fetchSitePage(slug);
  if (!page) return { title: { absolute: '페이지를 찾을 수 없습니다 | 헤르만부동산' } };

  const name = cleanText(page.name) ?? '분양 안내';
  const title = cleanText(page.meta_title) ?? `${name} | 헤르만부동산`;
  const description = cleanText(page.meta_description)
    ?? `${name} 분양 안내. 분양 문의는 헤르만부동산 010-8680-8151.`;
  const canonical = `${BASE_URL}/projects/${slug}`;
  const ogImage = cleanText(page.hero_image_url) ?? FALLBACK_IMAGE;

  return {
    title: { absolute: title },
    description,
    alternates: { canonical },
    openGraph: { siteName: '헤르만부동산', title, description, url: canonical, images: [{ url: ogImage }] },
    twitter: { card: 'summary_large_image', title, description, images: [ogImage] },
  };
}

export default async function SitePage({
  params,
}: {
  params: Promise<{ slug: string }> | { slug: string };
}) {
  const { slug } = await Promise.resolve(params);
  const page = await fetchSitePage(slug);
  if (!page) notFound(); // 비공개(is_published=false)·미존재 모두 뷰에 행이 없음 — 실제 404 반환

  const [types, photos, prices] = await Promise.all([
    fetchSiteTypes(page.id),
    fetchSitePhotos(page.id),
    fetchSitePrices(page.id),
  ]);

  return <ProjectLanding data={page} types={types} photos={photos} prices={prices} />;
}
