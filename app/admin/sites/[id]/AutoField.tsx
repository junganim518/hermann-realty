'use client';

import { useEffect, useRef, useState } from 'react';

// 입력칸 공용 컴포넌트 — app/admin/precent-officetel/page.tsx의 AutoField와 같은 동작.
// 포커스 시점 값(baseline)과 다를 때만 blur/Enter에서 commit 호출, Esc는 원래 값으로 되돌리고
// 커밋 안 함. commit이 true를 반환하면 1.5초간 ✓ 표시.
export default function AutoField({
  value, commit, placeholder, autoGrow, type = 'text', onLiveChange,
}: {
  value: string;
  commit: (v: string) => Promise<boolean> | boolean;
  placeholder?: string;
  autoGrow?: boolean;
  type?: 'text' | 'number' | 'tel';
  onLiveChange?: (v: string) => void; // 탭 점(●) 표시용 — 저장 전 현재 화면 값을 부모에 실시간 보고
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const [baseline, setBaseline] = useState('');
  const [flash, setFlash] = useState(false);
  const cancellingRef = useRef(false);

  const shown = draft ?? value;
  useEffect(() => { onLiveChange?.(shown); }, [shown]);

  const handleFocus = () => {
    if (draft !== null) return;
    setDraft(value);
    setBaseline(value);
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setDraft(e.target.value);

  const handleBlur = async () => {
    if (cancellingRef.current) { cancellingRef.current = false; setDraft(null); return; }
    if (draft === null) return;
    const v = draft;
    setDraft(null);
    if (v === baseline) return;
    const ok = await commit(v);
    if (ok) { setFlash(true); setTimeout(() => setFlash(false), 1500); }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    if (e.key === 'Escape') {
      cancellingRef.current = true;
      setDraft(null);
      (e.target as HTMLElement).blur();
      return;
    }
    if (e.key !== 'Enter' || autoGrow) return;
    e.preventDefault();
    (e.target as HTMLElement).blur();
  };

  const Tag: any = autoGrow ? 'textarea' : 'input';

  return (
    <span style={{ position: 'relative', display: 'block', width: '100%' }}>
      <Tag
        type={autoGrow ? undefined : type}
        className="sp-field"
        value={shown}
        onChange={handleChange}
        onFocus={handleFocus}
        onBlur={handleBlur}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        rows={autoGrow ? 2 : undefined}
        style={{ width: '100%', boxSizing: 'border-box', display: 'block', resize: autoGrow ? 'vertical' : undefined }}
      />
      {flash && (
        <span style={{ position: 'absolute', right: '-18px', top: autoGrow ? '8px' : '50%', transform: autoGrow ? undefined : 'translateY(-50%)', color: '#16a34a', fontSize: '14px', fontWeight: 700, pointerEvents: 'none' }}>✓</span>
      )}
    </span>
  );
}
