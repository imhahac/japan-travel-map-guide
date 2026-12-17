/**
 * Phase 3: 分組口袋名單 (Collections v2)、壓縮分享連結 (#share=)、路徑與多格式匯出入口
 * 已拆分為三個高內聚子模組（維持完全向下相容之同名匯出）：
 * - collectionsStorage.js: 狀態讀寫、驗證防禦、群組 CRUD 與 JSON 匯入匯出
 * - collectionsShare.js: #share= v4 壓縮編碼與解碼
 * - collectionsExport.js: 順路排程與 CSV / KML / GPX / LINE 匯出
 */

export * from './collectionsStorage.js';
export * from './collectionsShare.js';
export * from './collectionsExport.js';
