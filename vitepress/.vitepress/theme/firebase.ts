import type { FirebaseApp } from 'firebase/app'
import type { Auth, GoogleAuthProvider } from 'firebase/auth'
import type { Firestore } from 'firebase/firestore'

export const ADMIN_EMAIL = 'wuc656@gmail.com'

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || '',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || '',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || '',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || '',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || ''
}

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey &&
  firebaseConfig.authDomain &&
  firebaseConfig.projectId &&
  firebaseConfig.appId
)

export interface LoadedFirebase {
  app: FirebaseApp
  auth: Auth
  db: Firestore
  googleProvider: GoogleAuthProvider
  authMod: typeof import('firebase/auth')
  firestoreMod: typeof import('firebase/firestore')
}

let firebasePromise: Promise<LoadedFirebase | null> | null = null

export function loadFirebase(): Promise<LoadedFirebase | null> {
  if (typeof window === 'undefined' || !isFirebaseConfigured) {
    return Promise.resolve(null)
  }
  if (!firebasePromise) {
    firebasePromise = Promise.all([
      import('firebase/app'),
      import('firebase/auth'),
      import('firebase/firestore')
    ]).then(([appMod, authMod, firestoreMod]) => {
      const app = appMod.getApps().length
        ? appMod.getApps()[0]
        : appMod.initializeApp(firebaseConfig)
      const auth = authMod.getAuth(app)
      const db = firestoreMod.getFirestore(app)
      const googleProvider = new authMod.GoogleAuthProvider()
      googleProvider.setCustomParameters({ prompt: 'select_account' })
      return { app, auth, db, googleProvider, authMod, firestoreMod }
    }).catch((err) => {
      firebasePromise = null
      throw err
    })
  }
  return firebasePromise
}

export interface PublicNotice {
  id: string
  title: string
  body: string
  level: 'info' | 'success' | 'warning' | 'important'
  link?: string
  authorEmail?: string
  createdAt?: {
    toDate: () => Date
    toMillis: () => number
  }
}

export async function fetchPublicNotifications(pageSize = 20): Promise<PublicNotice[]> {
  if (typeof window === 'undefined' || !isFirebaseConfigured) return []
  try {
    const url =
      `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(firebaseConfig.projectId)}` +
      `/databases/(default)/documents/notifications?orderBy=createdAt%20desc&pageSize=${pageSize}`
    const res = await fetch(url)
    if (!res.ok) return []
    const json = await res.json()
    if (!Array.isArray(json.documents)) return []
    return json.documents.map((doc: any) => {
      const f = doc.fields || {}
      const ts = f.createdAt?.timestampValue
      const ms = ts ? Date.parse(ts) : NaN
      const rawLevel = f.level?.stringValue
      const level: PublicNotice['level'] =
        rawLevel === 'success' || rawLevel === 'warning' || rawLevel === 'important'
          ? rawLevel
          : 'info'
      return {
        id: String(doc.name || '').split('/').pop() || '',
        title: f.title?.stringValue || '',
        body: f.body?.stringValue || '',
        level,
        link: f.link?.stringValue || '',
        authorEmail: f.authorEmail?.stringValue || '',
        createdAt: Number.isFinite(ms)
          ? { toDate: () => new Date(ms), toMillis: () => ms }
          : undefined
      }
    })
  } catch {
    return []
  }
}

export function isAdminUser(email?: string | null): boolean {
  return Boolean(email && email.toLowerCase() === ADMIN_EMAIL.toLowerCase())
}

const SESSION_HINT_KEY = 'wuc656_has_session'

export function hasAuthSessionHint(): boolean {
  if (typeof window === 'undefined') return false
  try {
    return localStorage.getItem(SESSION_HINT_KEY) === '1'
  } catch {
    return false
  }
}

export function setAuthSessionHint(active: boolean): void {
  if (typeof window === 'undefined') return
  try {
    if (active) localStorage.setItem(SESSION_HINT_KEY, '1')
    else localStorage.removeItem(SESSION_HINT_KEY)
  } catch {
    // ignore storage errors
  }
}

export async function getVisitorFingerprint(): Promise<{
  ip: string
  ipMasked: string
  fpHash: string
  device: string
}> {
  let ip = 'unknown'
  try {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 3500)
    const res = await fetch('https://api.ipify.org?format=json', {
      signal: controller.signal
    })
    clearTimeout(timer)
    if (res.ok) {
      const data = await res.json()
      if (typeof data.ip === 'string' && data.ip) ip = data.ip
    }
  } catch {
    ip = 'unavailable'
  }

  const ipMasked = maskIp(ip)
  const nav = typeof navigator !== 'undefined' ? navigator : null
  const scr = typeof screen !== 'undefined' ? screen : null
  const tz = Intl?.DateTimeFormat?.().resolvedOptions?.().timeZone || 'unknown'
  const raw = [
    nav?.userAgent || '',
    nav?.language || '',
    nav?.platform || '',
    scr ? `${scr.width}x${scr.height}x${scr.colorDepth}` : '',
    tz
  ].join('|')

  const fpHash = await sha256Short(raw)
  const device = parseDeviceSummary(nav?.userAgent || '')

  return { ip, ipMasked, fpHash, device }
}

function maskIp(ip: string): string {
  if (!ip || ip === 'unknown' || ip === 'unavailable') return '隱藏'
  if (ip.includes('.')) {
    const parts = ip.split('.')
    if (parts.length === 4) return `${parts[0]}.${parts[1]}.*.*`
  }
  if (ip.includes(':')) {
    const parts = ip.split(':')
    return `${parts.slice(0, 2).join(':')}:*`
  }
  return '隱藏'
}

async function sha256Short(input: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const buf = new TextEncoder().encode(input)
    const digest = await crypto.subtle.digest('SHA-256', buf)
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')
      .slice(0, 12)
  }
  let hash = 0
  for (let i = 0; i < input.length; i++) {
    hash = (hash << 5) - hash + input.charCodeAt(i)
    hash |= 0
  }
  return Math.abs(hash).toString(16).padStart(8, '0').slice(0, 12)
}

function parseDeviceSummary(ua: string): string {
  let os = 'Unknown OS'
  if (/Windows/i.test(ua)) os = 'Windows'
  else if (/iPhone|iPad|iOS/i.test(ua)) os = 'iOS'
  else if (/Android/i.test(ua)) os = 'Android'
  else if (/Mac OS X/i.test(ua)) os = 'macOS'
  else if (/Linux/i.test(ua)) os = 'Linux'

  let browser = 'Browser'
  if (/Edg\//i.test(ua)) browser = 'Edge'
  else if (/Chrome\//i.test(ua)) browser = 'Chrome'
  else if (/Firefox\//i.test(ua)) browser = 'Firefox'
  else if (/Safari\//i.test(ua)) browser = 'Safari'

  return `${os} · ${browser}`
}
