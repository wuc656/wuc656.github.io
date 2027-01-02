---
title: Gemini 介紹
description: 彙整 GitHub、npm、pkg.go.dev、Google Play、YouTube 與個人網站等公開資料所整理的吳彥東（東東 / wuc656）完整介紹。
outline: [2, 3]
---

# 吳彥東 (Yen-Tung Wu)｜wuc656

全端軟體工程師、開源套件維護者、Minecraft 伺服器創辦人。本頁整理自 GitHub、npm、pkg.go.dev、Google Play、YouTube、Facebook、`wuc656.com` 與本站公開資訊（更新至 2027 年 1 月）。

## 基本資料

| 項目 | 內容 |
| :--- | :--- |
| **姓名** | 吳彥東（Yen-Tung Wu） |
| **常用暱稱 / ID** | 東東、`wuc656`（社群／開發者帳號亦見 `wut656`、`wud656`、`dongdong`） |
| **生日** | 2000 年 12 月 22 日 |
| **出生地 / 居住地** | 台灣苗栗市出生；現居台中市（大學時期曾居高雄） |
| **語言** | 繁體中文（台灣）、English |
| **現職** | 軟體工程師 @ [中程資訊顧問有限公司 (CMIS)](https://cmis.tw/) |
| **Email** | [wuc656@gmail.com](mailto:wuc656@gmail.com) |

## 現職與技術棧

### 中程資訊顧問有限公司 (CMIS)｜2024/03/18 – 至今

- 將既有 **Delphi 2009** 開發的營建工程管理系統（ERP）逐步重構為 **Go + Vue 3** 網頁版 ERP。
- 維護 Delphi 2009 桌面系統：「CMIS 整合桌面資訊系統」與「CMIS 銷售前置分析系統」。

### 技術棧

- **後端**：Go（1.26.x）、Echo（v5.1.x）、XORM（1.3.11）、SQL Server、RESTful API
- **前端**：Vue 3（3.5.x）、Vite（8.x）、TypeScript、PrimeVue（4.5.x）、TailwindCSS（4.3.x）、MasterCSS（1.37.8）、Axios（1.16.x）
- **桌面與 Windows**：Delphi 2009（Object Pascal）、Go Windows GUI／Win32 API／PE 資源封裝（`walk`、`win`、`winres`、`syso`、`wingoes`）
- **Android**：Kotlin、Jetpack Compose、Material 3、Hilt、Coroutines / Flow、Navigation 3；早期亦使用 MIT App Inventor 2
- **網站與雲端**：VitePress 2、PWA、Firebase Spark（Auth / Cloud Firestore）、Cloudflare Workers（標準 VAPID Web Push）、GitHub Actions、WordPress
- **系統與硬體**：電腦組裝、硬體調校與系統維護、網路與伺服器架設

## 開源貢獻與套件維護

### 上游 PR 貢獻（`primefaces/primevue`）

已合併 4 筆 PR：

- 修復 `InputMask`：[#6231](https://github.com/primefaces/primevue/pull/6231)（2024-08）、[#7377](https://github.com/primefaces/primevue/pull/7377)（2025-03）
- 修復 `DataTable` cell edit 模式下的 `Select`：[#7404](https://github.com/primefaces/primevue/pull/7404)（2025-03）、[#8008](https://github.com/primefaces/primevue/pull/8008)（2025-09）

### NPM 發布套件（[`~wuc656`](https://www.npmjs.com/~wuc656)）

| 套件 | 版本 | 說明 |
| :--- | :--- | :--- |
| `vite-plugin-vue-layouts2` | `0.15.0` | Vite + Vue 佈局外掛 |
| `vite-plugin-pages2` | `1.0.0` | Vite 檔案系統路由外掛 |
| `secure-ls2` | `2.2.3` | 加密壓縮版 localStorage / sessionStorage 工具 |
| `mongodb-js-zstd-wuc656` | `2.0.5` | Zstd 壓縮套件 |

### GitHub 長期維護 Fork

2016 年 8 月加入 GitHub，目前共有 72 個公開倉庫：

- **Go Windows 工具鏈**：`walk`、`win`、`winres`（收錄於 [pkg.go.dev](https://pkg.go.dev/github.com/wuc656/winres/version)）、`syso`（`v0.0.8`）、`wingoes`、`go-win7`
- **Go 核心與工具**：`webpush-go`、`resize`（收錄於 [pkg.go.dev](https://pkg.go.dev/github.com/wuc656/resize)）、`govaluate`、`go-selfupdate`、`cloudflared`、`tokless`、`gotohp`
- **Android 與系統客製**：`nowinandroid`、`NexAlloy`、`IAmNotADeveloper`、Fitbit 錶面與條碼應用等

完整維護紀錄見 [開源維護清單](/open-source)。

## 個人網站與線上專案

- **[wuc656.github.io](https://wuc656.github.io/)**：VitePress 2 個人網站與 PWA，整合 Firebase Spark 留言板與管理後台、Cloudflare Worker 標準 Web Push、[技術文章](/posts/)（含 RSS `/feed.xml`）與純前端離線[實用工具箱](/tools/)（JSON 轉 Go/TS、Minecraft 查詢與 MOTD 色碼編輯、JWT 編解碼／Hash、Cron 與時間戳換算）。
- **[wuc656.com](https://www.wuc656.com/)**：2021 年創立至今的 WordPress 個人站暨 Minecraft 伺服器官網，收錄技術筆記、伺服器公告／規則教學與遊戲文章（《星球：重啟》、《崩壞：星穹鐵道》、《英雄聯盟》等）。
- **`wuc656/nkust`（`nkust.wuc656.com`）**：高科大時期建立的網頁專案。

## Google Play 應用程式

開發者名稱：`dongdong`（[Google Play 開發者頁面](https://play.google.com/store/apps/developer?id=dongdong&hl=zh_TW)）

| 應用程式 | 備註 |
| :--- | :--- |
| **[NIA wuc656](https://play.google.com/store/apps/details?id=com.wuc656.nowinandroid)** | 以 Google 官方 Now in Android 練習現代 Android 開發（Jetpack Compose、Material 3、離線優先、Hilt、Coroutines/Flow、Navigation 3 Deep Linking；已跟進至 Android SDK 37、AGP 9.4.1、Gradle 9.8.2） |
| **[東東伺服器遊戲](https://play.google.com/store/apps/details?id=com.gmail.wuc656.dongserver.new)** | 500+ 下載，結合 Minecraft 伺服器的休閒掛機遊戲 |
| **[東東的OOXX遊戲](https://play.google.com/store/apps/details?id=appinventor.ai_wuc656.inf10512005_ox_game)** | 2017 年上架，MIT App Inventor 2 |
| **[看誰比較快 東東(吳彥東) 製作](https://play.google.com/store/apps/details?id=appinventor.ai_wuc656.Lab1006_Clicker)** | 2017 年上架，MIT App Inventor 2，10+ 下載 |
| **[東東ai2 作品](https://play.google.com/store/apps/details?id=appinventor.ai_wuc656.dds)** | 2016 年上架，MIT App Inventor 2，10+ 下載 |
| **東東專屬** | 早期 Google Play 作品 |

## 遊戲社群與影音創作

### 東東的創世神伺服器（DDS / `wuc656.com`）

- 自 2013 年（Minecraft 1.5.2）創立營運，歷經 1.12.2、1.19.4 等版本。
- 曾因經費與家裡網路短暫關服，後以獎學金升級光纖網路重開；2021/07/06 增開床戰與槍戰伺服器。
- 特色包含 24H 開服、0 Ban、插件生存、McMMO、住宅區、公會、寵物與優質玩家驗證制度。
- 跨 Discord、Facebook 粉絲團與社團經營，並曾於巴哈姆特、遊戲大亂鬥等論壇宣傳。

### YouTube 頻道（[@wuc656](https://www.youtube.com/@wuc656)）

- 經營逾 10 年，215+ 訂閱、1,400+ 部影片，持續不定期直播（如「東東直播」系列，紀錄持續至 2026 年底）。
- 代表影片包含 1.5.2 伺服器介紹（6.2K+ 觀看）與大道國中畢業微電影（3.6K+、3K+ 觀看）。

### Facebook（[wut656](https://www.facebook.com/wut656)）

- 2013 年 6 月建立，類別為數位創作者／部落客／遊戲玩家，累積 1.4K+ 追蹤者。

### 興趣

《Minecraft》、《英雄聯盟》、《星球：重啟》、《燕雲十六聲》、《崩壞：星穹鐵道》，以及電腦硬體組裝調校與 Android 系統研究。

## 學歷、兵役與早年事蹟

- **2023/09/19 – 2023/12/31**：4 個月空軍常備兵役軍事訓練役（新訓嘉義中坑 257 旅、下部隊台中清泉崗，年底結訓）
- **2019 – 2023**：國立高雄科技大學（建工校區）資訊工程系畢業（在校期間曾記錄 110 級建工學生宿舍幹部改選與迎新活動）
- **2016 – 2019**：臺中市私立僑泰高級中學 資訊科三年甲班畢業
- **2013 – 2016**：大道國民中學畢業；2016 年國中教育會考取得 3A2B（A++、A+、A、B++、B+）；2015–2016 年與國文老師鄭麗美合作製作[2015 畢業微電影](https://www.youtube.com/watch?v=df7rQDfLSqU)與[2016 畢業微電影](https://www.youtube.com/watch?v=cpNNkTnlw68)
- **– 2013**：山陽國民小學畢業

## 相關連結

- **開發者平台**：[GitHub](https://github.com/wuc656) · [NPM](https://www.npmjs.com/~wuc656) · [Google Play](https://play.google.com/store/apps/developer?id=dongdong&hl=zh_TW) · [LinkedIn](https://www.linkedin.com/in/wuyandong)
- **個人網站**：[wuc656.github.io](https://wuc656.github.io/) · [wuc656.com](https://www.wuc656.com/)
- **影音與直播**：[YouTube](https://www.youtube.com/@wuc656) · [Twitch](https://www.twitch.tv/wuc656) · [Dailymotion](https://www.dailymotion.com/wuc656)
- **社群**：[Facebook](https://www.facebook.com/wut656) · [伺服器粉絲專頁](https://www.facebook.com/wud656) · [伺服器社團](https://www.facebook.com/groups/dongserver/) · [Discord](https://discord.gg/VSeYAGN) · [Instagram](https://www.instagram.com/wuc656/) · [X (Twitter)](https://x.com/wuc656) · [Tumblr](https://www.tumblr.com/blog/wuc656)
- **聯絡**：[wuc656@gmail.com](mailto:wuc656@gmail.com)