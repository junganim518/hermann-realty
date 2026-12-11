import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { getAuthUser } from '@/lib/apiAuth';
import { deleteFromR2 } from '@/lib/r2';

// 관리자 전용(service 아님) — RLS가 authenticated에게 전체 권한을 주므로, 호출자가 이미
// getAuthUser로 인증 확인된 뒤에만 이 supabase 클라이언트를 쓴다(아래 라우트 핸들러 본문).
function adminClient(token: string) {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { global: { headers: { Authorization: `Bearer ${token}` } } }
  );
}

function r2KeyFromUrl(url: string): string | null {
  try { return new URL(url).pathname.replace(/^\//, ''); } catch { return null; }
}

// 현장(site_pages) 완전 삭제 — site_types/site_photos/site_prices/site_price_exact는
// on delete cascade로 site_pages 삭제 한 번에 함께 제거됨(site_pages_setup.sql 참고).
// 연결된 special_projects 'site:<slug>' 카드와 R2에 올린 이미지도 함께 지운다.
// 비게시 현장만 삭제 가능 — 게시 중인 현장은 먼저 /admin/sites 또는 /admin/projects에서 비게시로 바꿔야 한다.
export async function POST(req: NextRequest) {
  const user = await getAuthUser(req);
  if (!user) {
    return NextResponse.json({ error: '인증이 필요합니다.' }, { status: 401 });
  }
  const token = req.headers.get('authorization')!.replace(/^Bearer\s+/i, '');
  const supabase = adminClient(token);

  let body: { siteId?: string; confirmName?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: '잘못된 요청 본문입니다.' }, { status: 400 });
  }
  const { siteId, confirmName } = body;
  if (!siteId) {
    return NextResponse.json({ error: 'siteId가 필요합니다.' }, { status: 400 });
  }

  const { data: site, error: siteErr } = await supabase.from('site_pages').select('*').eq('id', siteId).maybeSingle();
  if (siteErr) return NextResponse.json({ error: `현장 조회 실패: ${siteErr.message}` }, { status: 500 });
  if (!site) return NextResponse.json({ error: '현장을 찾을 수 없습니다.' }, { status: 404 });
  if (site.is_published) {
    return NextResponse.json({ error: '게시 중인 현장은 삭제할 수 없습니다. 먼저 비게시로 바꿔주세요.' }, { status: 400 });
  }

  const expectedName = (site.name || site.slug || '').trim();
  if (!confirmName || confirmName.trim() !== expectedName) {
    return NextResponse.json({ error: '입력한 현장 이름이 일치하지 않습니다.' }, { status: 400 });
  }

  // R2에서 지울 이미지 URL 목록을 삭제 전에 모아둔다.
  const { data: types } = await supabase.from('site_types').select('plan_image_1, plan_image_2').eq('site_id', siteId);
  const { data: photos } = await supabase.from('site_photos').select('image_url').eq('site_id', siteId);
  const imageUrls: string[] = [];
  if (site.hero_image_url) imageUrls.push(site.hero_image_url);
  if (site.location_map_url) imageUrls.push(site.location_map_url);
  (types ?? []).forEach((t: any) => {
    if (t.plan_image_1) imageUrls.push(t.plan_image_1);
    if (t.plan_image_2) imageUrls.push(t.plan_image_2);
  });
  (photos ?? []).forEach((p: any) => { if (p.image_url) imageUrls.push(p.image_url); });

  // 홈 "특별 프로젝트" 카드 먼저 제거(실패해도 현장 데이터는 아직 안전) → 현장 본체 삭제(cascade로 하위 테이블 전부 제거).
  await supabase.from('special_projects').delete().eq('source_key', `site:${site.slug}`);

  const { error: delErr } = await supabase.from('site_pages').delete().eq('id', siteId);
  if (delErr) return NextResponse.json({ error: `삭제 실패: ${delErr.message}` }, { status: 500 });

  // R2 이미지 삭제는 DB 삭제가 끝난 뒤 — 실패해도 DB 정리는 이미 끝났으므로 결과만 함께 보고한다.
  let imagesDeleted = 0;
  let imagesFailed = 0;
  for (const url of imageUrls) {
    const key = r2KeyFromUrl(url);
    if (!key) { imagesFailed++; continue; }
    try { await deleteFromR2(key); imagesDeleted++; } catch { imagesFailed++; }
  }

  return NextResponse.json({ ok: true, imagesTotal: imageUrls.length, imagesDeleted, imagesFailed });
}
