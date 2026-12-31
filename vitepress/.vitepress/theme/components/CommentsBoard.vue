<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, watch } from 'vue'
import { useRoute } from 'vitepress'
import type { User } from 'firebase/auth'
import type { Unsubscribe } from 'firebase/firestore'
import {
  loadFirebase,
  isFirebaseConfigured,
  isAdminUser,
  setAuthSessionHint,
  getVisitorFingerprint,
  type LoadedFirebase
} from '../firebase'

interface CommentItem {
  id: string
  pagePath: string
  text: string
  isVerified: boolean
  authorName: string
  authorPhoto?: string
  authorEmail?: string
  authorUid?: string
  ip?: string
  ipMasked?: string
  fpHash?: string
  device?: string
  adminReply?: string
  adminReplyAt?: any
  createdAt?: any
}

const ANON_COOLDOWN_MS = 30_000
const ANON_COOLDOWN_KEY = 'wuc656_last_anon_comment_ts'

const route = useRoute()
const boardRef = ref<HTMLElement | null>(null)
const user = ref<User | null>(null)
const comments = ref<CommentItem[]>([])
const text = ref('')
const submitting = ref(false)
const errorMsg = ref('')
const successMsg = ref('')
const fpPreview = ref<{ ip: string; ipMasked: string; fpHash: string; device: string } | null>(null)
const replyingId = ref<string | null>(null)
const replyText = ref('')
const savingReply = ref(false)

const isAdmin = computed(() => isAdminUser(user.value?.email))
const currentPath = computed(() => route.path || '/')

let fb: LoadedFirebase | null = null
let unsubAuth: Unsubscribe | null = null
let unsubComments: Unsubscribe | null = null
let observer: IntersectionObserver | null = null
let started = false
let unmounted = false

function subscribeComments(path: string) {
  unsubComments?.()
  if (!fb) return
  const { db, firestoreMod } = fb
  const q = firestoreMod.query(
    firestoreMod.collection(db, 'comments'),
    firestoreMod.where('pagePath', '==', path),
    firestoreMod.orderBy('createdAt', 'desc'),
    firestoreMod.limit(50)
  )
  unsubComments = firestoreMod.onSnapshot(
    q,
    (snap) => {
      comments.value = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<CommentItem, 'id'>)
      }))
    },
    (err) => {
      console.warn('[CommentsBoard] snapshot error:', err.message)
    }
  )
}

async function initBoard() {
  if (started || unmounted) return
  started = true
  observer?.disconnect()
  observer = null

  const [loaded, fp] = await Promise.all([
    loadFirebase().catch((err) => {
      console.warn('[CommentsBoard] firebase load error:', err)
      return null
    }),
    getVisitorFingerprint()
  ])
  if (unmounted) return
  fpPreview.value = fp
  if (!loaded) return
  fb = loaded
  unsubAuth = fb.authMod.onAuthStateChanged(fb.auth, (u) => {
    user.value = u
    setAuthSessionHint(Boolean(u))
  })
  subscribeComments(currentPath.value)
}

onMounted(() => {
  if (typeof window === 'undefined' || !('IntersectionObserver' in window) || !boardRef.value) {
    void initBoard()
    return
  }
  observer = new IntersectionObserver(
    (entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        void initBoard()
      }
    },
    { rootMargin: '250px' }
  )
  observer.observe(boardRef.value)
})

watch(currentPath, (next) => {
  if (fb) subscribeComments(next)
})

onUnmounted(() => {
  unmounted = true
  observer?.disconnect()
  observer = null
  unsubAuth?.()
  unsubComments?.()
})

async function handleSignIn() {
  errorMsg.value = ''
  if (!fb) {
    fb = await loadFirebase()
  }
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

function getAnonRemainingSeconds(): number {
  try {
    const last = Number(localStorage.getItem(ANON_COOLDOWN_KEY) || 0)
    const elapsed = Date.now() - last
    if (elapsed < ANON_COOLDOWN_MS) {
      return Math.ceil((ANON_COOLDOWN_MS - elapsed) / 1000)
    }
  } catch {
    return 0
  }
  return 0
}

async function submitComment() {
  if (!fb) {
    fb = await loadFirebase()
  }
  if (!fb) return
  const content = text.value.trim()
  if (!content) {
    errorMsg.value = '請輸入留言內容'
    return
  }
  if (!user.value) {
    const remain = getAnonRemainingSeconds()
    if (remain > 0) {
      errorMsg.value = `匿名留言冷卻中，請等待 ${remain} 秒後再送出。`
      return
    }
  }
  submitting.value = true
  errorMsg.value = ''
  successMsg.value = ''
  try {
    const { db, firestoreMod } = fb
    if (user.value) {
      await firestoreMod.addDoc(firestoreMod.collection(db, 'comments'), {
        pagePath: currentPath.value,
        text: content,
        isVerified: true,
        authorName: user.value.displayName || user.value.email?.split('@')[0] || 'Google 使用者',
        authorPhoto: user.value.photoURL || '',
        authorEmail: user.value.email || '',
        authorUid: user.value.uid,
        createdAt: firestoreMod.serverTimestamp()
      })
    } else {
      const fp = fpPreview.value || (await getVisitorFingerprint())
      fpPreview.value = fp
      try {
        const candidates = [fp.ip, fp.fpHash].filter((v) => v && v !== 'unknown' && v !== 'unavailable')
        if (candidates.length > 0) {
          const bq = firestoreMod.query(
            firestoreMod.collection(db, 'blocked_visitors'),
            firestoreMod.where('value', 'in', candidates)
          )
          const bSnap = await firestoreMod.getDocs(bq)
          if (!bSnap.empty) {
            errorMsg.value = '您的裝置或 IP 已被站長限制匿名留言，請改用 Google 登入。'
            submitting.value = false
            return
          }
        }
      } catch {
        // ignore blocklist read error so legitimate users are not broken
      }
      await firestoreMod.addDoc(firestoreMod.collection(db, 'comments'), {
        pagePath: currentPath.value,
        text: content,
        isVerified: false,
        authorName: `訪客 #${fp.fpHash.slice(0, 6)}`,
        ip: fp.ip,
        ipMasked: fp.ipMasked,
        fpHash: fp.fpHash,
        device: fp.device,
        createdAt: firestoreMod.serverTimestamp()
      })
      try {
        localStorage.setItem(ANON_COOLDOWN_KEY, String(Date.now()))
      } catch {
        // ignore storage failure
      }
    }
    text.value = ''
    successMsg.value = '留言已送出！'
    setTimeout(() => (successMsg.value = ''), 2500)
  } catch (e: any) {
    errorMsg.value = e?.message || '留言送出失敗，請確認 Firestore 規則'
  } finally {
    submitting.value = false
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
  savingReply.value = true
  errorMsg.value = ''
  try {
    await fb.firestoreMod.updateDoc(fb.firestoreMod.doc(fb.db, 'comments', id), {
      adminReply: replyText.value.trim(),
      adminReplyAt: fb.firestoreMod.serverTimestamp()
    })
    replyingId.value = null
    replyText.value = ''
    successMsg.value = '站長回覆已儲存！'
    setTimeout(() => (successMsg.value = ''), 2500)
  } catch (e: any) {
    errorMsg.value = e?.message || '回覆儲存失敗'
  } finally {
    savingReply.value = false
  }
}

async function removeComment(id: string) {
  if (!fb) {
    fb = await loadFirebase()
  }
  if (!fb) return
  try {
    await fb.firestoreMod.deleteDoc(fb.firestoreMod.doc(fb.db, 'comments', id))
  } catch (e: any) {
    errorMsg.value = e?.message || '刪除失敗'
  }
}

function canDelete(c: CommentItem): boolean {
  if (isAdmin.value) return true
  if (user.value && c.authorUid && c.authorUid === user.value.uid) return true
  return false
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
  <section ref="boardRef" class="wuc-comments" aria-label="留言板">
    <div class="wuc-comments-head">
      <div>
        <h3>留言與交流</h3>
        <p>
          登入 Google 可使用<strong>實名留言</strong>；未登入則會記錄 IP 與裝置指紋雜湊作為匿名紀錄（間隔 30 秒）。
        </p>
      </div>
      <div class="wuc-comments-auth">
        <button
          v-if="isFirebaseConfigured && !user"
          class="wuc-google-btn"
          type="button"
          @click="handleSignIn"
        >
          以 Google 登入
        </button>
        <div v-else-if="user" class="wuc-signed-chip">
          <img v-if="user.photoURL" :src="user.photoURL" alt="" />
          <span>{{ user.displayName || user.email }}</span>
          <span v-if="isAdmin" class="wuc-admin-pill">管理員</span>
          <button type="button" @click="handleSignOut">登出</button>
        </div>
      </div>
    </div>

    <div v-if="!isFirebaseConfigured" class="wuc-empty-box">
      留言板已準備就緒！填寫 Firebase Spark 專案設定（<code>VITE_FIREBASE_*</code>）後即可正式啟用。
    </div>

    <template v-else>
      <form class="wuc-comment-form" @submit.prevent="submitComment">
        <textarea
          v-model="text"
          rows="3"
          maxlength="800"
          :placeholder="user ? `以 ${user.displayName || user.email} 身分留言...` : '以匿名訪客身分留言（將附帶 IP 與指紋雜湊）...'"
        />
        <div class="wuc-comment-form-foot">
          <span v-if="!user && fpPreview" class="wuc-fp-note">
            將記錄：{{ fpPreview.ipMasked }} · #{{ fpPreview.fpHash.slice(0, 6) }} · {{ fpPreview.device }}
          </span>
          <span v-else-if="user" class="wuc-fp-note">
            已驗證 Google 帳號身分
          </span>
          <button class="wuc-primary-btn" type="submit" :disabled="submitting">
            {{ submitting ? '送出中...' : '送出留言' }}
          </button>
        </div>
      </form>

      <p v-if="errorMsg" class="wuc-err">{{ errorMsg }}</p>
      <p v-if="successMsg" class="wuc-ok">{{ successMsg }}</p>

      <div v-if="comments.length === 0" class="wuc-empty-box">
        這頁還沒有留言，成為第一個打招呼的人吧！
      </div>

      <div class="wuc-comment-list">
        <article v-for="c in comments" :key="c.id" class="wuc-comment-card">
          <div class="wuc-comment-meta">
            <div class="wuc-comment-author">
              <img v-if="c.isVerified && c.authorPhoto" :src="c.authorPhoto" alt="" />
              <span v-else class="wuc-anon-dot">{{ c.isVerified ? 'G' : '#' }}</span>
              <strong>{{ c.authorName }}</strong>
              <span v-if="c.isVerified" class="wuc-verified-pill">Google 實名</span>
              <span v-else class="wuc-anon-pill">匿名指紋</span>
              <span v-if="isAdminUser(c.authorEmail)" class="wuc-admin-pill">站長</span>
            </div>
            <div class="wuc-comment-right">
              <span class="wuc-notice-time">{{ formatTime(c.createdAt) }}</span>
              <button
                v-if="isAdmin"
                class="wuc-action-link"
                type="button"
                @click="startReply(c)"
              >
                {{ replyingId === c.id ? '取消' : c.adminReply ? '編輯回覆' : '回覆' }}
              </button>
              <button
                v-if="canDelete(c)"
                class="wuc-del-btn"
                type="button"
                @click="removeComment(c.id)"
              >
                刪除
              </button>
            </div>
          </div>
          <p class="wuc-comment-text">{{ c.text }}</p>
          <div v-if="!c.isVerified" class="wuc-comment-fp">
            <span>IP：{{ isAdmin ? (c.ip || c.ipMasked) : (c.ipMasked || '隱藏') }}</span>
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

          <div v-if="isAdmin && replyingId === c.id" class="wuc-reply-box">
            <textarea
              v-model="replyText"
              rows="2"
              maxlength="500"
              placeholder="輸入站長回覆..."
            />
            <div class="wuc-reply-actions">
              <button class="wuc-primary-btn" type="button" :disabled="savingReply" @click="saveReply(c.id)">
                {{ savingReply ? '儲存中...' : '儲存回覆' }}
              </button>
            </div>
          </div>
        </article>
      </div>
    </template>
  </section>
</template>
