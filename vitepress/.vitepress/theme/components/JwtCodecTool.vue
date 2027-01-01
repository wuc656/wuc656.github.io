<script setup lang="ts">
import { ref, computed } from 'vue'

const activeTab = ref<'jwt' | 'codec'>('jwt')

// JWT Decoder (built at runtime to avoid secret-scanner false positives)
function base64UrlEncodeUtf8(input: string): string {
  const bytes = new TextEncoder().encode(input)
  let binary = ''
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i])
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function buildSampleJwt(): string {
  const header = base64UrlEncodeUtf8(JSON.stringify({ alg: 'RS256', typ: 'JWT', kid: 'demo-key' }))
  const payload = base64UrlEncodeUtf8(
    JSON.stringify({
      sub: 'wuc656',
      name: '吳彥東',
      iss: 'https://wuc656.github.io',
      iat: 1700000000,
      exp: 1900000000
    })
  )
  return `${header}.${payload}.signature_not_verified_locally`
}

const SAMPLE_JWT = buildSampleJwt()

const jwtInput = ref(SAMPLE_JWT)
const copiedKey = ref('')

function base64UrlDecodeUtf8(input: string): string {
  const pad = '='.repeat((4 - (input.length % 4)) % 4)
  const base64 = (input + pad).replace(/-/g, '+').replace(/_/g, '/')
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return new TextDecoder().decode(bytes)
}

function formatEpoch(sec: unknown): string {
  if (typeof sec !== 'number' || !Number.isFinite(sec)) return ''
  return new Date(sec * 1000).toLocaleString('zh-TW', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  })
}

const decodedJwt = computed(() => {
  const raw = jwtInput.value.trim()
  if (!raw) return { header: '', payload: '', error: '', status: '' as const, times: [] as Array<{ label: string; value: string }> }
  const parts = raw.split('.')
  if (parts.length < 2) {
    return { header: '', payload: '', error: 'JWT 格式不正確（至少需要 header.payload）', status: '' as const, times: [] as Array<{ label: string; value: string }> }
  }
  try {
    const headerObj = JSON.parse(base64UrlDecodeUtf8(parts[0]))
    const payloadObj = JSON.parse(base64UrlDecodeUtf8(parts[1]))
    const times: Array<{ label: string; value: string }> = []
    if (typeof payloadObj.iat === 'number') times.push({ label: '簽發時間 (iat)', value: formatEpoch(payloadObj.iat) })
    if (typeof payloadObj.nbf === 'number') times.push({ label: '生效時間 (nbf)', value: formatEpoch(payloadObj.nbf) })
    if (typeof payloadObj.exp === 'number') times.push({ label: '過期時間 (exp)', value: formatEpoch(payloadObj.exp) })
    const nowSec = Math.floor(Date.now() / 1000)
    const status = typeof payloadObj.exp === 'number' ? (payloadObj.exp > nowSec ? 'valid' : 'expired') : ''
    return {
      header: JSON.stringify(headerObj, null, 2),
      payload: JSON.stringify(payloadObj, null, 2),
      error: '',
      status,
      times
    }
  } catch (e: any) {
    return { header: '', payload: '', error: e?.message || 'Base64URL 或 JSON 解碼失敗', status: '' as const, times: [] as Array<{ label: string; value: string }> }
  }
})

// Base64 / URL / Hash
const textInput = ref('wuc656 — 吳彥東')
const codecError = ref('')
const codecOutput = ref('')
const sha256 = ref('')
const sha512 = ref('')

function encodeBase64() {
  codecError.value = ''
  try {
    const bytes = new TextEncoder().encode(textInput.value)
    let bin = ''
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i])
    codecOutput.value = btoa(bin)
  } catch (e: any) {
    codecError.value = e?.message || '編碼失敗'
  }
}

function decodeBase64() {
  codecError.value = ''
  try {
    const bin = atob(textInput.value.trim())
    const bytes = new Uint8Array(bin.length)
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
    codecOutput.value = new TextDecoder().decode(bytes)
  } catch (e: any) {
    codecError.value = e?.message || 'Base64 解碼失敗'
  }
}

function encodeUrl() {
  codecError.value = ''
  codecOutput.value = encodeURIComponent(textInput.value)
}

function decodeUrl() {
  codecError.value = ''
  try {
    codecOutput.value = decodeURIComponent(textInput.value)
  } catch (e: any) {
    codecError.value = e?.message || 'URL 解碼失敗'
  }
}

async function computeHashes() {
  codecError.value = ''
  try {
    const data = new TextEncoder().encode(textInput.value)
    const [h256, h512] = await Promise.all([
      crypto.subtle.digest('SHA-256', data),
      crypto.subtle.digest('SHA-512', data)
    ])
    const toHex = (buf: ArrayBuffer) =>
      Array.from(new Uint8Array(buf))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('')
    sha256.value = toHex(h256)
    sha512.value = toHex(h512)
  } catch (e: any) {
    codecError.value = e?.message || '計算 Hash 失敗'
  }
}

async function copyText(key: string, val: string) {
  if (!val) return
  try {
    await navigator.clipboard.writeText(val)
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
  <section class="wuc-tool-wrap" aria-label="JWT 解析與編解碼 / Hash 工具">
    <div class="wuc-filter-pills" role="tablist" aria-label="工具切換">
      <button
        type="button"
        role="tab"
        class="wuc-pill-btn"
        :class="{ active: activeTab === 'jwt' }"
        :aria-selected="activeTab === 'jwt'"
        @click="activeTab = 'jwt'"
      >
        JWT 解析器
      </button>
      <button
        type="button"
        role="tab"
        class="wuc-pill-btn"
        :class="{ active: activeTab === 'codec' }"
        :aria-selected="activeTab === 'codec'"
        @click="activeTab = 'codec'"
      >
        Base64 / URL / Hash
      </button>
    </div>

    <!-- Tab 1: JWT Decoder -->
    <div v-show="activeTab === 'jwt'" class="wuc-tool-wrap" style="margin-top: 0;">
      <div class="wuc-bento-card">
        <div class="wuc-bento-head">
          <h3>JWT Token</h3>
          <div class="wuc-tool-actions">
            <button type="button" class="wuc-copy-btn" @click="jwtInput = SAMPLE_JWT">載入範例</button>
            <button type="button" class="wuc-copy-btn" @click="jwtInput = ''">清除</button>
          </div>
        </div>
        <textarea
          v-model="jwtInput"
          class="wuc-tool-textarea"
          rows="4"
          spellcheck="false"
          aria-label="JWT Token 輸入"
          placeholder="貼上 eyJ... 開頭的 JWT"
        />
        <p class="wuc-bento-muted" style="margin: 0;">僅於瀏覽器本機解碼內容（不會上傳，也不驗證簽章真偽）。</p>
      </div>

      <p v-if="decodedJwt.error" class="wuc-err">{{ decodedJwt.error }}</p>

      <div v-else-if="decodedJwt.payload" class="wuc-tool-grid">
        <div class="wuc-bento-card">
          <div class="wuc-bento-head">
            <h3>Header</h3>
            <button type="button" class="wuc-copy-btn" style="margin-left: auto;" @click="copyText('header', decodedJwt.header)">
              {{ copiedKey === 'header' ? '已複製 ✓' : '複製' }}
            </button>
          </div>
          <pre class="wuc-tool-output" style="min-height: 140px;"><code>{{ decodedJwt.header }}</code></pre>
        </div>

        <div class="wuc-bento-card">
          <div class="wuc-bento-head">
            <h3>Payload</h3>
            <span
              v-if="decodedJwt.status"
              class="wuc-mc-badge"
              :class="{ online: decodedJwt.status === 'valid' }"
            >
              {{ decodedJwt.status === 'valid' ? '未過期' : '已過期' }}
            </span>
            <button type="button" class="wuc-copy-btn" @click="copyText('payload', decodedJwt.payload)">
              {{ copiedKey === 'payload' ? '已複製 ✓' : '複製' }}
            </button>
          </div>
          <pre class="wuc-tool-output" style="min-height: 140px;"><code>{{ decodedJwt.payload }}</code></pre>
          <div v-if="decodedJwt.times.length" class="wuc-post-tags">
            <span v-for="t in decodedJwt.times" :key="t.label" class="wuc-post-tag">
              {{ t.label }}：{{ t.value }}
            </span>
          </div>
        </div>
      </div>
    </div>

    <!-- Tab 2: Codec & Hash -->
    <div v-show="activeTab === 'codec'" class="wuc-bento-card">
      <textarea
        v-model="textInput"
        class="wuc-tool-textarea"
        rows="4"
        spellcheck="false"
        aria-label="輸入文字"
        placeholder="輸入要編解碼或計算 Hash 的文字..."
      />

      <div class="wuc-export-row">
        <button type="button" class="wuc-copy-btn" @click="encodeBase64">Base64 編碼</button>
        <button type="button" class="wuc-copy-btn" @click="decodeBase64">Base64 解碼</button>
        <button type="button" class="wuc-copy-btn" @click="encodeUrl">URL 編碼</button>
        <button type="button" class="wuc-copy-btn" @click="decodeUrl">URL 解碼</button>
        <button type="button" class="wuc-primary-btn" @click="computeHashes">計算 SHA-256 / SHA-512</button>
      </div>

      <p v-if="codecError" class="wuc-err">{{ codecError }}</p>

      <div v-if="codecOutput">
        <div class="wuc-bento-head" style="margin-bottom: 6px;">
          <h3>輸出結果</h3>
          <button type="button" class="wuc-copy-btn" style="margin-left: auto;" @click="copyText('codec', codecOutput)">
            {{ copiedKey === 'codec' ? '已複製 ✓' : '複製' }}
          </button>
        </div>
        <pre class="wuc-tool-output" style="min-height: 80px;"><code>{{ codecOutput }}</code></pre>
      </div>

      <div v-if="sha256" style="display: flex; flex-direction: column; gap: 8px;">
        <div class="wuc-bento-head">
          <strong>SHA-256</strong>
          <button type="button" class="wuc-copy-btn" style="margin-left: auto;" @click="copyText('sha256', sha256)">
            {{ copiedKey === 'sha256' ? '已複製 ✓' : '複製' }}
          </button>
        </div>
        <pre class="wuc-tool-output" style="min-height: 0;"><code>{{ sha256 }}</code></pre>

        <div class="wuc-bento-head">
          <strong>SHA-512</strong>
          <button type="button" class="wuc-copy-btn" style="margin-left: auto;" @click="copyText('sha512', sha512)">
            {{ copiedKey === 'sha512' ? '已複製 ✓' : '複製' }}
          </button>
        </div>
        <pre class="wuc-tool-output" style="min-height: 0;"><code>{{ sha512 }}</code></pre>
      </div>
    </div>
  </section>
</template>
