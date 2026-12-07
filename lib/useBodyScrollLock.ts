'use client';

import { useEffect } from 'react';

// 모달/드로어가 열려 있는 동안 배경(body) 스크롤을 막는 훅.
// 여러 창이 동시에 열려도 꼬이지 않도록 전역 카운터로 중첩 lock을 관리하고,
// 마지막 창이 닫힐 때만 body 스타일을 원래 값으로 복구한다.
let lockCount = 0;
let savedBodyStyle: { overflow: string; paddingRight: string; position: string; top: string; left: string; width: string } | null = null;
let savedScrollY = 0;

export function useBodyScrollLock(open: boolean) {
  useEffect(() => {
    if (!open) return;

    if (lockCount === 0) {
      const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;
      savedScrollY = window.scrollY;
      savedBodyStyle = {
        overflow: document.body.style.overflow,
        paddingRight: document.body.style.paddingRight,
        position: document.body.style.position,
        top: document.body.style.top,
        left: document.body.style.left,
        width: document.body.style.width,
      };

      document.body.style.overflow = 'hidden';
      if (scrollbarWidth > 0) {
        const currentPaddingRight = parseFloat(window.getComputedStyle(document.body).paddingRight) || 0;
        document.body.style.paddingRight = `${currentPaddingRight + scrollbarWidth}px`;
      }
      // iOS Safari는 overflow:hidden만으로 배경 터치 스크롤이 막히지 않아 position:fixed로 고정
      document.body.style.position = 'fixed';
      document.body.style.top = `-${savedScrollY}px`;
      document.body.style.left = '0';
      document.body.style.width = '100%';
    }
    lockCount++;

    return () => {
      lockCount = Math.max(0, lockCount - 1);
      if (lockCount === 0 && savedBodyStyle) {
        document.body.style.overflow = savedBodyStyle.overflow;
        document.body.style.paddingRight = savedBodyStyle.paddingRight;
        document.body.style.position = savedBodyStyle.position;
        document.body.style.top = savedBodyStyle.top;
        document.body.style.left = savedBodyStyle.left;
        document.body.style.width = savedBodyStyle.width;
        window.scrollTo(0, savedScrollY);
        savedBodyStyle = null;
      }
    };
  }, [open]);
}
