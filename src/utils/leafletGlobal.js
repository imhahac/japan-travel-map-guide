/**
 * 確保 Leaflet 實例於 leaflet.markercluster 載入前即掛載至全域 window.L / globalThis.L
 * 解決 Vite 8 (Rolldown) codeSplitting 打包 CJS 模組時 leaflet.markercluster 拋出 "ReferenceError: L is not defined" 問題
 */
import L from 'leaflet';

if (typeof window !== 'undefined') {
  window.L = L;
}
if (typeof globalThis !== 'undefined') {
  globalThis.L = L;
}

export default L;
