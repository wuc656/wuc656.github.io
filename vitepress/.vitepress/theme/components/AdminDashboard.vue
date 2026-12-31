<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue'
import type { User } from 'firebase/auth'
import type { Unsubscribe } from 'firebase/firestore'
import {
  loadFirebase,
  isFirebaseConfigured,
  isAdminUser,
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
  createdAt?: any
}

const user = ref<User | null>(null)
const authReady = ref(false)
const comments = ref<CommentItem[]>([])
const notices = ref<NoticeItem[]>([])
const totalViews = ref(0)
const totalLikes = ref(0)
const errorMsg = ref('')
const okMsg = ref('')
const submitting = ref(false)

const replyingId = ref<string | null>(null)
const replyText = ref('')

const form = ref({
  title: '',
  body: '',
  level: 'info' as NoticeItem['level'],
  link: ''
})

const isAdmin = computed(() => isAdminUser(user.value?.email))

let fb: LoadedFirebase | null = null
let unsubAuth: Unsubscribe | null = null
let unsubComments: Unsubscribe | null = null
let unsubNotices: Unsubscribe | null = null
let unsubStats: Unsubscribe | null = null
let unmounted = false

function detachData() {
  unsubComments?.()
  unsubNotices?.()
  unsubStats?.()
  unsubComments = null
  unsubNotices = null
  unsubStats = null
}

function attachAdminStreams() {
  detachData()
  if (!fb || !isAdmin.value) return
  const { db, firestoreMod } = fb

  unsubComments = firestoreMod.onSnapshot(
    firestoreMod.query(
      firestoreMod.collection(db, 'comments'),
      firestoreMod.orderBy('createdAt', 'desc'),
      firestoreMod.limit(50)
    ),
    (snap) => {
      comments.value = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CommentItem, 'id'>) }))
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
      let v = 0
      let l = 0
      snap.docs.forEach((d) => {
        const data = d.data() as { views?: number; likes?: number }
        v += Number(data.views || 0)
        l += Number(data.likes || 0)
      })
      totalViews.value = v
      totalLikes.value = l
    }
  )
}

onMounted(async () => {
  if (!isFirebaseConfigured) {
    authReady.value = true
    return
  }
  try {
    fb = await loadFirebase()
    if (unmounted || !fb) {
      authReady.value = true
      return
    }
    unsubAuth = fb.authMod.onAuthStateChanged(fb.auth, (u) => {
      user.value = u
      authReady.value = true
      if (isAdminUser(u?.email)) {
        attachAdminStreams()
      } else {
        detachData()
      }
    })
  } catch (e: any) {
    authReady.value = true
    errorMsg.value = e?.message || '載入 Firebase 失敗'
  }
})

onUnmounted(() => {
  unmounted = true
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
  if (!fb) return
  await fb.authMod.signOut(fb.auth)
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
      authorEmail: user.value?.email || '',
      createdAt: fb.firestoreMod.serverTimestamp()
    })
    form.value = { title: '', body: '', level: 'info', link: '' }
    flashOk('通知已發佈！')
  } catch (e: any) {
    errorMsg.value = e?.message || '發佈通知失敗'
  } finally {
    submitting.value = false
  }
}

async function deleteNotice(id: string) {
  if (!fb || !isAdmin.value) return
  try {
    await fb.firestoreMod.deleteDoc(fb.firestoreMod.doc(fb.db, 'notifications', id))
    flashOk('已刪除通知')
  } catch (e: any) {
    errorMsg.value = e?.message || '刪除通知失敗'
  }
}

function flashOk(msg: string) {
  okMsg.value = msg
  setTimeout(() => {
    if (okMsg.value === msg) okMsg.value = ''
  }, 2500)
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
        <p>管理全站通知公告、回覆留言與檢視匿名訪客 IP／指紋紀錄（僅限 <code>wuc656@gmail.com</code>）。</p>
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
          <span>留言總數（最近 50 則）</span>
          <strong>{{ comments.length }}</strong>
        </div>
        <div class="wuc-metric-tile">
          <span>通知公告數</span>
          <strong>{{ notices.length }}</strong>
        </div>
      </div>

      <div class="wuc-admin-grid">
        <!-- 通知管理 -->
        <div class="wuc-admin-panel">
          <h2>發佈與管理通知</h2>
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
            <button class="wuc-primary-btn" type="button" :disabled="submitting" @click="publishNotice">
              {{ submitting ? '發佈中...' : '發佈通知' }}
            </button>
          </div>

          <div class="wuc-admin-list">
            <div v-if="notices.length === 0" class="wuc-empty-box">尚無通知公告。</div>
            <article v-for="n in notices" :key="n.id" class="wuc-notice-card">
              <div class="wuc-notice-meta">
                <span class="wuc-level-pill" :data-level="n.level">{{ levelLabel[n.level] || '公告' }}</span>
                <span class="wuc-notice-time">{{ formatTime(n.createdAt) }}</span>
                <button class="wuc-del-btn" type="button" @click="deleteNotice(n.id)">刪除</button>
              </div>
              <h4>{{ n.title }}</h4>
              <p>{{ n.body }}</p>
            </article>
          </div>
        </div>

        <!-- 留言審核與回覆 -->
        <div class="wuc-admin-panel">
          <h2>全站留言管理（含完整 IP）</h2>
          <div v-if="comments.length === 0" class="wuc-empty-box">目前還沒有任何留言。</div>
          <div v-else class="wuc-admin-list">
            <article v-for="c in comments" :key="c.id" class="wuc-comment-card">
              <div class="wuc-comment-meta">
                <div class="wuc-comment-author">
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
      </div>
    </template>
  </section>
</template>
