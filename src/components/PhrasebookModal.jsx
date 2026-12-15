import React, { useEffect, useMemo, useState } from 'react';
import { X, MessageSquareText, ArrowLeft, Maximize2, Search } from 'lucide-react';
import { PHRASEBOOK_CATEGORIES } from '../constants/phrasebook.js';

function getInitialTabBySpot(spot) {
  if (!spot) return 'greeting';
  if (spot.category === '飯店') return 'hotel';
  if (spot.category === '購物藥妝' || spot.category === '便利商店') return 'shopping';
  if (spot.category === '美食餐廳' || spot.category === '米其林餐廳' || spot.category === 'Tabelog名店') {
    return 'restaurant';
  }
  return 'transit';
}

/**
 * 100% 離線日本旅遊實戰「指差溝通大字卡」視窗（6 大場景共 65 句，含跨情境關鍵字搜尋）
 */
export default function PhrasebookModal({ isOpen, spot = null, onClose }) {
  if (!isOpen) return null;
  return <PhrasebookModalInner key={spot?.id || 'global'} spot={spot} onClose={onClose} />;
}

function PhrasebookModalInner({ spot, onClose }) {
  const [activeTab, setActiveTab] = useState(() => getInitialTabBySpot(spot));
  const [focusedPhrase, setFocusedPhrase] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (focusedPhrase) setFocusedPhrase(null);
        else onClose?.();
      }
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [focusedPhrase, onClose]);

  const currentCat = PHRASEBOOK_CATEGORIES.find((c) => c.id === activeTab) || PHRASEBOOK_CATEGORIES[0];
  const trimmedQuery = searchQuery.trim().toLowerCase();

  const displayedPhrases = useMemo(() => {
    if (!trimmedQuery) {
      return currentCat.phrases.map((item) => ({ item, catLabel: null }));
    }
    const matches = [];
    PHRASEBOOK_CATEGORIES.forEach((cat) => {
      cat.phrases.forEach((item) => {
        const hay = `${item.zh} ${item.ja} ${item.romaji}`.toLowerCase();
        if (hay.includes(trimmedQuery)) {
          matches.push({ item, catLabel: cat.label });
        }
      });
    });
    return matches;
  }, [trimmedQuery, currentCat]);

  return (
    <div
      className="modal-backdrop phrasebook-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="日語實戰指差溝通卡"
      onClick={onClose}
    >
      <div className="phrasebook-modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="phrasebook-header">
          <div className="phrasebook-title-wrap">
            <MessageSquareText size={18} color="#00489d" />
            <div>
              <h3>日語指差溝通卡（完全離線可用）</h3>
              <p>收錄 {PHRASEBOOK_CATEGORIES.length} 大場景・點擊任一句即放大顯示給店員看</p>
            </div>
          </div>
          <button
            type="button"
            className="inspector-close-btn"
            onClick={onClose}
            aria-label="關閉日語溝通卡"
          >
            <X size={18} />
          </button>
        </div>

        {focusedPhrase ? (
          <div className="phrasebook-focus-stage">
            <button
              type="button"
              className="phrasebook-back-btn"
              onClick={() => setFocusedPhrase(null)}
            >
              <ArrowLeft size={15} />
              <span>返回清單</span>
            </button>
            <div className="phrasebook-focus-card">
              <div className="phrasebook-focus-zh">{focusedPhrase.zh}</div>
              <div className="phrasebook-focus-ja">{focusedPhrase.ja}</div>
              <div className="phrasebook-focus-romaji">{focusedPhrase.romaji}</div>
            </div>
          </div>
        ) : (
          <>
            <div className="phrasebook-search-bar">
              <Search size={14} className="phrasebook-search-icon" />
              <input
                type="text"
                className="phrasebook-search-input"
                placeholder="快搜全部語句（如：退稅、行李、過敏、月台、Wi-Fi...）"
                aria-label="搜尋日語溝通語句"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              {searchQuery && (
                <button
                  type="button"
                  className="phrasebook-search-clear"
                  onClick={() => setSearchQuery('')}
                  aria-label="清除溝通卡搜尋"
                >
                  <X size={13} />
                </button>
              )}
            </div>

            {!trimmedQuery && (
              <div className="phrasebook-tabs" role="tablist">
                {PHRASEBOOK_CATEGORIES.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    role="tab"
                    aria-selected={activeTab === cat.id}
                    className={`phrasebook-tab-btn ${activeTab === cat.id ? 'active' : ''}`}
                    onClick={() => setActiveTab(cat.id)}
                  >
                    <span>{cat.label}</span>
                    <span className="phrasebook-tab-count">{cat.phrases.length}</span>
                  </button>
                ))}
              </div>
            )}

            <div className="phrasebook-list">
              {displayedPhrases.length === 0 ? (
                <div className="phrasebook-empty-state">
                  找不到符合「{searchQuery.trim()}」的語句，請試試其他關鍵字或清除搜尋切換分類。
                </div>
              ) : (
                displayedPhrases.map(({ item, catLabel }) => (
                  <button
                    key={item.id}
                    type="button"
                    className="phrasebook-item-btn"
                    onClick={() => setFocusedPhrase(item)}
                  >
                    <div className="phrasebook-item-text">
                      {catLabel && <div className="phrasebook-item-cat-tag">{catLabel}</div>}
                      <div className="phrasebook-item-zh">{item.zh}</div>
                      <div className="phrasebook-item-ja">{item.ja}</div>
                      <div className="phrasebook-item-romaji">{item.romaji}</div>
                    </div>
                    <Maximize2 size={16} className="phrasebook-item-expand" />
                  </button>
                ))
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
