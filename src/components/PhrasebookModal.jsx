import React, { useEffect, useMemo, useRef, useState } from 'react';
import { X, MessageSquareText, ArrowLeft, Maximize2, Search, Volume2, Square, Gauge, MapPin } from 'lucide-react';
import { PHRASEBOOK_CATEGORIES } from '../constants/phrasebook.js';
import {
  isJapaneseSpeechSupported,
  speakJapanesePhrase,
  stopJapaneseSpeech
} from '../utils/speech.js';
import { useModalFocusTrap } from '../utils/focusTrap.js';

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
 * 100% 離線日本旅遊實戰「指差溝通大字卡」視窗（6 大場景共 65 句，含關鍵字快搜與日語發音朗讀）
 */
export default function PhrasebookModal({ isOpen, spot = null, onClose }) {
  if (!isOpen) return null;
  return <PhrasebookModalInner key={spot?.id || 'global'} spot={spot} onClose={onClose} />;
}

function PhrasebookModalInner({ spot, onClose }) {
  const modalCardRef = useRef(null);
  const [activeTab, setActiveTab] = useState(() => getInitialTabBySpot(spot));
  const [focusedPhrase, setFocusedPhrase] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [speakingMeta, setSpeakingMeta] = useState(null); // { id, rateMode: 'normal' | 'slow' }
  const [speechNotice, setSpeechNotice] = useState('');
  const [, setVoicesVersion] = useState(0);
  const speechSupported = isJapaneseSpeechSupported();

  useModalFocusTrap(true, modalCardRef);

  useEffect(() => {
    if (!speechSupported || typeof window === 'undefined' || !window.speechSynthesis?.addEventListener) return undefined;
    const onVoicesChanged = () => setVoicesVersion((v) => v + 1);
    window.speechSynthesis.addEventListener('voiceschanged', onVoicesChanged);
    return () => window.speechSynthesis.removeEventListener('voiceschanged', onVoicesChanged);
  }, [speechSupported]);

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      stopJapaneseSpeech();
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        stopJapaneseSpeech();
        setSpeakingMeta(null);
        if (focusedPhrase) setFocusedPhrase(null);
        else onClose?.();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [focusedPhrase, onClose]);

  const handleCloseModal = () => {
    stopJapaneseSpeech();
    setSpeakingMeta(null);
    onClose?.();
  };

  const handleToggleSpeak = (item, rateMode = 'normal') => {
    if (!item?.ja) return;
    if (speakingMeta?.id === item.id && speakingMeta?.rateMode === rateMode) {
      stopJapaneseSpeech();
      setSpeakingMeta(null);
      return;
    }
    setSpeechNotice('');
    const rate = rateMode === 'slow' ? 0.72 : 0.95;
    const started = speakJapanesePhrase(item.ja, {
      rate,
      onStart: () => setSpeakingMeta({ id: item.id, rateMode }),
      onEnd: () => setSpeakingMeta(null),
      onError: (reason) => {
        setSpeakingMeta(null);
        if (reason === 'unsupported') {
          setSpeechNotice('目前瀏覽器不支援語音朗讀，仍可直接出示日文字卡或照著羅馬拼音唸讀。');
        } else {
          setSpeechNotice('無法啟動日語語音，請確認裝置系統語音權限或音量是否開啟。');
        }
      }
    });
    if (!started) {
      setSpeakingMeta(null);
    }
  };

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

  const isFocusedNormalSpeaking = focusedPhrase && speakingMeta?.id === focusedPhrase.id && speakingMeta?.rateMode === 'normal';
  const isFocusedSlowSpeaking = focusedPhrase && speakingMeta?.id === focusedPhrase.id && speakingMeta?.rateMode === 'slow';

  const spotContextPhrase = useMemo(() => {
    if (!spot) return null;
    const jpTarget = spot.nameJa || spot.name || '';
    if (!jpTarget) return null;
    if (spot.category === '飯店') {
      return {
        id: `ctx-hotel-${spot.id}`,
        zh: `請協助帶我前往或聯絡飯店「${spot.name}」${spot.phone ? `（電話 ${spot.phone}）` : ''}`,
        ja: `${jpTarget}までお願いします。${spot.phone ? `電話番号は ${spot.phone} です。` : ''}`,
        romaji: `${jpTarget} made onegaishimasu.`
      };
    }
    return {
      id: `ctx-spot-${spot.id}`,
      zh: `請問「${spot.name}」怎麼走？（或我有預約這間店）`,
      ja: `すみません、「${jpTarget}」へ行きたいのですが、どちらですか？`,
      romaji: `Sumimasen, "${jpTarget}" e ikitai no desu ga, dochira desu ka?`
    };
  }, [spot]);

  return (
    <div
      className="modal-backdrop phrasebook-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="日語實戰指差溝通卡"
      onClick={handleCloseModal}
    >
      <div ref={modalCardRef} className="phrasebook-modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="phrasebook-header">
          <div className="phrasebook-title-wrap">
            <MessageSquareText size={18} color="var(--primary-text, #00489d)" />
            <div>
              <h3>日語指差溝通卡（完全離線可用）</h3>
              <p>收錄 {PHRASEBOOK_CATEGORIES.length} 大場景・支援一鍵日語發音與全螢幕大字顯示</p>
            </div>
          </div>
          <button
            type="button"
            className="inspector-close-btn"
            onClick={handleCloseModal}
            aria-label="關閉日語溝通卡"
          >
            <X size={18} />
          </button>
        </div>

        {speechNotice && (
          <div className="phrasebook-speech-notice" role="status">
            {speechNotice}
          </div>
        )}

        {!focusedPhrase && spotContextPhrase && !trimmedQuery && (
          <div className="phrasebook-spot-context-box">
            <div className="phrasebook-spot-context-label">
              <MapPin size={13} />
              <span>專屬情境卡：{spot.name}</span>
            </div>
            <div className="phrasebook-item-row">
              <button
                type="button"
                className="phrasebook-item-btn"
                onClick={() => setFocusedPhrase(spotContextPhrase)}
              >
                <div className="phrasebook-item-text">
                  <div className="phrasebook-item-zh">{spotContextPhrase.zh}</div>
                  <div className="phrasebook-item-ja">{spotContextPhrase.ja}</div>
                </div>
                <Maximize2 size={15} className="phrasebook-item-expand" />
              </button>
              <button
                type="button"
                className={`phrasebook-speak-icon-btn ${speakingMeta?.id === spotContextPhrase.id ? 'speaking' : ''}`}
                onClick={() => handleToggleSpeak(spotContextPhrase, 'normal')}
                disabled={!speechSupported}
                aria-label={`朗讀 ${spotContextPhrase.zh}`}
              >
                {speakingMeta?.id === spotContextPhrase.id ? <Square size={15} /> : <Volume2 size={17} />}
              </button>
            </div>
          </div>
        )}

        {focusedPhrase ? (
          <div className="phrasebook-focus-stage">
            <div className="phrasebook-focus-toolbar">
              <button
                type="button"
                className="phrasebook-back-btn"
                onClick={() => {
                  stopJapaneseSpeech();
                  setSpeakingMeta(null);
                  setFocusedPhrase(null);
                }}
              >
                <ArrowLeft size={15} />
                <span>返回清單</span>
              </button>

              <div className="phrasebook-focus-audio-group">
                <button
                  type="button"
                  className={`phrasebook-audio-btn primary ${isFocusedNormalSpeaking ? 'speaking' : ''}`}
                  disabled={!speechSupported}
                  onClick={() => handleToggleSpeak(focusedPhrase, 'normal')}
                  title={speechSupported ? '以正常語速朗讀此句日語' : '目前裝置不支援語音合成'}
                >
                  {isFocusedNormalSpeaking ? <Square size={14} /> : <Volume2 size={15} />}
                  <span>{isFocusedNormalSpeaking ? '停止發音' : '播放日語發音'}</span>
                </button>
                <button
                  type="button"
                  className={`phrasebook-audio-btn ${isFocusedSlowSpeaking ? 'speaking' : ''}`}
                  disabled={!speechSupported}
                  onClick={() => handleToggleSpeak(focusedPhrase, 'slow')}
                  title={speechSupported ? '以 0.72x 慢速清晰朗讀方便跟讀' : '目前裝置不支援語音合成'}
                >
                  {isFocusedSlowSpeaking ? <Square size={14} /> : <Gauge size={14} />}
                  <span>{isFocusedSlowSpeaking ? '停止慢速' : '慢速跟讀'}</span>
                </button>
              </div>
            </div>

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
                displayedPhrases.map(({ item, catLabel }) => {
                  const isItemSpeaking = speakingMeta?.id === item.id;
                  return (
                    <div key={item.id} className={`phrasebook-item-row ${isItemSpeaking ? 'speaking' : ''}`}>
                      <button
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
                        <Maximize2 size={15} className="phrasebook-item-expand" />
                      </button>
                      <button
                        type="button"
                        className={`phrasebook-speak-icon-btn ${isItemSpeaking ? 'speaking' : ''}`}
                        onClick={() => handleToggleSpeak(item, 'normal')}
                        disabled={!speechSupported}
                        title={
                          !speechSupported
                            ? '目前裝置不支援語音朗讀'
                            : isItemSpeaking
                              ? '停止播放'
                              : `朗讀「${item.ja}」`
                        }
                        aria-label={isItemSpeaking ? `停止朗讀 ${item.zh}` : `朗讀 ${item.zh}`}
                      >
                        {isItemSpeaking ? <Square size={15} /> : <Volume2 size={17} />}
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
