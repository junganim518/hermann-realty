import type { Metadata } from 'next';
import { createClient } from '@supabase/supabase-js';
import { notFound } from 'next/navigation';
import OfficetelLanding, { type OfficetelPageData, type OfficetelPhoto } from './OfficetelLanding';
import { parseFaq } from './officetelParsers';

// 매물 상세페이지(app/item/view/[id])와 같은 이유 — 게시 스위치를 끄면 즉시 내려가야 하고,
// CSR로만 그려서 서버 HTML이 비어 Soft 404로 판정되는 문제를 피하기 위해 서버에서 먼저 데이터를 읽는다.
export const dynamic = 'force-dynamic';

const supabaseNoStore = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  { global: { fetch: (url, options) => fetch(url, { ...(options ?? {}), cache: 'no-store' }) } }
);

const PAGE_URL = 'https://hermann-realty.com/properties/boramae-precent-officetel';
const PAGE_TITLE = '동작 보라매역 프리센트 오피스텔 특별분양 | 헤르만부동산';
// 설명문 기본값 — 관리자 화면(기본 정보 > 핵심 한 줄 요약/페이지 제목)이 비어 있을 때만 쓰인다.
// 우선순위는 그대로(summary_text > title > 이 기본값), 이 기본값 문구만 교체한 것.
const PAGE_DESCRIPTION_DEFAULT =
  '동작 보라매역 프리센트 오피스텔 특별분양. 7호선·신림선 더블역세권, O타입 투룸 전용 29.09㎡, 즉시 입주 가능. 분양 문의는 헤르만부동산 010-8680-8151.';
// 오피스텔 자체 대표 사진이 없을 때의 2차 대체 이미지 — 상가 페이지(boramae-precent)가
// og:image로 쓰는 것과 같은 고정 건물 CG 이미지를 그대로 따른다.
const SHOP_FALLBACK_IMAGE = 'https://hermann-realty.com/hero-building-cg.png';

async function fetchPublicPage() {
  // select('*') — complex_text/items_text/faq_text 컬럼이 아직 없는(SQL 미실행) 상태에서도
  // 에러 없이 동작해야 하므로 명시적 컬럼 목록 대신 와일드카드로 읽는다. 뷰 자체가 이미
  // published=true인 안전한 컬럼만 노출하도록 구성되어 있어 와일드카드라도 노출 범위는 그대로다.
  const { data } = await supabaseNoStore
    .from('precent_officetel_page_public')
    .select('*')
    .maybeSingle();
  return data as OfficetelPageData | null;
}

async function fetchPublicPhotos(): Promise<OfficetelPhoto[]> {
  // select('*') — tag/caption 컬럼이 아직 없는(SQL 미실행) 상태에서도 에러 없이 동작해야 함
  const { data } = await supabaseNoStore
    .from('precent_officetel_photos_public')
    .select('*')
    .order('sort_order');
  return (data ?? []) as OfficetelPhoto[];
}

export async function generateMetadata(): Promise<Metadata> {
  const pageRow = await fetchPublicPage();
  const description = pageRow?.summary_text || pageRow?.title || PAGE_DESCRIPTION_DEFAULT;

  // 사진 조회 실패가 메타 생성 전체를 깨뜨리지 않게 분리 — 실패/미게시 시 상가 페이지와
  // 같은 고정 이미지로 대체하고, 그것조차 없을 상황은 없으므로(상수) og:image는 항상 채워짐.
  let ogImage: string | undefined = SHOP_FALLBACK_IMAGE;
  if (pageRow) {
    try {
      const photos = await fetchPublicPhotos();
      if (photos[0]?.url) ogImage = photos[0].url;
    } catch (err) {
      console.error('[오피스텔 메타 og:image 사진 조회 실패]', err);
    }
  }

  return {
    title: { absolute: PAGE_TITLE },
    description,
    alternates: { canonical: PAGE_URL },
    openGraph: {
      siteName: '헤르만부동산',
      title: PAGE_TITLE,
      description,
      url: PAGE_URL,
      images: ogImage ? [{ url: ogImage }] : undefined,
    },
    twitter: {
      card: 'summary_large_image',
      title: PAGE_TITLE,
      description,
      images: ogImage ? [ogImage] : undefined,
    },
  };
}

export default async function BoramaeOfficetelPage() {
  const pageRow = await fetchPublicPage();
  if (!pageRow) notFound(); // 게시 전(published=false)이면 뷰에 행이 없음 — 실제 404 반환

  const photos = await fetchPublicPhotos();
  const faqItems = parseFaq(pageRow.faq_text); // 화면과 같은 파서를 써서 JSON-LD 텍스트가 항상 일치하게 함

  return (
    <>
      {faqItems.length > 0 && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              '@context': 'https://schema.org',
              '@type': 'FAQPage',
              mainEntity: faqItems.map(f => ({
                '@type': 'Question',
                name: f.question,
                acceptedAnswer: { '@type': 'Answer', text: f.answer },
              })),
            }),
          }}
        />
      )}
      <OfficetelLanding data={pageRow} photos={photos} />
    </>
  );
}
