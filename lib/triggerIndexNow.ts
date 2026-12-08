import { supabase } from '@/lib/supabase';

// 매물 등록/수정/상태변경/삭제 후 호출 — 검색엔진(네이버 등)에 변경된 URL을 알린다.
// property_number(보통 숫자) 또는 properties.id(UUID) 중 아무거나 넘기면 됨, 최대 50개.
// await하지 않고 호출하는 용도 — 실패해도 매물 저장 자체에는 영향이 없도록 여기서 모든
// 에러를 삼키고 콘솔에만 남긴다.
export async function triggerIndexNow(ids: string[]) {
  try {
    if (ids.length === 0) return;
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.access_token) return;
    const res = await fetch('/api/indexnow', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${session.access_token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ ids: ids.slice(0, 50) }),
    });
    if (!res.ok) {
      console.error('[IndexNow 알림 실패]', res.status, await res.text().catch(() => ''));
    }
  } catch (err) {
    console.error('[IndexNow 알림 실패]', err);
  }
}

// 범용 현장 분양 페이지(site_pages) 게시/수정/비공개 전환 후 호출 — slug로 /projects/<slug> URL을
// 서버에서 만들어 알린다(같은 /api/indexnow, 같은 인증). await하지 않는 용도.
export async function triggerIndexNowForSite(slug: string) {
  try {
    if (!slug) return;
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.access_token) return;
    const res = await fetch('/api/indexnow', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${session.access_token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ slugs: [slug] }),
    });
    if (!res.ok) {
      console.error('[IndexNow 알림 실패]', res.status, await res.text().catch(() => ''));
    }
  } catch (err) {
    console.error('[IndexNow 알림 실패]', err);
  }
}
