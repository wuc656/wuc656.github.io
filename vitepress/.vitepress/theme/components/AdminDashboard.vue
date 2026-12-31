<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue'
import type { User } from 'firebase/auth'
import type { Unsubscribe } from 'firebase/firestore'
import {
  loadFirebase,
  subscribeAuthState,
  invalidatePublicNotificationsCache,
  isFirebaseConfigured,
  isAdminUser,
  setAuthSessionHint,
  type LoadedFirebase
} from '../firebase'

interface CommentItem {
  id: string
  pagePath: string
  text: string
  isVerified: boolean
  authorName: string
  authorEmail?: string
  ip?: string
  ipMasked?: string
  fpHash?: string
  device?: string
  adminReply?: string
  adminReplyAt?: any
  createdAt?: any
}

interface NoticeItem {
  id: string
  title: string
  body: string
  level: 'info' | 'success' | 'warning' | 'important'
  link?: string
  pinned?: boolean
  createdAt?: any
}

interface PageStatItem {
  id: string
  pagePath: string
  views: number
  likes: number
  updatedAt?: any
}

interface BlockItem {
  id: string
  value: string
  reason?: string
  createdAt?: any
}

type AdminTab = 'overview' | 'comments' | 'notices' | 'security'
type CommentFilter = 'all' | 'verified' | 'anon' | 'unreplied'

const activeTab = ref<AdminTab>('overview')
const user = ref<User | null>(null)
const authReady = ref(false)
const comments = ref<CommentItem[]>([])
const notices = ref<NoticeItem[]>([])
const pageStats = ref<PageStatItem[]>([])
const blocks = ref<BlockItem[]>([])
const errorMsg = ref('')
const okMsg = ref('')
const submitting = ref(false)

// Overview sorting
const statsSort = ref<'views' | 'likes'>('views')

// Comments search, filter, batch selection & reply
const commentSearch = ref('')
const commentFilter = ref<CommentFilter>('all')
const selectedIds = ref<string[]>([])
const replyingId = ref<string | null>(null)
const replyText = ref('')

// Notice create & inline edit
const form = ref({
  title: '',
  body: '',
  level: 'info' as NoticeItem['level'],
  link: '',
  pinned: false
})
const editingNoticeId = ref<string | null>(null)
const editNoticeForm = ref({
  title: '',
  body: '',
  level: 'info' as NoticeItem['level'],
  link: '',
  pinned: false
})

// Blocklist form
const blockForm = ref({
  value: '',
  reason: ''
})

const isAdmin = computed(() => isAdminUser(user.value?.email))

const totalViews = computed(() => pageStats.value.reduce((acc, s) => acc + Number(s.views || 0), 0))
const totalLikes = computed(() => pageStats.value.reduce((acc, s) => acc + Number(s.likes || 0), 0))
const verifiedCount = computed(() => comments.value.filter((c) => c.isVerified).length)
const anonCount = computed(() => comments.value.filter((c) => !c.isVerified).length)
const unrepliedCount = computed(() => comments.value.filter((c) => !c.adminReply).length)

const sortedPageStats = computed(() => {
  const copy = [...pageStats.value]
  copy.sort((a, b) => (b[statsSort.value] || 0) - (a[statsSort.value] || 0))
  return copy
})

const filteredComments = computed(() => {
  const q = commentSearch.value.trim().toLowerCase()
  return comments.value.filter((c) => {
    if (commentFilter.value === 'verified' && !c.isVerified) return false
    if (commentFilter.value === 'anon' && c.isVerified) return false
    if (commentFilter.value === 'unreplied' && c.adminReply) return false
    if (!q) return true
    const hay = [
      c.text,
      c.authorName,
      c.authorEmail,
      c.ip,
      c.ipMasked,
      c.fpHash,
      c.pagePath,
      c.device
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase()
    return hay.includes(q)
  })
})

const sortedNotices = computed(() => {
  return [...notices.value].sort((a, b) => {
    if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1
    const am = a.createdAt?.toMillis?.() ?? 0
    const bm = b.createdAt?.toMillis?.() ?? 0
    return bm - am
  })
})

const allFilteredSelected = computed(() => {
  if (filteredComments.value.length === 0) return false
  return filteredComments.value.every((c) => selectedIds.value.includes(c.id))
})

let fb: LoadedFirebase | null = null
let unsubAuth: Unsubscribe | null = null
let unsubComments: Unsubscribe | null = null
let unsubNotices: Unsubscribe | null = null
let unsubStats: Unsubscribe | null = null
let unsubBlocks: Unsubscribe | null = null
let unmounted = false

function detachData() {
  unsubComments?.()
  unsubNotices?.()
  unsubStats?.()
  unsubBlocks?.()
  unsubComments = null
  unsubNotices = null
  unsubStats = null
  unsubBlocks = null
}

function attachAdminStreams() {
  detachData()
  if (!fb || !isAdmin.value) return
  const { db, firestoreMod } = fb

  unsubComments = firestoreMod.onSnapshot(
    firestoreMod.query(
      firestoreMod.collection(db, 'comments'),
      firestoreMod.orderBy('createdAt', 'desc'),
      firestoreMod.limit(100)
    ),
    (snap) => {
      comments.value = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CommentItem, 'id'>) }))
      selectedIds.value = selectedIds.value.filter((id) => comments.value.some((c) => c.id === id))
    },
    (err) => {
      errorMsg.value = err.message
    }
  )

  unsubNotices = firestoreMod.onSnapshot(
    firestoreMod.query(
      firestoreMod.collection(db, 'notifications'),
      firestoreMod.orderBy('createdAt', 'desc'),
      firestoreMod.limit(50)
    ),
    (snap) => {
      notices.value = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<NoticeItem, 'id'>) }))
    }
  )

  unsubStats = firestoreMod.onSnapshot(
    firestoreMod.collection(db, 'page_stats'),
    (snap) => {
      pageStats.value = snap.docs.map((d) => {
        const data = d.data() as { pagePath?: string; views?: number; likes?: number; updatedAt?: any }
        return {
          id: d.id,
          pagePath: data.pagePath || d.id,
          views: Number(data.views || 0),
          likes: Number(data.likes || 0),
          updatedAt: data.updatedAt
        }
      })
    }
  )

  unsubBlocks = firestoreMod.onSnapshot(
    firestoreMod.query(
      firestoreMod.collection(db, 'blocked_visitors'),
      firestoreMod.orderBy('createdAt', 'desc'),
      firestoreMod.limit(100)
    ),
    (snap) => {
      blocks.value = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<BlockItem, 'id'>) }))
    },
    () => {
      // fallback if no docs/index yet
    }
  )

  void loadPushSubscriptions()
}

interface PushSubItem {
  id: string
  endpoint: string
  keys: { p256dh: string; auth: string }
}

const pushSubs = ref<PushSubItem[]>([])
const pushTitle = ref('')
const pushBody = ref('')
const pushUrl = ref('https://wuc656.github.io/')
const pushWorkerUrl = ref(
  import.meta.env.VITE_WEB_PUSH_WORKER_URL ||
    (typeof window !== 'undefined' ? localStorage.getItem('wuc656_push_worker_url') || '' : '')
)
const pushSending = ref(false)
const pushStatus = ref('')

async function loadPushSubscriptions() {
  if (!fb || !isAdmin.value) return
  try {
    const snap = await fb.firestoreMod.getDocs(
      fb.firestoreMod.collection(fb.db, 'push_subscriptions')
    )
    pushSubs.value = snap.docs
      .map((d) => {
        const data = d.data() as Partial<PushSubItem>
        return {
          id: d.id,
          endpoint: data.endpoint || '',
          keys: {
            p256dh: data.keys?.p256dh || '',
            auth: data.keys?.auth || ''
          }
        }
      })
      .filter((s) => s.endpoint && s.keys.p256dh && s.keys.auth)
  } catch (e: any) {
    pushStatus.value = `讀取訂閱名單失敗：${e?.message || e}`
  }
}

async function sendWebPush() {
  if (!fb || !isAdmin.value || !fb.auth.currentUser) return
  const baseUrl = pushWorkerUrl.value.trim().replace(/\/$/, '')
  if (!baseUrl) {
    pushStatus.value = '請先填入 Cloudflare Worker 網址'
    return
  }
  if (!pushTitle.value.trim() || !pushBody.value.trim()) {
    pushStatus.value = '請填寫推播標題與內容'
    return
  }
  if (pushSubs.value.length === 0) {
    pushStatus.value = '目前沒有任何推播訂閱者'
    return
  }

  try {
    localStorage.setItem('wuc656_push_worker_url', baseUrl)
  } catch {
    // ignore
  }

  pushSending.value = true
  pushStatus.value = '正在發送推播...'
  try {
    const idToken = await fb.auth.currentUser.getIdToken()
    const batchSize = 30
    let totalSent = 0
    let totalFailed = 0
    const allExpired: string[] = []

    for (let i = 0; i < pushSubs.value.length; i += batchSize) {
      const batch = pushSubs.value.slice(i, i + batchSize)
      const res = await fetch(`${baseUrl}/send`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`
        },
        body: JSON.stringify({
          title: pushTitle.value.trim(),
          body: pushBody.value.trim(),
          url: pushUrl.value.trim() || 'https://wuc656.github.io/',
          subscriptions: batch
        })
      })
      const data = await res.json()
      if (!res.ok) {
        throw new Error(data?.error || `HTTP ${res.status}`)
      }
      totalSent += Number(data.sent || 0)
      totalFailed += Number(data.failed || 0)
      if (Array.isArray(data.expiredIds)) {
        allExpired.push(...data.expiredIds)
      }
    }

    for (const id of allExpired) {
      await fb.firestoreMod.deleteDoc(fb.firestoreMod.doc(fb.db, 'push_subscriptions', id))
    }
    if (allExpired.length > 0) {
      pushSubs.value = pushSubs.value.filter((s) => !allExpired.includes(s.id))
    }

    pushStatus.value = `發送完成：成功 ${totalSent}、失敗 ${totalFailed}` +
      (allExpired.length > 0 ? `（已自動清除 ${allExpired.length} 筆失效訂閱）` : '')
    pushTitle.value = ''
    pushBody.value = ''
  } catch (e: any) {
    pushStatus.value = `發送失敗：${e?.message || e}`
  } finally {
    pushSending.value = false
  }
}

function syncTabFromUrl() {
  if (typeof window === 'undefined') return
  const hashTab = window.location.hash.replace(/^#/, '')
  const queryTab = new URLSearchParams(window.location.search).get('tab') || ''
  const candidate = hashTab || queryTab
  if (candidate === 'overview' || candidate === 'comments' || candidate === 'notices' || candidate === 'security') {
    activeTab.value = candidate
  }
}

onMounted(async () => {
  syncTabFromUrl()
  if (typeof window !== 'undefined') {
    window.addEventListener('hashchange', syncTabFromUrl)
  }
  if (!isFirebaseConfigured) {
    authReady.value = true
    return
  }
  try {
    unsubAuth = subscribeAuthState((u) => {
      user.value = u
      authReady.value = true
      if (isAdminUser(u?.email)) {
        attachAdminStreams()
      } else {
        detachData()
      }
    })
    fb = await loadFirebase()
    if (unmounted || !fb) {
      authReady.value = true
      return
    }
  } catch (e: any) {
    authReady.value = true
    errorMsg.value = e?.message || '載入 Firebase 失敗'
  }
})

onUnmounted(() => {
  unmounted = true
  if (typeof window !== 'undefined') {
    window.removeEventListener('hashchange', syncTabFromUrl)
  }
  unsubAuth?.()
  detachData()
})

async function handleSignIn() {
  errorMsg.value = ''
  if (!fb) fb = await loadFirebase()
  if (!fb) return
  try {
    await fb.authMod.signInWithPopup(fb.auth, fb.googleProvider)
  } catch (e: any) {
    errorMsg.value = e?.message || 'Google 登入失敗'
  }
}

async function handleSignOut() {
  setAuthSessionHint(false)
  if (!fb) return
  await fb.authMod.signOut(fb.auth)
}

// Page stats
async function deletePageStat(id: string) {
  if (!fb || !isAdmin.value) return
  try {
    await fb.firestoreMod.deleteDoc(fb.firestoreMod.doc(fb.db, 'page_stats', id))
    flashOk('已刪除該頁統計紀錄')
  } catch (e: any) {
    errorMsg.value = e?.message || '刪除統計紀錄失敗'
  }
}

// Comments
function toggleSelectAllFiltered() {
  if (allFilteredSelected.value) {
    const filteredSet = new Set(filteredComments.value.map((c) => c.id))
    selectedIds.value = selectedIds.value.filter((id) => !filteredSet.has(id))
  } else {
    const next = new Set(selectedIds.value)
    filteredComments.value.forEach((c) => next.add(c.id))
    selectedIds.value = Array.from(next)
  }
}

function toggleSelectComment(id: string) {
  if (selectedIds.value.includes(id)) {
    selectedIds.value = selectedIds.value.filter((x) => x !== id)
  } else {
    selectedIds.value = [...selectedIds.value, id]
  }
}

async function batchDeleteSelected() {
  if (!fb || !isAdmin.value || selectedIds.value.length === 0) return
  const targets = [...selectedIds.value]
  try {
    await Promise.all(
      targets.map((id) => fb!.firestoreMod.deleteDoc(fb!.firestoreMod.doc(fb!.db, 'comments', id)))
    )
    selectedIds.value = []
    flashOk(`已批次刪除 ${targets.length} 則留言`)
  } catch (e: any) {
    errorMsg.value = e?.message || '批次刪除失敗'
  }
}

function startReply(c: CommentItem) {
  if (replyingId.value === c.id) {
    replyingId.value = null
    replyText.value = ''
  } else {
    replyingId.value = c.id
    replyText.value = c.adminReply || ''
  }
}

async function saveReply(id: string) {
  if (!fb || !isAdmin.value) return
  try {
    await fb.firestoreMod.updateDoc(fb.firestoreMod.doc(fb.db, 'comments', id), {
      adminReply: replyText.value.trim(),
      adminReplyAt: fb.firestoreMod.serverTimestamp()
    })
    replyingId.value = null
    replyText.value = ''
    flashOk('已儲存站長回覆')
  } catch (e: any) {
    errorMsg.value = e?.message || '儲存回覆失敗'
  }
}

async function deleteComment(id: string) {
  if (!fb || !isAdmin.value) return
  try {
    await fb.firestoreMod.deleteDoc(fb.firestoreMod.doc(fb.db, 'comments', id))
    flashOk('已刪除留言')
  } catch (e: any) {
    errorMsg.value = e?.message || '刪除留言失敗'
  }
}

async function quickBlockComment(c: CommentItem) {
  if (!fb || !isAdmin.value) return
  const target = (c.fpHash || c.ip || '').trim()
  if (!target) {
    errorMsg.value = '此留言沒有可用的 IP 或指紋可封鎖'
    return
  }
  try {
    if (blocks.value.some((b) => b.value === target)) {
      flashOk(`已在封鎖名單中：${target}`)
      return
    }
    await fb.firestoreMod.addDoc(fb.firestoreMod.collection(fb.db, 'blocked_visitors'), {
      value: target,
      reason: `來自留言管理快速封鎖（${c.pagePath}）`,
      createdAt: fb.firestoreMod.serverTimestamp()
    })
    flashOk(`已封鎖：${target}`)
  } catch (e: any) {
    errorMsg.value = e?.message || '封鎖失敗'
  }
}

// Notices
async function publishNotice() {
  if (!fb || !isAdmin.value) return
  if (!form.value.title.trim() || !form.value.body.trim()) {
    errorMsg.value = '請填寫通知標題與內容'
    return
  }
  submitting.value = true
  errorMsg.value = ''
  try {
    await fb.firestoreMod.addDoc(fb.firestoreMod.collection(fb.db, 'notifications'), {
      title: form.value.title.trim(),
      body: form.value.body.trim(),
      level: form.value.level,
      link: form.value.link.trim(),
      pinned: form.value.pinned,
      authorEmail: user.value?.email || '',
      createdAt: fb.firestoreMod.serverTimestamp()
    })
    invalidatePublicNotificationsCache()
    form.value = { title: '', body: '', level: 'info', link: '', pinned: false }
    flashOk('通知已發佈！')
  } catch (e: any) {
    errorMsg.value = e?.message || '發佈通知失敗'
  } finally {
    submitting.value = false
  }
}

function startEditNotice(n: NoticeItem) {
  if (editingNoticeId.value === n.id) {
    editingNoticeId.value = null
    return
  }
  editingNoticeId.value = n.id
  editNoticeForm.value = {
    title: n.title,
    body: n.body,
    level: n.level,
    link: n.link || '',
    pinned: Boolean(n.pinned)
  }
}

async function saveEditNotice(id: string) {
  if (!fb || !isAdmin.value) return
  if (!editNoticeForm.value.title.trim() || !editNoticeForm.value.body.trim()) {
    errorMsg.value = '標題與內容不可為空'
    return
  }
  try {
    await fb.firestoreMod.updateDoc(fb.firestoreMod.doc(fb.db, 'notifications', id), {
      title: editNoticeForm.value.title.trim(),
      body: editNoticeForm.value.body.trim(),
      level: editNoticeForm.value.level,
      link: editNoticeForm.value.link.trim(),
      pinned: editNoticeForm.value.pinned
    })
    invalidatePublicNotificationsCache()
    editingNoticeId.value = null
    flashOk('通知已更新')
  } catch (e: any) {
    errorMsg.value = e?.message || '更新通知失敗'
  }
}

async function togglePinNotice(n: NoticeItem) {
  if (!fb || !isAdmin.value) return
  try {
    await fb.firestoreMod.updateDoc(fb.firestoreMod.doc(fb.db, 'notifications', n.id), {
      pinned: !n.pinned
    })
    invalidatePublicNotificationsCache()
    flashOk(n.pinned ? '已取消置頂' : '已置頂通知')
  } catch (e: any) {
    errorMsg.value = e?.message || '更新置頂狀態失敗'
  }
}

async function deleteNotice(id: string) {
  if (!fb || !isAdmin.value) return
  try {
    await fb.firestoreMod.deleteDoc(fb.firestoreMod.doc(fb.db, 'notifications', id))
    invalidatePublicNotificationsCache()
    flashOk('已刪除通知')
  } catch (e: any) {
    errorMsg.value = e?.message || '刪除通知失敗'
  }
}

// Blocklist
async function addBlock() {
  if (!fb || !isAdmin.value) return
  const val = blockForm.value.value.trim()
  if (!val) {
    errorMsg.value = '請輸入要封鎖的 IP 或指紋雜湊'
    return
  }
  try {
    await fb.firestoreMod.addDoc(fb.firestoreMod.collection(fb.db, 'blocked_visitors'), {
      value: val,
      reason: blockForm.value.reason.trim() || '管理員手動封鎖',
      createdAt: fb.firestoreMod.serverTimestamp()
    })
    blockForm.value = { value: '', reason: '' }
    flashOk(`已新增封鎖：${val}`)
  } catch (e: any) {
    errorMsg.value = e?.message || '新增封鎖失敗'
  }
}

async function removeBlock(id: string) {
  if (!fb || !isAdmin.value) return
  try {
    await fb.firestoreMod.deleteDoc(fb.firestoreMod.doc(fb.db, 'blocked_visitors', id))
    flashOk('已解除封鎖')
  } catch (e: any) {
    errorMsg.value = e?.message || '解除封鎖失敗'
  }
}

// Exports
function serializeForExport(item: any) {
  const out: Record<string, any> = {}
  for (const [k, v] of Object.entries(item)) {
    if (v && typeof (v as any).toDate === 'function') {
      out[k] = (v as any).toDate().toISOString()
    } else {
      out[k] = v
    }
  }
  return out
}

function triggerDownload(content: string, filename: string, mime: string) {
  const blob = new Blob([content], { type: mime })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

function exportJson(kind: 'comments' | 'notifications' | 'page_stats' | 'all') {
  const stamp = new Date().toISOString().slice(0, 10)
  if (kind === 'comments') {
    triggerDownload(JSON.stringify(comments.value.map(serializeForExport), null, 2), `wuc656-comments-${stamp}.json`, 'application/json;charset=utf-8')
  } else if (kind === 'notifications') {
    triggerDownload(JSON.stringify(notices.value.map(serializeForExport), null, 2), `wuc656-notices-${stamp}.json`, 'application/json;charset=utf-8')
  } else if (kind === 'page_stats') {
    triggerDownload(JSON.stringify(pageStats.value.map(serializeForExport), null, 2), `wuc656-stats-${stamp}.json`, 'application/json;charset=utf-8')
  } else {
    const payload = {
      exportedAt: new Date().toISOString(),
      comments: comments.value.map(serializeForExport),
      notifications: notices.value.map(serializeForExport),
      page_stats: pageStats.value.map(serializeForExport),
      blocked_visitors: blocks.value.map(serializeForExport)
    }
    triggerDownload(JSON.stringify(payload, null, 2), `wuc656-backup-${stamp}.json`, 'application/json;charset=utf-8')
  }
  flashOk('已開始下載 JSON 備份')
}

function csvCell(v: any): string {
  const s = v == null ? '' : String(v)
  return `"${s.replace(/"/g, '""')}"`
}

function exportCommentsCsv() {
  const stamp = new Date().toISOString().slice(0, 10)
  const header = ['id', 'pagePath', 'authorName', 'isVerified', 'authorEmail', 'ip', 'fpHash', 'device', 'text', 'adminReply', 'createdAt']
  const rows = comments.value.map((c) => {
    const obj = serializeForExport(c)
    return header.map((k) => csvCell(obj[k])).join(',')
  })
  const csv = '\uFEFF' + [header.join(','), ...rows].join('\n')
  triggerDownload(csv, `wuc656-comments-${stamp}.csv`, 'text/csv;charset=utf-8')
  flashOk('已開始下載留言 CSV 備份')
}

function flashOk(msg: string) {
  okMsg.value = msg
  setTimeout(() => {
    if (okMsg.value === msg) okMsg.value = ''
  }, 2600)
}

function formatTime(ts: any): string {
  const date = ts?.toDate?.()
  if (!date) return '剛剛'
  return date.toLocaleString('zh-TW', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  })
}

const levelLabel: Record<string, string> = {
  info: '公告',
  success: '更新',
  warning: '提醒',
  important: '重要'
}
</script>

<template>
  <section class="wuc-admin-page">
    <header class="wuc-admin-header">
      <div>
        <h1>站長管理後台</h1>
        <p>集中管理全站數據排行、留言審核回覆、置頂公告、封鎖名單與資料備份（僅限 <code>wuc656@gmail.com</code>）。</p>
      </div>
      <div v-if="user" class="wuc-signed-chip">
        <img v-if="user.photoURL" :src="user.photoURL" alt="" />
        <span>{{ user.email }}</span>
        <button type="button" @click="handleSignOut">登出</button>
      </div>
    </header>

    <div v-if="!authReady" class="wuc-empty-box">檢查登入狀態中...</div>

    <div v-else-if="!isFirebaseConfigured" class="wuc-empty-box">
      尚未設定 Firebase 環境變數。
    </div>

    <div v-else-if="!user" class="wuc-admin-gate">
      <h3>請先以管理員 Google 帳號登入</h3>
      <p>此頁面僅開放給唯一管理員 <code>wuc656@gmail.com</code> 存取。</p>
      <button class="wuc-primary-btn" type="button" @click="handleSignIn">
        以 Google 登入
      </button>
      <p v-if="errorMsg" class="wuc-err">{{ errorMsg }}</p>
    </div>

    <div v-else-if="!isAdmin" class="wuc-admin-gate">
      <h3>權限不足</h3>
      <p>目前登入帳號為 <code>{{ user.email }}</code>，不是站長管理員帳號（<code>wuc656@gmail.com</code>）。</p>
      <button class="wuc-auth-btn" type="button" @click="handleSignOut">
        登出並切換帳號
      </button>
    </div>

    <template v-else>
      <p v-if="errorMsg" class="wuc-err">{{ errorMsg }}</p>
      <p v-if="okMsg" class="wuc-ok">{{ okMsg }}</p>

      <!-- Admin Navigation Tabs -->
      <div class="wuc-admin-tabs" role="tablist" aria-label="後台管理功能">
        <button
          class="wuc-tab-btn"
          :class="{ active: activeTab === 'overview' }"
          type="button"
          role="tab"
          :aria-selected="activeTab === 'overview'"
          @click="activeTab = 'overview'"
        >
          總覽與排行
        </button>
        <button
          class="wuc-tab-btn"
          :class="{ active: activeTab === 'comments' }"
          type="button"
          role="tab"
          :aria-selected="activeTab === 'comments'"
          @click="activeTab = 'comments'"
        >
          留言管理（{{ comments.length }}）
        </button>
        <button
          class="wuc-tab-btn"
          :class="{ active: activeTab === 'notices' }"
          type="button"
          role="tab"
          :aria-selected="activeTab === 'notices'"
          @click="activeTab = 'notices'"
        >
          推播與通知（{{ pushSubs.length }} 訂閱）
        </button>
        <button
          class="wuc-tab-btn"
          :class="{ active: activeTab === 'security' }"
          type="button"
          role="tab"
          :aria-selected="activeTab === 'security'"
          @click="activeTab = 'security'"
        >
          封鎖與備份（{{ blocks.length }}）
        </button>
      </div>

      <!-- Tab 1: Overview & Ranking -->
      <div v-show="activeTab === 'overview'" class="wuc-admin-section">
        <div class="wuc-admin-metrics">
          <div class="wuc-metric-tile">
            <span>全站總瀏覽數</span>
            <strong>{{ totalViews.toLocaleString() }}</strong>
          </div>
          <div class="wuc-metric-tile">
            <span>全站總拍手數</span>
            <strong>{{ totalLikes.toLocaleString() }}</strong>
          </div>
          <div class="wuc-metric-tile">
            <span>留言總數（實名 {{ verifiedCount }} / 匿名 {{ anonCount }}）</span>
            <strong>{{ comments.length }}</strong>
          </div>
          <div class="wuc-metric-tile">
            <span>待回覆留言</span>
            <strong>{{ unrepliedCount }}</strong>
          </div>
          <div class="wuc-metric-tile">
            <span>公告數量</span>
            <strong>{{ notices.length }}</strong>
          </div>
          <div class="wuc-metric-tile">
            <span>封鎖名單</span>
            <strong>{{ blocks.length }}</strong>
          </div>
        </div>

        <div class="wuc-admin-panel">
          <div class="wuc-panel-head">
            <h2>熱門頁面排行榜</h2>
            <div class="wuc-filter-pills">
              <button
                class="wuc-pill-btn"
                :class="{ active: statsSort === 'views' }"
                type="button"
                @click="statsSort = 'views'"
              >
                依瀏覽數排序
              </button>
              <button
                class="wuc-pill-btn"
                :class="{ active: statsSort === 'likes' }"
                type="button"
                @click="statsSort = 'likes'"
              >
                依拍手數排序
              </button>
            </div>
          </div>

          <div v-if="sortedPageStats.length === 0" class="wuc-empty-box">目前還沒有頁面統計紀錄。</div>
          <div v-else class="wuc-table-wrap">
            <table class="wuc-stats-table">
              <thead>
                <tr>
                  <th>排名</th>
                  <th>頁面路徑</th>
                  <th>瀏覽數</th>
                  <th>拍手數</th>
                  <th>最後更新</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="(s, idx) in sortedPageStats" :key="s.id">
                  <td>#{{ idx + 1 }}</td>
                  <td><a :href="s.pagePath"><code>{{ s.pagePath }}</code></a></td>
                  <td>{{ s.views.toLocaleString() }}</td>
                  <td>{{ s.likes.toLocaleString() }}</td>
                  <td>{{ formatTime(s.updatedAt) }}</td>
                  <td>
                    <button class="wuc-del-btn" type="button" @click="deletePageStat(s.id)">刪除紀錄</button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <!-- Tab 2: Comments Moderation -->
      <div v-show="activeTab === 'comments'" class="wuc-admin-section">
        <div class="wuc-admin-toolbar">
          <input
            v-model="commentSearch"
            class="wuc-search-input"
            type="search"
            placeholder="搜尋留言內容、作者、Email、IP、指紋或頁面路徑..."
          />
          <div class="wuc-filter-pills">
            <button
              v-for="f in [
                { key: 'all', label: '全部' },
                { key: 'verified', label: '實名' },
                { key: 'anon', label: '匿名' },
                { key: 'unreplied', label: '未回覆' }
              ]"
              :key="f.key"
              class="wuc-pill-btn"
              :class="{ active: commentFilter === f.key }"
              type="button"
              @click="commentFilter = f.key as CommentFilter"
            >
              {{ f.label }}
            </button>
          </div>
        </div>

        <div class="wuc-batch-bar">
          <label class="wuc-check-label">
            <input type="checkbox" :checked="allFilteredSelected" @change="toggleSelectAllFiltered" />
            全選目前篩選結果（{{ filteredComments.length }} 則）
          </label>
          <button
            v-if="selectedIds.length > 0"
            class="wuc-danger-btn"
            type="button"
            @click="batchDeleteSelected"
          >
            批次刪除已選（{{ selectedIds.length }}）
          </button>
        </div>

        <div v-if="filteredComments.length === 0" class="wuc-empty-box">找不到符合條件的留言。</div>
        <div v-else class="wuc-admin-list">
          <article v-for="c in filteredComments" :key="c.id" class="wuc-comment-card">
            <div class="wuc-comment-meta">
              <div class="wuc-comment-author">
                <input
                  type="checkbox"
                  :checked="selectedIds.includes(c.id)"
                  :aria-label="`選取留言 ${c.id}`"
                  @change="toggleSelectComment(c.id)"
                />
                <strong>{{ c.authorName }}</strong>
                <span v-if="c.isVerified" class="wuc-verified-pill">Google</span>
                <span v-else class="wuc-anon-pill">匿名</span>
                <code class="wuc-path-pill">{{ c.pagePath }}</code>
              </div>
              <div class="wuc-comment-right">
                <span class="wuc-notice-time">{{ formatTime(c.createdAt) }}</span>
                <button class="wuc-action-link" type="button" @click="startReply(c)">
                  {{ replyingId === c.id ? '取消' : c.adminReply ? '編輯回覆' : '回覆' }}
                </button>
                <button
                  v-if="!c.isVerified && (c.fpHash || c.ip)"
                  class="wuc-warn-link"
                  type="button"
                  @click="quickBlockComment(c)"
                >
                  封鎖此指紋/IP
                </button>
                <button class="wuc-del-btn" type="button" @click="deleteComment(c.id)">刪除</button>
              </div>
            </div>
            <p class="wuc-comment-text">{{ c.text }}</p>
            <div class="wuc-comment-fp">
              <span v-if="c.authorEmail">Email：{{ c.authorEmail }}</span>
              <span v-if="!c.isVerified">完整 IP：{{ c.ip || c.ipMasked || '隱藏' }}</span>
              <span v-if="c.fpHash">指紋：#{{ c.fpHash }}</span>
              <span v-if="c.device">裝置：{{ c.device }}</span>
            </div>

            <div v-if="c.adminReply && replyingId !== c.id" class="wuc-admin-reply">
              <div class="wuc-admin-reply-head">
                <span class="wuc-admin-pill">站長回覆</span>
                <span v-if="c.adminReplyAt" class="wuc-notice-time">{{ formatTime(c.adminReplyAt) }}</span>
              </div>
              <p>{{ c.adminReply }}</p>
            </div>

            <div v-if="replyingId === c.id" class="wuc-reply-box">
              <textarea v-model="replyText" rows="2" maxlength="500" placeholder="輸入站長回覆..." />
              <div class="wuc-reply-actions">
                <button class="wuc-primary-btn" type="button" @click="saveReply(c.id)">儲存回覆</button>
              </div>
            </div>
          </article>
        </div>
      </div>

      <!-- Tab 3: Notices Management -->
      <div v-show="activeTab === 'notices'" class="wuc-admin-section">
        <div class="wuc-admin-panel">
          <h2>Web Push 背景推播（訂閱者：{{ pushSubs.length }}）</h2>
          <div class="wuc-admin-form">
            <input v-model="pushWorkerUrl" type="url" placeholder="Cloudflare Worker 網址（例如 https://wuc656-web-push.xxx.workers.dev）" />
            <input v-model="pushTitle" type="text" placeholder="推播標題" maxlength="80" />
            <textarea v-model="pushBody" rows="2" placeholder="輸入推播內容..." maxlength="200" />
            <input v-model="pushUrl" type="url" placeholder="點擊後開啟的連結（選填）" />
            <div class="wuc-admin-row">
              <button class="wuc-primary-btn" type="button" :disabled="pushSending" @click="sendWebPush">
                {{ pushSending ? '發送中...' : '立即發送 Web Push' }}
              </button>
              <button class="wuc-auth-btn" type="button" @click="loadPushSubscriptions">重新整理訂閱數</button>
            </div>
            <p v-if="pushStatus" class="wuc-notice-time">{{ pushStatus }}</p>
          </div>
        </div>

        <div class="wuc-admin-panel">
          <h2>發佈新通知</h2>
          <div class="wuc-admin-form">
            <input v-model="form.title" type="text" placeholder="通知標題" maxlength="80" />
            <textarea v-model="form.body" rows="3" placeholder="輸入通知內容..." maxlength="400" />
            <div class="wuc-admin-row">
              <select v-model="form.level">
                <option value="info">公告</option>
                <option value="success">更新</option>
                <option value="warning">提醒</option>
                <option value="important">重要</option>
              </select>
              <input v-model="form.link" type="url" placeholder="連結（選填）" />
            </div>
            <label class="wuc-check-label">
              <input v-model="form.pinned" type="checkbox" />
              置頂此通知
            </label>
            <button class="wuc-primary-btn" type="button" :disabled="submitting" @click="publishNotice">
              {{ submitting ? '發佈中...' : '發佈通知' }}
            </button>
          </div>
        </div>

        <div class="wuc-admin-panel">
          <h2>歷史通知列表</h2>
          <div v-if="sortedNotices.length === 0" class="wuc-empty-box">尚無通知公告。</div>
          <div v-else class="wuc-admin-list">
            <article v-for="n in sortedNotices" :key="n.id" class="wuc-notice-card">
              <template v-if="editingNoticeId !== n.id">
                <div class="wuc-notice-meta">
                  <span v-if="n.pinned" class="wuc-pin-pill">📌 置頂</span>
                  <span class="wuc-level-pill" :data-level="n.level">{{ levelLabel[n.level] || '公告' }}</span>
                  <span class="wuc-notice-time">{{ formatTime(n.createdAt) }}</span>
                  <button class="wuc-action-link" type="button" @click="togglePinNotice(n)">
                    {{ n.pinned ? '取消置頂' : '置頂' }}
                  </button>
                  <button class="wuc-action-link" type="button" @click="startEditNotice(n)">編輯</button>
                  <button class="wuc-del-btn" type="button" @click="deleteNotice(n.id)">刪除</button>
                </div>
                <h4>{{ n.title }}</h4>
                <p>{{ n.body }}</p>
                <a v-if="n.link" :href="n.link" target="_blank" rel="noopener noreferrer">{{ n.link }}</a>
              </template>
              <div v-else class="wuc-admin-form">
                <input v-model="editNoticeForm.title" type="text" placeholder="通知標題" maxlength="80" />
                <textarea v-model="editNoticeForm.body" rows="3" placeholder="輸入通知內容..." maxlength="400" />
                <div class="wuc-admin-row">
                  <select v-model="editNoticeForm.level">
                    <option value="info">公告</option>
                    <option value="success">更新</option>
                    <option value="warning">提醒</option>
                    <option value="important">重要</option>
                  </select>
                  <input v-model="editNoticeForm.link" type="url" placeholder="連結（選填）" />
                </div>
                <label class="wuc-check-label">
                  <input v-model="editNoticeForm.pinned" type="checkbox" />
                  置頂此通知
                </label>
                <div class="wuc-reply-actions">
                  <button class="wuc-auth-btn" type="button" @click="editingNoticeId = null">取消</button>
                  <button class="wuc-primary-btn" type="button" @click="saveEditNotice(n.id)">儲存修改</button>
                </div>
              </div>
            </article>
          </div>
        </div>
      </div>

      <!-- Tab 4: Security Blocklist & Backup Export -->
      <div v-show="activeTab === 'security'" class="wuc-admin-section">
        <div class="wuc-admin-panel">
          <h2>匿名訪客封鎖名單</h2>
          <p class="wuc-bento-muted">封鎖後的 IP 或瀏覽器指紋雜湊將無法送出匿名留言（仍可透過 Google 實名登入留言）。</p>
          <div class="wuc-admin-form">
            <div class="wuc-admin-row">
              <input v-model="blockForm.value" type="text" placeholder="輸入 IP 或指紋雜湊" />
              <input v-model="blockForm.reason" type="text" placeholder="封鎖原因（選填）" />
            </div>
            <button class="wuc-primary-btn" type="button" @click="addBlock">新增封鎖</button>
          </div>

          <div v-if="blocks.length === 0" class="wuc-empty-box">目前沒有任何封鎖紀錄。</div>
          <div v-else class="wuc-admin-list">
            <article v-for="b in blocks" :key="b.id" class="wuc-notice-card">
              <div class="wuc-notice-meta">
                <code>{{ b.value }}</code>
                <span class="wuc-notice-time">{{ formatTime(b.createdAt) }}</span>
                <button class="wuc-del-btn" type="button" @click="removeBlock(b.id)">解除封鎖</button>
              </div>
              <p v-if="b.reason">{{ b.reason }}</p>
            </article>
          </div>
        </div>

        <div class="wuc-admin-panel">
          <h2>一鍵匯出資料備份</h2>
          <p class="wuc-bento-muted">直接從瀏覽器匯出目前的 Firestore 資料（CSV 含 UTF-8 BOM，可用 Excel 正常開啟中文）。</p>
          <div class="wuc-export-row">
            <button class="wuc-primary-btn" type="button" @click="exportJson('all')">匯出全部備份（JSON）</button>
            <button class="wuc-auth-btn" type="button" @click="exportCommentsCsv">匯出留言（CSV）</button>
            <button class="wuc-auth-btn" type="button" @click="exportJson('comments')">匯出留言（JSON）</button>
            <button class="wuc-auth-btn" type="button" @click="exportJson('notifications')">匯出通知（JSON）</button>
            <button class="wuc-auth-btn" type="button" @click="exportJson('page_stats')">匯出統計（JSON）</button>
          </div>
        </div>
      </div>
    </template>
  </section>
</template>
