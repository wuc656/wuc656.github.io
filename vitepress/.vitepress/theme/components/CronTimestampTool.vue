<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue'

const activeTab = ref<'cron' | 'timestamp'>('cron')
const copiedKey = ref('')

// Tab 1: Cron Parser (5-field: min hour dom month dow)
const cronInput = ref('0 9 * * 1')
const CRON_PRESETS = [
  { label: '每 5 分鐘', expr: '*/5 * * * *' },
  { label: '每小時整點', expr: '0 * * * *' },
  { label: '每日 00:00', expr: '0 0 * * *' },
  { label: '每週一 09:00', expr: '0 9 * * 1' },
  { label: '每月 1 號 00:00', expr: '0 0 1 * *' }
]

const WEEKDAY_NAMES = ['日', '一', '二', '三', '四', '五', '六']

function parseCronField(field: string, min: number, max: number): Set<number> | null {
  const result = new Set<number>()
  const parts = field.split(',')
  for (const part of parts) {
    const trimmed = part.trim()
    if (!trimmed) return null
    const stepSplit = trimmed.split('/')
    if (stepSplit.length > 2) return null
    const rangePart = stepSplit[0]
    const step = stepSplit.length === 2 ? Number(stepSplit[1]) : 1
    if (!Number.isInteger(step) || step <= 0) return null

    let start = min
    let end = max
    if (rangePart === '*') {
      // keep [min, max]
    } else if (rangePart.includes('-')) {
      const [s, e] = rangePart.split('-').map(Number)
      if (!Number.isInteger(s) || !Number.isInteger(e) || s < min || e > max || s > e) return null
      start = s
      end = e
    } else {
      const n = Number(rangePart)
      if (!Number.isInteger(n) || n < min || n > max) return null
      start = n
      end = stepSplit.length === 2 ? max : n
    }

    for (let i = start; i <= end; i += step) {
      result.add(i)
    }
  }
  return result.size > 0 ? result : null
}

function describeField(field: string, unit: string): string {
  if (field === '*') return `每${unit}`
  if (/^\*\/\d+$/.test(field)) return `每 ${field.slice(2)} ${unit}`
  return `${field} ${unit}`
}

const cronResult = computed(() => {
  const raw = cronInput.value.trim().replace(/\s+/g, ' ')
  const fields = raw.split(' ')
  if (fields.length !== 5) {
    return { error: '請輸入標準 5 欄 Cron 表達式（分 時 日 月 週）', desc: '', nextRuns: [] as Array<{ tw: string; utc: string }> }
  }
  const [fMin, fHour, fDom, fMon, fDow] = fields
  const mins = parseCronField(fMin, 0, 59)
  const hours = parseCronField(fHour, 0, 23)
  const doms = parseCronField(fDom, 1, 31)
  const mons = parseCronField(fMon, 1, 12)
  const dows = parseCronField(fDow === '7' ? '0' : fDow, 0, 6)
  if (!mins || !hours || !doms || !mons || !dows) {
    return { error: 'Cron 欄位數值或格式不正確', desc: '', nextRuns: [] as Array<{ tw: string; utc: string }> }
  }

  let desc = ''
  if (fMon === '*' && fDom === '*' && fDow === '*') {
    if (fHour === '*' && /^\*\/\d+$/.test(fMin)) desc = `每 ${fMin.slice(2)} 分鐘執行一次`
    else if (fHour === '*' && /^\d+$/.test(fMin)) desc = `每小時的第 ${fMin} 分執行`
    else if (/^\d+$/.test(fHour) && /^\d+$/.test(fMin)) desc = `每日 ${fHour.padStart(2, '0')}:${fMin.padStart(2, '0')} 執行`
  } else if (fMon === '*' && fDom === '*' && /^[0-6]$/.test(fDow) && /^\d+$/.test(fHour) && /^\d+$/.test(fMin)) {
    desc = `每週${WEEKDAY_NAMES[Number(fDow)]} ${fHour.padStart(2, '0')}:${fMin.padStart(2, '0')} 執行`
  } else if (fMon === '*' && /^\d+$/.test(fDom) && fDow === '*' && /^\d+$/.test(fHour) && /^\d+$/.test(fMin)) {
    desc = `每月 ${fDom} 號 ${fHour.padStart(2, '0')}:${fMin.padStart(2, '0')} 執行`
  }
  if (!desc) {
    desc = `${describeField(fMon, '月')} · ${describeField(fDom, '日')} · 週 ${fDow} · ${describeField(fHour, '時')} · ${describeField(fMin, '分')}`
  }

  const nextRuns: Array<{ tw: string; utc: string }> = []
  const cursor = new Date()
  cursor.setSeconds(0, 0)
  cursor.setMinutes(cursor.getMinutes() + 1)
  const limit = 525600 // search up to 1 year in minutes
  for (let i = 0; i < limit && nextRuns.length < 5; i++) {
    const m = cursor.getMonth() + 1
    const dom = cursor.getDate()
    const dow = cursor.getDay()
    const h = cursor.getHours()
    const min = cursor.getMinutes()
    if (mons.has(m) && doms.has(dom) && dows.has(dow) && hours.has(h) && mins.has(min)) {
      nextRuns.push({
        tw: cursor.toLocaleString('zh-TW', {
          timeZone: 'Asia/Taipei',
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
          weekday: 'short'
        }),
        utc: cursor.toISOString().replace('T', ' ').slice(0, 16) + ' UTC'
      })
    }
    cursor.setMinutes(cursor.getMinutes() + 1)
  }

  return { error: '', desc, nextRuns }
})

// Tab 2: Unix Timestamp Converter
const nowSec = ref(Math.floor(Date.now() / 1000))
const tsInput = ref(String(Math.floor(Date.now() / 1000)))
const dtInput = ref('')
let timer: ReturnType<typeof setInterval> | null = null

onMounted(() => {
  const now = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  dtInput.value = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}`
  timer = setInterval(() => {
    nowSec.value = Math.floor(Date.now() / 1000)
  }, 1000)
})

onUnmounted(() => {
  if (timer) clearInterval(timer)
})

const tsResult = computed(() => {
  const raw = tsInput.value.trim()
  if (!raw) return null
  const num = Number(raw)
  if (!Number.isFinite(num)) return { error: '請輸入有效的數字時間戳' }
  const isMs = Math.abs(num) >= 1e12
  const d = new Date(isMs ? num : num * 1000)
  if (Number.isNaN(d.getTime())) return { error: '時間戳超出有效範圍' }
  return {
    unit: isMs ? '毫秒 (ms)' : '秒 (s)',
    tw: d.toLocaleString('zh-TW', {
      timeZone: 'Asia/Taipei',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    }),
    iso: d.toISOString()
  }
})

const dtResult = computed(() => {
  if (!dtInput.value) return null
  const d = new Date(dtInput.value)
  if (Number.isNaN(d.getTime())) return null
  return {
    sec: Math.floor(d.getTime() / 1000),
    ms: d.getTime()
  }
})

async function copyText(key: string, val: string | number) {
  try {
    await navigator.clipboard.writeText(String(val))
    copiedKey.value = key
    setTimeout(() => {
      if (copiedKey.value === key) copiedKey.value = ''
    }, 2000)
  } catch {
    // ignore
  }
}
</script>

<template>
  <section class="wuc-tool-wrap" aria-label="Cron 排程解析與 Unix 時間戳換算工具">
    <div class="wuc-filter-pills" role="tablist" aria-label="工具切換">
      <button
        type="button"
        role="tab"
        class="wuc-pill-btn"
        :class="{ active: activeTab === 'cron' }"
        :aria-selected="activeTab === 'cron'"
        @click="activeTab = 'cron'"
      >
        Cron 排程解析
      </button>
      <button
        type="button"
        role="tab"
        class="wuc-pill-btn"
        :class="{ active: activeTab === 'timestamp' }"
        :aria-selected="activeTab === 'timestamp'"
        @click="activeTab = 'timestamp'"
      >
        Unix 時間戳換算
      </button>
    </div>

    <!-- Tab 1: Cron Parser -->
    <div v-show="activeTab === 'cron'" class="wuc-bento-card">
      <div class="wuc-tool-controls">
        <label class="wuc-tool-field" style="flex: 1; min-width: 220px;">
          <span>Cron 表達式</span>
          <input v-model="cronInput" type="text" placeholder="分 時 日 月 週（例：0 9 * * 1）" />
        </label>
        <button type="button" class="wuc-copy-btn" @click="copyText('cron', cronInput)">
          {{ copiedKey === 'cron' ? '已複製 ✓' : '複製' }}
        </button>
      </div>

      <div class="wuc-motd-formats">
        <button
          v-for="p in CRON_PRESETS"
          :key="p.expr"
          type="button"
          class="wuc-copy-btn"
          @click="cronInput = p.expr"
        >
          {{ p.label }}
        </button>
      </div>

      <p v-if="cronResult.error" class="wuc-err">{{ cronResult.error }}</p>
      <template v-else>
        <div class="wuc-post-meta">
          <strong>{{ cronResult.desc }}</strong>
        </div>
        <div class="wuc-table-wrap">
          <table class="wuc-stats-table">
            <thead>
              <tr>
                <th>#</th>
                <th>台灣時間 (Asia/Taipei)</th>
                <th>UTC 時間</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(run, idx) in cronResult.nextRuns" :key="run.utc">
                <td>{{ idx + 1 }}</td>
                <td>{{ run.tw }}</td>
                <td><code>{{ run.utc }}</code></td>
              </tr>
            </tbody>
          </table>
        </div>
      </template>
    </div>

    <!-- Tab 2: Timestamp Converter -->
    <div v-show="activeTab === 'timestamp'" class="wuc-tool-wrap" style="margin-top: 0;">
      <div class="wuc-bento-card">
        <div class="wuc-bento-head">
          <h3>目前時間</h3>
          <span class="wuc-copy-inline" style="margin-left: auto;">
            <code>{{ nowSec }}</code>
            <button type="button" class="wuc-copy-btn" @click="copyText('now', nowSec)">
              {{ copiedKey === 'now' ? '已複製 ✓' : '複製秒' }}
            </button>
          </span>
        </div>
      </div>

      <div class="wuc-tool-grid">
        <div class="wuc-bento-card">
          <h3>時間戳 → 日期時間</h3>
          <input v-model="tsInput" type="text" class="wuc-tool-textarea" placeholder="輸入 10 位秒或 13 位毫秒" />
          <p v-if="tsResult?.error" class="wuc-err">{{ tsResult.error }}</p>
          <div v-else-if="tsResult" style="display: flex; flex-direction: column; gap: 6px; font-size: 13px;">
            <div>辨識單位：<strong>{{ tsResult.unit }}</strong></div>
            <div>台灣時間：<code>{{ tsResult.tw }}</code></div>
            <div>ISO / UTC：<code>{{ tsResult.iso }}</code></div>
          </div>
        </div>

        <div class="wuc-bento-card">
          <h3>日期時間 → 時間戳</h3>
          <input v-model="dtInput" type="datetime-local" class="wuc-tool-textarea" />
          <div v-if="dtResult" style="display: flex; flex-direction: column; gap: 8px; font-size: 13px;">
            <div class="wuc-copy-inline">
              <span>秒：<code>{{ dtResult.sec }}</code></span>
              <button type="button" class="wuc-copy-btn" @click="copyText('dtsec', dtResult.sec)">
                {{ copiedKey === 'dtsec' ? '已複製 ✓' : '複製' }}
              </button>
            </div>
            <div class="wuc-copy-inline">
              <span>毫秒：<code>{{ dtResult.ms }}</code></span>
              <button type="button" class="wuc-copy-btn" @click="copyText('dtms', dtResult.ms)">
                {{ copiedKey === 'dtms' ? '已複製 ✓' : '複製' }}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>
