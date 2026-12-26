import { useEffect } from 'react';

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])'
].join(', ');

/**
 * 無障礙 Modal 焦點陷阱：
 * - 開啟時記憶觸發焦點並聚焦視窗內首個可互動元件
 * - 攔截 Tab / Shift+Tab 防止焦點逸出背景頁面
 * - 關閉或卸載時還原原本觸發元件之焦點
 */
export function useModalFocusTrap(isOpen, containerRef) {
  useEffect(() => {
    if (!isOpen || typeof document === 'undefined') return undefined;

    const previouslyFocused = document.activeElement;
    const container = containerRef?.current;

    const focusFirst = () => {
      if (!container) return;
      const focusables = Array.from(container.querySelectorAll(FOCUSABLE_SELECTOR));
      if (focusables.length > 0 && !container.contains(document.activeElement)) {
        focusables[0].focus?.();
      }
    };

    const usedRaf = typeof requestAnimationFrame === 'function';
    const frame = usedRaf ? requestAnimationFrame(focusFirst) : setTimeout(focusFirst, 0);

    const onKeyDown = (e) => {
      if (e.key !== 'Tab' || !container) return;
      const focusables = Array.from(container.querySelectorAll(FOCUSABLE_SELECTOR)).filter(
        (el) => el.getClientRects().length > 0 || el === document.activeElement
      );
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey) {
        if (document.activeElement === first || !container.contains(document.activeElement)) {
          e.preventDefault();
          last.focus?.();
        }
      } else if (document.activeElement === last || !container.contains(document.activeElement)) {
        e.preventDefault();
        first.focus?.();
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => {
      if (usedRaf && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(frame);
      else clearTimeout(frame);
      document.removeEventListener('keydown', onKeyDown);
      if (previouslyFocused && previouslyFocused.isConnected !== false && typeof previouslyFocused.focus === 'function') {
        previouslyFocused.focus();
      }
    };
  }, [isOpen, containerRef]);
}
