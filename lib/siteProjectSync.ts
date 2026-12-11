import { supabase } from '@/lib/supabase';
import { triggerIndexNowForSite } from '@/lib/triggerIndexNow';
import { triggerPrecentRevalidate } from '@/lib/triggerPrecentRevalidate';

export type SitePublishable = {
  id: string;
  slug: string;
  name: string | null;
  subtitle: string | null;
  badge_text: string | null;
  hero_image_url: string | null;
};

const SITE_PREFIX = 'site:';

// special_projects에 'site:<slug>' 행이 없으면 생성(제목/부제/배지/대표사진은 현장 데이터에서, visible=게시 상태),
// 있으면 visible만 게시 상태에 맞춰 동기화 — 기존 제목/부제 등 수동 수정값은 건드리지 않는다.
async function syncSpecialProjectForSite(site: SitePublishable, published: boolean): Promise<void> {
  try {
    const sourceKey = `${SITE_PREFIX}${site.slug}`;
    const { data: existing } = await supabase
      .from('special_projects').select('id, visible').eq('source_key', sourceKey).maybeSingle();
    if (existing) {
      if (existing.visible !== published) {
        await supabase.from('special_projects').update({ visible: published }).eq('id', existing.id);
      }
    } else {
      const { data: maxRows } = await supabase
        .from('special_projects').select('sort_order').order('sort_order', { ascending: false }).limit(1);
      const nextOrder = maxRows && maxRows.length > 0 ? maxRows[0].sort_order + 10 : 10;
      await supabase.from('special_projects').insert({
        title: site.name || site.slug,
        subtitle: site.subtitle || null,
        badge: site.badge_text || null,
        href: `/projects/${site.slug}`,
        image_url: site.hero_image_url || null,
        source_key: sourceKey,
        sort_order: nextOrder,
        visible: published,
      });
    }
    triggerPrecentRevalidate('/');
  } catch (err) {
    console.error('[특별 프로젝트 동기화 실패]', err);
  }
}

// site_pages.is_published 전환 + 연쇄 효과(IndexNow 알림, 홈 "특별 프로젝트" 카드 visible 동기화) 공용 로직.
// /admin/sites/[id](현장 편집 화면 자체 토글)와 /admin/projects(통합 목록의 게시 스위치)가 함께 쓴다 — 중복 구현 금지.
export async function toggleSitePublished(
  site: SitePublishable,
  nextPublished: boolean
): Promise<{ ok: true } | { ok: false; error: string }> {
  const patch: Record<string, any> = { is_published: nextPublished, updated_at: new Date().toISOString() };
  if (nextPublished) patch.published_at = new Date().toISOString();
  const { error } = await supabase.from('site_pages').update(patch).eq('id', site.id);
  if (error) return { ok: false, error: error.message };
  triggerIndexNowForSite(site.slug); // 게시/비게시 전환 둘 다 알림 — 비게시 전환 시 검색엔진이 빨리 빼가도록
  await syncSpecialProjectForSite(site, nextPublished);
  return { ok: true };
}

// site_pages의 모든 현장에 대해 special_projects 'site:<slug>' 행이 존재하도록 보장(멱등) — /admin/projects 목록 로딩 시 호출.
// 이미 행이 있는 현장은 건드리지 않고, 없는 현장만 현재 게시 상태에 맞춰(비게시면 visible=false로) 새로 만든다.
export async function ensureSpecialProjectRowsForAllSites(): Promise<void> {
  const { data: sites, error } = await supabase
    .from('site_pages').select('id, slug, name, subtitle, badge_text, hero_image_url, is_published');
  if (error || !sites || sites.length === 0) return;
  const { data: existingRows } = await supabase
    .from('special_projects').select('source_key').like('source_key', `${SITE_PREFIX}%`);
  const existingSlugs = new Set(
    (existingRows ?? []).map((r: any) => (r.source_key as string).slice(SITE_PREFIX.length))
  );
  const missing = sites.filter((s: any) => !existingSlugs.has(s.slug));
  for (const s of missing) {
    await syncSpecialProjectForSite(s as SitePublishable, s.is_published);
  }
}
