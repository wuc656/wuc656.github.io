import { buildPushPayload, type PushSubscription, type VapidKeys } from '@block65/webcrypto-web-push'

export interface Env {
  VAPID_PUBLIC_KEY: string
  VAPID_PRIVATE_KEY: string
  VAPID_SUBJECT: string
}

interface IncomingSubscription {
  id: string
  endpoint: string
  keys: {
    p256dh: string
    auth: string
  }
}

interface SendRequestBody {
  title?: string
  body?: string
  url?: string
  icon?: string
  subscriptions?: IncomingSubscription[]
}

const FIREBASE_PROJECT_ID = 'wuc656-personal-site'
const ADMIN_EMAIL = 'wuc656@gmail.com'
const GOOGLE_JWK_URL =
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'
const ALLOWED_ORIGINS = new Set([
  'https://wuc656.github.io',
  'http://localhost:5173',
  'http://127.0.0.1:5173'
])

let cachedJwks: { keys: Array<JsonWebKey & { kid?: string }>; expiresAt: number } | null = null

function corsHeaders(origin: string | null): Record<string, string> {
  const allowOrigin = origin && ALLOWED_ORIGINS.has(origin) ? origin : 'https://wuc656.github.io'
  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin'
  }
}

function jsonResponse(data: unknown, status: number, origin: string | null): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...corsHeaders(origin)
    }
  })
}

function base64UrlToUint8Array(input: string): Uint8Array<ArrayBuffer> {
  const pad = '='.repeat((4 - (input.length % 4)) % 4)
  const base64 = (input + pad).replace(/-/g, '+').replace(/_/g, '/')
  const raw = atob(base64)
  const bytes = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i)
  return bytes
}

function decodeJwtPart<T>(part: string): T {
  const text = new TextDecoder().decode(base64UrlToUint8Array(part))
  return JSON.parse(text) as T
}

async function getGoogleJwks(): Promise<Array<JsonWebKey & { kid?: string }>> {
  const now = Date.now()
  if (cachedJwks && cachedJwks.expiresAt > now) {
    return cachedJwks.keys
  }
  const res = await fetch(GOOGLE_JWK_URL)
  if (!res.ok) throw new Error(`Failed to fetch Google JWKs (${res.status})`)
  const data = (await res.json()) as { keys: Array<JsonWebKey & { kid?: string }> }
  const maxAgeMatch = res.headers.get('cache-control')?.match(/max-age=(\d+)/)
  const ttlMs = maxAgeMatch ? Number(maxAgeMatch[1]) * 1000 : 3600_000
  cachedJwks = {
    keys: data.keys || [],
    expiresAt: now + Math.max(60_000, ttlMs)
  }
  return cachedJwks.keys
}

async function verifyAdminIdToken(token: string): Promise<boolean> {
  const parts = token.split('.')
  if (parts.length !== 3) return false
  const [headerB64, payloadB64, sigB64] = parts

  let header: { alg?: string; kid?: string }
  let payload: {
    aud?: string
    iss?: string
    exp?: number
    iat?: number
    email?: string
    email_verified?: boolean
  }
  try {
    header = decodeJwtPart(headerB64)
    payload = decodeJwtPart(payloadB64)
  } catch {
    return false
  }

  if (header.alg !== 'RS256' || !header.kid) return false
  const nowSec = Math.floor(Date.now() / 1000)
  if (payload.aud !== FIREBASE_PROJECT_ID) return false
  if (payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`) return false
  if (!payload.exp || payload.exp <= nowSec) return false
  if (payload.email !== ADMIN_EMAIL || payload.email_verified !== true) return false

  const jwks = await getGoogleJwks()
  const jwk = jwks.find((k) => k.kid === header.kid)
  if (!jwk) return false

  const cryptoKey = await crypto.subtle.importKey(
    'jwk',
    jwk,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['verify']
  )
  const signingInput = new TextEncoder().encode(`${headerB64}.${payloadB64}`)
  const signature = base64UrlToUint8Array(sigB64)
  return crypto.subtle.verify('RSASSA-PKCS1-v1_5', cryptoKey, signature, signingInput)
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const origin = request.headers.get('Origin')
    const url = new URL(request.url)

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(origin) })
    }

    if (url.pathname === '/' && request.method === 'GET') {
      return jsonResponse({ ok: true, service: 'wuc656-web-push' }, 200, origin)
    }

    if (url.pathname !== '/send' || request.method !== 'POST') {
      return jsonResponse({ error: 'Not Found' }, 404, origin)
    }

    const authHeader = request.headers.get('Authorization') || ''
    if (!authHeader.startsWith('Bearer ')) {
      return jsonResponse({ error: 'Missing Bearer token' }, 401, origin)
    }
    const idToken = authHeader.slice(7).trim()
    let isValidAdmin = false
    try {
      isValidAdmin = await verifyAdminIdToken(idToken)
    } catch {
      isValidAdmin = false
    }
    if (!isValidAdmin) {
      return jsonResponse({ error: 'Unauthorized' }, 401, origin)
    }

    if (!env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY || !env.VAPID_SUBJECT) {
      return jsonResponse({ error: 'Worker VAPID secrets not configured' }, 500, origin)
    }

    let body: SendRequestBody
    try {
      body = (await request.json()) as SendRequestBody
    } catch {
      return jsonResponse({ error: 'Invalid JSON body' }, 400, origin)
    }

    const title = (body.title || '').trim()
    const messageBody = (body.body || '').trim()
    const targetUrl = (body.url || 'https://wuc656.github.io/').trim()
    const icon = (body.icon || '/icons/icon-192.png').trim()
    const subscriptions = Array.isArray(body.subscriptions) ? body.subscriptions.slice(0, 50) : []

    if (!title || !messageBody) {
      return jsonResponse({ error: 'Missing title or body' }, 400, origin)
    }
    if (subscriptions.length === 0) {
      return jsonResponse({ sent: 0, failed: 0, expiredIds: [] }, 200, origin)
    }

    const vapid: VapidKeys = {
      subject: env.VAPID_SUBJECT,
      publicKey: env.VAPID_PUBLIC_KEY,
      privateKey: env.VAPID_PRIVATE_KEY
    }

    const messageData = JSON.stringify({
      title,
      body: messageBody,
      url: targetUrl,
      icon
    })

    const results = await Promise.allSettled(
      subscriptions.map(async (sub) => {
        const pushSub: PushSubscription = {
          endpoint: sub.endpoint,
          expirationTime: null,
          keys: {
            p256dh: sub.keys.p256dh,
            auth: sub.keys.auth
          }
        }
        const payload = await buildPushPayload(
          { data: messageData, options: { ttl: 86400 } },
          pushSub,
          vapid
        )
        const res = await fetch(sub.endpoint, payload)
        if (!res.ok) {
          return { id: sub.id, ok: false, status: res.status }
        }
        return { id: sub.id, ok: true, status: res.status }
      })
    )

    let sent = 0
    let failed = 0
    const expiredIds: string[] = []

    results.forEach((result, idx) => {
      const subId = subscriptions[idx]?.id
      if (result.status === 'fulfilled' && result.value.ok) {
        sent++
      } else {
        failed++
        if (
          result.status === 'fulfilled' &&
          (result.value.status === 404 || result.value.status === 410) &&
          subId
        ) {
          expiredIds.push(subId)
        }
      }
    })

    return jsonResponse({ sent, failed, expiredIds }, 200, origin)
  }
}
