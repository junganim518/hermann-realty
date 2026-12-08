'use client';

import { useCallback, useEffect, useRef } from 'react';
import { useBodyScrollLock } from '@/lib/useBodyScrollLock';
import styles from './project.module.css';

export type LightboxPhoto = { id: string; url: string; caption?: string | null };
export type LightboxState = { photos: LightboxPhoto[]; index: number } | null;

// 사진 모자이크·평면도 확대 공용 라이트박스 — 중앙 모달, 이전/다음 이동, Esc로 닫기,
// 뒷배경 스크롤 잠금은 재사용 가능한 useBodyScrollLock(fix/useBodyScrollLock.ts) 훅을 그대로 사용.
export default function Lightbox({
  state, onClose, onNavigate,
}: {
  state: LightboxState;
  onClose: () => void;
  onNavigate: (index: number) => void;
}) {
  useBodyScrollLock(!!state);
  const touchStartX = useRef<number | null>(null);

  const goPrev = useCallback(() => {
    if (!state) return;
    onNavigate(Math.max(0, state.index - 1));
  }, [state, onNavigate]);

  const goNext = useCallback(() => {
    if (!state) return;
    onNavigate(Math.min(state.photos.length - 1, state.index + 1));
  }, [state, onNavigate]);

  useEffect(() => {
    if (!state) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowLeft') goPrev();
      else if (e.key === 'ArrowRight') goNext();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [state, onClose, goPrev, goNext]);

  if (!state) return null;
  const photo = state.photos[state.index];
  if (!photo) return null;
  const hasMultiple = state.photos.length > 1;

  const onTouchStart = (e: React.TouchEvent) => { touchStartX.current = e.touches[0]?.clientX ?? null; };
  const onTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null) return;
    const dx = (e.changedTouches[0]?.clientX ?? 0) - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(dx) < 40) return;
    if (dx > 0) goPrev(); else goNext();
  };

  return (
    <div className={styles.lightbox} onClick={onClose}>
      <button className={styles.lightboxClose} onClick={onClose} aria-label="닫기">✕</button>
      {hasMultiple && (
        <span className={styles.lightboxCounter}>{state.index + 1} / {state.photos.length}</span>
      )}
      <div
        className={styles.lightboxBody}
        onClick={e => e.stopPropagation()}
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={photo.url} alt={photo.caption || ''} className={styles.lightboxImg} />
        {photo.caption && <p className={styles.lightboxCaption}>{photo.caption}</p>}
      </div>
      {hasMultiple && state.index > 0 && (
        <button className={`${styles.lightboxArrow} ${styles.lightboxArrowLeft}`} aria-label="이전 사진" onClick={e => { e.stopPropagation(); goPrev(); }}>‹</button>
      )}
      {hasMultiple && state.index < state.photos.length - 1 && (
        <button className={`${styles.lightboxArrow} ${styles.lightboxArrowRight}`} aria-label="다음 사진" onClick={e => { e.stopPropagation(); goNext(); }}>›</button>
      )}
    </div>
  );
}
