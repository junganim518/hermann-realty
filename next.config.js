/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    scrollRestoration: true,
    serverComponentsExternalPackages: ['sharp'],
    // assets/watermark.png은 lib/watermark.js가 fs로 직접 읽음(process.cwd() 기준 상대경로) —
    // Vercel 서버리스 번들에 반드시 포함되도록 명시 (파일 추적이 못 찾는 경우 대비한 안전장치).
    outputFileTracingIncludes: {
      '/api/upload/route': ['./assets/watermark.png'],
    },
  },
  async redirects() {
    return [
      // 신길 JS타워 slug 정정(2026-12) — 옛 주소를 새 주소로 영구 리다이렉트.
      // 현장이 이것 하나뿐이라 고정 규칙으로만 처리, 범용 리다이렉트 테이블은 두지 않음.
      {
        source: '/projects/sinsil-js-tower',
        destination: '/projects/singil-js-tower',
        permanent: true,
      },
    ];
  },
}

module.exports = nextConfig
