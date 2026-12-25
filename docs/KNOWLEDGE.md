# voxel-view 專案知識庫

> 最後壓縮日期：2026-12-25
> 本檔為 `voxel-view` 專案專屬知識（純標準 Markdown、隨專案 Git 保存，換任何 AI 皆可無痛接手；壓縮後建議 ≤ 150 行）。

## ⚠️ 待裁決衝突／待確認是否過時

（目前無）

## 🎯 第一層：願景、憲法與真人原話（神聖不可動區）

### 專案願景與「為什麼要做」
- 為台灣國小一～六年級學童與陪讀家長／老師打造一款安靜、無廣告、零上傳、像實體無印風木質教具一樣直覺的 **5×5×5 積木三視圖** 網頁教具，讓孩子透過單指堆疊與旋轉，一眼看懂「上視圖、前視圖、右視圖」的空間對應關係。

### 🏛️ 不可動憲法原則
- 嚴守 `TASTE.md`：低彩度原木與和紙質感、零廉價卡通插畫與 emoji、主畫面 80/20 克制、按鈕 ≥ 44px、數字等寬不抖動。
- 零外部執行期依賴、100% 本機離線可用、提供可帶走的 `offline.html` 單檔。
- 分享謎題採純 URL Hash `#p=`（125-bit voxel 編碼），不設伺服器、不上傳使用者內容。
- 全三面重合時以「溫和金線＋輕柔木琴三和弦」提供正向回饋，不做浮誇炸裂彈窗遮擋作品。

### 🗣️ 真人關鍵原話摘錄（原汁原味保留，公開專案不含個資）
- `2026-12-25`（總控批次規格）：「素色原木塊等角 3D 空間建構教具（5×5×5 網格）。單指點加／點減積木並旋轉視角，右側即時投影出『上視圖、前視圖、右視圖』三面剪影；內建循序漸進的三視圖還原關卡（全重合時泛起溫和金線）與自由創作＋URL Hash 分享謎題。」

## 💡 第二層：給人看的技術真相與決策依據（消滅 AI 黑盒）

- `2026-12-25`｜**三視圖座標對應採用標準第三角展開法**｜預設等角視角 (`yaw = 0°`) 站在 `(+X, +Y, +Z)` 前右方俯瞰，底盤左下為前緣（`+Z` 面、左到右為 `X=0→4`），右下為右緣（`+X` 面、左到右為 `Z=4→0`），桌面右側採 `上` 在 `前` 正上方、`右` 在 `前` 右側，完全對齊台灣國小／國中課本視覺直覺，零心智翻轉。代價：旋轉視角時靠底盤邊緣的「前 / 右」標記輔助定位。
- `2026-12-25`｜**判題比對三面剪影重合而非唯一座標**｜空間幾何中不同 3D 形狀可能擁有相同三視圖；比對 `viewsMatch(curr, target)` 可讓學童發現多種合法解法（更富啟發性），並提供「提示」按鈕在需要時於場上標出一顆參考模型的虛線木塊。
- `2026-12-25`｜**`v001 · Beta` 呈現與 `version.js` 嚴格格式**｜為相容 `sw.js`、`history.mjs`、`verify.mjs` 與公開目錄同步工具，`version.js` 維持 `const RELEASE = 'v001';`，`· Beta` 與 `by TaiOne` 僅在畫面 `#version` 旁以純文字呈現。未來通過 Persona QA 後移除 `Beta` 並編 `v002` 轉正。
- `2026-12-25`｜**URL Hash 採 125-bit 實心積木編碼（22 字元 base64url）**｜相比僅存 75-bit 三面剪影，存完整 3D 模型能保證 100% 可解且接收者打開分享謎題仍可使用「提示」功能。

## ⭐ 第三層：核心決策與踩坑解法（按重要度排序）

### 關鍵決策（為何這樣做）
- `2026-12-25`｜Canvas 等角渲染 + SVG 三視圖｜Canvas 負責 DPR 清晰木紋與精確多邊形點擊命中測試（前到後反序）；SVG 負責三視圖 5×5 向量格線，任何縮放皆銳利。
- `2026-12-25`｜手機直向採 3 面橫排單屏佈局｜390×844 下同時呈現 3D 底盤、上／前／右三面剪影與拇指操作列，避免學童邊放積木邊上下捲動。
- `2026-12-25`｜WebAudio 合成木塊聲（依層高變調）｜每高一層音高微升，強化空間高低聽覺回饋；嚴守僅在使用者手勢內播放有限包絡，絕不掛無聲常駐音訊。

### 踩坑與解法（防重踩）
- `2026-12-25`｜`tools/history.mjs` 封存隔離正規表達式｜`fixedHTML()` 會檢查除 `localStorage.getItem/setItem/removeItem(` 外的任何 `localStorage` 字樣；解法是在 `app.js` 連註解都不寫 `localStorage`，並將 `#moreApps` 精確白名單同步寫入 `tools/history.mjs` 與 `tools/verify.mjs`。
- `2026-12-25`｜`site.js` 選取第一個 `<dialog>` 的問題｜當頁面有多個 `<dialog>`（如 `#levelDialog` 在 `#helpDialog` 前）時，`document.querySelector('dialog').open` 會誤抓選關視窗；解法是 `site.js` 改用 `document.getElementById('helpDialog')?.open`。
- `2026-12-25`｜`publish-app.mjs --publish --queue` 與 `publish.mjs` 內層同步｜範本 `tools/publish.mjs` 原本不會讀取 `WEBAPP_DIRECTORY_QUEUE=1`；解法是在 `syncDirectory()` 檢查 `process.env.WEBAPP_DIRECTORY_QUEUE === '1' || process.env.WEBAPP_SYNC_PARENT` 時提前 return，交由外層投遞箱統一 enqueue。
- `2026-12-25`｜`ResizeObserver loop` 誤觸全域錯誤橫幅 `[promote:global]`｜`window.addEventListener('error', showErrorBanner)` 會把良性的 `ResizeObserver loop completed with undelivered notifications.` 當作致命錯誤顯示；解法是回呼內以 `requestAnimationFrame` 節流並在錯誤攔截器忽略 `/ResizeObserver loop/i`。

### 🚫 故意不做／已否決方案（Anti-Patterns）
- `2026-12-25`｜不使用 Three.js 等外部 3D 函式庫｜避免引入外部依賴與數百 KB bundle，純 2D Canvas 等角投影已足夠精準、省電、支援 `offline.html` 單檔秒開。
- `2026-12-25`｜不放全螢幕慶祝彈窗與彩帶炸裂｜過關改用溫和金線＋頂部輕巧膠囊「下一關」，讓孩子能繼續安靜欣賞與旋轉自己的木塊作品。

## 📥 第四層：近期討論收件區（待壓縮）

- `2026-12-25`｜完成 `voxel-view v001 · Beta` 初版設計、實作、驗證與首次發布流程。待後續收集真實學童與家長回饋後，安排實機觸控與 Persona QA 檢視，再評估轉正移除 `Beta`。
