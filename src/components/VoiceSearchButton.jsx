import React, { useState, useRef, useEffect } from 'react';
import { Mic, MicOff } from 'lucide-react';

function getSpeechRecognitionCtor() {
  if (typeof window === 'undefined') return null;
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
}

export default function VoiceSearchButton({ onTranscript, className = '' }) {
  const supported = Boolean(getSpeechRecognitionCtor());
  const [lang, setLang] = useState('zh-TW');
  const [isListening, setIsListening] = useState(false);
  const recRef = useRef(null);

  useEffect(() => () => {
    try {
      recRef.current?.stop();
    } catch {
      // ignore
    }
  }, []);

  if (!supported) return null;

  const toggleListen = () => {
    if (isListening) {
      try {
        recRef.current?.stop();
      } catch {
        // ignore
      }
      setIsListening(false);
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) return;
    try {
      const rec = new Ctor();
      rec.lang = lang;
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onresult = (event) => {
        const text = event?.results?.[0]?.[0]?.transcript || '';
        if (text.trim()) {
          onTranscript?.(text.trim());
        }
      };
      rec.onerror = () => setIsListening(false);
      rec.onend = () => setIsListening(false);
      recRef.current = rec;
      setIsListening(true);
      rec.start();
    } catch {
      setIsListening(false);
    }
  };

  return (
    <div className={`voice-search-wrap ${className}`}>
      <button
        type="button"
        className="voice-lang-toggle-btn"
        onClick={() => setLang((prev) => (prev === 'zh-TW' ? 'ja-JP' : 'zh-TW'))}
        title="切換語音辨識語言（繁中／日文）"
        aria-label="切換語音語言"
      >
        {lang === 'zh-TW' ? '中' : '日'}
      </button>
      <button
        type="button"
        className={`voice-mic-btn ${isListening ? 'listening' : ''}`}
        onClick={toggleListen}
        title={isListening ? '點擊停止語音輸入' : `語音搜尋（${lang === 'zh-TW' ? '繁體中文' : '日本語'}）`}
        aria-label={isListening ? '停止語音搜尋' : '開始語音搜尋'}
        aria-pressed={isListening}
      >
        {isListening ? <MicOff size={15} /> : <Mic size={15} />}
      </button>
    </div>
  );
}
