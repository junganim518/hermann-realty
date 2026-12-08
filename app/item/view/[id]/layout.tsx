import type { Metadata } from 'next';
import { supabase } from '@/lib/supabase';
import { extractCityRegion } from '@/lib/addressRegion';

const PROPERTY_SELECT =
  'id, property_number, title, address, building_name, unit_number, transaction_type, ' +
  'deposit, monthly_rent, sale_price, maintenance_fee, premium, supply_area, exclusive_area, ' +
  'current_floor, total_floor, description, property_type, latitude, longitude, created_at, ' +
  'status, is_sold, agent_id';

const isIndexable = (p: Record<string, any>) =>
  p.status === '거래중' && !p.is_sold;

// XSS 방지: JSON-LD 내 < 를 유니코드 이스케이프
function safeJsonLd(obj: object): string {
  return JSON.stringify(obj).replace(/</g, '\\u003c');
}

async function fetchProperty(propertyNumber: string) {
  // anon은 properties 테이블 SELECT 권한이 없음 (RLS 제거 후 public_properties 뷰로만 접근 가능)
  const { data: raw, error } = await supabase
    .from('public_properties')
    .select(PROPERTY_SELECT)
    .eq('property_number', propertyNumber)
    .single();
  if (error) console.error('[JSON-LD] property fetch error:', error.message);
  return (raw as Record<string, any>) ?? null;
}

async function fetchImages(propertyId: string, limit = 5) {
  const { data } = await supabase
    .from('property_images')
    .select('image_url, order_index')
    .eq('property_id', propertyId)
    .order('order_index', { ascending: true })
    .limit(limit);
  return (data ?? []) as { image_url: string }[];
}

export async function generateMetadata(
  { params }: { params: Promise<{ id: string }> | { id: string } }
): Promise<Metadata> {
  const { id } = await Promise.resolve(params);
  const property = await fetchProperty(id);

  if (!property) {
    return { title: { absolute: '매물 정보 없음 | 헤르만부동산' } };
  }

  const noIndex = !isIndexable(property);

  // 보류·공동중개매물은 검색엔진/공유 미리보기에 실제 매물 정보(제목·가격·주소)가 노출되지
  // 않도록 일반 문구로 대체 — noindex는 isIndexable에 의해 그대로 유지됨
  const isPendingStatus = property.status === '보류' || property.status === '공동중개매물';
  if (isPendingStatus) {
    const genericTitle = '헤르만부동산 상가·사무실 매물';
    const genericDesc = '헤르만공인중개사사무소의 상가·사무실 매물 정보입니다.';
    const genericImage = 'https://hermann-realty.com/og-image.png';
    return {
      title: { absolute: genericTitle },
      description: genericDesc,
      alternates: { canonical: `https://hermann-realty.com/item/view/${property.property_number}` },
      robots: { index: false, follow: false },
      openGraph: { siteName: '헤르만부동산', title: genericTitle, description: genericDesc, images: [{ url: genericImage }] },
      twitter: { card: 'summary_large_image', title: genericTitle, description: genericDesc, images: [genericImage] },
    };
  }

  const imgs = await fetchImages(property.id, 1);

  const propertyNumber = property.property_number || '';
  const customTitle = (property.title || '').trim();
  const transactionType = property.transaction_type || '';
  const propertyType = property.property_type || '';
  const exclusiveArea = property.exclusive_area || '';

  const firstImage = (imgs[0]?.image_url || '').trim() || 'https://hermann-realty.com/og-image.png';
  const headline = customTitle || [propertyType, transactionType].filter(Boolean).join(' ');
  const title = `${headline} - 헤르만부동산`;
  const descPriceParts: string[] = [];
  if (transactionType === '월세') {
    if (property.deposit) descPriceParts.push(`보증금 ${Number(property.deposit).toLocaleString()}만원`);
    if (property.monthly_rent) descPriceParts.push(`월세 ${Number(property.monthly_rent).toLocaleString()}만원`);
  } else if (transactionType === '전세') {
    if (property.deposit) descPriceParts.push(`보증금 ${Number(property.deposit).toLocaleString()}만원`);
  } else if (transactionType === '매매') {
    const saleVal = property.sale_price || property.deposit;
    if (saleVal) descPriceParts.push(`매매가 ${Number(saleVal).toLocaleString()}만원`);
  }
  const descAreaM2 = parseFloat(String(exclusiveArea || property.supply_area || ''));
  const descAreaStr = !isNaN(descAreaM2) && descAreaM2 > 0
    ? `전용 ${descAreaM2}㎡(${(descAreaM2 / 3.3058).toFixed(1)}평)`
    : '';
  const description = [
    (property.address ? (property.address.match(/(.+동)/)?.[1] ?? property.address) : ''),
    propertyType,
    transactionType,
    ...descPriceParts,
    descAreaStr,
  ].filter(Boolean).join(' ') + ' - 헤르만공인중개사사무소';

  return {
    title: { absolute: title },
    description,
    alternates: { canonical: `https://hermann-realty.com/item/view/${property.property_number}` },
    // 여기 도달하는 시점엔 보류·공동중개매물은 위에서 이미 걸러짐 — 남는 noIndex 케이스는
    // 거래완료(또는 is_sold)뿐이므로 noindex,follow(링크는 따라가되 색인만 제외)로 설정.
    ...(noIndex && { robots: { index: false, follow: true } }),
    openGraph: { siteName: '헤르만부동산', title, description, images: [{ url: firstImage }] },
    twitter: { card: 'summary_large_image', title, description, images: [firstImage] },
  };
}

export default async function ItemViewLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ id: string }> | { id: string };
}) {
  const { id } = await Promise.resolve(params);

  const property = await fetchProperty(id);
  console.log('[JSON-LD] layout id:', id, '/ property:', property?.property_number ?? 'null');

  let jsonLdStr: string | null = null;

  if (property && isIndexable(property)) {
    const imgs = await fetchImages(property.id, 5);

    const customTitle = (property.title || '').trim();
    const headline = customTitle || [property.property_type, property.transaction_type].filter(Boolean).join(' ');
    const name = [property.property_number, headline].filter(Boolean).join(' ');
    const cityRegion = extractCityRegion(property.address);
    const autoDesc = [cityRegion?.locality, property.property_type, property.transaction_type,
      property.exclusive_area ? `${property.exclusive_area}㎡` : ''].filter(Boolean).join(' ');
    const description = (property.description || '').trim() || autoDesc;
    const images = imgs.map(i => i.image_url).filter(Boolean);

    const ld: Record<string, unknown> = {
      '@context': 'https://schema.org',
      '@type': 'RealEstateListing',
      name,
      description,
      url: `https://hermann-realty.com/item/view/${property.property_number}`,
    };

    if (images.length > 0) ld.image = images;
    if (property.created_at) ld.datePosted = property.created_at;

    const streetParts = [property.address, property.building_name, property.unit_number].filter(Boolean);
    if (streetParts.length > 0) {
      ld.address = {
        '@type': 'PostalAddress',
        streetAddress: streetParts.join(' '),
        ...(cityRegion ? { addressLocality: cityRegion.locality, addressRegion: cityRegion.region } : {}),
        addressCountry: 'KR',
      };
    }

    const lat = parseFloat(String(property.latitude ?? ''));
    const lng = parseFloat(String(property.longitude ?? ''));
    if (!isNaN(lat) && !isNaN(lng) && lat !== 0 && lng !== 0) {
      ld.geo = { '@type': 'GeoCoordinates', latitude: lat, longitude: lng };
    }

    const area = parseFloat(String(property.exclusive_area ?? ''));
    if (!isNaN(area) && area > 0) {
      ld.floorSize = { '@type': 'QuantitativeValue', value: area, unitCode: 'MTK' };
    }

    const tx = property.transaction_type;
    if (tx === '월세' && property.monthly_rent) {
      const priceDesc = [
        property.deposit ? `보증금 ${property.deposit}만원` : '',
        `월세 ${property.monthly_rent}만원`,
      ].filter(Boolean).join(' / ');
      ld.offers = { '@type': 'Offer', price: property.monthly_rent, priceCurrency: 'KRW', description: priceDesc };
    } else if (tx === '전세' && property.deposit) {
      ld.offers = { '@type': 'Offer', price: property.deposit, priceCurrency: 'KRW', description: `보증금 ${property.deposit}만원` };
    } else if (tx === '매매') {
      const saleVal = property.sale_price || property.deposit;
      if (saleVal) ld.offers = { '@type': 'Offer', price: saleVal, priceCurrency: 'KRW' };
    }

    jsonLdStr = safeJsonLd(ld);
    console.log('[JSON-LD] built, length:', jsonLdStr.length);
  }

  return (
    <>
      {jsonLdStr && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: jsonLdStr }}
        />
      )}
      {children}
    </>
  );
}
