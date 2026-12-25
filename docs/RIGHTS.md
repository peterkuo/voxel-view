# voxel-view 權利與素材查核

所有程式、演算法、圖示、音效與說明文案均為自製或源自本機共用庫 `webapp-kit`（MIT License），零外部執行期 CDN、零第三方圖片／字型／音效資產。TaiOne 僅作個人筆名（商標已沿用共用庫既有查核紀錄）。

| 內容與來源 | 權利人與授權 | 修改與散布條件 | 聲明位置及查核日期 |
| --- | --- | --- | --- |
| 基礎範本、多語架構、SW／歷史封存工具（來自本機 `webapp-kit`） | TaiOne · MIT License | 可自由修改與再散布，保留授權聲明 | `LICENSE`、`offline.html` · 2026-12-25 |
| `levels.js`（12 道關卡座標、三視圖投影、125-bit Base64URL 編解碼） | TaiOne · MIT License | 自製原創 | `LICENSE` · 2026-12-25 |
| `app.js`（Canvas 等角原木繪製、WebAudio 合成木聲、SVG 投影渲染） | TaiOne · MIT License | 自製原創，無外部音訊與字型檔 | `LICENSE` · 2026-12-25 |
| `icons/app-180.png`、`app-192.png`、`app-512.png`（`tools/icons.mjs` 程式繪製等角木塊） | TaiOne · MIT License | 自製原創 PNG | `icons/`、`tools/icons.mjs` · 2026-12-25 |
| 介面圖示（內聯單色 SVG 線條） | TaiOne · MIT License | 自製幾何路徑 | `index.html` · 2026-12-25 |

## 兒童與隱私保護說明
- 目標族群涵蓋國小學童，採零帳號、零廣告、零社群追蹤、零個人資料上傳。
- 分享連結僅在 URL `#p=` 片段編碼 5×5×5 積木布林陣列（22 字元），不含任何自由文字或個資。

## 瀏覽統計（2026-12-25）
- 正式站以 [GoatCounter 計數端點](https://www.goatcounter.com/help/pixel) 統計線上頁面瀏覽，固定路徑 `/voxel-view/`，排除網址參數、`#p=` 片段、操作與輸入。本機預覽、離線啟動與下載單檔不統計。
