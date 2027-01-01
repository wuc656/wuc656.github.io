# wuc656 GitHub Pages

吳彥東（東東 / wuc656）的個人網站與 PWA 作品集：<https://wuc656.github.io/>

## 架構總覽

- **靜態網站與主題**：VitePress 2（Vue 3）+ 自訂現代化玻璃擬態主題
- **SEO 與結構化資料**：自動輸出 `canonical`、`@graph` JSON-LD（`Person`、`WebSite`、`ProfilePage`、`BlogPosting`、`WebPage`），並將 `/admin`、`/api-examples`、`/test` 設為 `noindex, nofollow` 且從 `sitemap.xml` 排除
- **PWA**：`vitepress/public/manifest.webmanifest`（含 `id`、`shortcuts`、分離的 `any`/`maskable` PNG 圖示 `vitepress/public/icons/*.png`）+ `vitepress/public/offline.html` + `vitepress/public/sw.js`（離線快取與 Web Push `push` / `notificationclick` 處理；由瀏覽器原生提供安裝提示，不在導覽列常駐「安裝 App」按鈕）
- **標準 Web Push（VAPID）**：`workers/web-push/`（Cloudflare Worker，使用 Google 公開 JWK 驗證管理員 Firebase RS256 ID Token 後，透過 `@block65/webcrypto-web-push` 加密群發並自動標記 404/410 失效訂閱）
- **登入與資料庫**：Firebase Spark 免費方案（免綁卡）
  - **Project ID**：`wuc656-personal-site`
  - **Firestore Database**：`(default)`，區域 `asia-east1`（台灣）
  - **唯一管理員**：`wuc656@gmail.com`（Google 登入驗證）
  - **授權網域**：`wuc656.github.io`、`localhost`、`wuc656-personal-site.firebaseapp.com`
- **CI/CD 部署**：透過 GitHub Actions（`.github/workflows/deploy.yml`）自動建置並發布到 GitHub Pages（`main` 分支不存放打包後的 `assets/` 與 `*.html`）

> 本文件不包含任何 API Key、Token 或私鑰；所有 Firebase 與 Web Push 環境變數皆存放在 **GitHub Repository Secrets**、**Cloudflare Worker Secrets** 與本機（已加入 `.gitignore`）的 `vitepress/.env.local`。

---

## Firestore 集合與索引

安全規則定義於 [`firestore.rules`](./firestore.rules)，複合索引定義於 [`firestore.indexes.json`](./firestore.indexes.json)。

| 集合名稱 | 用途 | 權限說明 |
| :--- | :--- | :--- |
| `comments` | 站內留言板（Google 實名 / 匿名 IP 與指紋、站長回覆） | 所有人可讀；登入可寫實名、未登入可寫匿名；僅 `wuc656@gmail.com` 可更新回覆與刪除他人留言 |
| `page_stats` | 各頁瀏覽數（`views`）與拍手數（`likes`） | 所有人可讀寫非負整數統計欄位；僅 `wuc656@gmail.com` 可刪除 |
| `blocked_visitors` | 匿名訪客封鎖名單（IP 或瀏覽器指紋雜湊） | 所有人可讀（供前端送出前檢查）；僅 `wuc656@gmail.com` 可增刪改 |
| `push_subscriptions` | 標準 Web Push 訂閱名單（`endpoint`、`keys.p256dh`、`keys.auth`） | 所有人可寫入合法格式訂閱；僅 `wuc656@gmail.com` 可讀取與刪除 |
| `notifications` | 舊版站內公告集合（已自前後台移除 UI，規則仍保留向後相容） | 所有人可讀；僅 `wuc656@gmail.com` 可增刪改 |

複合索引：
- `comments`：`pagePath`（ASC）+ `createdAt`（DESC）

---

## 主要自訂元件

位於 `vitepress/.vitepress/theme/`：

- `firebase.ts`：動態延遲載入 Firebase SDK（`loadFirebase()`）、SPA 登入狀態廣播（`subscribeAuthState()`）、管理員判斷與訪客 IP／指紋雜湊工具。
- `repos.data.ts`：VitePress 建置期資料載入器，於 build 時抓取 GitHub 最新公開專案（含 fallback）。
- `components/Layout.vue`：擴充預設 Layout，註冊 Service Worker（`/sw.js`）、確保 `<main>` landmark，並整合 `<NotificationCenter />`、`<PageStatsBar />` 與 `<CommentsTabs />`。
- `components/NotificationCenter.vue`：導覽列輕量 Web Push 訂閱／取消按鈕（不需於進站時載入 Firebase SDK）與 Google 登入／帳號選單（hover 預載 SDK、`localStorage` session 提示旗標、錯誤 toast、站長快捷連結 `/admin#notices`）。
- `components/CommentsTabs.vue`：無障礙分頁切換器，並存「站內留言（Firestore）」與「GitHub Discussions（Giscus）」。
- `components/CommentsBoard.vue`：支援 Google 實名留言、匿名 IP／指紋留言（含 30 秒防洗版冷卻與 `blocked_visitors` 封鎖檢查）、捲動延遲載入及站長行內回覆。
- `components/PageStatsBar.vue`：每頁閱讀數與拍手互動統計列（24 小時瀏覽去重 `getDoc`）。
- `components/HomeBento.vue`：首頁平衡 3 卡 Bento Grid（Minecraft 伺服器即時狀態、GitHub 最新專案、跨兩欄 4 格快速入口）。
- `components/AdminDashboard.vue`：`/admin` 站長專屬 4 分頁管理後台（總覽與排行、留言搜尋／篩選／批次刪除／回覆／快速封鎖、Web Push 背景推播群發、封鎖名單與 JSON／CSV 匯出備份）。

---

## 本機開發

```bash
cd vitepress
cp .env.example .env.local
# 在 .env.local 填入 Firebase 與 Web Push 的 VITE_* 設定值
npm install
npm run docs:dev
```

建置驗證：

```bash
cd vitepress
npm run docs:build
```

Cloudflare Worker（`workers/web-push/`）型別檢查與部署說明請見 [`workers/web-push/README.md`](./workers/web-push/README.md)。

AI 開發代理與維護規範請見 [`AGENTS.md`](./AGENTS.md)。

---

## 部署流程

### 網站部署（GitHub Actions）

推送到 `main` 分支即會自動觸發 `.github/workflows/deploy.yml`：
1. 使用 GitHub Repository Secrets 中的 6 個 `VITE_FIREBASE_*` 變數，以及 2 個 Web Push 變數（`VITE_WEB_PUSH_VAPID_PUBLIC_KEY`、`VITE_WEB_PUSH_WORKER_URL`）建置 `vitepress/`。
2. 保留根目錄額外靜態檔（`cmis`、`CMISAUPD`、`CMIS客戶端連主機允許無密碼.reg`、`robots.txt`）。
3. 透過 `actions/deploy-pages@v4` 部署至 GitHub Pages。

### 部署 Firestore 安全規則

```bash
gcloud alpha firebase security-rules release "cloud.firestore/(default)" \
  --source="firestore.rules" \
  --project="wuc656-personal-site" \
  --quiet
```

### 建立複合索引（若需重建專案）

```bash
gcloud firestore indexes composite create \
  --project="wuc656-personal-site" \
  --database="(default)" \
  --collection-group="comments" \
  --field-config="field-path=pagePath,order=ascending" \
  --field-config="field-path=createdAt,order=descending" \
  --quiet
```
