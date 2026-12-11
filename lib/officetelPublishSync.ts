import { supabase } from '@/lib/supabase';
import { triggerPrecentRevalidate } from '@/lib/triggerPrecentRevalidate';

export type OfficetelPublishable = {
  published: boolean;
  guarantee_title: string | null;
  guarantee_detail: string | null;
};

// 게시 확인창 문구 — /admin/precent-officetel과 /admin/projects가 공용으로 사용한다.
// 한쪽만 고치면 문구가 어긋나므로 여기서만 수정한다.
export function getOfficetelPublishConfirmMessage(page: OfficetelPublishable, next: boolean): string {
  let msg = next
    ? '게시하면 방문자와 검색엔진에 공개됩니다. 2년 임대료 보장 조건이 계약서 기준으로 확인되었나요?'
    : '비공개로 전환하면 방문자 페이지에 더 이상 공개되지 않습니다. 계속할까요?';
  if (next && page.guarantee_title && !page.guarantee_detail) {
    msg += '\n\n⚠ 수익보장 상세 조건이 비어 있습니다.';
  }
  return msg;
}

// 프리센트 오피스텔 게시 전환 — DB 반영 + 연쇄 재검증. 확인창은 호출하는 쪽에서 위 함수로 띄운 뒤 호출한다.
export async function toggleOfficetelPublished(next: boolean): Promise<{ ok: true } | { ok: false; error: string }> {
  const { error } = await supabase
    .from('precent_officetel_page')
    .update({ published: next, updated_at: new Date().toISOString() })
    .eq('id', 1);
  if (error) return { ok: false, error: error.message };
  // 상가 페이지의 "오피스텔 특별분양 보기" 링크 노출 여부도 게시 전환에 맞춰 즉시 갱신되어야 함
  triggerPrecentRevalidate('/properties/boramae-precent-officetel');
  triggerPrecentRevalidate('/properties/boramae-precent');
  return { ok: true };
}
