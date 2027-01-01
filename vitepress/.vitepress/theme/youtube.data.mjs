function extractJsonObjectAfter(html, marker) {
  const markerIdx = html.indexOf(marker)
  if (markerIdx === -1) return null
  const start = html.indexOf('{', markerIdx + marker.length)
  if (start === -1) return null

  let depth = 0
  let inString = false
  let escaped = false

  for (let i = start; i < html.length; i++) {
    const ch = html[i]
    if (inString) {
      if (escaped) {
        escaped = false
      } else if (ch === '\\') {
        escaped = true
      } else if (ch === '"') {
        inString = false
      }
      continue
    }
    if (ch === '"') {
      inString = true
    } else if (ch === '{') {
      depth++
    } else if (ch === '}') {
      depth--
      if (depth === 0) {
        return html.slice(start, i + 1)
      }
    }
  }
  return null
}

function collectVideoRenderers(node, seen, out, limit = 8) {
  if (!node || typeof node !== 'object' || out.length >= limit) return
  if (Array.isArray(node)) {
    for (const item of node) {
      collectVideoRenderers(item, seen, out, limit)
      if (out.length >= limit) return
    }
    return
  }

  if (node.lockupViewModel && typeof node.lockupViewModel === 'object') {
    const m = node.lockupViewModel
    const id = m.contentId
    const title = (m.metadata?.lockupMetadataViewModel?.title?.content || '').trim()
    if (id && /^[A-Za-z0-9_-]{11}$/.test(id) && title && !seen.has(id)) {
      seen.add(id)
      const metaRows = m.metadata?.lockupMetadataViewModel?.metadata?.contentMetadataViewModel?.metadataRows || []
      const parts = []
      for (const row of metaRows) {
        if (Array.isArray(row?.metadataParts)) {
          for (const p of row.metadataParts) {
            const text = p?.text?.content?.trim()
            if (text) parts.push(text)
          }
        }
      }
      const views = parts[0] || ''
      const publishedTime = parts[1] || ''

      let duration = ''
      let isLive = false
      const overlays = m.contentImage?.thumbnailViewModel?.overlays || []
      for (const ov of overlays) {
        const badges = ov?.thumbnailOverlayBadgeViewModel?.thumbnailBadges || []
        for (const b of badges) {
          const vm = b?.thumbnailBadgeViewModel
          if (!vm) continue
          const txt = (vm.text || '').trim()
          const style = vm.badgeStyle || ''
          if (style.includes('LIVE') || /直播中|LIVE/i.test(txt)) {
            isLive = true
          } else if (txt && !duration) {
            duration = txt
          }
        }
      }

      out.push({
        id,
        title,
        publishedTime,
        views,
        duration,
        isLive,
        thumbnail: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
        url: `https://www.youtube.com/watch?v=${id}`
      })
    }
  }

  if (node.videoRenderer && typeof node.videoRenderer === 'object') {
    const vr = node.videoRenderer
    const id = vr.videoId
    const title = Array.isArray(vr.title?.runs)
      ? vr.title.runs.map((r) => r.text || '').join('').trim()
      : (vr.title?.simpleText || '').trim()

    if (id && title && !seen.has(id)) {
      seen.add(id)
      const publishedTime =
        vr.publishedTimeText?.simpleText ||
        (Array.isArray(vr.publishedTimeText?.runs)
          ? vr.publishedTimeText.runs.map((r) => r.text || '').join('')
          : '')
      const views =
        vr.shortViewCountText?.simpleText ||
        (Array.isArray(vr.viewCountText?.runs)
          ? vr.viewCountText.runs.map((r) => r.text || '').join('')
          : (vr.viewCountText?.simpleText || ''))
      const duration = vr.lengthText?.simpleText || ''
      const isLive =
        (Array.isArray(vr.badges) &&
          vr.badges.some((b) => b.metadataBadgeRenderer?.style === 'BADGE_STYLE_TYPE_LIVE_NOW')) ||
        (Array.isArray(vr.thumbnailOverlays) &&
          vr.thumbnailOverlays.some((o) => o.thumbnailOverlayTimeStatusRenderer?.style === 'LIVE'))

      out.push({
        id,
        title,
        publishedTime,
        views,
        duration,
        isLive,
        thumbnail: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
        url: `https://www.youtube.com/watch?v=${id}`
      })
    }
  }

  for (const val of Object.values(node)) {
    collectVideoRenderers(val, seen, out, limit)
    if (out.length >= limit) return
  }
}

function parseRssEntries(xml, limit = 8) {
  const entries = []
  const re = /<entry>([\s\S]*?)<\/entry>/g
  let match
  while ((match = re.exec(xml)) && entries.length < limit) {
    const block = match[1]
    const id = block.match(/<yt:videoId>([^<]+)<\/yt:videoId>/)?.[1]?.trim()
    const title = block
      .match(/<title>([^<]+)<\/title>/)?.[1]
      ?.replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .trim()
    const pub = block.match(/<published>([^<]+)<\/published>/)?.[1]?.slice(0, 10) || ''
    if (id && title) {
      entries.push({
        id,
        title,
        publishedTime: pub,
        views: '',
        duration: '',
        isLive: false,
        thumbnail: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
        url: `https://www.youtube.com/watch?v=${id}`
      })
    }
  }
  return entries
}

async function fetchWithTimeout(url, timeoutMs = 8000) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    return await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        'Accept-Language': 'zh-TW,zh;q=0.9,en;q=0.8',
        Cookie: 'SOCS=CAI'
      }
    })
  } finally {
    clearTimeout(timer)
  }
}

export default {
  async load() {
    const updatedAt = new Date().toISOString()
    try {
      const res = await fetchWithTimeout('https://www.youtube.com/@wuc656/streams')
      if (!res.ok) {
        console.warn(`[youtube.data] /streams HTTP ${res.status}`)
        return { streams: [], updatedAt }
      }
      const html = await res.text()

      const streams = []
      const seen = new Set()
      const jsonStr =
        extractJsonObjectAfter(html, 'var ytInitialData = ') ||
        extractJsonObjectAfter(html, 'window["ytInitialData"] = ')
      if (jsonStr) {
        const parsed = JSON.parse(jsonStr)
        collectVideoRenderers(parsed, seen, streams, 8)
      }

      if (streams.length === 0) {
        let cid = html.match(/"channelId":"(UC[^"]+)"/)?.[1]
        if (!cid) {
          const homeRes = await fetchWithTimeout('https://www.youtube.com/@wuc656')
          if (homeRes.ok) {
            const homeHtml = await homeRes.text()
            cid = homeHtml.match(/"channelId":"(UC[^"]+)"/)?.[1]
          }
        }
        if (cid) {
          const feedRes = await fetchWithTimeout(
            `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(cid)}`
          )
          if (feedRes.ok) {
            const xml = await feedRes.text()
            const rssStreams = parseRssEntries(xml, 8)
            console.log('[youtube.data] streams (rss):', rssStreams.length)
            return { streams: rssStreams, updatedAt }
          }
        }
      }

      console.log('[youtube.data] streams:', streams.length)
      return { streams, updatedAt }
    } catch (err) {
      console.warn('[youtube.data] fetch failed:', err?.message || err)
      return { streams: [], updatedAt }
    }
  }
}
