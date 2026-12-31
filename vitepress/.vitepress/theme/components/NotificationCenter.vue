<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue'
import type { User } from 'firebase/auth'
import type { Unsubscribe } from 'firebase/firestore'
import {
  loadFirebase,
  isFirebaseConfigured,
  isAdminUser,
  hasAuthSessionHint,
  setAuthSessionHint,
  type LoadedFirebase
} from '../firebase'

const vapidPublicKey = import.meta.env.VITE_WEB_PUSH_VAPID_PUBLIC_KEY || ''

const user = ref<User | null>(null)
const signingIn = ref(false)
const authToast = ref('')

const pushSupported = ref(false)
const pushSubscribed = ref(false)
const pushBusy = ref(false)

const isAdmin = computed(() => isAdminUser(user.value?.email))

let fb: LoadedFirebase | null = null
let fbInitPromise: Promise<void> | null = null
let unsubAuth: Unsubscribe | null = null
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

function ensureFirebase(): Promise<void> {
  if (!isFirebaseConfigured) return Promise.resolve()
  if (fbInitPromise) return fbInitPromise
  fbInitPromise = loadFirebase()
    .then((loaded) => {
      if (!loaded || unmounted) return
      fb = loaded
      const { auth, authMod } = loaded
      unsubAuth = authMod.onAuthStateChanged(auth, (u) => {
        user.value = u
        setAuthSessionHint(Boolean(u))
      })
    })
    .catch((err) => {
      fbInitPromise = null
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

onMounted(() => {
  if (isFirebaseConfigured && typeof window !== 'undefined' && hasAuthSessionHint()) {
    void ensureFirebase()
  }
  void checkPushState()
})

onUnmounted(() => {
  unmounted = true
  unsubAuth?.()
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
    await fb.firestoreMod.setDoc(fb.firestoreMod.doc(fb.db, 'push_subscriptions', docId), {
      endpoint: json.endpoint,
      keys: {
        p256dh: json.keys.p256dh,
        auth: json.keys.auth
      },
      userAgent: navigator.userAgent.slice(0, 200),
      updatedAt: fb.firestoreMod.serverTimestamp()
    })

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
  setAuthSessionHint(false)
  if (!fb) return
  await fb.authMod.signOut(fb.auth)
}
</script>

<template>
  <div class="wuc-nav-actions">
    <button
      v-if="pushSupported"
      class="wuc-icon-btn"
      type="button"
      :disabled="pushBusy"
      :aria-label="pushSubscribed ? '已訂閱推播（點擊取消）' : '訂閱 Web Push 推播'"
      :title="pushSubscribed ? '已訂閱推播（點擊取消）' : '訂閱 Web Push 推播'"
      @click="togglePushSubscription"
    >
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
        <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
      </svg>
      <span v-if="pushSubscribed" class="wuc-badge" aria-hidden="true">✓</span>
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
