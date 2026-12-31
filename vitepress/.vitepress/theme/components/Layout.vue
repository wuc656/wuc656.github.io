<script setup lang="ts">
import { onMounted, watch, nextTick, defineAsyncComponent } from 'vue'
import { useRoute } from 'vitepress'
import DefaultTheme from 'vitepress/theme'
import NotificationCenter from './NotificationCenter.vue'

const PageStatsBar = defineAsyncComponent(() => import('./PageStatsBar.vue'))
const CommentsTabs = defineAsyncComponent(() => import('./CommentsTabs.vue'))

const { Layout } = DefaultTheme
const route = useRoute()

function ensureMainLandmark() {
  if (typeof document === 'undefined') return
  if (!document.querySelector('main, [role="main"]')) {
    document.getElementById('VPContent')?.setAttribute('role', 'main')
  }
}

onMounted(() => {
  ensureMainLandmark()

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // ignore SW registration failure in dev/preview
    })
  }
})

watch(() => route.path, () => {
  void nextTick(ensureMainLandmark)
})
</script>

<template>
  <Layout>
    <template #nav-bar-content-after>
      <div class="wuc-nav-slot">
        <NotificationCenter />
      </div>
    </template>
    <template #doc-after>
      <PageStatsBar />
      <CommentsTabs />
    </template>
  </Layout>
</template>
