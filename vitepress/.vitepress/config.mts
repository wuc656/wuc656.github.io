import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { defineConfig, type HeadConfig } from 'vitepress'

// https://vitepress.dev/reference/site-config
export default defineConfig({
  lang: 'zh-TW',
  title: "wuc656 blog",
  description: "吳彥東(東東wuc656) blog",
  cleanUrls: true,
  markdown: {
    image: {
      lazyLoading: true
    },
    toc: {
      level: [2, 3]
    },
    container: {
      infoLabel: '資訊',
      tipLabel: '重點',
      warningLabel: '注意',
      dangerLabel: '風險'
    }
  },
  themeConfig: {
    logo: { light: '/dong.svg', dark: '/dong.svg', alt: '' },
    siteTitle: 'wuc656',
    // https://vitepress.dev/reference/default-theme-config
    nav: [
      { text: '首頁', link: '/' },
      { text: '個人介紹', link: '/wuc656' },
      { text: '關於我', link: '/about' },
      { text: '技術能力', link: '/skills' },
      { text: '專案作品', link: '/projects' },
      { text: '職涯歷程', link: '/career' },
      { text: '留言板', link: '/guestbook' },
      { text: '聯絡方式', link: '/links' },
      {
        text: '更多',
        items: [
          { text: '開源維護', link: '/open-source' },
          { text: '技術文章', link: '/posts/' },
          { text: '實用工具', link: '/tools/' },
          { text: '履歷摘要', link: '/resume' },
          { text: '使用工具', link: '/uses' },
          { text: 'Minecraft 伺服器', link: '/minecraft' },
          { text: 'YouTube 頻道', link: '/youtube' },
          {
            text: 'AI 介紹集',
            items: [
              { text: 'Gemini 介紹', link: '/gemini' },
              { text: 'Copilot 介紹', link: '/copilot' },
              { text: 'ChatGPT 介紹', link: '/chatgpt' }
            ]
          }
        ]
      }
    ],
    sidebar: [
      {
        text: '個人資料',
        items: [
          { text: '個人介紹', link: '/wuc656' },
          { text: '關於我', link: '/about' },
          { text: '履歷摘要', link: '/resume' },
          { text: '聯絡方式', link: '/links' }
        ]
      },
      {
        text: '工程與作品',
        items: [
          { text: '技術能力', link: '/skills' },
          { text: '使用工具', link: '/uses' },
          { text: '專案作品', link: '/projects' },
          { text: '開源維護', link: '/open-source' },
          { text: '技術文章', link: '/posts/' },
          { text: '實用工具', link: '/tools/' },
          { text: 'Minecraft 伺服器', link: '/minecraft' },
          { text: 'YouTube 頻道', link: '/youtube' },
          { text: '職涯歷程', link: '/career' }
        ]
      },
      {
        text: 'AI 介紹集',
        collapsed: true,
        items: [
          { text: 'Gemini 介紹', link: '/gemini' },
          { text: 'Copilot 介紹', link: '/copilot' },
          { text: 'ChatGPT 介紹', link: '/chatgpt' }
        ]
      },
      {
        text: 'VitePress 實驗',
        collapsed: true,
        items: [
          { text: 'Runtime API', link: '/api-examples' },
          { text: '測試頁', link: '/test' }
        ]
      }
    ],
    socialLinks: [
      { icon: 'github', link: 'https://github.com/wuc656' },
      { icon: 'youtube', link: 'https://www.youtube.com/@wuc656' },
      { icon: 'facebook', link: 'https://www.facebook.com/wut656' },
      { icon: 'instagram', link: 'https://www.instagram.com/wuc656' },
      { icon: 'linkedin', link: 'https://www.linkedin.com/in/wuyandong' },
      { icon: 'twitter', link: 'https://x.com/wuc656' },
      { icon: { svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 22 22"><text x="50%" y="50%" font-size="20" fill="#ff0000" font-family="system-ui, sans-serif" text-anchor="middle" dominant-baseline="middle">東</text></svg>' }, link: 'https://www.wuc656.com/' },
    ],
    search: {
      provider: 'local',
      options: {
        translations: {
          button: { buttonText: '搜尋', buttonAriaLabel: '搜尋' },
          modal: {
            noResultsText: '找不到相關結果',
            resetButtonTitle: '清除查詢條件',
            footer: { selectText: '選擇', navigateText: '切換', closeText: '關閉' }
          }
        }
      }
    },
    outline: {
      label: '頁面導覽',
      level: [2, 3]
    },
    editLink: {
      pattern: 'https://github.com/wuc656/wuc656.github.io/edit/main/vitepress/:path',
      text: '在 GitHub 編輯此頁'
    },
    docFooter: {
      prev: '上一頁',
      next: '下一頁'
    },
    lastUpdated: {
      text: '最後更新於',
      formatOptions: {
        dateStyle: 'full',
        timeStyle: 'full'
      }
    },
    externalLinkIcon: true,
    darkModeSwitchLabel: '外觀',
    lightModeSwitchTitle: '切換成淺色模式',
    darkModeSwitchTitle: '切換成深色模式',
    sidebarMenuLabel: '選單',
    returnToTopLabel: '回到上方'
  },
  head: [
    ['link', { rel: "icon", type: "image/x-icon", href: "/favicon.ico" }],
    ['link', { rel: 'manifest', href: '/manifest.webmanifest' }],
    ['link', { rel: 'apple-touch-icon', sizes: '180x180', href: '/icons/apple-touch-icon.png' }],
    ['meta', { name: 'theme-color', content: '#e0322f' }],
    ['meta', { name: 'apple-mobile-web-app-capable', content: 'yes' }],
    ['meta', { property: 'og:type', content: 'website' }],
    ['meta', { property: 'og:site_name', content: 'wuc656 blog' }],
    ['meta', { property: 'og:image', content: 'https://wuc656.github.io/wuc656.png' }],
    ['meta', { name: 'twitter:card', content: 'summary_large_image' }],
    ['link', { rel: 'alternate', type: 'application/rss+xml', title: 'wuc656 blog RSS', href: 'https://wuc656.github.io/feed.xml' }]
  ],
  transformHead({ pageData }) {
    const siteUrl = 'https://wuc656.github.io'
    const personId = `${siteUrl}/#person`
    const websiteId = `${siteUrl}/#website`
    const title = pageData.frontmatter.title || pageData.title || 'wuc656 | 吳彥東'
    const description = pageData.frontmatter.description || pageData.description || '吳彥東(東東wuc656) blog'
    const routePath = pageData.relativePath
      .replace(/index\.md$/, '')
      .replace(/\.md$/, '')
    const url = `${siteUrl}/${routePath}`
    const head: HeadConfig[] = [
      ['link', { rel: 'canonical', href: url }],
      ['meta', { property: 'og:title', content: title }],
      ['meta', { property: 'og:description', content: description }],
      ['meta', { property: 'og:url', content: url }]
    ]
    if (pageData.relativePath === 'index.md') {
      head.push(['link', { rel: 'preload', as: 'image', href: '/wuc656.webp', fetchpriority: 'high' }])
    }

    const personNode = {
      '@type': 'Person',
      '@id': personId,
      name: '吳彥東',
      alternateName: ['東東', 'wuc656'],
      url: `${siteUrl}/`,
      image: `${siteUrl}/wuc656.png`,
      jobTitle: '軟體工程師 / 全端開發者',
      sameAs: [
        'https://github.com/wuc656',
        'https://www.youtube.com/@wuc656',
        'https://www.facebook.com/wut656',
        'https://www.instagram.com/wuc656',
        'https://www.linkedin.com/in/wuyandong',
        'https://x.com/wuc656',
        'https://www.wuc656.com/'
      ]
    }
    const websiteNode = {
      '@type': 'WebSite',
      '@id': websiteId,
      name: 'wuc656 blog',
      url: `${siteUrl}/`,
      inLanguage: 'zh-TW',
      description: '吳彥東(東東wuc656) blog',
      publisher: { '@id': personId }
    }

    const profilePages = new Set(['wuc656.md', 'about.md', 'resume.md', 'career.md'])
    const noindexPages = new Set(['admin.md', 'api-examples.md', 'test.md'])
    let pageNode: Record<string, unknown>

    if (noindexPages.has(pageData.relativePath)) {
      head.push(['meta', { name: 'robots', content: 'noindex, nofollow' }])
      pageNode = {
        '@type': 'WebPage',
        '@id': url,
        url,
        name: title,
        description,
        inLanguage: 'zh-TW',
        isPartOf: { '@id': websiteId }
      }
    } else if (pageData.relativePath === 'index.md') {
      pageNode = {
        '@type': 'WebPage',
        '@id': url,
        url,
        name: title,
        description,
        inLanguage: 'zh-TW',
        isPartOf: { '@id': websiteId },
        about: { '@id': personId }
      }
    } else if (profilePages.has(pageData.relativePath)) {
      pageNode = {
        '@type': 'ProfilePage',
        '@id': url,
        url,
        name: title,
        description,
        inLanguage: 'zh-TW',
        isPartOf: { '@id': websiteId },
        mainEntity: { '@id': personId }
      }
    } else {
      pageNode = {
        '@type': 'BlogPosting',
        '@id': url,
        headline: title,
        description,
        url,
        inLanguage: 'zh-TW',
        image: `${siteUrl}/wuc656.png`,
        author: { '@id': personId },
        publisher: { '@id': personId },
        isPartOf: { '@id': websiteId },
        ...(pageData.lastUpdated ? { dateModified: new Date(pageData.lastUpdated).toISOString() } : {}),
        ...(pageData.frontmatter.date ? { datePublished: new Date(pageData.frontmatter.date).toISOString() } : {})
      }
    }

    const jsonLd = {
      '@context': 'https://schema.org',
      '@graph': [personNode, websiteNode, pageNode]
    }
    head.push(['script', { type: 'application/ld+json' }, JSON.stringify(jsonLd)])
    return head
  },
  transformHtml(code) {
    return code.replace(
      /<img([^>]*src="\/dong\.svg"[^>]*)>/g,
      (match, attrs) => (attrs.includes('width=') ? match : `<img${attrs} width="24" height="24">`)
    )
  },
  buildEnd(siteConfig) {
    const assetsDir = join(siteConfig.outDir, 'assets')
    if (!existsSync(assetsDir)) return
    const iconCss = readdirSync(assetsDir).find((f) => /^vp-icons\..+\.css$/.test(f))
    if (!iconCss) return
    const cssText = readFileSync(join(assetsDir, iconCss), 'utf-8')
    const targetTag = `<link rel="preload stylesheet" href="/assets/${iconCss}" as="style">`
    const styleTag = `<style>${cssText}</style>`
    const inlineIconCss = (dir: string) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const fullPath = join(dir, entry.name)
        if (entry.isDirectory()) {
          inlineIconCss(fullPath)
          continue
        }
        if (!entry.name.endsWith('.html')) continue
        const html = readFileSync(fullPath, 'utf-8')
        if (html.includes(targetTag)) {
          writeFileSync(fullPath, html.replace(targetTag, styleTag))
        }
      }
    }
    inlineIconCss(siteConfig.outDir)

    // Generate RSS 2.0 feed (/feed.xml) from posts/*.md
    const postsDir = join(siteConfig.srcDir, 'posts')
    if (existsSync(postsDir)) {
      const escXml = (s: string) =>
        s
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;')
          .replace(/'/g, '&apos;')
      const items: Array<{ title: string; link: string; desc: string; pubDate: string; ts: number }> = []
      for (const file of readdirSync(postsDir)) {
        if (!file.endsWith('.md') || file === 'index.md') continue
        const raw = readFileSync(join(postsDir, file), 'utf-8')
        const fmMatch = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/)
        const fm = fmMatch ? fmMatch[1] : ''
        const title = fm.match(/^title:\s*(.+)$/m)?.[1]?.trim().replace(/^['"]|['"]$/g, '') || file.replace(/\.md$/, '')
        const desc = fm.match(/^description:\s*(.+)$/m)?.[1]?.trim().replace(/^['"]|['"]$/g, '') || ''
        const dateStr = fm.match(/^date:\s*(.+)$/m)?.[1]?.trim().replace(/^['"]|['"]$/g, '') || ''
        const d = dateStr ? new Date(dateStr) : new Date()
        const ts = Number.isNaN(d.getTime()) ? 0 : d.getTime()
        const slug = file.replace(/\.md$/, '')
        items.push({
          title,
          link: `https://wuc656.github.io/posts/${slug}`,
          desc,
          pubDate: Number.isNaN(d.getTime()) ? new Date().toUTCString() : d.toUTCString(),
          ts
        })
      }
      items.sort((a, b) => b.ts - a.ts)
      const rss = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<rss version="2.0">',
        '  <channel>',
        '    <title>wuc656 blog</title>',
        '    <link>https://wuc656.github.io/posts/</link>',
        '    <description>吳彥東（東東 / wuc656）的實戰技術筆記</description>',
        '    <language>zh-TW</language>',
        ...items.map((item) =>
          [
            '    <item>',
            `      <title>${escXml(item.title)}</title>`,
            `      <link>${escXml(item.link)}</link>`,
            `      <guid>${escXml(item.link)}</guid>`,
            `      <description>${escXml(item.desc)}</description>`,
            `      <pubDate>${item.pubDate}</pubDate>`,
            '    </item>'
          ].join('\n')
        ),
        '  </channel>',
        '</rss>'
      ].join('\n')
      writeFileSync(join(siteConfig.outDir, 'feed.xml'), rss, 'utf-8')
    }
  },
  sitemap: {
    hostname: 'https://wuc656.github.io',
    transformItems: (items) =>
      items.filter((item) => !/^\/?(admin|api-examples|test)(\.html)?$/.test(item.url))
  },
  lastUpdated: true
})
