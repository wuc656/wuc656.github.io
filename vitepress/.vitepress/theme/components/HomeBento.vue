<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue'
import { data as repos } from '../repos.data'

interface McStatus {
  online: boolean
  playersOnline?: number
  playersMax?: number
  version?: string
  loading: boolean
}

const mc = ref<McStatus>({ online: false, loading: true })
const copiedMc = ref(false)

let unmounted = false

async function copyMcAddress() {
  try {
    await navigator.clipboard.writeText('wuc656.com')
    copiedMc.value = true
    setTimeout(() => {
      if (!unmounted) copiedMc.value = false
    }, 2000)
  } catch {
    // ignore clipboard error
  }
}

async function fetchMcStatus() {
  try {
    const res = await fetch('https://api.mcsrvstat.us/3/wuc656.com')
    if (!res.ok) throw new Error('status')
    const data = await res.json()
    if (unmounted) return
    mc.value = {
      online: Boolean(data.online),
      playersOnline: data.players?.online ?? 0,
      playersMax: data.players?.max ?? 0,
      version: data.version || '1.12.2+',
      loading: false
    }
  } catch {
    if (!unmounted) mc.value = { online: false, loading: false }
  }
}

onMounted(() => {
  void fetchMcStatus()
})

onUnmounted(() => {
  unmounted = true
})
</script>

<template>
  <section class="wuc-bento-wrap" aria-label="即時動態與快速入口">
    <div class="wuc-bento">
      <!-- 1. Minecraft 伺服器即時狀態 -->
      <article class="wuc-bento-card wuc-bento-mc">
        <div class="wuc-bento-head">
          <span class="wuc-bento-icon" aria-hidden="true">🕹️</span>
          <h3>東東的創世神伺服器</h3>
          <span class="wuc-mc-badge" :class="{ online: mc.online, loading: mc.loading }">
            {{ mc.loading ? '查詢中' : mc.online ? '線上' : '離線 / 維護' }}
          </span>
        </div>
        <div class="wuc-mc-metrics">
          <div>
            <span class="wuc-bento-muted">伺服器位址</span>
            <span class="wuc-copy-inline">
              <strong><code>wuc656.com</code></strong>
              <button
                type="button"
                class="wuc-copy-btn"
                :aria-label="copiedMc ? '已複製伺服器位址' : '複製伺服器位址 wuc656.com'"
                @click="copyMcAddress"
              >
                {{ copiedMc ? '已複製 ✓' : '複製' }}
              </button>
            </span>
          </div>
          <div v-if="mc.online">
            <span class="wuc-bento-muted">線上人數</span>
            <strong>{{ mc.playersOnline }} / {{ mc.playersMax }}</strong>
          </div>
          <div v-if="mc.version">
            <span class="wuc-bento-muted">版本</span>
            <strong>{{ mc.version }}</strong>
          </div>
        </div>
        <a class="wuc-bento-link" href="/minecraft">查看伺服器介紹與歷史 →</a>
      </article>

      <!-- 2. GitHub 最新開源專案 -->
      <article class="wuc-bento-card wuc-bento-repos">
        <div class="wuc-bento-head">
          <span class="wuc-bento-icon" aria-hidden="true">📦</span>
          <h3>GitHub 最新更新</h3>
          <a class="wuc-bento-head-link" href="https://github.com/wuc656" target="_blank" rel="noopener noreferrer">
            前往 GitHub →
          </a>
        </div>
        <div v-if="repos.length === 0" class="wuc-bento-muted">暫時無法讀取 GitHub 專案清單。</div>
        <ul v-else class="wuc-repo-list">
          <li v-for="r in repos" :key="r.id">
            <a :href="r.html_url" target="_blank" rel="noopener noreferrer">
              <div class="wuc-repo-top">
                <strong>{{ r.name }}</strong>
                <span class="wuc-repo-meta">
                  <span v-if="r.language">{{ r.language }}</span>
                  <span>★ {{ r.stargazers_count }}</span>
                </span>
              </div>
              <p>{{ r.description || '個人專案與程式碼倉庫' }}</p>
            </a>
          </li>
        </ul>
      </article>

      <!-- 3. 快速互動入口 -->
      <article class="wuc-bento-card wuc-bento-quick">
        <div class="wuc-bento-head">
          <span class="wuc-bento-icon" aria-hidden="true">⚡</span>
          <h3>快速互動入口</h3>
        </div>
        <div class="wuc-quick-grid">
          <a class="wuc-quick-item" href="/tools/">
            <strong>🧰 實用工具箱</strong>
            <span>JSON 轉 Go/TS · MC · JWT</span>
          </a>
          <a class="wuc-quick-item" href="/posts/">
            <strong>📝 技術文章</strong>
            <span>實戰筆記與 RSS 訂閱</span>
          </a>
          <a class="wuc-quick-item" href="/open-source">
            <strong>📦 開源維護</strong>
            <span>15 個長期維護 Fork</span>
          </a>
          <a class="wuc-quick-item" href="/guestbook">
            <strong>💬 留言板</strong>
            <span>實名 / 匿名交流</span>
          </a>
        </div>
      </article>
    </div>
  </section>
</template>
