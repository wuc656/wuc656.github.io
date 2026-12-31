<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, watch } from 'vue'
import { useRoute } from 'vitepress'
import { loadFirebase, isFirebaseConfigured, type LoadedFirebase } from '../firebase'

const VIEW_TTL_MS = 24 * 60 * 60 * 1000

const route = useRoute()
const views = ref<number>(0)
const likes = ref<number>(0)
const hasLiked = ref(false)
const liking = ref(false)

const currentPath = computed(() => route.path || '/')

function docIdForPath(path: string): string {
  const clean = path.replace(/\/+$/, '') || '/'
  return encodeURIComponent(clean).replace(/%/g, '_') || 'home'
}

let fb: LoadedFirebase | null = null
let unmounted = false

function readLikedLocal(id: string): boolean {
  try {
    return localStorage.getItem(`wuc656_liked_${id}`) === '1'
  } catch {
    return false
  }
}

function shouldCountView(id: string): boolean {
  try {
    const raw = Number(localStorage.getItem(`wuc656_viewed_${id}`) || 0)
    return !raw || Date.now() - raw >= VIEW_TTL_MS
  } catch {
    return true
  }
}

async function trackAndFetch(path: string) {
  const id = docIdForPath(path)
  hasLiked.value = readLikedLocal(id)
  if (!fb) return
  const { db, firestoreMod } = fb
  const refDoc = firestoreMod.doc(db, 'page_stats', id)

  try {
    const snap = await firestoreMod.getDoc(refDoc)
    if (unmounted) return
    if (snap.exists()) {
      const d = snap.data() as { views?: number; likes?: number }
      views.value = typeof d.views === 'number' ? d.views : 0
      likes.value = typeof d.likes === 'number' ? d.likes : 0
    } else {
      views.value = 0
      likes.value = 0
    }
  } catch {
    // ignore read errors silently
  }

  if (shouldCountView(id)) {
    try {
      localStorage.setItem(`wuc656_viewed_${id}`, String(Date.now()))
    } catch {
      // ignore
    }
    views.value += 1
    try {
      await firestoreMod.setDoc(
        refDoc,
        {
          pagePath: path,
          views: firestoreMod.increment(1),
          likes: firestoreMod.increment(0),
          updatedAt: firestoreMod.serverTimestamp()
        },
        { merge: true }
      )
    } catch {
      // ignore write errors silently
    }
  }
}

async function handleLike() {
  if (hasLiked.value || liking.value || !isFirebaseConfigured) return
  liking.value = true
  try {
    if (!fb) fb = await loadFirebase()
    if (!fb) return
    const id = docIdForPath(currentPath.value)
    const { db, firestoreMod } = fb
    const refDoc = firestoreMod.doc(db, 'page_stats', id)
    await firestoreMod.setDoc(
      refDoc,
      {
        pagePath: currentPath.value,
        views: firestoreMod.increment(0),
        likes: firestoreMod.increment(1),
        updatedAt: firestoreMod.serverTimestamp()
      },
      { merge: true }
    )
    likes.value += 1
    hasLiked.value = true
    try {
      localStorage.setItem(`wuc656_liked_${id}`, '1')
    } catch {
      // ignore
    }
  } catch {
    // ignore
  } finally {
    liking.value = false
  }
}

onMounted(async () => {
  if (!isFirebaseConfigured) return
  try {
    fb = await loadFirebase()
    if (unmounted || !fb) return
    await trackAndFetch(currentPath.value)
  } catch {
    // ignore
  }
})

watch(currentPath, (next) => {
  if (fb) void trackAndFetch(next)
})

onUnmounted(() => {
  unmounted = true
})
</script>

<template>
  <div v-if="isFirebaseConfigured" class="wuc-stats-bar" aria-label="頁面互動統計">
    <div class="wuc-stats-info">
      <span class="wuc-stat-chip" title="本頁瀏覽次數">
        <span aria-hidden="true">👀</span>
        <strong>{{ views.toLocaleString() }}</strong> 次閱讀
      </span>
      <span class="wuc-stat-chip" title="本頁拍手數">
        <span aria-hidden="true">👏</span>
        <strong>{{ likes.toLocaleString() }}</strong> 個讚
      </span>
    </div>
    <button
      class="wuc-clap-btn"
      :class="{ 'is-liked': hasLiked }"
      type="button"
      :disabled="hasLiked || liking"
      @click="handleLike"
    >
      {{ hasLiked ? '已拍手 👏' : '👏 拍手鼓勵' }}
    </button>
  </div>
</template>
