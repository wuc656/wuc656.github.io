# wuc656 GitHub Pages

吳彥東（東東 / wuc656）的個人網站與 PWA 作品集：<https://wuc656.github.io/>

## 架構總覽

- **靜態網站與主題**：VitePress 2（Vue 3）+ 自訂現代化玻璃擬態主題
- **PWA**：`vitepress/public/manifest.webmanifest` + `vitepress/public/sw.js`（支援安裝到桌面／手機與離線快取）
- **登入與資料庫**：Firebase Spark 免費方案（免綁卡）
  - **Project ID**：`wuc656-personal-site`
  - **Firestore Database**：`(default)`，區域 `asia-east1`（台灣）
  - **唯一管理員**：`wuc656@gmail.com`（Google 登入驗證）
  - **授權網域**：`wuc656.github.io`、`localhost`、`wuc656-personal-site.firebaseapp.com`
- **CI/CD 部署**：透過 GitHub Actions（`.github/workflows/deploy.yml`）自動建置並發布到 GitHub Pages（`main` 分支不再存放打包後的 `assets/` 與 `*.html`）

> 本文件不包含任何 API Key、Token 或私鑰；所有 Firebase 環境變數皆存放在 **GitHub Repository Secrets** 與本機（已加入 `.gitignore`）的 `vitepress/.env.local`。

---

## Firestore 集合與索引

安全規則定義於 [`firestore.rules`](./firestore.rules)，複合索引定義於 [`firestore.indexes.json`](./firestore.indexes.json)。

| 集合名稱 | 用途 | 權限說明 |
| :--- | :--- | :--- |
| `notifications` | 站內公告與推播通知（支援置頂） | 所有人可讀；僅 `wuc656@gmail.com` 可增刪改 |
| `comments` | 站內留言板（Google 實名 / 匿名 IP 與指紋、站長回覆） | 所有人可讀；登入可寫實名、未登入可寫匿名；僅 `wuc656@gmail.com` 可更新回覆與刪除他人留言 |
| `page_stats` | 各頁瀏覽數（`views`）與拍手數（`likes`） | 所有人可讀寫非負整數統計欄位；僅 `wuc656@gmail.com` 可刪除 |
| `blocked_visitors` | 匿名訪客封鎖名單（IP 或瀏覽器指紋雜湊） | 所有人可讀（供前端送出前檢查）；僅 `wuc656@gmail.com` 可增刪改 |

複合索引：
- `comments`：`pagePath`（ASC）+ `createdAt`（DESC）

---

## 主要自訂元件

位於 `vitepress/.vitepress/theme/`：

- `firebase.ts`：動態延遲載入 Firebase SDK（`loadFirebase()`）、輕量 Firestore REST 公告讀取（`fetchPublicNotifications()`）、管理員判斷與訪客 IP／指紋雜湊工具。
- `repos.data.ts`：VitePress 建置期資料載入器，於 build 時抓取 GitHub 最新公開專案（含 fallback）。
- `components/Layout.vue`：擴充預設 Layout，整合 PWA 安裝按鈕、Service Worker 註冊、`<NotificationCenter />`、`<PageStatsBar />` 與 `<CommentsTabs />`。
- `components/NotificationCenter.vue`：使用原生 `<dialog>` 實作的通知抽屜（首頁載入採 REST 讀取，點開抽屜才開啟 `onSnapshot` 即時監聽）。
- `components/CommentsTabs.vue`：無障礙分頁切換器，並存「站內留言（Firestore）」與「GitHub Discussions（Giscus）」。
- `components/CommentsBoard.vue`：支援 Google 實名留言、匿名 IP／指紋留言（含 30 秒防洗版冷卻與 `blocked_visitors` 封鎖檢查）及站長行內回覆。
- `components/PageStatsBar.vue`：每頁閱讀數與拍手互動統計列。
- `components/HomeBento.vue`：首頁 Bento Grid（最新公告、Minecraft 伺服器即時狀態、GitHub 專案與快速入口）。
- `components/AdminDashboard.vue`：`/admin` 站長專屬 4 分頁管理後台（總覽與排行、留言搜尋／篩選／批次刪除／回覆／快速封鎖、通知編輯／置頂、封鎖名單與 JSON／CSV 匯出備份）。

---

## 本機開發

```bash
cd vitepress
cp .env.example .env.local
# 在 .env.local 填入 Firebase Web App 的 VITE_FIREBASE_* 設定值
npm install
npm run docs:dev
```

建置驗證：

```bash
cd vitepress
npm run docs:build
```

---

## 部署流程

### 網站部署（GitHub Actions）

推送到 `main` 分支即會自動觸發 `.github/workflows/deploy.yml`：
1. 使用 GitHub Repository Secrets 中的 6 個 `VITE_FIREBASE_*` 變數建置 `vitepress/`。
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
