import { defineAsyncComponent } from 'vue'
import DefaultTheme from 'vitepress/theme'
import '@theojs/lumen/style'
import './custom.css'
import Layout from './components/Layout.vue'

const GA_ID = 'G-9BBBQKGV7Y'

function setupDeferredGA(router) {
  if (typeof window === 'undefined') return
  window.dataLayer = window.dataLayer || []
  window.gtag = function gtag() {
    window.dataLayer.push(arguments)
  }
  window.gtag('js', new Date())
  window.gtag('config', GA_ID, { send_page_view: true })

  let loaded = false
  const loadScript = () => {
    if (loaded) return
    loaded = true
    cleanup()
    const s = document.createElement('script')
    s.async = true
    s.src = `https://www.googletagmanager.com/gtag/js?id=${GA_ID}`
    document.head.appendChild(s)
  }

  const events = ['pointerdown', 'keydown', 'scroll', 'touchstart']
  const opts = { once: true, passive: true }
  const timer = setTimeout(loadScript, 5000)

  const cleanup = () => {
    clearTimeout(timer)
    for (const ev of events) {
      window.removeEventListener(ev, loadScript, opts)
    }
  }

  for (const ev of events) {
    window.addEventListener(ev, loadScript, opts)
  }

  if (router) {
    const prev = router.onAfterRouteChange
    router.onAfterRouteChange = (to) => {
      prev?.(to)
      if (loaded && typeof window.gtag === 'function') {
        window.gtag('event', 'page_view', {
          page_path: window.location.pathname,
          page_title: document.title
        })
      }
    }
  }
}

export default {
  extends: DefaultTheme,
  Layout,
  enhanceApp({ app, router }) {
    setupDeferredGA(router)
    app.component('CommentsBoard', defineAsyncComponent(() => import('./components/CommentsBoard.vue')))
    app.component('PageStatsBar', defineAsyncComponent(() => import('./components/PageStatsBar.vue')))
    app.component('HomeBento', defineAsyncComponent(() => import('./components/HomeBento.vue')))
    app.component('AdminDashboard', defineAsyncComponent(() => import('./components/AdminDashboard.vue')))
    app.component('PostsIndex', defineAsyncComponent(() => import('./components/PostsIndex.vue')))
    app.component('JsonConverterTool', defineAsyncComponent(() => import('./components/JsonConverterTool.vue')))
    app.component('MinecraftTool', defineAsyncComponent(() => import('./components/MinecraftTool.vue')))
    app.component('JwtCodecTool', defineAsyncComponent(() => import('./components/JwtCodecTool.vue')))
    app.component('CronTimestampTool', defineAsyncComponent(() => import('./components/CronTimestampTool.vue')))
    app.component('YoutubeStreams', defineAsyncComponent(() => import('./components/YoutubeStreams.vue')))
  }
}