import { createContentLoader } from 'vitepress'

function estimateReadingMinutes(src = '') {
  const withoutFrontmatter = src.replace(/^---[\s\S]*?---/, '')
  const withoutCode = withoutFrontmatter.replace(/```[\s\S]*?```/g, ' ')
  const cjkCount = (withoutCode.match(/[\u4e00-\u9fff]/g) || []).length
  const latinWords = (withoutCode.replace(/[\u4e00-\u9fff]/g, ' ').match(/[A-Za-z0-9_]+/g) || []).length
  return Math.max(1, Math.round(cjkCount / 350 + latinWords / 200))
}

function formatDate(raw) {
  if (!raw) return { date: '', timestamp: 0 }
  const d = new Date(raw)
  if (Number.isNaN(d.getTime())) return { date: String(raw), timestamp: 0 }
  return {
    date: d.toISOString().slice(0, 10),
    timestamp: d.getTime()
  }
}

export default createContentLoader('posts/*.md', {
  includeSrc: true,
  transform(raw) {
    return raw
      .filter((page) => page.url !== '/posts/' && !page.url.endsWith('/posts/index'))
      .map((page) => {
        const { date, timestamp } = formatDate(page.frontmatter.date)
        return {
          title: page.frontmatter.title || '未命名文章',
          url: page.url,
          date,
          timestamp,
          description: page.frontmatter.description || '',
          tags: Array.isArray(page.frontmatter.tags) ? page.frontmatter.tags : [],
          readingMinutes: estimateReadingMinutes(page.src)
        }
      })
      .sort((a, b) => b.timestamp - a.timestamp)
  }
})
