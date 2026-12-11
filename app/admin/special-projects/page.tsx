'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

// 특별 프로젝트 관리 화면은 /admin/projects(프로젝트 통합 관리)로 통합됨 — 기존 주소는 그대로 리다이렉트만.
export default function SpecialProjectsRedirectPage() {
  const router = useRouter();
  useEffect(() => { router.replace('/admin/projects'); }, [router]);
  return null;
}
