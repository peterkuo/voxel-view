# voxel-view 接手紀錄

## 施工前查核與適用條件
- 查核日期：2026-12-25（依 `webapp-kit` 之 `AGENTS.md`、`START.md`、`docs/TASTE.md`、`design.md`、`languages.md`、`legal.md`、`publishing.md` 核對建立）。
- 授權範圍：使用者於總控對話下達全自動授權（設計、實作、驗收、本機 Git 提交、GitHub 建立公開倉 `peterkuo/voxel-view`、啟用 Pages、投遞箱排入公開目錄並收尾）。
- 主要裝置：全裝置工具（行動裝置觸控優先，同步支援桌面滑鼠與鍵盤快捷鍵）。無須鏡頭、麥克風或登入。
- R053 分享動機歸類：**成果／互動／帶參數設定型** → 分享按鈕置於主畫面頂列，點擊產生 `#p=<22字元>` 謎題連結（無剪貼簿權限時自動退回可選取輸入框對話框）。
- 不適用項目：Siri 捷徑（本專案首版不提供 `.shortcut`）、多份安裝教學（本專案無多組獨立紀錄需求）。
- 專案例外／暫緩：`v001 · Beta` 階段待真實裝置實測與 Persona QA 畢業考後再移除 `Beta` 標記轉正。

## 預覽編號與正式版
- 目前版本：`v002`（畫面顯示 `v002 · Beta by TaiOne`，`version.js` 為 `const RELEASE = 'v002';`）。
- 離線單檔：`offline.html` 已由 `node tools/prepare-preview.mjs` 建置並與來源同步。

## 檔案分工與資料保存
- `index.html`、`style.css`、`levels.js`、`locales.js`、`app.js`：核心介面、12 關卡定義與三視圖編解碼、18 語系文案、等角 Canvas 與 SVG 投影渲染、WebAudio 木塊音效。
- `sw.js`、`site.js`、`download.js`、`versions.js`、`manifest.webmanifest`、`icons/app-{180,192,512}.png`：PWA 離線快取隔離（瀏覽器自動查版、安裝版手動更新）、GoatCounter 統計（僅正式站 `/voxel-view/`）、單檔下載與歷史版本。
- `localStorage` 保存鍵（皆包 `try/catch`）：`voxel-view.language`、`voxel-view.state.v1`（含 `schemaVersion: 1`、`solvedLevels`、`sound`、`guide`、`lastLevel`）。

## 歷史版本與瀏覽統計
- 歷史版本：首版 `history/index.json` 為 `[]`，`tools/blocked-versions.json` 為 `[]`。「？」展開後按需載入，不預載、不入 `offline.html`。
- 瀏覽統計：僅在 `https://peterkuo.github.io/voxel-view/`（及 `index.html`）線上頂層開啟時向 `https://taione.goatcounter.com/count` 送出一次無參數計數。後台入帳狀態待獨立查核。

## 共用測試清單與 GitHub 公開目錄
- 狀態：（發布與投遞完成後回填更新）。

## GitHub 儲存庫、分支、Pages 來源、正式網址
- 儲存庫：`https://github.com/peterkuo/voxel-view`（公開倉）
- 分支 / Pages 來源：`main` 根目錄
- 正式網址：`https://peterkuo.github.io/voxel-view/`

## 本機預覽、測試、建置及發布指令
```sh
node tools/icons.mjs
node tools/prepare-preview.mjs
node --test tools/verify.mjs
node tools/preview.mjs
```
（於 `../webapp-kit` 執行）
```sh
node tools/stability-lint.mjs voxel-view
node tools/stability-smoke.mjs voxel-view
node tools/publish-app.mjs voxel-view --publish --queue
```

## 已測項目與結果、實機待測項目
- `v002`（2026-12-26 依 `docs/REVIEW.md` 修繕 Top 3 與關鍵 Bug）：
  - **Top 1（盲測破洞與圖例）**：修正 `drawProjectionSVG()`，關掉 `#guideToggle`（「顯示比對提示」）時不再把目標題型變空白，改為永遠保留目標輪廓、僅隱藏對錯色彩提示；並於 `#matchLegend` 補齊「缺塊（虛線）」與「多餘（紅斜線）」圖例及 18 語系文案，清除死變數 `parts`。
  - **Top 2（草稿防清空與互動邊界）**：新增 `freeDraft`（本機持久化）與分關 `levelDrafts` 草稿保留，切換 `Levels` / `Free build` 或切關不再清空作品與 Undo 堆疊；`contextmenu` 補設 `dragState = null` 避免觸控長按刪除後被 `pointerup` 加回；`#resetView` 先正規化 `yaw` 至 `[-π, π]` 就近回正；`custom` 過關 `#solvedNext` 改顯示「回到關卡」並返回 `lastLevel`。
  - **Top 3（底部工具列瘦身、分享分流與規範對齊）**：`#resetView` 改為精簡 44px 圖示鍵防止窄螢幕折行；`#clearBtn` 改為非等寬靠邊次要樣式與 `Undo` / `Hint` 拉開防誤觸；`#shareBtn` 在 `Levels` 分享 `#level=N`、在 `Free build` / 分享謎題分享 `#p=...` 並區分複製提示；`#toast` 升級支援 Top Layer `popover="manual"`（R098）；手機互動鍵統一達 44px 熱區（R100）。
  - 驗證結果：`node tools/prepare-preview.mjs`（`Preview v002`）、`node --test tools/verify.mjs`（19 / 19 通過）、`node tools/stability-lint.mjs voxel-view`（`PASS 0 error(s), 0 warn(s)`）、`node tools/stability-smoke.mjs voxel-view`（`PASS 5/5 gates`）。
- `v001` 初版驗證：無頭 Edge CDP 端對端驗證與截圖目檢（桌機 1280×800、手機直向 390×844、手機橫向 844×390、`de` 最長字、`ar` RTL、`file://offline.html`）均 0 錯、無水平溢位。
- 實機待測項目：iPhone / iPad Safari 瀏覽器與加入主畫面獨立模式（直橫向安全區、頂端清晰度、觸控拖曳旋轉與單指點擊手感）、Android Chrome 安裝與手勢區、實機 WebAudio 音量與靜音切換。

## 已知限制與下一步
- 目前為 `v001 · Beta` 初版；下一步建議以 iPhone/iPad 與 Android 實機試玩全 12 關，收集學童對於「拖曳旋轉靈敏度、紅土多餘框辨識度、提示顯示方式」的回饋，並於轉正前執行 5 角色黑盒假人驗貨（Persona QA）。

- 2026-12-27 (v003): 依 R105/R154 補齊 `[hidden] { display: none !important; }` / `#toast:not(:popover-open):not(.show)` 防護，`stability-lint` 0 錯誤與 `stability-smoke` 8/8 通過。

## 2026-12-28 · v004 · 修繕交接

- 舊分頁用整份快照覆寫過關進度。依 R204 分開寫入關卡位置與偏好，在 Web Locks 鎖內重讀並按關卡合併，其他分頁同步進度。兩頁先開，正反順序完成 01／02、重整、清除後再改偏好。離頁回收音訊。說明內選語言、離線複製回退。另測單頁、雙頁並行完成相同或不同關卡。無 Web Locks 時比對存檔世代，測清除後寫入偏好再收到舊事件。
- 保留 v003 歷史及原有語系，修復版僅本機提交。待獨立驗收通過後由發布員更新 Pages 與上架。
- verify 與回歸 21 項通過，strict lint 0 error / 0 warn，smoke 8/8。Edge 1280×800、390×844 觸控模擬與單檔截圖，2.1 內評 93 分，零 P0／P1。
- R105、R110、R099、R053、R203 通過。首關點中央格即完成，雙頁正反與並行過關重載同步。下一關高 44px，實點上下緣皆可切關。另停用 Web Locks 後測清除再收舊事件，進度維持零。
