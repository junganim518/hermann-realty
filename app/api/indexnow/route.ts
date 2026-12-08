import { NextRequest, NextResponse } from 'next/server';
import { getAuthUser } from '@/lib/apiAuth';
import { notifyIndexNow } from '@/lib/indexnow';

const BASE_URL = 'https://hermann-realty.com';
const MAX_IDS = 50;

// property_number(보통 숫자) 또는 properties.id(UUID) 둘 다 허용 — 호출부가 어느 쪽을
// 들고 있든 그대로 넘길 수 있게. DB 조회는 하지 않고 문자열 그대로 URL에 붙인다(이미
// 삭제된 매물도 알림을 보낼 수 있어야 하므로).
const ID_PATTERN = /^(\d{1,10}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;

export async function POST(req: NextRequest) {
  const user = await getAuthUser(req);
  if (!user) {
    return NextResponse.json({ error: '인증이 필요합니다.' }, { status: 401 });
  }

  let ids: unknown;
  try {
    const body = await req.json();
    ids = body?.ids;
  } catch {
    return NextResponse.json({ error: '잘못된 요청 본문입니다.' }, { status: 400 });
  }

  if (!Array.isArray(ids) || ids.length === 0) {
    return NextResponse.json({ error: 'ids 배열이 필요합니다.' }, { status: 400 });
  }
  if (ids.length > MAX_IDS) {
    return NextResponse.json({ error: `ids는 최대 ${MAX_IDS}개까지 가능합니다.` }, { status: 400 });
  }
  if (!ids.every((id) => typeof id === 'string' && ID_PATTERN.test(id))) {
    return NextResponse.json({ error: 'id 형식이 올바르지 않습니다(숫자 또는 UUID만 허용).' }, { status: 400 });
  }

  const urls = Array.from(new Set(ids as string[])).map((id) => `${BASE_URL}/item/view/${id}`);

  // 외부 전송 실패/타임아웃이 이 응답에 영향을 주지 않도록 notifyIndexNow 내부에서 전부
  // try/catch로 삼켜짐 — 여기서는 단순히 호출만 하고 항상 200대로 응답.
  await notifyIndexNow(urls);

  return NextResponse.json({ ok: true, submitted: urls.length });
}
