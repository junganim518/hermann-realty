import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { getAuthUser } from '@/lib/apiAuth';
import { notifyIndexNow } from '@/lib/indexnow';
import { validateSiteImport, type ParsedImport } from '@/lib/siteImportValidate';

const BASE_URL = 'https://hermann-realty.com';
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const TOP_LEVEL_STRING_FIELDS = ['name', 'badge_text', 'headline', 'subtitle', 'cta_phone', 'cta_hours', 'meta_title', 'meta_description'] as const;
const TOP_LEVEL_ARRAY_FIELDS = ['chips', 'stats', 'core_items', 'overview_items', 'lease_items', 'location_items', 'faqs'] as const;

const FIELD_LABEL: Record<string, string> = {
  name: '현장명', badge_text: '상단 뱃지 문구', headline: '제목(헤드라인)', subtitle: '부제',
  cta_phone: '전화번호', cta_hours: '운영시간', meta_title: 'meta title', meta_description: 'meta description',
  chips: '히어로 칩', stats: '숫자 띠', core_items: '핵심 정보', overview_items: '단지 개요',
  lease_items: '임대차 현황', location_items: '입지·주거 환경', faqs: '자주 묻는 질문',
};

function isEmptyString(v: unknown): boolean {
  return v === null || v === undefined || (typeof v === 'string' && v.trim() === '');
}
function isEmptyArray(v: unknown): boolean {
  return !Array.isArray(v) || v.length === 0;
}

// 관리자 전용(service 아님) — RLS가 authenticated에게 전체 권한을 주므로, 호출자가 이미
// getAuthUser로 인증 확인된 뒤에만 이 supabase 클라이언트를 쓴다(아래 라우트 핸들러 본문).
function adminClient(token: string) {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { global: { headers: { Authorization: `Bearer ${token}` } } }
  );
}

export async function POST(req: NextRequest) {
  const user = await getAuthUser(req);
  if (!user) {
    return NextResponse.json({ error: '인증이 필요합니다.' }, { status: 401 });
  }
  const token = req.headers.get('authorization')!.replace(/^Bearer\s+/i, '');
  const supabase = adminClient(token);

  let body: { siteId?: string; text?: string; mode?: string; dryRun?: boolean };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: '잘못된 요청 본문입니다.' }, { status: 400 });
  }

  const { siteId, text, mode, dryRun } = body;
  if (!siteId || !UUID_PATTERN.test(siteId)) {
    return NextResponse.json({ error: 'siteId 형식이 올바르지 않습니다.' }, { status: 400 });
  }
  if (typeof text !== 'string' || !text.trim()) {
    return NextResponse.json({ error: '가져올 내용(JSON)이 비어 있습니다.' }, { status: 400 });
  }
  const importMode: 'fill' | 'overwrite' = mode === 'overwrite' ? 'overwrite' : 'fill';

  const { data: site, error: siteErr } = await supabase.from('site_pages').select('*').eq('id', siteId).maybeSingle();
  if (siteErr) return NextResponse.json({ error: `현장 조회 실패: ${siteErr.message}` }, { status: 500 });
  if (!site) return NextResponse.json({ error: '현장을 찾을 수 없습니다.' }, { status: 404 });

  const { data: types, error: typesErr } = await supabase.from('site_types').select('*').eq('site_id', siteId);
  if (typesErr) return NextResponse.json({ error: `타입 조회 실패: ${typesErr.message}` }, { status: 500 });
  const { data: prices, error: pricesErr } = await supabase.from('site_prices').select('*').eq('site_id', siteId);
  if (pricesErr) return NextResponse.json({ error: `분양가 조회 실패: ${pricesErr.message}` }, { status: 500 });

  const { data: parsedData, errors, warnings, summary } = validateSiteImport(text);

  // 이미 값이 있어서 fill 모드면 건너뛰고 overwrite 모드면 대체될 항목 목록(미리보기용).
  const existingConflicts: string[] = [];
  if (parsedData) {
    for (const f of TOP_LEVEL_STRING_FIELDS) {
      if (parsedData[f] !== undefined && !isEmptyString((site as any)[f])) existingConflicts.push(FIELD_LABEL[f]);
    }
    for (const f of TOP_LEVEL_ARRAY_FIELDS) {
      if (parsedData[f] !== undefined && !isEmptyArray((site as any)[f])) existingConflicts.push(FIELD_LABEL[f]);
    }
    if (parsedData.types) {
      for (const t of parsedData.types) {
        const existing = (types ?? []).find((x: any) => x.name === t.name);
        if (existing) existingConflicts.push(`타입 "${t.name}"`);
      }
    }
    if (parsedData.prices) {
      for (const p of parsedData.prices) {
        const existing = (prices ?? []).find((x: any) => x.type_name === p.type_name && (x.floor_label ?? '') === (p.floor_label ?? ''));
        if (existing) existingConflicts.push(`분양가 "${p.type_name}${p.floor_label ? ' · ' + p.floor_label : ''}"`);
      }
    }
  }

  if (dryRun) {
    return NextResponse.json({
      ok: errors.length === 0,
      errors,
      warnings,
      summary: { ...summary, existingConflicts },
    });
  }

  if (errors.length > 0 || !parsedData) {
    return NextResponse.json({ error: '오류가 있어 적용할 수 없습니다.', errors, warnings }, { status: 400 });
  }

  const applied = await applyImport(supabase, siteId, site, (types ?? []) as any[], (prices ?? []) as any[], parsedData, importMode);
  if (applied.error) {
    return NextResponse.json({ error: applied.error }, { status: 500 });
  }

  await supabase.from('site_pages').update({ updated_at: new Date().toISOString() }).eq('id', siteId);

  // 이미 게시 중인 현장이면 검색엔진에 재알림(비공개 현장은 알릴 공개 URL이 없으므로 생략).
  // 실패해도 이 응답에는 영향 없음(notifyIndexNow 내부에서 전부 삼켜짐).
  if (site.is_published && site.slug) {
    await notifyIndexNow([`${BASE_URL}/projects/${site.slug}`]);
  }

  return NextResponse.json({ ok: true, applied: applied.counts, warnings });
}

async function applyImport(
  supabase: ReturnType<typeof adminClient>,
  siteId: string,
  site: Record<string, any>,
  existingTypes: Record<string, any>[],
  existingPrices: Record<string, any>[],
  data: ParsedImport,
  mode: 'fill' | 'overwrite'
): Promise<{ error?: string; counts: Record<string, number> }> {
  const counts: Record<string, number> = { fields: 0, types_updated: 0, types_added: 0, prices_updated: 0, prices_added: 0 };

  const pagePatch: Record<string, any> = {};
  for (const f of TOP_LEVEL_STRING_FIELDS) {
    if (data[f] === undefined) continue;
    if (mode === 'overwrite' || isEmptyString(site[f])) { pagePatch[f] = data[f]; counts.fields++; }
  }
  for (const f of TOP_LEVEL_ARRAY_FIELDS) {
    if (data[f] === undefined) continue;
    if (mode === 'overwrite' || isEmptyArray(site[f])) { pagePatch[f] = data[f]; counts.fields++; }
  }
  if (Object.keys(pagePatch).length > 0) {
    const { error } = await supabase.from('site_pages').update(pagePatch).eq('id', siteId);
    if (error) return { error: `현장 정보 저장 실패: ${error.message}`, counts };
  }

  if (data.types) {
    let nextSort = existingTypes.length > 0 ? Math.max(...existingTypes.map(t => t.sort ?? 0)) + 1 : 0;
    for (const t of data.types) {
      const existing = existingTypes.find(x => x.name === t.name);
      if (existing) {
        const patch: Record<string, any> = {};
        if (t.unit_count !== undefined && (mode === 'overwrite' || existing.unit_count == null)) patch.unit_count = t.unit_count;
        if (t.area_rows !== undefined && (mode === 'overwrite' || isEmptyArray(existing.area_rows))) patch.area_rows = t.area_rows;
        if (t.plan_caption_1 !== undefined && (mode === 'overwrite' || isEmptyString(existing.plan_caption_1))) patch.plan_caption_1 = t.plan_caption_1;
        if (t.plan_caption_2 !== undefined && (mode === 'overwrite' || isEmptyString(existing.plan_caption_2))) patch.plan_caption_2 = t.plan_caption_2;
        if (Object.keys(patch).length > 0) {
          const { error } = await supabase.from('site_types').update(patch).eq('id', existing.id);
          if (error) return { error: `타입(${t.name}) 저장 실패: ${error.message}`, counts };
          counts.types_updated++;
        }
      } else {
        const { error } = await supabase.from('site_types').insert({
          site_id: siteId, name: t.name, unit_count: t.unit_count ?? null, area_rows: t.area_rows ?? [],
          plan_caption_1: t.plan_caption_1 ?? null, plan_caption_2: t.plan_caption_2 ?? null, sort: nextSort,
        });
        if (error) return { error: `타입(${t.name}) 추가 실패: ${error.message}`, counts };
        nextSort++;
        counts.types_added++;
      }
    }
  }

  if (data.prices) {
    let nextSort = existingPrices.length > 0 ? Math.max(...existingPrices.map(p => p.sort ?? 0)) + 1 : 0;
    for (const p of data.prices) {
      const existing = existingPrices.find(x => x.type_name === p.type_name && (x.floor_label ?? '') === (p.floor_label ?? ''));
      let priceId: string | null = existing?.id ?? null;
      if (existing) {
        const patch: Record<string, any> = {};
        if (p.range_text !== undefined && (mode === 'overwrite' || isEmptyString(existing.range_text))) patch.range_text = p.range_text;
        if (Object.keys(patch).length > 0) {
          const { error } = await supabase.from('site_prices').update(patch).eq('id', existing.id);
          if (error) return { error: `분양가(${p.type_name}) 저장 실패: ${error.message}`, counts };
        }
        counts.prices_updated++;
      } else {
        const { data: inserted, error } = await supabase.from('site_prices').insert({
          site_id: siteId, type_name: p.type_name, floor_label: p.floor_label ?? null, range_text: p.range_text ?? null, sort: nextSort,
        }).select('id').single();
        if (error) return { error: `분양가(${p.type_name}) 추가 실패: ${error.message}`, counts };
        priceId = inserted.id;
        nextSort++;
        counts.prices_added++;
      }

      if (p.exact_amount !== undefined && priceId) {
        const existingExact = existing
          ? (await supabase.from('site_price_exact').select('exact_amount').eq('price_id', priceId).maybeSingle()).data
          : null;
        if (mode === 'overwrite' || existingExact?.exact_amount == null) {
          const { error } = await supabase.from('site_price_exact').upsert({ price_id: priceId, exact_amount: p.exact_amount });
          if (error) return { error: `정확한 금액 저장 실패: ${error.message}`, counts };
        }
      }
    }
  }

  return { counts };
}
