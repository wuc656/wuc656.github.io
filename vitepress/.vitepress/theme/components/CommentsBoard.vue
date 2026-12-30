<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, watch } from 'vue'
import { useRoute } from 'vitepress'
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User
} from 'firebase/auth'
import {
  collection,
  query,
  where,
  orderBy,
  limit,
  onSnapshot,
  addDoc,
  deleteDoc,
  doc,
  serverTimestamp,
  type Unsubscribe
} from 'firebase/firestore'
import {
  auth,
  db,
  googleProvider,
  isFirebaseConfigured,
  isAdminUser,
  getVisitorFingerprint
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
  createdAt?: any
}

const route = useRoute()
const user = ref<User | null>(null)
const comments = ref<CommentItem[]>([])
const text = ref('')
const submitting = ref(false)
const errorMsg = ref('')
const successMsg = ref('')
const fpPreview = ref<{ ip: string; ipMasked: string; fpHash: string; device: string } | null>(null)

const isAdmin = computed(() => isAdminUser(user.value?.email))
const currentPath = computed(() => route.path || '/')

let unsubAuth: Unsubscribe | null = null
let unsubComments: Unsubscribe | null = null

function subscribeComments(path: string) {
  unsubComments?.()
  if (!db) return
  const q = query(
    collection(db, 'comments'),
    where('pagePath', '==', path),
    orderBy('createdAt', 'desc'),
    limit(50)
  )
  unsubComments = onSnapshot(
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

onMounted(async () => {
  if (auth) {
    unsubAuth = onAuthStateChanged(auth, (u) => {
      user.value = u
    })
  }
  subscribeComments(currentPath.value)
  fpPreview.value = await getVisitorFingerprint()
})

watch(currentPath, (next) => {
  subscribeComments(next)
})

onUnmounted(() => {
  unsubAuth?.()
  unsubComments?.()
})

async function handleSignIn() {
  if (!auth || !googleProvider) return
  errorMsg.value = ''
  try {
    await signInWithPopup(auth, googleProvider)
  } catch (e: any) {
    errorMsg.value = e?.message || 'Google 登入失敗'
  }
}

async function handleSignOut() {
  if (!auth) return
  await signOut(auth)
}

async function submitComment() {
  if (!db) return
  const content = text.value.trim()
  if (!content) {
    errorMsg.value = '請輸入留言內容'
    return
  }
  submitting.value = true
  errorMsg.value = ''
  successMsg.value = ''
  try {
    if (user.value) {
      await addDoc(collection(db, 'comments'), {
        pagePath: currentPath.value,
        text: content,
        isVerified: true,
        authorName: user.value.displayName || user.value.email?.split('@')[0] || 'Google 使用者',
        authorPhoto: user.value.photoURL || '',
        authorEmail: user.value.email || '',
        authorUid: user.value.uid,
        createdAt: serverTimestamp()
      })
    } else {
      const fp = fpPreview.value || (await getVisitorFingerprint())
      fpPreview.value = fp
      await addDoc(collection(db, 'comments'), {
        pagePath: currentPath.value,
        text: content,
        isVerified: false,
        authorName: `訪客 #${fp.fpHash.slice(0, 6)}`,
        ip: fp.ip,
        ipMasked: fp.ipMasked,
        fpHash: fp.fpHash,
        device: fp.device,
        createdAt: serverTimestamp()
      })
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

async function removeComment(id: string) {
  if (!db) return
  try {
    await deleteDoc(doc(db, 'comments', id))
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
  <section class="wuc-comments" aria-label="留言板">
    <div class="wuc-comments-head">
      <div>
        <h3>留言與交流</h3>
        <p>
          登入 Google 可使用<strong>實名留言</strong>；未登入則會記錄 IP 與裝置指紋雜湊作為匿名紀錄。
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
        </article>
      </div>
    </template>
  </section>
</template>
