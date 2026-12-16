/**
 * 100% 離線／瀏覽器原生 Web Speech API 日語語音朗讀工具
 * - 零外部付費 API：優先選用系統／瀏覽器內建 ja-JP 語音
 * - 內建語音狀態 Token 保護，防止快速切換語句時舊 utterance 的 onend 誤清狀態
 */

let activeSpeechToken = 0;

export function isJapaneseSpeechSupported() {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof window.speechSynthesis?.speak === 'function' &&
    typeof SpeechSynthesisUtterance !== 'undefined'
  );
}

/**
 * 優先挑選出品質較佳的日語 (ja-JP / ja) 語音引擎
 */
export function pickJapaneseVoice(voices = []) {
  if (!Array.isArray(voices) || voices.length === 0) return null;
  const jaVoices = voices.filter((v) => v && typeof v.lang === 'string' && /^ja([-_]|$)/i.test(v.lang));
  if (jaVoices.length === 0) return null;

  const exactJp = jaVoices.filter((v) => /^ja[-_]jp$/i.test(v.lang));
  const pool = exactJp.length > 0 ? exactJp : jaVoices;

  const preferred = pool.find((v) =>
    /google\s*日本語|kyoko|otoya|nanami|keita|haruka|ayumi|ichiro|sayaka/i.test(v.name || '')
  );
  if (preferred) return preferred;

  const localVoice = pool.find((v) => v.localService);
  return localVoice || pool[0];
}

/**
 * 將日文展示句清理為適合 TTS 自然朗讀的文本（將頓點間隔符轉為停頓）
 */
export function normalizeTextForJapaneseTts(rawJa = '') {
  return String(rawJa || '')
    .replace(/・/g, '、')
    .replace(/\s+/g, ' ')
    .trim();
}

export function stopJapaneseSpeech() {
  activeSpeechToken += 1;
  if (typeof window !== 'undefined' && window.speechSynthesis?.cancel) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore synthesis cancel failures on restricted environments
    }
  }
}

export function speakJapanesePhrase(
  rawJa,
  { rate = 0.95, pitch = 1.0, onStart, onEnd, onError } = {}
) {
  if (!isJapaneseSpeechSupported()) {
    onError?.('unsupported');
    return false;
  }

  const text = normalizeTextForJapaneseTts(rawJa);
  if (!text) {
    onError?.('empty');
    return false;
  }

  const synth = window.speechSynthesis;
  const token = ++activeSpeechToken;

  try {
    synth.cancel();
  } catch {
    // Ignore cancel errors
  }

  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = 'ja-JP';
  utterance.rate = rate;
  utterance.pitch = pitch;

  const voices = typeof synth.getVoices === 'function' ? synth.getVoices() : [];
  const jaVoice = pickJapaneseVoice(voices);
  if (jaVoice) {
    utterance.voice = jaVoice;
  }

  utterance.onstart = () => {
    if (token === activeSpeechToken) onStart?.();
  };
  utterance.onend = () => {
    if (token === activeSpeechToken) onEnd?.();
  };
  utterance.onerror = () => {
    if (token === activeSpeechToken) onError?.('playback_error');
  };

  try {
    onStart?.();
    synth.speak(utterance);
    return true;
  } catch {
    if (token === activeSpeechToken) onError?.('playback_error');
    return false;
  }
}
