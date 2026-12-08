// 서버 전용 — IndexNow(네이버 + 공용 엔드포인트)에 변경된 URL을 알리는 헬퍼.
// 'use client' 컴포넌트에서 직접 import하지 말 것 — app/api/indexnow/route.ts 같은
// 서버 코드에서만 사용한다(RSC 경계에서 'use client' 모듈 함수를 직접 호출하면 production에서
// "x is not a function" 오류가 나는 문제와는 반대 방향이지만, 서버 전용 모듈을 클라이언트
// 번들에 섞지 않기 위해 동일한 원칙을 적용).

const HOST = 'hermann-realty.com';

// IndexNow 키는 공개되어도 되는 값(검증용으로 키 파일 자체를 공개 경로에 올려두는 구조라
// 어차피 누구나 볼 수 있음) — 코드 상수로 둔다. public/<키>.txt 파일명과 반드시 일치해야 함.
export const INDEXNOW_KEY = '8yp0adFTophcGAde21Q61cYp689didhL';
const KEY_LOCATION = `https://${HOST}/${INDEXNOW_KEY}.txt`;

// 네이버(서치어드바이저) + IndexNow 공용 엔드포인트 — 둘 다 같은 표준 프로토콜(host/key/
// keyLocation/urlList JSON POST)을 쓴다고 알려져 있음. 공용 엔드포인트(api.indexnow.org)
// 요청 형식은 IndexNow 공식/Yandex 레퍼런스 문서로 검증됨. 네이버 엔드포인트는 네이버가
// IndexNow 프로토콜을 지원한다는 보도만 확인했고, 네이버 자체 공식 문서 원문은 확인하지
// 못해 "미검증" — 동일한 표준 요청 형식을 그대로 사용.
const ENDPOINTS = [
  'https://searchadvisor.naver.com/indexnow', // 미검증(네이버 공식 문서 원문 미확인, 표준 형식 그대로 사용)
  'https://api.indexnow.org/indexnow', // 검증됨(IndexNow 공식 문서 기준)
];

const TIMEOUT_MS = 3000;
const MAX_URLS = 50;

// 실패해도 예외를 밖으로 던지지 않음 — 호출부(매물 저장 등)의 결과에 영향을 주지 않기 위함.
// 키는 절대 로그에 남기지 않는다.
export async function notifyIndexNow(urls: string[]): Promise<void> {
  const unique = Array.from(new Set(urls.filter(Boolean))).slice(0, MAX_URLS);
  if (unique.length === 0) return;

  // 로컬/프리뷰 환경에서는 실제 전송하지 않고 로그만 남김 — 운영 검색엔진에 테스트 URL이
  // 전송되는 것을 방지.
  if (process.env.VERCEL_ENV !== 'production') {
    console.log('[IndexNow] 전송 생략(production 아님):', unique);
    return;
  }

  const body = JSON.stringify({
    host: HOST,
    key: INDEXNOW_KEY,
    keyLocation: KEY_LOCATION,
    urlList: unique,
  });

  await Promise.all(
    ENDPOINTS.map(async (endpoint) => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
      try {
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json; charset=utf-8' },
          body,
          signal: controller.signal,
        });
        if (!res.ok) {
          console.error('[IndexNow] 전송 실패:', endpoint, res.status);
        }
      } catch (err: any) {
        console.error('[IndexNow] 전송 오류:', endpoint, err?.name ?? String(err));
      } finally {
        clearTimeout(timer);
      }
    })
  );
}
