# AGENTS.md — 專案開發與審查防錯鐵律

本文件彙整本專案歷次真實事故與踩雷紀錄，所有開發、修資料、爬蟲、CI/CD 與程式碼審查皆必須嚴格遵守以下 26 條鐵律。

## 座標與爬蟲鐵律（Data & Geocoding）
1. **禁止將 Google Maps iframe `!2d!3d` 直接當成地標座標**（桌面側邊欄會造成系統性西偏 200–240m），也禁止用 `+0.0024` 魔術常數硬補。
2. **禁止使用硬編碼 `FALLBACK_COORDS` / 東京站 / 新宿 / 縣廳中心點作為找不到座標時的靜默退路**，查無可信座標一律跳過並輸出異常報告。
3. **呼叫 GSI `AddressSearch` 前必須剝離 `日本、` 字首**，否則 GSI 會誤匹配 `"日"` 並回傳 179–702 km 外的 `長野県麻績村日`。
4. **採信 GSI 回傳結果前必須雙重驗證 `properties.title` 包含都道府縣與市區町村**，若僅回傳市/區/町層級中心點一律拒收（防京都中京區質心堆疊）。
5. **所有寫入正式庫的地址必須先清除 HTML 標籤（`<br>` 等）、活動公告、交通路線文字與重複都道府縣字首**（如 `北海道北海道`）。
6. **禁止在爬蟲中使用模糊比對自動寫入高權重名店座標**（如 Tabelog 名店），名稱與地址未雙重吻合者不得自動入庫。
7. **電話正則必須支援全形與所有 Unicode 減號（`\-－−‐ー–—`）**，避免跨字元電話被截斷（如 `03-6273-4071` 被截成 `03-6273`）。
8. **清洗地址正則不得誤刪百貨/大樓名稱**（如清理 `阪神梅田本店1F` 前必須要求後方含 `駅|線|徒歩|から|より|直結`），清洗營業時間不得誤刪活動日規則（如東京巨蛋）。
9. **不得在未保留既有日文欄位的情況下覆蓋資料**（如東橫 INN 官網 `/china/` API 回傳英文地址，必須先 merge 保留既有 `address` / `nameJa` / `openingHours`）。
10. **外部免費 API（Overpass 等）必須有預檢、限速（≥3s）、斷點續存與連續失敗熔斷機制**，禁止無保護暴打 API。
11. **車站錨點嚴禁 silently 退回飯店座標充當車站中心**，新站一律以 HeartRails Express / OSM 官方車站節點驗證。
12. **任何爬蟲執行檔入口必須加上 `import.meta.url === pathToFileURL(process.argv[1]).href` 守護**，避免單元測試 `import` 純函式時誤觸發連網抓取。

## 工作流與 Git / 部署鐵律（CI/CD & Repo）
13. **所有自動同步流程必須先通過 `npm test` 與資料驗證，才允許寫入 Google Sheet 或發布正式站**（禁止先推雲端再驗收）。
14. **絕對禁止提交本機雲端同步衝突檔 `* [0-9].json` 與暫存索引檔（如 `tabelog_osm_index.json`）**，測試與 commit 前先掃描清除。
15. **絕對禁止在對話中要求或硬編碼 API Key / GAS URL / Secret**，敏感憑證一律走 GitHub Secrets 與 Workflow。
16. **每次變更資料筆數、功能或架構，必須同批同步更新全部 7 份 `.md` 文件**（`README.md`、`docs/api_and_mcp_guide.md`、`docs/architecture.md`、`docs/changelog.md`、`docs/deployment.md`、`docs/google_maps_embed_guide.md`、`docs/google_sheets_guide.md`），禁止事後補債。
17. **每次推送後必須追蹤 CI 與部署完成，並實測核驗 CF Pages、GH Pages 與 Worker API `/api/v1/health` 的 `buildHash` 與真實回傳內容**，未查證前絕不宣稱已上線。

## 前端、狀態與 UI/UX 鐵律（Frontend & Mobile）
18. **禁止在 React `setState` updater 內部呼叫另一個 `setState`**，衍生狀態更新一律抽出到事件處理函式外層。
19. **地圖圖釘資料源與列表／計數徽章必須來自同一狀態來源**，嚴禁出現「`查看列表 (106)` 但地圖 0 圖釘／點開空白」的狀態裂痕。
20. **冷啟動空狀態不得顯示「`查看列表 (0)`」或假裝有資料**，必須誠實顯示「探索分類」引導。
21. **所有動態深連結（如 `?spot=`）必須處理非同步分片載入的取消競態（race condition）**，避免導覽後被預設視角蓋掉。
22. **手機端橫向膠囊／快捷列按鈕必須鎖定 `flex-shrink-0` 與合理最大/最小寬高**，避免 flexbox 拉伸成 200px 畸形長條。
23. **地圖 Attribution、浮動按鈕與 Bottom Sheet 必須保留明確安全邊距（含 `env(safe-area-inset-bottom)`）**，不得互蓋文字或擋住點擊區。
24. **所有觸控目標 ≥ 44×44px，並維持 WCAG AA 文字對比度**；任何改動完成後需通過桌面與手機 Playwright E2E 檢驗。

## 工具契約與安全鐵律（API / MCP / Security）
25. **共用工具 Schema（如 `mcpSchema.js`）為單一真實來源**，本機 `scripts/mcp_server.js` 與線上 Worker `/mcp` 工具清單必須完全一致，不得各自長出隱藏分支。
26. **所有回傳網址與使用者輸入欄位（`bookingUrl` / `googleMapUrl` / `imageUrl` 等）只允許 `http(s)://`**，且 CSP / `public/_headers` 僅開放實際需要之最小權限（如 `microphone=(self)`）。

## 交付與紀律鐵律（Execution Discipline）
27. **發現任何問題、錯誤或技術債一律當下徹底處理，絕不推拖「留到下次」**；僅在缺乏外部憑證／權限或會造成破壞性風險時才停下明確回報。
