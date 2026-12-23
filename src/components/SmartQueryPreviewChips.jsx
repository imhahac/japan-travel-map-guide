import React from 'react';
import { Sparkles, ArrowRight } from 'lucide-react';

export default function SmartQueryPreviewChips({ parsed, onApply, onKeepPlain }) {
  if (!parsed || !parsed.isSmart || !Array.isArray(parsed.chips) || parsed.chips.length === 0) {
    return null;
  }

  return (
    <div className="smart-query-preview-box" role="region" aria-label="智慧搜尋條件預覽">
      <div className="smart-query-preview-head">
        <span className="smart-query-title">
          <Sparkles size={13} />
          <span>智慧解析：偵測到 {parsed.chips.length} 個旅遊條件</span>
        </span>
        {onKeepPlain && (
          <button
            type="button"
            className="smart-query-plain-btn"
            onClick={() => onKeepPlain(parsed.rawQuery)}
          >
            純文字搜尋
          </button>
        )}
      </div>

      <div className="smart-query-chip-row">
        {parsed.chips.map((chip, idx) => (
          <span key={`${chip.kind}-${idx}`} className="smart-query-chip">
            {chip.label}
          </span>
        ))}
        {parsed.remainingQuery && (
          <span className="smart-query-chip is-keyword">關鍵字：{parsed.remainingQuery}</span>
        )}
      </div>

      <button
        type="button"
        className="smart-query-apply-btn"
        onClick={() => onApply?.(parsed)}
      >
        <span>一鍵套用以上條件</span>
        <ArrowRight size={13} />
      </button>
    </div>
  );
}
