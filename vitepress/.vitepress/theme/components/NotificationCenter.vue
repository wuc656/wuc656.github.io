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

const user = ref<User | null>(null)
const signingIn = ref(false)
const authToast = ref('')

const isAdmin = computed(() => isAdminUser(user.value?.email))

let fb: LoadedFirebase | null = null
let fbInitPromise: Promise<void> | null = null
let unsubAuth: Unsubscribe | null = null
let unmounted = false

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

onMounted(() => {
  if (isFirebaseConfigured && typeof window !== 'undefined' && hasAuthSessionHint()) {
    void ensureFirebase()
  }
})

onUnmounted(() => {
  unmounted = true
  unsubAuth?.()
})

function showAuthToast(msg: string) {
  authToast.value = msg
  setTimeout(() => {
    if (authToast.value === msg) authToast.value = ''
  }, 5000)
}

async function handleSignIn() {
  if (signingIn.value) return
  signingIn.value = true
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
</script>

<template>
  <div class="wuc-nav-actions">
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
