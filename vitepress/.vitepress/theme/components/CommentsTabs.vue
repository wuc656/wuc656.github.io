<script setup lang="ts">
import { ref, watch, nextTick, defineAsyncComponent } from 'vue'
import { useData, useRoute } from 'vitepress'

const CommentsBoard = defineAsyncComponent(() => import('./CommentsBoard.vue'))

const { isDark } = useData()
const route = useRoute()

const activeTab = ref<'firestore' | 'giscus'>('firestore')
const giscusRef = ref<HTMLElement | null>(null)
let mountedPath = ''

function getGiscusTheme(): string {
  return isDark.value ? 'transparent_dark' : 'light'
}

function mountGiscus() {
  if (typeof window === 'undefined' || !giscusRef.value) return
  const path = route.path || '/'
  if (mountedPath === path && giscusRef.value.childElementCount > 0) return

  giscusRef.value.innerHTML = ''
  const script = document.createElement('script')
  script.src = 'https://giscus.app/client.js'
  script.async = true
  script.crossOrigin = 'anonymous'
  script.setAttribute('data-repo', 'wuc656/wuc656.github.io')
  script.setAttribute('data-repo-id', 'R_kgDOL5JYbw')
  script.setAttribute('data-category', 'Announcements')
  script.setAttribute('data-category-id', 'DIC_kwDOL5JYb84C_POx')
  script.setAttribute('data-mapping', 'pathname')
  script.setAttribute('data-strict', '1')
  script.setAttribute('data-reactions-enabled', '1')
  script.setAttribute('data-emit-metadata', '1')
  script.setAttribute('data-input-position', 'top')
  script.setAttribute('data-lang', 'zh-TW')
  script.setAttribute('data-loading', 'lazy')
  script.setAttribute('data-theme', getGiscusTheme())
  giscusRef.value.appendChild(script)
  mountedPath = path
}

function syncGiscusTheme() {
  if (typeof window === 'undefined') return
  const iframe = document.querySelector<HTMLIFrameElement>('iframe.giscus-frame')
  iframe?.contentWindow?.postMessage(
    { giscus: { setConfig: { theme: getGiscusTheme() } } },
    'https://giscus.app'
  )
}

function selectTab(tab: 'firestore' | 'giscus') {
  activeTab.value = tab
  if (tab === 'giscus') {
    void nextTick(() => mountGiscus())
  }
}

watch(isDark, () => {
  syncGiscusTheme()
})

watch(
  () => route.path,
  () => {
    mountedPath = ''
    if (activeTab.value === 'giscus') {
      void nextTick(() => mountGiscus())
    }
  }
)
</script>

<template>
  <section class="wuc-comment-tabs" aria-label="留言系統切換">
    <div class="wuc-tab-list" role="tablist" aria-label="選擇留言系統">
      <button
        id="wuc-tab-firestore"
        class="wuc-tab-btn"
        :class="{ active: activeTab === 'firestore' }"
        type="button"
        role="tab"
        :aria-selected="activeTab === 'firestore'"
        aria-controls="wuc-panel-firestore"
        @click="selectTab('firestore')"
      >
        站內留言（Google 實名 / 匿名指紋）
      </button>
      <button
        id="wuc-tab-giscus"
        class="wuc-tab-btn"
        :class="{ active: activeTab === 'giscus' }"
        type="button"
        role="tab"
        :aria-selected="activeTab === 'giscus'"
        aria-controls="wuc-panel-giscus"
        @click="selectTab('giscus')"
      >
        GitHub Discussions（Giscus）
      </button>
    </div>

    <div
      v-show="activeTab === 'firestore'"
      id="wuc-panel-firestore"
      role="tabpanel"
      aria-labelledby="wuc-tab-firestore"
    >
      <CommentsBoard />
    </div>

    <div
      v-show="activeTab === 'giscus'"
      id="wuc-panel-giscus"
      class="wuc-giscus-wrap"
      role="tabpanel"
      aria-labelledby="wuc-tab-giscus"
    >
      <div ref="giscusRef" />
    </div>
  </section>
</template>
