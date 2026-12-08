import type { MetadataRoute } from 'next';
import { supabase } from '@/lib/supabase';

export const revalidate = 3600; // 1시간마다 재생성

const BASE_URL = 'https://hermann-realty.com';
const SITE_UPDATED = new Date('2026-05-19');

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const staticEntries: MetadataRoute.Sitemap = [
    { url: BASE_URL, lastModified: SITE_UPDATED, changeFrequency: 'daily', priority: 1 },
    { url: `${BASE_URL}/properties`, lastModified: SITE_UPDATED, changeFrequency: 'daily', priority: 0.8 },
    { url: `${BASE_URL}/map`, lastModified: SITE_UPDATED, changeFrequency: 'daily', priority: 0.8 },
    { url: `${BASE_URL}/news`, lastModified: SITE_UPDATED, changeFrequency: 'daily', priority: 0.5 },
    { url: `${BASE_URL}/properties/large-store`, lastModified: SITE_UPDATED, changeFrequency: 'weekly', priority: 0.7 },
    { url: `${BASE_URL}/properties/boramae-precent`, lastModified: SITE_UPDATED, changeFrequency: 'weekly', priority: 0.8 },
  ];

  // 오피스텔 특별분양 페이지 — 게시 상태(precent_officetel_page_public에 행이 있을 때)일 때만 포함
  try {
    const { data: officetelRow } = await supabase
      .from('precent_officetel_page_public')
      .select('updated_at')
      .limit(1)
      .maybeSingle();
    if (officetelRow) {
      staticEntries.push({
        url: `${BASE_URL}/properties/boramae-precent-officetel`,
        lastModified: officetelRow.updated_at ? new Date(officetelRow.updated_at) : SITE_UPDATED,
        changeFrequency: 'weekly',
        priority: 0.8,
      });
    }
  } catch (err) {
    console.error('[sitemap] precent_officetel_page_public fetch error', err);
  }

  // 공개 조회용 뷰 + anon 키만 사용(서비스 키 미사용). Supabase 기본 PostgREST 응답 제한(1000행)을
  // 넘는 매물 수에도 누락이 없도록 range()로 페이지를 나눠 전부 조회. 조회 자체가 실패해도
  // (네트워크 오류 등) 아래 try/catch가 막아 사이트맵은 위 고정 항목만으로 정상 응답한다.
  let dynamicEntries: MetadataRoute.Sitemap = [];
  try {
    const PAGE_SIZE = 1000;
    let allProperties: any[] = [];
    let from = 0;
    while (true) {
      const { data, error } = await supabase
        .from('public_properties')
        .select('property_number, updated_at')
        .eq('status', '거래중') // sitemap엔 거래중 매물만 노출(보류/거래완료/공동중개매물 제외)
        .range(from, from + PAGE_SIZE - 1);
      if (error) throw error;
      const page = data ?? [];
      allProperties = allProperties.concat(page);
      if (page.length < PAGE_SIZE) break;
      from += PAGE_SIZE;
    }

    dynamicEntries = allProperties.map((p: any) => ({
      url: `${BASE_URL}/item/view/${p.property_number}`,
      lastModified: p.updated_at ? new Date(p.updated_at) : SITE_UPDATED,
      changeFrequency: 'weekly' as const,
      priority: 0.7,
    }));
  } catch (err) {
    console.error('[sitemap] public_properties fetch error', err);
  }

  // 범용 현장 분양 페이지(site_pages) — 게시된 현장만 포함.
  let siteEntries: MetadataRoute.Sitemap = [];
  try {
    const { data, error } = await supabase
      .from('site_pages_public')
      .select('slug, updated_at');
    if (error) throw error;
    siteEntries = (data ?? []).map((s: any) => ({
      url: `${BASE_URL}/projects/${s.slug}`,
      lastModified: s.updated_at ? new Date(s.updated_at) : SITE_UPDATED,
      changeFrequency: 'weekly' as const,
      priority: 0.7,
    }));
  } catch (err) {
    console.error('[sitemap] site_pages_public fetch error', err);
  }

  return [...staticEntries, ...dynamicEntries, ...siteEntries];
}
