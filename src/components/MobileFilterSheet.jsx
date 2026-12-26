import React, { useEffect, useRef } from 'react';
import { X, RotateCcw } from 'lucide-react';
import { useModalFocusTrap } from '../utils/focusTrap.js';

/**
 * 手機端獨立 Bottom Sheet 篩選抽屜（把 7 層橫幅／篩選收束於單一清爽視窗）
 */
export default function MobileFilterSheet({
  isOpen,
  resultCount = 0,
  onClear,
  onClose,
  children
}) {
  const sheetRef = useRef(null);
  useModalFocusTrap(isOpen, sheetRef);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div className="modal-backdrop mobile-filter-sheet-backdrop" role="dialog" aria-modal="true" aria-label="篩選條件" onClick={onClose}>
      <div ref={sheetRef} className="mobile-filter-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="mobile-filter-sheet-header">
          <h3>篩選條件與情境</h3>
          <button type="button" className="mobile-filter-close-btn" onClick={onClose} aria-label="關閉篩選視窗">
            <X size={20} />
          </button>
        </div>

        <div className="mobile-filter-sheet-body">
          {children}
        </div>

        <div className="mobile-filter-sheet-footer">
          <button type="button" className="btn-action btn-secondary mobile-sheet-clear-btn" onClick={onClear}>
            <RotateCcw size={15} />
            <span>清除</span>
          </button>
          <button type="button" className="btn-action btn-primary mobile-sheet-apply-btn" onClick={onClose}>
            <span>查看 {resultCount.toLocaleString()} 處結果</span>
          </button>
        </div>
      </div>
    </div>
  );
}
