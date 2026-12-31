# wuc656 Web Push Cloudflare Worker

標準 Web Push（W3C Push API + VAPID）發送端，使用 Firebase Auth RS256 JWT 公鑰驗章確認呼叫者為 `wuc656@gmail.com` 後，直接透過 `@block65/webcrypto-web-push` 群發推播，無須升級 Firebase Blaze。

## 1. 產生 VAPID 公私鑰

```bash
npx web-push generate-vapid-keys
```

- **Public Key**：填入 GitHub Repository Secrets 的 `VITE_WEB_PUSH_VAPID_PUBLIC_KEY`（以及本機 `vitepress/.env.local`）。
- **Private Key**：設定至下方 Worker Secret，切勿提交到 repo。

## 2. 設定 Worker Secrets 與部署

在 Cloudflare Workers 部署 `src/index.ts`（或透過 `cf` CLI）：

- `VAPID_PUBLIC_KEY`：VAPID Public Key
- `VAPID_PRIVATE_KEY`：VAPID Private Key
- `VAPID_SUBJECT`：`mailto:wuc656@gmail.com`

部署完成後，將 Worker 網址（例如 `https://wuc656-web-push.<your-subdomain>.workers.dev`）填入 GitHub Secrets 的 `VITE_WEB_PUSH_WORKER_URL`，或直接貼到 `/admin` 後台的推播欄位（會自動記在瀏覽器 `localStorage`）。

## 3. 本機型別檢查

```bash
cd workers/web-push
npm install
npm run typecheck
```
