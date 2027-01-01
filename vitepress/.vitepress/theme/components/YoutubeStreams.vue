<script setup lang="ts">
import { ref } from 'vue'
import { data } from '../youtube.data.mjs'

const PLAYLIST_ID = 'PL1i0DzFRRt0IeRAJ4S5QE3Uelx7Z2-wpi'
const PLAYLIST_URL = `https://www.youtube.com/playlist?list=${PLAYLIST_ID}`

const playingId = ref<string | null>(null)
const playPlaylist = ref(false)
const streams = data?.streams || []
</script>

<template>
  <section class="wuc-yt-wrap" aria-label="YouTube 最新直播影片">
    <div class="wuc-bento-card" style="margin-bottom: 14px;">
      <div class="wuc-bento-head" style="flex-wrap: wrap;">
        <span class="wuc-bento-icon" aria-hidden="true">📺</span>
        <h3>東東直播播放清單</h3>
        <a
          class="wuc-bento-head-link"
          :href="PLAYLIST_URL"
          target="_blank"
          rel="noopener noreferrer"
        >
          在 YouTube 開啟播放清單 →
        </a>
      </div>
      <div v-if="playPlaylist" class="wuc-yt-media">
        <iframe
          :src="`https://www.youtube-nocookie.com/embed/videoseries?list=${PLAYLIST_ID}&autoplay=1`"
          title="東東直播播放清單"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowfullscreen
        />
      </div>
      <div v-else class="wuc-export-row">
        <button type="button" class="wuc-primary-btn" @click="playPlaylist = true">
          ▶ 直接播放「東東直播」播放清單
        </button>
      </div>
    </div>

    <div v-if="streams.length === 0" class="wuc-bento-card">
      <p class="wuc-bento-muted" style="margin: 0;">
        目前建置環境無法即時取得 YouTube 直播清單，請直接前往頻道瀏覽最新直播。
      </p>
      <a
        class="wuc-bento-link"
        href="https://www.youtube.com/@wuc656/streams"
        target="_blank"
        rel="noopener noreferrer"
      >
        前往 @wuc656 直播頁面 →
      </a>
    </div>

    <div v-else class="wuc-yt-grid">
      <article v-for="v in streams" :key="v.id" class="wuc-bento-card wuc-yt-card">
        <div class="wuc-yt-media">
          <iframe
            v-if="playingId === v.id"
            :src="`https://www.youtube-nocookie.com/embed/${v.id}?autoplay=1`"
            :title="v.title"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowfullscreen
          />
          <button
            v-else
            type="button"
            class="wuc-yt-facade"
            :aria-label="`播放 ${v.title}`"
            @click="playingId = v.id"
          >
            <img :src="v.thumbnail" :alt="v.title" loading="lazy" width="480" height="270" />
            <span class="wuc-yt-play" aria-hidden="true">▶</span>
            <span v-if="v.isLive" class="wuc-yt-badge live">LIVE</span>
            <span v-else-if="v.duration" class="wuc-yt-badge">{{ v.duration }}</span>
          </button>
        </div>

        <h3 class="wuc-yt-title">
          <a :href="v.url" target="_blank" rel="noopener noreferrer">{{ v.title }}</a>
        </h3>
        <div class="wuc-post-meta">
          <span v-if="v.isLive" class="wuc-yt-live-text">直播中</span>
          <span v-else-if="v.publishedTime">{{ v.publishedTime }}</span>
          <span v-if="v.views">{{ v.views }}</span>
        </div>
      </article>
    </div>
  </section>
</template>
