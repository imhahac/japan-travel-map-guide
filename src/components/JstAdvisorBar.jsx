import React, { useState, useMemo } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { JST_DAYPARTS, getJstDaypartInfo } from '../utils/jstAdvisor.js';

export default function JstAdvisorBar({ onApplyPreset, compact = false }) {
  const autoInfo = useMemo(() => getJstDaypartInfo(), []);
  const [manualId, setManualId] = useState(null);
  const [isExpanded, setIsExpanded] = useState(!compact);

  const active = useMemo(() => {
    if (!manualId) return autoInfo;
    return JST_DAYPARTS.find((d) => d.id === manualId) || autoInfo;
  }, [manualId, autoInfo]);

  return (
    <div className={`jst-advisor-bar ${compact ? 'is-compact' : ''}`} role="region" aria-label="日本當下時段智慧推薦">
      <div className="jst-advisor-head">
        <div className="jst-advisor-title">
          <strong>{active.label}</strong>
          <span className="jst-clock-pill">JST {autoInfo.timeText}</span>
          {autoInfo.isHoliday && <span className="jst-holiday-pill">祝日</span>}
        </div>
        <button
          type="button"
          className="jst-toggle-btn"
          onClick={() => setIsExpanded((prev) => !prev)}
          aria-expanded={isExpanded}
          aria-label={isExpanded ? '收合時段推薦' : '展開時段推薦'}
        >
          <span>{isExpanded ? '收合' : '切換時段'}</span>
          {isExpanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
        </button>
      </div>

      {isExpanded && (
        <>
          <div className="jst-daypart-tabs" role="group" aria-label="預覽其他日本時段">
            {JST_DAYPARTS.map((dp) => (
              <button
                key={dp.id}
                type="button"
                className={`jst-daypart-tab ${(manualId || autoInfo.id) === dp.id ? 'active' : ''}`}
                aria-pressed={(manualId || autoInfo.id) === dp.id}
                onClick={() => setManualId(dp.id === autoInfo.id ? null : dp.id)}
              >
                {dp.label.replace(/^[^\s]+\s/, '')}
              </button>
            ))}
          </div>
          <div className="jst-advisor-summary">{active.summary}</div>
          <div className="jst-preset-row">
            {active.presets.map((preset) => (
              <button
                key={preset.id}
                type="button"
                className="jst-preset-btn"
                onClick={() => onApplyPreset?.(preset)}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
