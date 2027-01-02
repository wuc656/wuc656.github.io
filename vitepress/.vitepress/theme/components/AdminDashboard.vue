<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue'
import type { User } from 'firebase/auth'
import type { Unsubscribe } from 'firebase/firestore'
import {
  loadFirebase,
  subscribeAuthState,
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
const pageStats = ref<PageStatItem[]>([])
const blocks = ref<BlockItem[]>([])
const errorMsg = ref('')
const okMsg = ref('')

// Overview sorting
const statsSort = ref<'views' | 'likes'>('views')

// Comments search, filter, batch selection & reply
const commentSearch = ref('')
const commentFilter = ref<CommentFilter>('all')
const selectedIds = ref<string[]>([])
const replyingId = ref<string | null>(null)
const replyText = ref('')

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

const allFilteredSelected = computed(() => {
  if (filteredComments.value.length === 0) return false
  return filteredComments.value.every((c) => selectedIds.value.includes(c.id))
})

let fb: LoadedFirebase | null = null
let unsubAuth: Unsubscribe | null = null
let unsubComments: Unsubscribe | null = null
let unsubStats: Unsubscribe | null = null
let unsubBlocks: Unsubscribe | null = null
let unmounted = false

function detachData() {
  unsubComments?.()
  unsubStats?.()
  unsubBlocks?.()
  unsubComments = null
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
  userAgent?: string
  device?: string
  platform?: string
  language?: string
  timezone?: string
  screen?: string
  isPwa?: boolean
  fpHash?: string
  ip?: string
  ipMasked?: string
  userUid?: string
  userEmail?: string
  userName?: string
  label?: string
  updatedAt?: any
}

const pushSubs = ref<PushSubItem[]>([])
const pushSearch = ref('')
const selectedPushIds = ref<string[]>([])
const expandedPushId = ref<string | null>(null)
const editingLabelId = ref<string | null>(null)
const labelDraft = ref('')
const pushTitle = ref('')
const pushBody = ref('')
const pushUrl = ref('https://wuc656.github.io/')
const pushWorkerUrl = ref(
  import.meta.env.VITE_WEB_PUSH_WORKER_URL ||
    (typeof window !== 'undefined' ? localStorage.getItem('wuc656_push_worker_url') || '' : '')
)
const pushSending = ref(false)
const pushStatus = ref('')

const filteredPushSubs = computed(() => {
  const q = pushSearch.value.trim().toLowerCase()
  if (!q) return pushSubs.value
  return pushSubs.value.filter((s) => {
    const hay = [
      s.label,
      s.device,
      s.platform,
      s.userName,
      s.userEmail,
      s.fpHash,
      s.ip,
      s.ipMasked,
      s.language,
      s.timezone,
      s.screen,
      s.userAgent,
      s.endpoint
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase()
    return hay.includes(q)
  })
})

const allFilteredPushSelected = computed(() => {
  if (filteredPushSubs.value.length === 0) return false
  return filteredPushSubs.value.every((s) => selectedPushIds.value.includes(s.id))
})

const targetPushSubs = computed(() => {
  if (selectedPushIds.value.length === 0) return pushSubs.value
  const idSet = new Set(selectedPushIds.value)
  return pushSubs.value.filter((s) => idSet.has(s.id))
})

function getPushProvider(endpoint: string): string {
  if (!endpoint) return '未知'
  const lower = endpoint.toLowerCase()
  if (lower.includes('fcm.googleapis.com')) return 'FCM'
  if (lower.includes('web.push.apple.com')) return 'Apple'
  if (lower.includes('updates.push.services.mozilla.com')) return 'Mozilla'
  if (lower.includes('notify.windows.com')) return 'WNS'
  try {
    return new URL(endpoint).hostname
  } catch {
    return '其他'
  }
}

function toggleSelectPush(id: string) {
  const idx = selectedPushIds.value.indexOf(id)
  if (idx >= 0) selectedPushIds.value.splice(idx, 1)
  else selectedPushIds.value.push(id)
}

function toggleSelectAllPush() {
  if (allFilteredPushSelected.value) {
    const removeSet = new Set(filteredPushSubs.value.map((s) => s.id))
    selectedPushIds.value = selectedPushIds.value.filter((id) => !removeSet.has(id))
  } else {
    const next = new Set(selectedPushIds.value)
    for (const s of filteredPushSubs.value) next.add(s.id)
    selectedPushIds.value = Array.from(next)
  }
}

function startEditLabel(s: PushSubItem) {
  if (editingLabelId.value === s.id) {
    editingLabelId.value = null
    labelDraft.value = ''
    return
  }
  editingLabelId.value = s.id
  labelDraft.value = s.label || ''
}

async function savePushLabel(id: string) {
  if (!fb || !isAdmin.value) return
  const nextLabel = labelDraft.value.trim().slice(0, 60)
  try {
    await fb.firestoreMod.updateDoc(
      fb.firestoreMod.doc(fb.db, 'push_subscriptions', id),
      { label: nextLabel }
    )
    const target = pushSubs.value.find((s) => s.id === id)
    if (target) target.label = nextLabel
    editingLabelId.value = null
    labelDraft.value = ''
    pushStatus.value = '已更新裝置備註'
  } catch (e: any) {
    pushStatus.value = `更新備註失敗：${e?.message || e}`
  }
}

async function deletePushSub(id: string) {
  if (!fb || !isAdmin.value) return
  if (typeof window !== 'undefined' && !window.confirm('確定要刪除此推播訂閱裝置？')) return
  try {
    await fb.firestoreMod.deleteDoc(fb.firestoreMod.doc(fb.db, 'push_subscriptions', id))
    pushSubs.value = pushSubs.value.filter((s) => s.id !== id)
    selectedPushIds.value = selectedPushIds.value.filter((x) => x !== id)
    if (expandedPushId.value === id) expandedPushId.value = null
    pushStatus.value = '已刪除推播訂閱'
  } catch (e: any) {
    pushStatus.value = `刪除訂閱失敗：${e?.message || e}`
  }
}

function toTimestampMs(val: any): number {
  if (!val) return 0
  if (typeof val.toMillis === 'function') return val.toMillis()
  if (typeof val.seconds === 'number') return val.seconds * 1000
  const d = new Date(val).getTime()
  return Number.isNaN(d) ? 0 : d
}

async function loadPushSubscriptions() {
  if (!fb || !isAdmin.value) return
  try {
    const snap = await fb.firestoreMod.getDocs(
      fb.firestoreMod.collection(fb.db, 'push_subscriptions')
    )
    const items = snap.docs
      .map((d) => {
        const data = d.data() as Partial<PushSubItem>
        return {
          id: d.id,
          endpoint: data.endpoint || '',
          keys: {
            p256dh: data.keys?.p256dh || '',
            auth: data.keys?.auth || ''
          },
          userAgent: data.userAgent || '',
          device: data.device || '',
          platform: data.platform || '',
          language: data.language || '',
          timezone: data.timezone || '',
          screen: data.screen || '',
          isPwa: Boolean(data.isPwa),
          fpHash: data.fpHash || '',
          ip: data.ip || '',
          ipMasked: data.ipMasked || '',
          userUid: data.userUid || '',
          userEmail: data.userEmail || '',
          userName: data.userName || '',
          label: data.label || '',
          updatedAt: data.updatedAt
        }
      })
      .filter((s) => s.endpoint && s.keys.p256dh && s.keys.auth)
    items.sort((a, b) => toTimestampMs(b.updatedAt) - toTimestampMs(a.updatedAt))
    pushSubs.value = items
    selectedPushIds.value = selectedPushIds.value.filter((id) => items.some((s) => s.id === id))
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
  const targets = targetPushSubs.value
  if (targets.length === 0) {
    pushStatus.value = '目前沒有任何符合的推播訂閱者'
    return
  }

  try {
    localStorage.setItem('wuc656_push_worker_url', baseUrl)
  } catch {
    // ignore
  }

  pushSending.value = true
  pushStatus.value = `正在發送推播給 ${targets.length} 個裝置...`
  try {
    const idToken = await fb.auth.currentUser.getIdToken()
    const batchSize = 30
    let totalSent = 0
    let totalFailed = 0
    const allExpired: string[] = []

    for (let i = 0; i < targets.length; i += batchSize) {
      const batch = targets.slice(i, i + batchSize).map((s) => ({
        id: s.id,
        endpoint: s.endpoint,
        keys: s.keys
      }))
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
      const expiredSet = new Set(allExpired)
      pushSubs.value = pushSubs.value.filter((s) => !expiredSet.has(s.id))
      selectedPushIds.value = selectedPushIds.value.filter((id) => !expiredSet.has(id))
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

function exportJson(kind: 'comments' | 'page_stats' | 'all') {
  const stamp = new Date().toISOString().slice(0, 10)
  if (kind === 'comments') {
    triggerDownload(JSON.stringify(comments.value.map(serializeForExport), null, 2), `wuc656-comments-${stamp}.json`, 'application/json;charset=utf-8')
  } else if (kind === 'page_stats') {
    triggerDownload(JSON.stringify(pageStats.value.map(serializeForExport), null, 2), `wuc656-stats-${stamp}.json`, 'application/json;charset=utf-8')
  } else {
    const payload = {
      exportedAt: new Date().toISOString(),
      comments: comments.value.map(serializeForExport),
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
</script>

<template>
  <section class="wuc-admin-page">
    <header class="wuc-admin-header">
      <div>
        <h1>站長管理後台</h1>
        <p>集中管理全站數據排行、留言審核回覆、Web Push 推播、封鎖名單與資料備份（僅限 <code>wuc656@gmail.com</code>）。</p>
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
          Web Push 推播（{{ pushSubs.length }}）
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
            <span>Web Push 訂閱數</span>
            <strong>{{ pushSubs.length }}</strong>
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

      <!-- Tab 3: Web Push Management -->
      <div v-show="activeTab === 'notices'" class="wuc-admin-section">
        <div class="wuc-admin-panel">
          <h2>Web Push 背景推播（訂閱者：{{ pushSubs.length }}）</h2>
          <div class="wuc-admin-form">
            <input v-model="pushWorkerUrl" type="url" placeholder="Cloudflare Worker 網址（例如 https://wuc656-web-push.xxx.workers.dev）" />
            <input v-model="pushTitle" type="text" placeholder="推播標題" maxlength="80" />
            <textarea v-model="pushBody" rows="2" placeholder="輸入推播內容..." maxlength="200" />
            <input v-model="pushUrl" type="url" placeholder="點擊後開啟的連結（選填）" />
            <div class="wuc-export-row">
              <button class="wuc-primary-btn" type="button" :disabled="pushSending" @click="sendWebPush">
                {{
                  pushSending
                    ? '發送中...'
                    : selectedPushIds.length > 0
                      ? `發送給已選裝置（${selectedPushIds.length}）`
                      : `發送給全部裝置（${pushSubs.length}）`
                }}
              </button>
              <button
                v-if="selectedPushIds.length > 0"
                class="wuc-auth-btn"
                type="button"
                @click="selectedPushIds = []"
              >
                清除勾選
              </button>
              <button class="wuc-auth-btn" type="button" @click="loadPushSubscriptions">重新整理</button>
            </div>
            <p v-if="pushStatus" class="wuc-notice-time">{{ pushStatus }}</p>
          </div>
        </div>

        <div class="wuc-admin-panel wuc-push-panel">
          <div class="wuc-panel-head">
            <h2>訂閱裝置清單（{{ filteredPushSubs.length }}）</h2>
          </div>

          <div class="wuc-push-controls">
            <input
              v-model="pushSearch"
              class="wuc-search-input"
              type="search"
              placeholder="搜尋備註、裝置、Email、指紋、IP、時區或 endpoint..."
            />
            <label class="wuc-push-select-all">
              <input type="checkbox" :checked="allFilteredPushSelected" @change="toggleSelectAllPush" />
              全選（已選 {{ selectedPushIds.length }}）
            </label>
          </div>

          <div v-if="filteredPushSubs.length === 0" class="wuc-empty-box">目前沒有符合條件的推播訂閱裝置。</div>
          <div v-else class="wuc-push-list">
            <article
              v-for="s in filteredPushSubs"
              :key="s.id"
              class="wuc-push-card"
              :class="{ 'is-selected': selectedPushIds.includes(s.id) }"
            >
              <div class="wuc-push-head">
                <div class="wuc-push-title-wrap">
                  <input
                    type="checkbox"
                    :checked="selectedPushIds.includes(s.id)"
                    :aria-label="`選取裝置 ${s.id}`"
                    @change="toggleSelectPush(s.id)"
                  />
                  <strong class="wuc-push-name">{{ s.label || s.device || '未命名裝置' }}</strong>
                  <span v-if="s.isPwa" class="wuc-verified-pill">PWA</span>
                  <span class="wuc-anon-pill">{{ getPushProvider(s.endpoint) }}</span>
                </div>
                <div class="wuc-push-actions">
                  <span v-if="s.updatedAt" class="wuc-notice-time">{{ formatTime(s.updatedAt) }}</span>
                  <button class="wuc-action-link" type="button" @click="startEditLabel(s)">
                    {{ editingLabelId === s.id ? '取消' : s.label ? '編輯備註' : '備註' }}
                  </button>
                  <button
                    class="wuc-action-link"
                    type="button"
                    @click="expandedPushId = expandedPushId === s.id ? null : s.id"
                  >
                    {{ expandedPushId === s.id ? '收起' : '詳細' }}
                  </button>
                  <button class="wuc-del-btn" type="button" @click="deletePushSub(s.id)">刪除</button>
                </div>
              </div>

              <div class="wuc-push-meta-grid">
                <div v-if="s.userName || s.userEmail" class="wuc-push-kv">
                  <span class="k">帳號</span>
                  <span class="v">{{ s.userName || '' }}{{ s.userEmail ? (s.userName ? ` (${s.userEmail})` : s.userEmail) : '' }}</span>
                </div>
                <div v-if="s.device" class="wuc-push-kv">
                  <span class="k">裝置</span>
                  <span class="v">{{ s.device }}</span>
                </div>
                <div v-if="s.platform" class="wuc-push-kv">
                  <span class="k">平台</span>
                  <span class="v">{{ s.platform }}</span>
                </div>
                <div v-if="s.screen" class="wuc-push-kv">
                  <span class="k">解析度</span>
                  <span class="v mono">{{ s.screen }}</span>
                </div>
                <div v-if="s.fpHash" class="wuc-push-kv">
                  <span class="k">指紋</span>
                  <span class="v mono">#{{ s.fpHash }}</span>
                </div>
                <div v-if="s.ip || s.ipMasked" class="wuc-push-kv">
                  <span class="k">IP</span>
                  <span class="v mono">{{ s.ip || s.ipMasked }}</span>
                </div>
                <div v-if="s.language" class="wuc-push-kv">
                  <span class="k">語系</span>
                  <span class="v">{{ s.language }}</span>
                </div>
                <div v-if="s.timezone" class="wuc-push-kv">
                  <span class="k">時區</span>
                  <span class="v">{{ s.timezone }}</span>
                </div>
              </div>

              <div v-if="editingLabelId === s.id" class="wuc-push-label-edit">
                <input
                  v-model="labelDraft"
                  type="text"
                  maxlength="60"
                  placeholder="輸入裝置備註（例如：主力手機、公司電腦）..."
                  @keyup.enter="savePushLabel(s.id)"
                />
                <button class="wuc-primary-btn" type="button" @click="savePushLabel(s.id)">儲存</button>
                <button class="wuc-auth-btn" type="button" @click="startEditLabel(s)">取消</button>
              </div>

              <div v-if="expandedPushId === s.id" class="wuc-push-details">
                <div><strong>文件 ID</strong><code>{{ s.id }}</code></div>
                <div v-if="s.userAgent"><strong>User-Agent</strong>{{ s.userAgent }}</div>
                <div><strong>Endpoint</strong><code>{{ s.endpoint }}</code></div>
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
            <button class="wuc-auth-btn" type="button" @click="exportJson('page_stats')">匯出統計（JSON）</button>
          </div>
        </div>
      </div>
    </template>
  </section>
</template>
