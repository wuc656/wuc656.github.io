<script setup lang="ts">
import { ref, computed } from 'vue'

const activeTab = ref<'status' | 'motd'>('status')

// Server Status Query
const serverHost = ref('wuc656.com')
const querying = ref(false)
const queryError = ref('')
const serverData = ref<{
  host: string
  online: boolean
  playersOnline: number
  playersMax: number
  version: string
  icon: string
  motdLines: string[]
} | null>(null)

async function queryServer(customHost?: string) {
  const host = (customHost ?? serverHost.value).trim()
  if (!host) return
  serverHost.value = host
  querying.value = true
  queryError.value = ''
  try {
    const res = await fetch(`https://api.mcsrvstat.us/3/${encodeURIComponent(host)}`)
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const data = await res.json()
    serverData.value = {
      host,
      online: Boolean(data.online),
      playersOnline: data.players?.online ?? 0,
      playersMax: data.players?.max ?? 0,
      version: data.version || '',
      icon: typeof data.icon === 'string' && data.icon.startsWith('data:image/') ? data.icon : '',
      motdLines: Array.isArray(data.motd?.clean) ? data.motd.clean : []
    }
  } catch (e: any) {
    queryError.value = `查詢失敗：${e?.message || '網路異常'}`
    serverData.value = null
  } finally {
    querying.value = false
  }
}

// MOTD Color Editor (safe span rendering, zero v-html)
const motdInput = ref('§c§l東東的創世神伺服器 §7[1.12.2+]\n§a歡迎加入 §f§nwuc656.com')
const motdRef = ref<HTMLTextAreaElement | null>(null)
const copiedType = ref<'section' | 'unicode' | ''>('')

const MC_COLORS = [
  { code: '0', name: '黑', hex: '#000000' },
  { code: '1', name: '深藍', hex: '#0000AA' },
  { code: '2', name: '深綠', hex: '#00AA00' },
  { code: '3', name: '深青', hex: '#00AAAA' },
  { code: '4', name: '深紅', hex: '#AA0000' },
  { code: '5', name: '紫', hex: '#AA00AA' },
  { code: '6', name: '金', hex: '#FFAA00' },
  { code: '7', name: '灰', hex: '#AAAAAA' },
  { code: '8', name: '深灰', hex: '#555555' },
  { code: '9', name: '藍', hex: '#5555FF' },
  { code: 'a', name: '亮綠', hex: '#55FF55' },
  { code: 'b', name: '天藍', hex: '#55FFFF' },
  { code: 'c', name: '亮紅', hex: '#FF5555' },
  { code: 'd', name: '粉紫', hex: '#FF55FF' },
  { code: 'e', name: '黃', hex: '#FFFF55' },
  { code: 'f', name: '白', hex: '#FFFFFF' }
]

const MC_FORMATS = [
  { code: 'l', label: '粗體' },
  { code: 'o', label: '斜體' },
  { code: 'n', label: '底線' },
  { code: 'm', label: '刪除線' },
  { code: 'r', label: '重置' }
]

const COLOR_MAP: Record<string, string> = Object.fromEntries(MC_COLORS.map((c) => [c.code, c.hex]))

interface StyledSegment {
  text: string
  style: Record<string, string>
}

const motdPreviewLines = computed<StyledSegment[][]>(() => {
  const rawLines = motdInput.value.split('\n').slice(0, 2)
  return rawLines.map((line) => {
    const segments: StyledSegment[] = []
    let color = '#AAAAAA'
    let bold = false
    let italic = false
    let underline = false
    let strike = false
    let buf = ''

    const flush = () => {
      if (!buf) return
      const deco: string[] = []
      if (underline) deco.push('underline')
      if (strike) deco.push('line-through')
      segments.push({
        text: buf,
        style: {
          color,
          fontWeight: bold ? '700' : '400',
          fontStyle: italic ? 'italic' : 'normal',
          textDecoration: deco.length ? deco.join(' ') : 'none'
        }
      })
      buf = ''
    }

    for (let i = 0; i < line.length; i++) {
      const ch = line[i]
      if ((ch === '§' || ch === '&') && i + 1 < line.length) {
        const next = line[i + 1].toLowerCase()
        if (COLOR_MAP[next]) {
          flush()
          color = COLOR_MAP[next]
          bold = false
          italic = false
          underline = false
          strike = false
          i++
          continue
        }
        if (next === 'l') { flush(); bold = true; i++; continue }
        if (next === 'o') { flush(); italic = true; i++; continue }
        if (next === 'n') { flush(); underline = true; i++; continue }
        if (next === 'm') { flush(); strike = true; i++; continue }
        if (next === 'r') {
          flush()
          color = '#AAAAAA'
          bold = false
          italic = false
          underline = false
          strike = false
          i++
          continue
        }
      }
      buf += ch
    }
    flush()
    return segments
  })
})

function insertCode(code: string) {
  const token = `§${code}`
  const el = motdRef.value
  if (!el) {
    motdInput.value += token
    return
  }
  const start = el.selectionStart ?? motdInput.value.length
  const end = el.selectionEnd ?? start
  motdInput.value = motdInput.value.slice(0, start) + token + motdInput.value.slice(end)
  requestAnimationFrame(() => {
    el.focus()
    el.setSelectionRange(start + token.length, start + token.length)
  })
}

async function copyMotd(mode: 'section' | 'unicode') {
  const text =
    mode === 'section'
      ? motdInput.value.replace(/&([0-9a-flmnor])/gi, '§$1')
      : motdInput.value
          .replace(/&([0-9a-flmnor])/gi, '§$1')
          .replace(/§/g, '\\u00a7')
          .replace(/\n/g, '\\n')
  try {
    await navigator.clipboard.writeText(text)
    copiedType.value = mode
    setTimeout(() => {
      copiedType.value = ''
    }, 2000)
  } catch {
    // ignore
  }
}
</script>

<template>
  <section class="wuc-tool-wrap" aria-label="Minecraft 伺服器查詢與 MOTD 編輯器">
    <div class="wuc-filter-pills" role="tablist" aria-label="Minecraft 工具切換">
      <button
        type="button"
        role="tab"
        class="wuc-pill-btn"
        :class="{ active: activeTab === 'status' }"
        :aria-selected="activeTab === 'status'"
        @click="activeTab = 'status'"
      >
        伺服器狀態查詢
      </button>
      <button
        type="button"
        role="tab"
        class="wuc-pill-btn"
        :class="{ active: activeTab === 'motd' }"
        :aria-selected="activeTab === 'motd'"
        @click="activeTab = 'motd'"
      >
        MOTD 色碼編輯器
      </button>
    </div>

    <!-- Tab 1: Server Status -->
    <div v-show="activeTab === 'status'" class="wuc-bento-card">
      <form class="wuc-tool-controls" @submit.prevent="queryServer()">
        <label class="wuc-tool-field" style="flex: 1; min-width: 200px;">
          <span>伺服器位址</span>
          <input v-model="serverHost" type="text" placeholder="例如 wuc656.com" />
        </label>
        <button type="submit" class="wuc-primary-btn" :disabled="querying">
          {{ querying ? '查詢中...' : '查詢狀態' }}
        </button>
        <button type="button" class="wuc-copy-btn" @click="queryServer('wuc656.com')">
          查 wuc656.com
        </button>
      </form>

      <p v-if="queryError" class="wuc-err">{{ queryError }}</p>

      <div v-if="serverData" class="wuc-mc-result">
        <div class="wuc-mc-result-head">
          <img
            v-if="serverData.icon"
            :src="serverData.icon"
            width="48"
            height="48"
            alt="伺服器圖示"
          />
          <div>
            <strong>{{ serverData.host }}</strong>
            <div class="wuc-post-meta">
              <span class="wuc-mc-badge" :class="{ online: serverData.online }">
                {{ serverData.online ? '線上' : '離線 / 無法連線' }}
              </span>
              <span v-if="serverData.online">人數：{{ serverData.playersOnline }} / {{ serverData.playersMax }}</span>
              <span v-if="serverData.version">版本：{{ serverData.version }}</span>
            </div>
          </div>
        </div>
        <div v-if="serverData.motdLines.length" class="wuc-motd-preview">
          <div v-for="(line, i) in serverData.motdLines" :key="i">{{ line }}</div>
        </div>
      </div>
    </div>

    <!-- Tab 2: MOTD Color Editor -->
    <div v-show="activeTab === 'motd'" class="wuc-bento-card">
      <div class="wuc-motd-palette" aria-label="Minecraft 色碼按鈕">
        <button
          v-for="c in MC_COLORS"
          :key="c.code"
          type="button"
          class="wuc-color-btn"
          :title="`§${c.code} ${c.name}`"
          @click="insertCode(c.code)"
        >
          <span class="wuc-color-dot" :style="{ background: c.hex }" aria-hidden="true" />
          §{{ c.code }}
        </button>
      </div>

      <div class="wuc-motd-formats" aria-label="Minecraft 格式按鈕">
        <button
          v-for="f in MC_FORMATS"
          :key="f.code"
          type="button"
          class="wuc-copy-btn"
          @click="insertCode(f.code)"
        >
          §{{ f.code }} {{ f.label }}
        </button>
      </div>

      <textarea
        ref="motdRef"
        v-model="motdInput"
        class="wuc-tool-textarea"
        rows="3"
        aria-label="MOTD 原始文字（支援 § 或 & 色碼）"
        placeholder="輸入兩行 MOTD，支援 § 或 & 色碼..."
      />

      <div>
        <div class="wuc-bento-muted" style="margin-bottom: 6px;">伺服器列表即時預覽（最多 2 行）</div>
        <div class="wuc-motd-preview">
          <div v-for="(line, li) in motdPreviewLines" :key="li" class="wuc-motd-line">
            <span v-for="(seg, si) in line" :key="si" :style="seg.style">{{ seg.text }}</span>
            <span v-if="line.length === 0">&nbsp;</span>
          </div>
        </div>
      </div>

      <div class="wuc-export-row">
        <button type="button" class="wuc-primary-btn" @click="copyMotd('section')">
          {{ copiedType === 'section' ? '已複製 § 格式 ✓' : '複製 § 格式' }}
        </button>
        <button type="button" class="wuc-auth-btn" @click="copyMotd('unicode')">
          {{ copiedType === 'unicode' ? '已複製 \\u00a7 格式 ✓' : '複製 server.properties (\\u00a7) 格式' }}
        </button>
      </div>
    </div>
  </section>
</template>
