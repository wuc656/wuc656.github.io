---
title: 零元打造滿分 PWA + Web Push 個人站實錄
date: 2027-01-01
description: 使用 VitePress 2、Firebase Spark 免費方案與 Cloudflare Worker，在完全不綁卡的前提下實現 PageSpeed 雙平台 100 分、PWA 離線支援與標準 VAPID Web Push 背景推播。
tags:
  - VitePress
  - PWA
  - Web Push
  - Cloudflare Workers
  - Firebase
---

# 零元打造滿分 PWA + Web Push 個人站實錄

這篇文章記錄我如何把個人網站 [wuc656.github.io](https://wuc656.github.io/) 打造成**免綁卡、零月費、PageSpeed Insights 手機／桌機雙平台 100 分**的靜態網站，同時支援離線瀏覽、留言板、頁面統計與真正的 **Web Push 背景推播**。

## 1. 整體架構與零元原則

整個站點刻意避免任何需要綁定信用卡的雲端功能（例如 Firebase Cloud Functions 必須升級 Blaze 方案）：

| 層級 | 選用服務 | 費用與限制 |
| :--- | :--- | :--- |
| **前端與靜態託管** | VitePress 2（Vue 3）+ GitHub Pages | 完全免費（Public Repo GitHub Actions 部署） |
| **資料庫與身分驗證** | Firebase Spark 免費方案（Firestore + Auth） | 免綁卡；刻意維持 `billingEnabled: false` |
| **背景推播發送端** | Cloudflare Workers 免費方案 | 免綁卡；每天 100,000 次請求額度 |

> **重點**：所有 Firebase 前端設定都透過 GitHub Repository Secrets 在建置期注入；`main` 分支不提交打包後的 `assets/` 與 `*.html`，避免 Secret Scanning 誤報。

## 2. 為什麼選標準 Web Push（VAPID）而非 FCM？

在網頁端，FCM（Firebase Cloud Messaging）底層同樣是走 W3C Push API。兩者對個人網站來說最大的差別在於：

1. **前端零額外 SDK**：標準 Web Push 直接用瀏覽器原生的 `navigator.serviceWorker` 與 `pushManager.subscribe()`，完全不需要載入 `firebase/messaging`，對 PageSpeed 與 bundle size 最友善。
2. **發送端一樣需要伺服器**：不管用 FCM 還是標準 Web Push，瀏覽器端都無法直接呼叫 Push Service（會被 CORS 與必要標頭限制擋下）。既然都要有一個輕量發送端，使用 **Cloudflare Workers + `@block65/webcrypto-web-push`** 直接持有 VAPID 私鑰反而更簡單、也不綁定 GCP Service Account。
3. **未登入訪客也能訂閱**：訂閱資訊只包含 `endpoint` 與加密金鑰（`keys.p256dh`、`keys.auth`），透過 `firestore.rules` 驗證格式後允許公開寫入，並限制僅限唯一管理員讀取與刪除。

## 3. Cloudflare Worker 如何驗證管理員身分？

發送推播的端點 `POST /send` 必須防止外人濫用。我們使用 **Firebase Auth 標準 RS256 JWT 公鑰驗章**，Worker 不需要存任何密碼或 Firebase 管理員金鑰：

1. 管理員在 `/admin` 登入 Google 後，取得短期 Firebase ID Token（`await auth.currentUser.getIdToken()`），放進 `Authorization: Bearer <token>`。
2. Worker 從 Google 公開 JWK 端點抓公鑰（依 `Cache-Control` 快取），用內建 Web Crypto API（`crypto.subtle.verify`）本地驗章：

```ts
if (header.alg !== 'RS256' || !header.kid) return false
const nowSec = Math.floor(Date.now() / 1000)
if (payload.aud !== FIREBASE_PROJECT_ID) return false
if (payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`) return false
if (!payload.exp || payload.exp <= nowSec) return false
if (payload.email !== ADMIN_EMAIL || payload.email_verified !== true) return false
```

只要任何一項不符，Worker 在第一行就直接回傳 `401 Unauthorized`，**完全不碰 Push Service 也不浪費額度**。當 Push Service 回傳 `404` 或 `410` 時，Worker 會把該訂閱 ID 放進 `expiredIds`，讓 `/admin` 前端自動從 Firestore 清除失效訂閱。

## 4. Firestore Spark 免費額度防護

為了避免流量一來就把每日免費讀取次數刷爆，站內互動元件都採保守讀取策略：

- **留言板（`CommentsBoard.vue`）**：使用 `IntersectionObserver`（`rootMargin: 250px`），訪客實際捲動到頁面底部才會載入 Firebase SDK 與查詢留言。
- **頁面統計（`PageStatsBar.vue`）**：捨棄 `onSnapshot` 即時監聽，改為一次性 `getDoc` + `localStorage` 24 小時瀏覽去重。
- **管理員登入預載**：平時進站不載入 Firebase SDK；只有滑鼠移上或聚焦帳號頭像（或 `localStorage` 有 session 提示）時才動態 `import()`。

## 5. PageSpeed 雙平台 100 分實戰重點

要讓 VitePress + 外部統計 + Firebase 同時拿下 100 分，關鍵在於把非首屏資源全部延後：

- **Firebase SDK 全動態 `import()`**：首頁載入時不會下載 Auth / Firestore SDK。
- **首頁頭像最佳化**：使用 `320×320` 的 `wuc656.webp`（約 8.7 KB），並在 `transformHead` 加上 `fetchpriority="high"` 的 `preload`。
- **內嵌 `vp-icons` CSS**：透過 `config.mts` 的 `buildEnd` 將圖示 CSS 直接內嵌到 HTML，消除 render-blocking 請求。
- **延遲載入 GA**：`gtag.js` 延後至首次使用者互動（點擊、捲動、按鍵）或 5 秒後才插入 DOM。
- **無障礙與色彩對比**：確保淺色模式主色（`#b91c1c`）與線上狀態徽章（`#065f46`）符合對比度標準，補齊 `<main>` landmark 與圖片明確寬高。

## 6. PWA 與極簡導覽列設計

- **離線專屬頁**：提供零外部依賴的 `offline.html`（支援深淺色模式與恢復連線自動重新載入），在 `sw.js` 的 `navigate` 攔截中依序 fallback 為快取頁面 → `/offline.html` → `/`。
- **正式 PNG 圖示**：分離 `any`（`192×192`、`512×512`）與 `maskable`（安全區圓形裁切 `512×512`）圖示，並加上 `apple-touch-icon`（`180×180`）與 `shortcuts`。
- **不常駐擾人的按鈕**：移除導覽列上的「安裝 App」與獨立鈴鐺圖示，讓瀏覽器原生處理 PWA 安裝提示；將「Google 登入」與「訂閱／取消背景推播」統一收進右上角單一圓形頭像選單中，讓未登入訪客也能順暢訂閱。

---

## 結語

這套架構證明了：**不需要花一毛錢或綁定信用卡**，也能擁有具備離線能力、SEO 結構化資料、後台管理與真正背景推播的現代化個人網站。完整原始碼都可以直接在 [wuc656/wuc656.github.io](https://github.com/wuc656/wuc656.github.io) 查閱。
