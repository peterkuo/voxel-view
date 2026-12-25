# voxel-view 專案規則

此為獨立的 GitHub Pages Web App「積木三視圖（Voxel View）」。先讀共用庫 `../webapp-kit/AGENTS.md`、`../webapp-kit/docs/TASTE.md`、`design.md`、`languages.md`、`legal.md`、`publishing.md`，再依序查本專案的 `README.md`、`docs/HANDOFF.md`、`docs/KNOWLEDGE.md` 與 `docs/RIGHTS.md`。用繁體中文（台灣）溝通。

## 專案定位與專屬原則
- 目標族群：台灣國小一～六年級學童、陪讀家長與數學／空間概念老師（同時提供 18 語系完整介面）。
- 核心互動：5×5×5 素色原木等角 3D 空間建構教具；單指點加／點減積木、拖曳或按鍵 90° 旋轉視角；右側即時投影「上視圖、前視圖、右視圖」三面剪影；內建 12 道循序漸進三視圖還原關卡（三面全重合時泛起溫和金線與柔和木琴和弦）＋自由創作模式＋URL Hash (`#p=...`) 分享謎題。
- 美學護欄：嚴格遵守 `TASTE.md`（無印／實體木塊教具質感、低彩度原木與和紙底色、零廉價卡通插畫與 emoji、主畫面 80/20 克制、大按鈕 ≥ 44px、數字等寬不抖動、WebAudio 清脆即時回饋且零無聲防休眠音訊、零外部 CDN、100% 離線可用）。
- 版本標記：`version.js` 維持嚴格三位數格式（`v001`），頁首顯示低調 `v001 · Beta by TaiOne`（`by TaiOne` 純文字可選取、不可點擊）；待日後通過 Persona QA 後再移除 `Beta` 標記轉正。

## 開發、驗收與發布指令
- 產生圖示（首次產生，切勿覆蓋自訂圖示）：`node tools/icons.mjs`
- 準備預覽與離線單檔：`node tools/prepare-preview.mjs`
- 靜態與邏輯測試：`node --test tools/verify.mjs`
- 本機預覽：`node tools/preview.mjs`
- 跨專案靜態與混沌煙霧驗收（於 `../webapp-kit` 執行）：
  - `node tools/stability-lint.mjs voxel-view`
  - `node tools/stability-smoke.mjs voxel-view`
- 發布與公開目錄投遞（須於乾淨 `main` 分支且取得授權）：
  - `node tools/publish-app.mjs voxel-view --publish --queue`
  - 若 `process.env.WEBAPP_DIRECTORY_QUEUE === '1'`，`tools/publish.mjs` 會跳過內層同步，由外層統一投遞 `directory_queue`。

## 儲存隔離注意事項
- `tools/history.mjs` 封存隔離規則會改寫 `localStorage.getItem(` / `setItem(` / `removeItem(`；請勿在 `app.js` 出現其他 `localStorage` 字樣（含註解），以確保歷史版本封存安全通過。
