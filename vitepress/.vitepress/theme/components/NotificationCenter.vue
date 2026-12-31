<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue'
import type { User } from 'firebase/auth'
import type { Unsubscribe } from 'firebase/firestore'
import {
  loadFirebase,
  fetchPublicNotifications,
  invalidatePublicNotificationsCache,
  isFirebaseConfigured,
  isAdminUser,
  hasAuthSessionHint,
  setAuthSessionHint,
  type LoadedFirebase
} from '../firebase'

interface NoticeItem {
  id: string
  title: string
  body: string
  level: 'info' | 'success' | 'warning' | 'important'
  link?: string
  createdAt?: any
  authorEmail?: string
}

const open = ref(false)
const dialogRef = ref<HTMLDialogElement | null>(null)
const user = ref<User | null>(null)
const notices = ref<NoticeItem[]>([])
const lastSeenTs = ref<number>(0)
const notifPerm = ref<NotificationPermission | 'unsupported'>('unsupported')
const submitting = ref(false)
const signingIn = ref(false)
const errorMsg = ref('')
const authToast = ref('')

const form = ref({
  title: '',
  body: '',
  level: 'info' as NoticeItem['level'],
  link: ''
})

const isAdmin = computed(() => isAdminUser(user.value?.email))

const unreadCount = computed(() => {
  return notices.value.filter((n) => {
    const ms = n.createdAt?.toMillis?.() ?? 0
    return ms > lastSeenTs.value
  }).length
})

let fb: LoadedFirebase | null = null
let fbInitPromise: Promise<void> | null = null
let unsubAuth: Unsubscribe | null = null
let unsubNotices: Unsubscribe | null = null
let initialLoadDone = false
let unmounted = false
let idleHandle: number | null = null
let timeoutHandle: ReturnType<typeof setTimeout> | null = null

function applyNoticeDocs(docs: any[]) {
  const next: NoticeItem[] = docs.map((d) => ({
    id: d.id,
    ...(d.data() as Omit<NoticeItem, 'id'>)
  }))
  if (initialLoadDone && next.length > 0 && notices.value.length > 0) {
    const newest = next[0]
    if (newest.id !== notices.value[0].id && notifPerm.value === 'granted') {
      try {
        new Notification(`wuc656 新通知：${newest.title}`, {
          body: newest.body,
          icon: '/wuc656.png'
        })
      } catch {
        // ignore browser notification errors
      }
    }
  }
  notices.value = next
  initialLoadDone = true
}

function attachLiveNotices() {
  if (!fb || unsubNotices || unmounted) return
  const { db, firestoreMod } = fb
  const q = firestoreMod.query(
    firestoreMod.collection(db, 'notifications'),
    firestoreMod.orderBy('createdAt', 'desc'),
    firestoreMod.limit(20)
  )
  unsubNotices = firestoreMod.onSnapshot(
    q,
    (snap) => applyNoticeDocs(snap.docs),
    (err) => {
      console.warn('[NotificationCenter] snapshot error:', err.message)
    }
  )
}

function detachLiveNotices() {
  unsubNotices?.()
  unsubNotices = null
}

function ensureFirebase(): Promise<void> {
  if (!isFirebaseConfigured) return Promise.resolve()
  if (fbInitPromise) return fbInitPromise
  fbInitPromise = loadFirebase()
    .then(async (loaded) => {
      if (!loaded || unmounted) return
      fb = loaded
      const { auth, db, authMod, firestoreMod } = loaded

      unsubAuth = authMod.onAuthStateChanged(auth, (u) => {
        user.value = u
        setAuthSessionHint(Boolean(u))
      })

      if (open.value) {
        attachLiveNotices()
      } else {
        try {
          const q = firestoreMod.query(
            firestoreMod.collection(db, 'notifications'),
            firestoreMod.orderBy('createdAt', 'desc'),
            firestoreMod.limit(20)
          )
          const snap = await firestoreMod.getDocs(q)
          if (!unmounted && !open.value) applyNoticeDocs(snap.docs)
        } catch (err: any) {
          console.warn('[NotificationCenter] fetch error:', err?.message || err)
        }
      }
    })
    .catch((err) => {
      fbInitPromise = null
      console.warn('[NotificationCenter] firebase load error:', err)
    })
  return fbInitPromise
}

onMounted(() => {
  try {
    lastSeenTs.value = Number(localStorage.getItem('wuc656_last_seen_notice') || 0)
  } catch {
    lastSeenTs.value = 0
  }

  if (typeof window !== 'undefined' && 'Notification' in window) {
    notifPerm.value = Notification.permission
  }

  if (isFirebaseConfigured && typeof window !== 'undefined') {
    if (hasAuthSessionHint()) {
      void ensureFirebase()
      return
    }
    const loadInitialNotices = () => {
      void fetchPublicNotifications(20).then((items) => {
        if (!unmounted && !open.value && !initialLoadDone) {
          notices.value = items
          initialLoadDone = true
        }
      })
    }
    if ('requestIdleCallback' in window) {
      idleHandle = (window as any).requestIdleCallback(
        () => {
          idleHandle = null
          loadInitialNotices()
        },
        { timeout: 2500 }
      )
    } else {
      timeoutHandle = setTimeout(() => {
        timeoutHandle = null
        loadInitialNotices()
      }, 1500)
    }
  }
})

onUnmounted(() => {
  unmounted = true
  if (idleHandle !== null && typeof window !== 'undefined' && 'cancelIdleCallback' in window) {
    (window as any).cancelIdleCallback(idleHandle)
  }
  if (timeoutHandle !== null) {
    clearTimeout(timeoutHandle)
  }
  unsubAuth?.()
  detachLiveNotices()
})

function openDrawer() {
  open.value = true
  dialogRef.value?.showModal()
  void ensureFirebase().then(() => {
    if (open.value) attachLiveNotices()
  })
  const latest = notices.value[0]?.createdAt?.toMillis?.() ?? Date.now()
  lastSeenTs.value = Math.max(lastSeenTs.value, latest)
  try {
    localStorage.setItem('wuc656_last_seen_notice', String(lastSeenTs.value))
  } catch {
    // ignore
  }
}

function closeDrawer() {
  detachLiveNotices()
  dialogRef.value?.close()
  open.value = false
}

function onDialogClose() {
  detachLiveNotices()
  open.value = false
}

function togglePanel() {
  if (open.value) closeDrawer()
  else openDrawer()
}

function onDialogBackdropClick(e: MouseEvent) {
  if (e.target === dialogRef.value) {
    closeDrawer()
  }
}

async function enableBrowserNotif() {
  if (typeof window === 'undefined' || !('Notification' in window)) return
  const perm = await Notification.requestPermission()
  notifPerm.value = perm
}

function showAuthToast(msg: string) {
  authToast.value = msg
  errorMsg.value = msg
  setTimeout(() => {
    if (authToast.value === msg) authToast.value = ''
  }, 5000)
}

async function handleSignIn() {
  if (signingIn.value) return
  signingIn.value = true
  errorMsg.value = ''
  authToast.value = ''
  try {
    await ensureFirebase()
    if (!fb) {
      showAuthToast('Firebase 尚未載入完成，請稍後再試一次。')
      return
    }
    await fb.authMod.signInWithPopup(fb.auth, fb.googleProvider)
  } catch (e: any) {
    const code = e?.code || ''
    if (code === 'auth/popup-blocked') {
      showAuthToast('瀏覽器封鎖了登入彈窗，請允許彈出視窗後再點一次登入。')
    } else if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      // user closed popup intentionally
    } else {
      showAuthToast(e?.message || 'Google 登入失敗')
    }
  } finally {
    signingIn.value = false
  }
}

async function handleSignOut() {
  setAuthSessionHint(false)
  if (!fb) return
  await fb.authMod.signOut(fb.auth)
}

async function publishNotice() {
  await ensureFirebase()
  if (!fb || !isAdmin.value) return
  if (!form.value.title.trim() || !form.value.body.trim()) {
    errorMsg.value = '請填寫通知標題與內容'
    return
  }
  submitting.value = true
  errorMsg.value = ''
  try {
    const { db, firestoreMod } = fb
    await firestoreMod.addDoc(firestoreMod.collection(db, 'notifications'), {
      title: form.value.title.trim(),
      body: form.value.body.trim(),
      level: form.value.level,
      link: form.value.link.trim(),
      authorEmail: user.value?.email || '',
      createdAt: firestoreMod.serverTimestamp()
    })
    invalidatePublicNotificationsCache()
    form.value = { title: '', body: '', level: 'info', link: '' }
  } catch (e: any) {
    errorMsg.value = e?.message || '發佈失敗，請確認 Firestore 規則與網路'
  } finally {
    submitting.value = false
  }
}

async function removeNotice(id: string) {
  await ensureFirebase()
  if (!fb || !isAdmin.value) return
  try {
    await fb.firestoreMod.deleteDoc(fb.firestoreMod.doc(fb.db, 'notifications', id))
    invalidatePublicNotificationsCache()
  } catch (e: any) {
    errorMsg.value = e?.message || '刪除失敗'
  }
}

function formatTime(ts: any): string {
  const date = ts?.toDate?.()
  if (!date) return '剛剛'
  return date.toLocaleString('zh-TW', {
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
  <div class="wuc-nav-actions">
    <button
      class="wuc-icon-btn"
      type="button"
      aria-label="通知中心"
      :aria-expanded="open"
      aria-controls="wuc-notice-dialog"
      title="通知中心"
      @click="togglePanel"
    >
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
        <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
      </svg>
      <span v-if="unreadCount > 0" class="wuc-badge">{{ unreadCount > 9 ? '9+' : unreadCount }}</span>
    </button>

    <button
      v-if="isFirebaseConfigured && !user"
      class="wuc-auth-btn"
      type="button"
      :disabled="signingIn"
      @mouseenter="ensureFirebase"
      @focus="ensureFirebase"
      @click="handleSignIn"
    >
      {{ signingIn ? '登入中...' : '登入' }}
    </button>

    <button
      v-else-if="user"
      class="wuc-avatar-btn"
      type="button"
      :title="`${user.displayName || user.email}${isAdmin ? ' (管理員)' : ''} · 點擊登出`"
      @click="handleSignOut"
    >
      <img v-if="user.photoURL" :src="user.photoURL" :alt="user.displayName || 'User'" />
      <span v-else>{{ (user.displayName || user.email || 'U').slice(0, 1).toUpperCase() }}</span>
    </button>

    <div
      v-if="authToast && !open"
      class="wuc-auth-toast"
      role="alert"
      title="點擊關閉"
      @click="authToast = ''"
    >
      {{ authToast }}
    </div>

    <dialog
      id="wuc-notice-dialog"
      ref="dialogRef"
      class="wuc-drawer"
      aria-label="站內通知中心"
      @click="onDialogBackdropClick"
      @close="onDialogClose"
    >
      <div class="wuc-drawer-head">
        <div>
          <strong>站內通知</strong>
          <span class="wuc-drawer-sub">即時公告與更新</span>
        </div>
        <div class="wuc-drawer-head-actions">
          <button
            v-if="notifPerm === 'default'"
            class="wuc-chip-btn"
            type="button"
            @click="enableBrowserNotif"
          >
            開啟推播
          </button>
          <button class="wuc-close-btn" type="button" aria-label="關閉通知面板" autofocus @click="closeDrawer">×</button>
        </div>
      </div>

      <div v-if="!isFirebaseConfigured" class="wuc-empty-box">
        尚未設定 Firebase 環境變數（<code>VITE_FIREBASE_*</code>），設定後即可啟用即時通知與 Google 登入。
      </div>

      <div v-else class="wuc-drawer-body">
        <div v-if="isAdmin" class="wuc-admin-form">
          <div class="wuc-admin-tag">管理員發佈通知（wuc656@gmail.com）</div>
          <input v-model="form.title" type="text" placeholder="通知標題" maxlength="80" />
          <textarea v-model="form.body" rows="2" placeholder="輸入通知內容..." maxlength="400" />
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

        <p v-if="errorMsg" class="wuc-err">{{ errorMsg }}</p>

        <div v-if="notices.length === 0" class="wuc-empty-box">
          目前還沒有通知公告。
        </div>

        <article
          v-for="item in notices"
          :key="item.id"
          class="wuc-notice-card"
          :data-level="item.level"
        >
          <div class="wuc-notice-meta">
            <span class="wuc-level-pill" :data-level="item.level">{{ levelLabel[item.level] || '公告' }}</span>
            <span class="wuc-notice-time">{{ formatTime(item.createdAt) }}</span>
            <button
              v-if="isAdmin"
              class="wuc-del-btn"
              type="button"
              title="刪除此通知"
              @click="removeNotice(item.id)"
            >
              刪除
            </button>
          </div>
          <h4>{{ item.title }}</h4>
          <p>{{ item.body }}</p>
          <a v-if="item.link" :href="item.link" target="_blank" rel="noopener noreferrer">
            查看詳情 →
          </a>
        </article>
      </div>
    </dialog>
  </div>
</template>
