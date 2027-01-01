---
title: 開源維護與公開 Fork
description: 吳彥東（wuc656）長期維護的公開 Fork 與開源套件整理，涵蓋 Vue/Vite 插件、Go Windows GUI 與資源打包工具鏈、Web Push、影像處理與開發者工具。
outline: [2, 3]
---

# 開源維護與公開 Fork

這裡整理我目前長期持續維護的公開 Fork 專案。相較於單純收藏（Fork 備份），這些倉庫皆持續進行**上游同步、依賴升級、效能優化、安全修補與相容性修正**（許多也直接支撐日常的 Go + Vue Web 化與 Windows 桌面工具鏈）。

> 所有紀錄皆對應 GitHub 公開倉庫的實際提交歷史，方便評估工程維護習慣與技術方向。

---

## 1. Vue / Vite 前端生態與 NPM 套件

| 專案（Fork） | 上游倉庫 | 語言 | 近期維護重點 |
| :--- | :--- | :--- | :--- |
| [wuc656/vite-plugin-vue-layouts](https://github.com/wuc656/vite-plugin-vue-layouts) | `JohnCampionJr/vite-plugin-vue-layouts` | TypeScript | 發布 `v0.15.0`；新增 `.d.ts` 型別檔生成、`skipTopLevelRouteLayout`、精準 HMR 與 `clientSide` 擴充／排除支援 |
| [wuc656/vite-plugin-pages](https://github.com/wuc656/vite-plugin-pages) | `hannoeru/vite-plugin-pages` | TypeScript | 持續同步上游並發布 `v0.34.18` → `v1.0.0` |
| [wuc656/secure-ls](https://github.com/wuc656/secure-ls) | `softvar/secure-ls` | JavaScript | 發布 `v2.2.3`；升級開發依賴並修復 `semver` 安全漏洞 |

---

## 2. Go Windows 桌面與資源打包工具鏈

針對 Go 編譯 Windows 執行檔（GUI、資源嵌入、COM / Win32 API 相容）的長期維護套件：

| 專案（Fork） | 上游倉庫 | 語言 | 近期維護重點 |
| :--- | :--- | :--- | :--- |
| [wuc656/walk](https://github.com/wuc656/walk) | `tailscale/walk` | Go | 修復指標生命週期、COM 連接點退訂、反射空指標與佈局併發缺陷；將 `rsrc.syso` 拆分為各架構專屬檔以相容 **Go 1.26** 連結器 |
| [wuc656/win](https://github.com/wuc656/win) | `tailscale/win` | Go | 修復 `BoolToVariantBool`、優化 `TaskDialog` 打包、恢復 COM/HRESULT 無型別常數以維持 `uintptr` 回呼相容性並補齊單元測試 |
| [wuc656/winres](https://github.com/wuc656/winres) | `tc-hib/winres` | Go | 優化 PE checksum 計算、`version` 與字串表序列化效能及 NRGBA 居中複製，加強解析防禦並更新 Go 版本與依賴 |
| [wuc656/syso](https://github.com/wuc656/syso) | `hallazzang/syso` | Go | 發布 `v0.0.8`；修復重複 `WriteTo` 的 EOF 問題與資源偏移讀取，優化序列化記憶體配置並補齊整合測試 |
| [wuc656/wingoes](https://github.com/wuc656/wingoes) | `dblohm7/wingoes` | Go | 現代化 `go generate` 工具鏈、抽離共用輔助函式、持續更新依賴與測試 |

---

## 3. Go 核心工具與效能／安全強化

| 專案（Fork） | 上游倉庫 | 語言 | 近期維護重點 |
| :--- | :--- | :--- | :--- |
| [wuc656/webpush-go](https://github.com/wuc656/webpush-go) | `SherClockHolmes/webpush-go` | Go | 升級 `golang-jwt/jwt/v5` 至 `v5.4.0`；優化加密記憶體配置、修復邊界安全問題並擴充 RFC 8291 測試 |
| [wuc656/resize](https://github.com/wuc656/resize) | `nfnt/resize` | Go | 優化 nearest-neighbor 與預折疊濾波器權重、修復 `YCbCr` 子圖偏移問題，擴充全影像型別與插值測試覆蓋 |
| [wuc656/govaluate](https://github.com/wuc656/govaluate) | `apache/casbin-govaluate` | Go | 優化資源釋放、防止並發快取污染與消除不必要記憶體分配；調整 release workflow 與上游一致 |
| [wuc656/go-selfupdate](https://github.com/wuc656/go-selfupdate) | `sanbornm/go-selfupdate` | Go | 持續追蹤與升級相依套件（如 `compress` 等） |

---

## 4. 開發者工具、網路與 Android 客製維護

| 專案（Fork） | 上游倉庫 | 語言 | 近期維護重點 |
| :--- | :--- | :--- | :--- |
| [wuc656/tokless](https://github.com/wuc656/tokless) | `HoangP8/tokless` | Go | 調整 Windows 端 `agy.exe` shim 處理與清理邏輯，更新 `headroom-ai` Cloud Code patch anchors 與對應測試 |
| [wuc656/cloudflared](https://github.com/wuc656/cloudflared) | `cloudflare/cloudflared` | Go | 建立自動化同步上游與 CI workflow 衝突排除機制 |
| [wuc656/NexAlloy](https://github.com/wuc656/NexAlloy) | `NexAlloy/NexAlloy` | Kotlin | 持續同步上游並維護 Threads 模組修補與相關文件 |

---

## 延伸閱讀

- [專案作品](/projects)：Minecraft 伺服器、Android 小遊戲、畢業微電影與影音創作
- [技術能力](/skills)：後端 Go、前端 Vue、桌面 Delphi 與系統維運技術棧
- [GitHub 主頁](https://github.com/wuc656?tab=repositories&type=fork)：查看所有公開 Fork 與最新提交
