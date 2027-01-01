<script setup lang="ts">
import { ref, computed } from 'vue'
import { data as posts } from '../posts.data.mjs'

const selectedTag = ref('全部')

const allTags = computed(() => {
  const set = new Set<string>()
  for (const p of posts) {
    for (const t of p.tags || []) set.add(t)
  }
  return ['全部', ...Array.from(set)]
})

const filteredPosts = computed(() => {
  if (selectedTag.value === '全部') return posts
  return posts.filter((p) => (p.tags || []).includes(selectedTag.value))
})
</script>

<template>
  <section class="wuc-posts-wrap" aria-label="技術文章列表">
    <div class="wuc-posts-toolbar">
      <div class="wuc-filter-pills" role="group" aria-label="依標籤篩選">
        <button
          v-for="tag in allTags"
          :key="tag"
          type="button"
          class="wuc-pill-btn"
          :class="{ active: selectedTag === tag }"
          @click="selectedTag = tag"
        >
          {{ tag }}
        </button>
      </div>
      <a class="wuc-bento-head-link" href="/feed.xml" target="_blank" rel="noopener noreferrer">
        RSS 訂閱 →
      </a>
    </div>

    <div v-if="filteredPosts.length === 0" class="wuc-empty-box">
      目前沒有符合此標籤的文章。
    </div>

    <div v-else class="wuc-post-list">
      <article v-for="post in filteredPosts" :key="post.url" class="wuc-bento-card wuc-post-card">
        <div class="wuc-post-meta">
          <time v-if="post.date" :datetime="post.date">{{ post.date }}</time>
          <span>約 {{ post.readingMinutes }} 分鐘閱讀</span>
        </div>
        <h2>
          <a :href="post.url">{{ post.title }}</a>
        </h2>
        <p v-if="post.description" class="wuc-post-desc">{{ post.description }}</p>
        <div v-if="post.tags?.length" class="wuc-post-tags">
          <span v-for="t in post.tags" :key="t" class="wuc-post-tag">#{{ t }}</span>
        </div>
      </article>
    </div>
  </section>
</template>
