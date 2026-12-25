# voxel-view 接手紀錄

## 施工前查核與適用條件
- 查核日期：2026-12-25（依 `webapp-kit` 之 `AGENTS.md`、`START.md`、`docs/TASTE.md`、`design.md`、`languages.md`、`legal.md`、`publishing.md` 核對建立）。
- 授權範圍：使用者於總控對話下達全自動授權（設計、實作、驗收、本機 Git 提交、GitHub 建立公開倉 `peterkuo/voxel-view`、啟用 Pages、投遞箱排入公開目錄並收尾）。
- 主要裝置：全裝置工具（行動裝置觸控優先，同步支援桌面滑鼠與鍵盤快捷鍵）。無須鏡頭、麥克風或登入。
- R053 分享動機歸類：**成果／互動／帶參數設定型** → 分享按鈕置於主畫面頂列，點擊產生 `#p=<22字元>` 謎題連結（無剪貼簿權限時自動退回可選取輸入框對話框）。
- 不適用項目：Siri 捷徑（本專案首版不提供 `.shortcut`）、多份安裝教學（本專案無多組獨立紀錄需求）。
- 專案例外／暫緩：`v001 · Beta` 階段待真實裝置實測與 Persona QA 畢業考後再移除 `Beta` 標記轉正。

## 預覽編號與正式版
- 目前版本：`v001`（畫面顯示 `v001 · Beta by TaiOne`，`version.js` 為 `const RELEASE = 'v001';`）。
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
- `node tools/prepare-preview.mjs`：`Preview v001`，`offline.html` 已同步產生。
- `node --test tools/verify.mjs`：19 / 19 通過（18 語系完整度與主語言回退、離線單檔一致性、R042 `moreApps` 與 `#feedback` 白名單、SW 雙軌快取隔離、GoatCounter 隱私隔離、歷史版本封存安全檢查、`preview.mjs` 放行清單、孤兒控件檢查、12 關卡座標與 125-bit Base64URL 往返驗證）。
- `node tools/stability-lint.mjs voxel-view`：`PASS 0 error(s), 0 warn(s)`。
- `node tools/stability-smoke.mjs voxel-view`：`PASS 5/5 gates`。
- 無頭 Edge CDP 端對端驗證與截圖目檢（桌機 1280×800、手機直向 390×844、手機橫向 844×390、`de` 最長字、`ar` RTL、`file://offline.html`）：0 `console.error` / 0 `pageerror`、無水平溢位；實測關卡 1 單指點擊重合泛金線與推進至第 2 關、提示虛線塊、90° 旋轉與回正、自由創作加塊／清空／復原、`#p=` 分享謎題往返與無效雜湊回退。目檢後已修正 ResizeObserver loop 誤觸錯誤橫幅、桌面卡片比例、底盤「前／右」標記間距與手機直向單屏排版。
- 實機待測項目：iPhone / iPad Safari 瀏覽器與加入主畫面獨立模式（直橫向安全區、頂端清晰度、觸控拖曳旋轉與單指點擊手感）、Android Chrome 安裝與手勢區、實機 WebAudio 音量與靜音切換。

## 已知限制與下一步
- 目前為 `v001 · Beta` 初版；下一步建議以 iPhone/iPad 與 Android 實機試玩全 12 關，收集學童對於「拖曳旋轉靈敏度、紅土多餘框辨識度、提示顯示方式」的回饋，並於轉正前執行 5 角色黑盒假人驗貨（Persona QA）。
