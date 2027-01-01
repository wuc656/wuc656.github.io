---
title: Go 1.26 編譯 Windows GUI 與資源嵌入實戰：walk / winres / syso 維護筆記
date: 2027-01-01
description: 整理維護 tailscale/walk、tailscale/win、winres 與 syso 公開 Fork 的實戰經驗，包含 Go 1.26 連結器 rsrc.syso 分架構處理、COM/HRESULT uintptr 相容性與 PE 資源序列化優化。
tags:
  - Go
  - Windows
  - 開源維護
  - ERP
---

# Go 1.26 編譯 Windows GUI 與資源嵌入實戰：walk / winres / syso 維護筆記

在把企業舊有 **Delphi 2009 ERP** 逐步重構為 Go + Vue Web 架構的過程中，Windows 端仍免不了需要打包單檔小工具、原生桌面介面或系統列程式。這篇文章整理我近期在維護幾個 Go Windows 公開 Fork 時遇到的實際問題與解法。

## 1. 為什麼 Go 生態還要自己維護這組工具鏈？

- **單檔免安裝發佈**：企業客戶環境多為 Windows，透過 Go 搭配 `winres` / `syso` 直接把 Icon、Manifest 與版本資訊嵌進 `.exe`，佈署最單純。
- **原生 Win32 / COM GUI**：部分桌面輔助工具仍仰賴 `walk` 與 `win`，但上游更新速度較慢，碰到新版 Go 連結器或並發問題時需要自行修補。

## 2. Go 1.26 連結器與 `rsrc.syso` 架構分離

升級到 **Go 1.26** 後，連結器對跨架構資源檔的檢查更嚴格。如果專案目錄裡只放一個共用的 `rsrc.syso`，在不同 `GOARCH` 下建置很容易出現不相容錯誤。

**解法**：在 [wuc656/walk](https://github.com/wuc656/walk) 中將原本單一的 `rsrc.syso` 拆分為各架構專屬檔案（例如 `rsrc_windows_amd64.syso`、`rsrc_windows_386.syso`、`rsrc_windows_arm64.syso`），讓 Go 工具鏈依目標架構自動選用對應的資源檔，避免跨架構編譯衝突。

## 3. `win` / `walk` 的低階 Win32 與 COM 相容地雷

- **COM / HRESULT 錯誤碼型別**：在 [wuc656/win](https://github.com/wuc656/win) 維護時發現，若將 COM/HRESULT 錯誤碼改成強型別常數，會在許多 `uintptr` 回呼介面造成編譯不相容。維持**無型別常數**才能兼顧既有呼叫端相容性。
- **指標生命週期與 COM 連接點退訂**：修復 `walk` 中指標生命週期、COM 連接點未退訂、反射空指標檢查與佈局併發缺陷，減少長時間執行桌面程式的記憶體洩漏與偶發 crash。
- **Bool 轉換與 TaskDialog**：修復 `BoolToVariantBool` 並優化 `TaskDialog` 打包邏輯，同時補齊單元測試。

## 4. `winres` 與 `syso` 的解析與序列化優化

這兩個套件負責把圖示、版本資訊與 Manifest 寫入 PE / COFF `.syso` 檔：

- **`syso`（`v0.0.8`）**：在 [wuc656/syso](https://github.com/wuc656/syso) 修復了重複呼叫 `WriteTo` 時的 `EOF` 問題與資源偏移讀取錯誤，並優化資源序列化時的記憶體配置與整合測試。
- **`winres`**：在 [wuc656/winres](https://github.com/wuc656/winres) 優化 PE checksum 計算、`version` 與字串表序列化效能，並加強解析時的邊界防禦，避免異常資源檔觸發 panic。

## 延伸閱讀

如果你也在用 Go 開發或打包 Windows 工具，歡迎到 [開源維護與公開 Fork](/open-source) 查看所有倉庫與最新提交紀錄。
