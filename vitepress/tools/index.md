---
title: 實用工具箱
description: 純瀏覽器離線執行的開發者與 Minecraft 玩家實用小工具，包含 JSON 轉 Go Struct / TypeScript 型別、Minecraft 伺服器狀態查詢與 MOTD 色碼編輯器。
outline: false
---

# 實用工具箱

所有工具皆為**純前端運算**，零後端、資料不會上傳，安裝 PWA 後部分工具離線也能使用。

<div class="wuc-post-list" style="margin-top: 20px;">
  <article class="wuc-bento-card wuc-post-card">
    <h2><a href="/tools/json-to-go-ts">JSON 轉 Go Struct / TypeScript 型別</a></h2>
    <p class="wuc-post-desc">即時將 JSON 轉換成 Go Struct（自動處理 <code>ID</code>/<code>URL</code>/<code>IP</code> 縮寫與 <code>omitempty</code>）或 TypeScript Interface，支援巢狀物件與陣列。</p>
  </article>

  <article class="wuc-bento-card wuc-post-card">
    <h2><a href="/tools/minecraft">Minecraft 伺服器查詢與 MOTD 色碼編輯器</a></h2>
    <p class="wuc-post-desc">查詢任意 Minecraft 伺服器即時狀態與人數，並提供 16 色 MOTD 即時預覽、一鍵複製 <code>§</code> 與 <code>server.properties</code>（<code>\u00a7</code>）格式。</p>
  </article>

  <article class="wuc-bento-card wuc-post-card">
    <h2><a href="/tools/jwt-codec">JWT 解析與編解碼 / Hash 工具</a></h2>
    <p class="wuc-post-desc">本機解碼 JWT Header / Payload（自動換算 <code>iat</code>/<code>exp</code> 與過期狀態），並提供 Base64 / URL 編解碼與 SHA-256 / SHA-512 雜湊計算。</p>
  </article>

  <article class="wuc-bento-card wuc-post-card">
    <h2><a href="/tools/cron-timestamp">Cron 排程解析與 Unix 時間戳換算</a></h2>
    <p class="wuc-post-desc">解析 5 欄標準 Cron 表達式並預覽未來 5 次執行時間（台灣時間／UTC），支援秒／毫秒 Unix 時間戳雙向換算。</p>
  </article>
</div>
