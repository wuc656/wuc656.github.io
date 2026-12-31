<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue'
import { loadFirebase, isFirebaseConfigured } from '../firebase'

interface NoticePreview {
  id: string
  title: string
  body: string
  level: string
  createdAt?: any
}

interface McStatus {
  online: boolean
  playersOnline?: number
  playersMax?: number
  version?: string
  loading: boolean
}

interface RepoItem {
  id: number
  name: string
  description: string | null
  html_url: string
  language: string | null
  stargazers_count: number
}

const latestNotice = ref<NoticePreview | null>(null)
const noticeLoaded = ref(false)
const mc = ref<McStatus>({ online: false, loading: true })
const repos = ref<RepoItem[]>([])
const reposLoading = ref(true)

let unmounted = false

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

async function fetchRepos() {
  try {
    const res = await fetch('https://api.github.com/users/wuc656/repos?sort=updated&per_page=4')
    if (!res.ok) throw new Error('github')
    const data = await res.json()
    if (unmounted) return
    if (Array.isArray(data)) {
      repos.value = data.slice(0, 4).map((r: any) => ({
        id: r.id,
        name: r.name,
        description: r.description,
        html_url: r.html_url,
        language: r.language,
        stargazers_count: r.stargazers_count || 0
      }))
    }
  } catch {
    // ignore fetch error
  } finally {
    if (!unmounted) reposLoading.value = false
  }
}

async function fetchLatestNotice() {
  if (!isFirebaseConfigured) {
    noticeLoaded.value = true
    return
  }
  try {
    const loaded = await loadFirebase()
    if (!loaded || unmounted) return
    const { db, firestoreMod } = loaded
    const q = firestoreMod.query(
      firestoreMod.collection(db, 'notifications'),
      firestoreMod.orderBy('createdAt', 'desc'),
      firestoreMod.limit(1)
    )
    const snap = await firestoreMod.getDocs(q)
    if (!unmounted && !snap.empty) {
      const d = snap.docs[0]
      latestNotice.value = { id: d.id, ...(d.data() as Omit<NoticePreview, 'id'>) }
    }
  } catch {
    // ignore
  } finally {
    if (!unmounted) noticeLoaded.value = true
  }
}

function formatDate(ts: any): string {
  const date = ts?.toDate?.()
  if (!date) return ''
  return date.toLocaleDateString('zh-TW', { year: 'numeric', month: '2-digit', day: '2-digit' })
}

let idleHandle: number | null = null
let timerHandle: ReturnType<typeof setTimeout> | null = null

onMounted(() => {
  void fetchMcStatus()
  void fetchRepos()

  if ('requestIdleCallback' in window) {
    idleHandle = (window as any).requestIdleCallback(() => {
      idleHandle = null
      void fetchLatestNotice()
    }, { timeout: 2500 })
  } else {
    timerHandle = setTimeout(() => {
      timerHandle = null
      void fetchLatestNotice()
    }, 1200)
  }
})

onUnmounted(() => {
  unmounted = true
  if (idleHandle !== null && 'cancelIdleCallback' in window) {
    (window as any).cancelIdleCallback(idleHandle)
  }
  if (timerHandle !== null) clearTimeout(timerHandle)
})
</script>

<template>
  <section class="wuc-bento-wrap" aria-label="即時動態與快速入口">
    <div class="wuc-bento">
      <!-- 1. 最新站內公告 -->
      <article class="wuc-bento-card wuc-bento-notice">
        <div class="wuc-bento-head">
          <span class="wuc-bento-icon" aria-hidden="true">📢</span>
          <h3>最新站內公告</h3>
        </div>
        <div v-if="!noticeLoaded" class="wuc-bento-muted">載入最新公告中...</div>
        <div v-else-if="latestNotice">
          <div class="wuc-bento-notice-title">{{ latestNotice.title }}</div>
          <p class="wuc-bento-notice-body">{{ latestNotice.body }}</p>
          <span v-if="latestNotice.createdAt" class="wuc-bento-time">
            {{ formatDate(latestNotice.createdAt) }}
          </span>
        </div>
        <div v-else class="wuc-bento-muted">目前沒有最新公告，歡迎點擊右上角鈴鐺關注更新。</div>
      </article>

      <!-- 2. Minecraft 伺服器即時狀態 -->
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
            <strong><code>wuc656.com</code></strong>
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

      <!-- 3. GitHub 最新開源專案 -->
      <article class="wuc-bento-card wuc-bento-repos">
        <div class="wuc-bento-head">
          <span class="wuc-bento-icon" aria-hidden="true">📦</span>
          <h3>GitHub 最新更新</h3>
          <a class="wuc-bento-head-link" href="https://github.com/wuc656" target="_blank" rel="noopener noreferrer">
            @wuc656
          </a>
        </div>
        <div v-if="reposLoading" class="wuc-bento-muted">讀取專案中...</div>
        <div v-else-if="repos.length === 0" class="wuc-bento-muted">暫時無法讀取 GitHub 專案清單。</div>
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

      <!-- 4. 快速互動入口 -->
      <article class="wuc-bento-card wuc-bento-quick">
        <div class="wuc-bento-head">
          <span class="wuc-bento-icon" aria-hidden="true">⚡</span>
          <h3>快速互動入口</h3>
        </div>
        <div class="wuc-quick-grid">
          <a class="wuc-quick-item" href="/guestbook">
            <strong>💬 留言板</strong>
            <span>實名 / 匿名交流</span>
          </a>
          <a class="wuc-quick-item" href="/resume">
            <strong>📄 履歷摘要</strong>
            <span>一鍵匯出 PDF</span>
          </a>
          <a class="wuc-quick-item" href="/projects">
            <strong>🚀 專案作品</strong>
            <span>歷年作品與紀錄</span>
          </a>
          <a class="wuc-quick-item" href="/admin">
            <strong>🛠️ 站長後台</strong>
            <span>通知與留言管理</span>
          </a>
        </div>
      </article>
    </div>
  </section>
</template>
