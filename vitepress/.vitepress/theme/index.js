import { defineAsyncComponent } from 'vue'
import DefaultTheme from 'vitepress/theme'
import '@theojs/lumen/style'
import './custom.css'
import { googleAnalytics } from '@theojs/lumen'
import Layout from './components/Layout.vue'

export default {
  extends: DefaultTheme,
  Layout,
  enhanceApp({ app }) {
    googleAnalytics({ id: 'G-9BBBQKGV7Y' })
    app.component('CommentsBoard', defineAsyncComponent(() => import('./components/CommentsBoard.vue')))
    app.component('PageStatsBar', defineAsyncComponent(() => import('./components/PageStatsBar.vue')))
    app.component('HomeBento', defineAsyncComponent(() => import('./components/HomeBento.vue')))
    app.component('AdminDashboard', defineAsyncComponent(() => import('./components/AdminDashboard.vue')))
  }
}