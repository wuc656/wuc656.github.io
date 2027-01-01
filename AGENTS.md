# AGENTS.md

本文件提供 AI 開發代理與維護者快速掌握 `wuc656.github.io` 專案結構、指令與規範。

## 專案概觀與關聯儲存庫

- **主站**：`wuc656/wuc656.github.io`（VitePress `2.0.0-alpha.21`、Vue 3.5、Vite 8，部署於 `https://wuc656.github.io/`）
- **GitHub 個人首頁**：`wuc656/wuc656`（`README.md` 與本站 `vitepress/wuc656.md`、`vitepress/skills.md`、`vitepress/uses.md` 的聯絡資訊、連結與技術版本徽章若有異動，需注意同步）

## 目錄結構與職責

- `vitepress/`：VitePress 網站根目錄（Markdown 內容頁、`posts/`、`tools/`、`public/`）
- `vitepress/.vitepress/config.mts`：導覽列、側邊欄、`canonical`、`@graph` JSON-LD、`noindex` 與 `sitemap.xml` 過濾、`buildEnd`（內嵌 `vp-icons.*.css` 與產生 `/feed.xml`）
- `vitepress/.vitepress/theme/`：
  - `index.js`：延遲載入 GA4（`setupDeferredGA`），並透過 `defineAsyncComponent` 註冊全域互動元件
  - `custom.css`：全站樣式與 `.vp-doc` 覆寫
  - `firebase.ts`：動態 `import('firebase/...')`（`loadFirebase()`）、登入狀態廣播、管理員檢查（`wuc656@gmail.com`）、IP／指紋雜湊
  - `posts.data.mjs` / `repos.data.ts`：建置期資料載入器（切勿對第三方未授權 HTML 做脆弱爬蟲，失敗時須有 fallback）
  - `components/`：`Layout.vue`、`NotificationCenter.vue`、`CommentsTabs.vue`、`CommentsBoard.vue`、`PageStatsBar.vue`、`HomeBento.vue`、`AdminDashboard.vue`、`PostsIndex.vue`，以及 `tools/` 對應工具元件（`JsonConverterTool.vue`、`MinecraftTool.vue`、`JwtCodecTool.vue`、`CronTimestampTool.vue`）
- `vitepress/public/`：PWA 資產（`manifest.webmanifest`、`sw.js`、`offline.html`、`icons/*.png`）與 Google Search Console 驗證檔（`google2b29e5cfb20b9a0d.html`，勿刪）
- `workers/web-push/`：Cloudflare Worker（`wuc656-web-push`），使用 Google JWK 驗證管理員 Firebase RS256 ID Token 後，透過 `@block65/webcrypto-web-push` 發送標準 VAPID Web Push
- `firestore.rules` / `firestore.indexes.json`：Firebase 專案 `wuc656-personal-site`（區域 `asia-east1`）安全規則與複合索引
- **根目錄保留靜態檔案**：`cmis/`、`CMISAUPD/`、`CMIS客戶端連主機允許無密碼.reg`、`robots.txt`（由 `.github/workflows/deploy.yml` 複製進發佈產物，**禁止刪除或搬移**）
- **舊腳本注意**：**切勿執行 `npm run docs:sync`**（`vitepress/scripts/sync-dist.mjs` 為舊版把 `dist` 複製到 repo 根目錄的遺留腳本；現在全面改由 GitHub Actions 部署，`main` 分支不可提交打包產物 `assets/` 或根目錄 `*.html`）

## 常用指令

```bash
# 安裝依賴與本機開發
npm --prefix vitepress ci
npm --prefix vitepress run docs:dev

# 建置驗證（每次提交前必跑）
npm --prefix vitepress run docs:build

# Web Push Worker 型別檢查（若未安裝依賴先執行 npm --prefix workers/web-push install）
npm --prefix workers/web-push run typecheck

# Firestore 安全規則部署（需具備 GCP / Firebase 權限）
gcloud alpha firebase security-rules release "cloud.firestore/(default)" \
  --source="firestore.rules" \
  --project="wuc656-personal-site" \
  --quiet
```

- `docs:build` 已知無害警告：`configLoader` 建議改 `native`、部分延遲載入 chunk（如 Firebase / Shiki）超過 500 kB，不影響建置結果。
- 推送到 `main` 即自動觸發 `.github/workflows/deploy.yml`，注入 8 個 GitHub Secrets（6 個 `VITE_FIREBASE_*` + `VITE_WEB_PUSH_VAPID_PUBLIC_KEY` + `VITE_WEB_PUSH_WORKER_URL`）並部署至 GitHub Pages。

## 架構與資安限制

- **零成本 Spark 方案**：Firebase 維持 Spark 免費方案（免綁卡），**禁止引入 Cloud Functions、Cloud Run 或任何需升級 Blaze 計費的功能**；需要無伺服器端點時使用 Cloudflare Workers 免費方案。
- **唯一管理員**：前後端與 `firestore.rules` 皆以 Google 帳號 `wuc656@gmail.com`（且 `email_verified == true`）為唯一管理員。
- **禁止洩漏機密與偽陽性 Token**：絕不提交 `.env.local`、VAPID 私鑰、API Token 或打包後含環境變數的 `dist/`。程式碼與範例中**禁止硬編碼 `eyJ...` 開頭的類 JWT 字串**（會觸發 GitGuardian 警報，範例 JWT 請於執行期動態組裝 Base64URL）。
- **XSS 與規則防護**：處理使用者輸入或外部資料時禁止使用未淨化的 `v-html`；Firestore 寫入規則必須維持型別、長度與欄位白名單檢查。

## 效能與前端規範（維持 PageSpeed 100）

- **延遲載入**：首屏絕不靜態匯入 `firebase/*` 或重型套件；一律透過 `firebase.ts` 的 `loadFirebase()` 在互動或進入視窗時動態載入。新增供 Markdown 使用的互動 Vue 元件，應在 `vitepress/.vitepress/theme/index.js` 以 `defineAsyncComponent` 註冊。
- **第三方嵌入**：優先使用原生輕量做法（例如 YouTube `loading="lazy"` 播放清單 `<iframe>` 或點擊載入），不要撰寫複雜脆弱的建置期網頁爬蟲。
- **`.vp-doc` 樣式覆寫**：在 Markdown 內嵌自訂卡片或元件時，VitePress `.vp-doc` 預設的 `ul/li`、`a` 底線、`p` 間距權重很高，需在 `custom.css` 明確針對 `.vp-doc <selector>` 覆寫（必要時加 `!important`）。
- **Service Worker**：若變更 `vitepress/public/sw.js` 的預快取清單或快取策略，記得遞增 `CACHE_NAME` 版本號（目前為 `wuc656-pwa-v3`）。

## 內容、導覽與文案規範

- **極簡 UI、不亂加元件**：**只做使用者明確要求的功能**。不要自行在導覽列加「安裝 App」按鈕、通知鈴鐺、多餘狀態徽章、裝飾性區塊或冗長說明標題。
- **去 AI 味文案**：使用自然、直白、精簡的台灣繁體中文（`zh-TW`）工程師口吻。避免誇飾詞彙（如「無縫整合」、「極致體驗」、「賦能」、「秒開效能」），也不要替顯而易見的 UI 多寫解釋段落或重複標題。
- **導覽列收斂**：頂層 `nav` 維持精簡現況；新增次要頁面一律放進 `nav` 的「更多」下拉選單與 `sidebar` 對應分組（如「工程與作品」），不要直接塞進頂層導覽列。
- **新增技術文章（`vitepress/posts/<slug>.md`）**：
  - Frontmatter 必填：`title`、`date`（`YYYY-MM-DD`）、`description`、`tags`（字串陣列）。
  - 建置時會由 `posts.data.mjs` 自動列入 `/posts/`，並由 `config.mts` `buildEnd` 自動寫入 `/feed.xml`。
- **不索引頁面**：內部或測試頁（如 `admin.md`、`api-examples.md`、`test.md`）須同步加入 `config.mts` 的 `noindexPages` 與 `sitemap.transformItems` 排除清單。

## Git 提交與交付流程

- 使用語意化 Commit 訊息（如 `feat:`、`fix:`、`docs:`、`chore:`、`perf:`）。
- 推送前先確認 `git status` 乾淨（無遺留 `dist`、暫存檔或機密）且 `npm --prefix vitepress run docs:build` 通過；若遠端有新 commit 則 `git pull --rebase` 後再 `git push origin main`。
