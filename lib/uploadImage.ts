import { supabase } from '@/lib/supabase';

// 관리자 화면 공용 이미지 업로드 — /api/upload(인증 필요)로 업로드하고 R2 URL을 반환.
// 워터마크는 app/api/upload/route.ts의 WATERMARK_FOLDER_PREFIXES에 folder가 없으면 적용 안 됨.
export async function uploadImage(file: File, folder: string): Promise<string> {
  const { data: { session } } = await supabase.auth.getSession();
  const formData = new FormData();
  formData.append('file', file);
  formData.append('folder', folder);
  const res = await fetch('/api/upload', {
    method: 'POST',
    headers: session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : undefined,
    body: formData,
  });
  const data = await res.json();
  if (data.error) throw new Error(data.error);
  return data.url as string;
}
