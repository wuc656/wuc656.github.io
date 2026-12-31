<script setup lang="ts">
import { ref, onMounted, defineAsyncComponent } from 'vue'
import DefaultTheme from 'vitepress/theme'
import NotificationCenter from './NotificationCenter.vue'

const PageStatsBar = defineAsyncComponent(() => import('./PageStatsBar.vue'))
const CommentsBoard = defineAsyncComponent(() => import('./CommentsBoard.vue'))

const { Layout } = DefaultTheme

const deferredPrompt = ref<any>(null)
const showInstall = ref(false)

onMounted(() => {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    deferredPrompt.value = e
    showInstall.value = true
  })

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // ignore SW registration failure in dev/preview
    })
  }
})

async function installPwa() {
  if (!deferredPrompt.value) return
  deferredPrompt.value.prompt()
  await deferredPrompt.value.userChoice
  deferredPrompt.value = null
  showInstall.value = false
}
</script>

<template>
  <Layout>
    <template #nav-bar-content-after>
      <div class="wuc-nav-slot">
        <button
          v-if="showInstall"
          class="wuc-chip-btn wuc-install-btn"
          type="button"
          @click="installPwa"
        >
          安裝 App
        </button>
        <NotificationCenter />
      </div>
    </template>
    <template #doc-after>
      <PageStatsBar />
      <CommentsBoard />
    </template>
  </Layout>
</template>
