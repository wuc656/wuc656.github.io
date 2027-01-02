<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue'
import type { User } from 'firebase/auth'
import {
  loadFirebase,
  subscribeAuthState,
  isFirebaseConfigured,
  isAdminUser,
  hasAuthSessionHint,
  setAuthSessionHint,
  getVisitorFingerprint,
  type LoadedFirebase
} from '../firebase'

const vapidPublicKey = import.meta.env.VITE_WEB_PUSH_VAPID_PUBLIC_KEY || ''
const PUSH_META_KEY = 'wuc656_push_meta_v2'

const user = ref<User | null>(null)
const authRestoring = ref(false)
const signingIn = ref(false)
const authToast = ref('')
const menuOpen = ref(false)
const menuWrapRef = ref<HTMLElement | null>(null)

const pushSupported = ref(false)
const pushSubscribed = ref(false)
const pushBusy = ref(false)

const isAdmin = computed(() => isAdminUser(user.value?.email))

let fb: LoadedFirebase | null = null
let fbInitPromise: Promise<void> | null = null
let unsubAuth: (() => void) | null = null
let unmounted = false

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4)
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/')
  const rawData = atob(base64)
  const output = new Uint8Array(rawData.length)
  for (let i = 0; i < rawData.length; i++) {
    output[i] = rawData.charCodeAt(i)
  }
  return output
}

async function sha256Hex(text: string): Promise<string> {
  const data = new TextEncoder().encode(text)
  const hash = await crypto.subtle.digest('SHA-256', data)
  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

let pushMetaSyncing = false

async function collectPushDeviceInfo(): Promise<Record<string, unknown>> {
  const fp = await getVisitorFingerprint()
  const nav = typeof navigator !== 'undefined' ? navigator : null
  const scr = typeof screen !== 'undefined' ? screen : null
  const uaData = (nav as any)?.userAgentData
  const platformRaw = uaData?.platform || nav?.platform || ''
  const tz = Intl?.DateTimeFormat?.().resolvedOptions?.().timeZone || ''
  const isPwa =
    typeof window !== 'undefined'
      ? Boolean(
          window.matchMedia?.('(display-mode: standalone)').matches ||
            (nav as any)?.standalone
        )
      : false

  const info: Record<string, unknown> = {
    userAgent: (nav?.userAgent || '').slice(0, 200),
    device: (fp.device || '').slice(0, 80),
    platform: String(platformRaw).slice(0, 60),
    language: (nav?.language || '').slice(0, 32),
    timezone: String(tz).slice(0, 64),
    screen: scr ? `${scr.width}x${scr.height}`.slice(0, 32) : '',
    isPwa,
    fpHash: (fp.fpHash || '').slice(0, 32),
    ip: (fp.ip || '').slice(0, 64),
    ipMasked: (fp.ipMasked || '').slice(0, 64)
  }

  if (user.value) {
    if (user.value.uid) info.userUid = user.value.uid.slice(0, 128)
    if (user.value.email) info.userEmail = user.value.email.slice(0, 120)
    if (user.value.displayName) info.userName = user.value.displayName.slice(0, 80)
  }

  return info
}

async function syncExistingPushMetadata() {
  if (pushMetaSyncing || !fb || !pushSubscribed.value || typeof window === 'undefined') return
  try {
    if (localStorage.getItem(PUSH_META_KEY) === '1') return
  } catch {
    return
  }
  pushMetaSyncing = true
  try {
    const reg = await navigator.serviceWorker.ready
    const sub = await reg.pushManager.getSubscription()
    if (!sub) return
    const json = sub.toJSON()
    if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) return
    const docId = await sha256Hex(json.endpoint)
    const info = await collectPushDeviceInfo()
    await fb.firestoreMod.setDoc(
      fb.firestoreMod.doc(fb.db, 'push_subscriptions', docId),
      {
        endpoint: json.endpoint,
        keys: { p256dh: json.keys.p256dh, auth: json.keys.auth },
        ...info,
        updatedAt: fb.firestoreMod.serverTimestamp()
      },
      { merge: true }
    )
    try {
      localStorage.setItem(PUSH_META_KEY, '1')
    } catch {
      // ignore
    }
  } catch {
    // ignore silent sync errors
  } finally {
    pushMetaSyncing = false
  }
}

function ensureFirebase(): Promise<void> {
  if (!isFirebaseConfigured) return Promise.resolve()
  if (fbInitPromise) return fbInitPromise
  fbInitPromise = loadFirebase()
    .then((loaded) => {
      if (!loaded || unmounted) return
      fb = loaded
      void syncExistingPushMetadata()
    })
    .catch((err) => {
      fbInitPromise = null
      authRestoring.value = false
      console.warn('[Auth] firebase load error:', err)
    })
  return fbInitPromise
}

async function checkPushState() {
  if (
    !vapidPublicKey ||
    typeof window === 'undefined' ||
    !('serviceWorker' in navigator) ||
    !('PushManager' in window)
  ) {
    return
  }
  pushSupported.value = true
  try {
    const reg = await navigator.serviceWorker.ready
    const sub = await reg.pushManager.getSubscription()
    if (!unmounted) pushSubscribed.value = Boolean(sub)
  } catch {
    // ignore
  }
}

function onOutsideClick(e: MouseEvent) {
  if (!menuOpen.value) return
  if (menuWrapRef.value && !menuWrapRef.value.contains(e.target as Node)) {
    menuOpen.value = false
  }
}

function onKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape' && menuOpen.value) {
    menuOpen.value = false
  }
}

onMounted(() => {
  unsubAuth = subscribeAuthState((u) => {
    user.value = u
    authRestoring.value = false
    if (!u) menuOpen.value = false
  })
  if (isFirebaseConfigured && typeof window !== 'undefined' && hasAuthSessionHint()) {
    authRestoring.value = true
    void ensureFirebase()
  }
  document.addEventListener('click', onOutsideClick)
  document.addEventListener('keydown', onKeydown)
  void checkPushState()
})

onUnmounted(() => {
  unmounted = true
  unsubAuth?.()
  document.removeEventListener('click', onOutsideClick)
  document.removeEventListener('keydown', onKeydown)
})

function showToast(msg: string) {
  authToast.value = msg
  setTimeout(() => {
    if (authToast.value === msg) authToast.value = ''
  }, 5000)
}

async function togglePushSubscription() {
  if (pushBusy.value || !pushSupported.value) return
  pushBusy.value = true
  try {
    const reg = await navigator.serviceWorker.ready
    const existing = await reg.pushManager.getSubscription()
    if (existing) {
      await existing.unsubscribe()
      pushSubscribed.value = false
      showToast('已取消推播訂閱')
      return
    }

    const perm = await Notification.requestPermission()
    if (perm !== 'granted') {
      showToast('未允許通知權限，無法訂閱推播。')
      return
    }

    const sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(vapidPublicKey)
    })
    const json = sub.toJSON()
    if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) {
      throw new Error('推播訂閱資訊不完整')
    }

    await ensureFirebase()
    if (!fb) throw new Error('Firebase 尚未載入完成')
    const docId = await sha256Hex(json.endpoint)
    const info = await collectPushDeviceInfo()
    await fb.firestoreMod.setDoc(
      fb.firestoreMod.doc(fb.db, 'push_subscriptions', docId),
      {
        endpoint: json.endpoint,
        keys: {
          p256dh: json.keys.p256dh,
          auth: json.keys.auth
        },
        ...info,
        updatedAt: fb.firestoreMod.serverTimestamp()
      },
      { merge: true }
    )
    try {
      localStorage.setItem(PUSH_META_KEY, '1')
    } catch {
      // ignore
    }

    pushSubscribed.value = true
    showToast('已開啟 Web Push 背景推播')
  } catch (e: any) {
    showToast(e?.message || '推播設定失敗')
  } finally {
    pushBusy.value = false
  }
}

async function handleSignIn() {
  if (signingIn.value) return
  signingIn.value = true
  authToast.value = ''
  try {
    await ensureFirebase()
    if (!fb) {
      showToast('Firebase 尚未載入完成，請稍後再試一次。')
      return
    }
    await fb.authMod.signInWithPopup(fb.auth, fb.googleProvider)
    menuOpen.value = false
  } catch (e: any) {
    const code = e?.code || ''
    if (code === 'auth/popup-blocked') {
      showToast('瀏覽器封鎖了登入彈窗，請允許彈出視窗後再點一次登入。')
    } else if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      // user closed popup intentionally
    } else {
      showToast(e?.message || 'Google 登入失敗')
    }
  } finally {
    signingIn.value = false
  }
}

async function handleSignOut() {
  menuOpen.value = false
  setAuthSessionHint(false)
  if (!fb) {
    fb = await loadFirebase()
  }
  if (!fb) return
  await fb.authMod.signOut(fb.auth)
}
</script>

<template>
  <div class="wuc-nav-actions">
    <div
      v-if="isFirebaseConfigured || pushSupported"
      ref="menuWrapRef"
      class="wuc-account-wrap"
    >
      <button
        class="wuc-avatar-btn"
        type="button"
        aria-label="帳號與推播選單"
        aria-haspopup="menu"
        :aria-expanded="menuOpen"
        :title="user ? `${user.displayName || user.email}${isAdmin ? ' (站長)' : ''} · 開啟選單` : '帳號與推播選單'"
        @mouseenter="ensureFirebase"
        @focus="ensureFirebase"
        @click="menuOpen = !menuOpen"
      >
        <img v-if="user?.photoURL" :src="user.photoURL" :alt="user.displayName || 'User'" />
        <span v-else-if="user">{{ (user.displayName || user.email || 'U').slice(0, 1).toUpperCase() }}</span>
        <svg
          v-else
          viewBox="0 0 24 24"
          width="18"
          height="18"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
          <circle cx="12" cy="7" r="4" />
        </svg>
      </button>

      <div v-if="menuOpen" class="wuc-account-menu" role="menu">
        <template v-if="user">
          <div class="wuc-account-info">
            <div class="wuc-account-name">
              <span>{{ user.displayName || '已登入使用者' }}</span>
              <span v-if="isAdmin" class="wuc-role-badge">站長</span>
            </div>
            <div class="wuc-account-email">{{ user.email }}</div>
          </div>
        </template>
        <template v-else>
          <div class="wuc-account-info">
            <div class="wuc-account-name"><span>訪客</span></div>
            <div class="wuc-account-email">登入以使用實名留言或管理功能</div>
          </div>
          <button
            v-if="isFirebaseConfigured"
            class="wuc-menu-item"
            role="menuitem"
            type="button"
            :disabled="signingIn"
            @click="handleSignIn"
          >
            {{ signingIn ? '登入中...' : 'Google 登入' }}
          </button>
        </template>

        <button
          v-if="pushSupported"
          class="wuc-menu-item"
          role="menuitem"
          type="button"
          :disabled="pushBusy"
          @click="togglePushSubscription"
        >
          {{ pushSubscribed ? '🔕 取消推播訂閱' : '🔔 訂閱背景推播' }}
        </button>

        <template v-if="user">
          <a
            v-if="isAdmin"
            class="wuc-menu-item"
            role="menuitem"
            href="/admin#notices"
            @click="menuOpen = false"
          >
            🔔 Web Push 通知管理
          </a>
          <a
            v-if="isAdmin"
            class="wuc-menu-item"
            role="menuitem"
            href="/admin"
            @click="menuOpen = false"
          >
            🛠️ 站長管理後台
          </a>
          <button
            class="wuc-menu-item wuc-menu-danger"
            role="menuitem"
            type="button"
            @click="handleSignOut"
          >
            登出帳號
          </button>
        </template>
      </div>
    </div>

    <div
      v-if="authToast"
      class="wuc-auth-toast"
      role="alert"
      title="點擊關閉"
      @click="authToast = ''"
    >
      {{ authToast }}
    </div>
  </div>
</template>
