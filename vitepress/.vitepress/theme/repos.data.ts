export interface RepoItem {
  id: number
  name: string
  description: string | null
  html_url: string
  language: string | null
  stargazers_count: number
}

declare const data: RepoItem[]
export { data }

const FALLBACK_REPOS: RepoItem[] = [
  {
    id: 1,
    name: 'wuc656.github.io',
    description: '吳彥東（東東 / wuc656）的個人網站與 PWA 作品集。',
    html_url: 'https://github.com/wuc656/wuc656.github.io',
    language: 'Vue',
    stargazers_count: 1
  },
  {
    id: 2,
    name: 'wuc656',
    description: 'GitHub 個人簡介與技術棧整理。',
    html_url: 'https://github.com/wuc656/wuc656',
    language: null,
    stargazers_count: 0
  }
]

export default {
  async load(): Promise<RepoItem[]> {
    try {
      const headers: Record<string, string> = {
        Accept: 'application/vnd.github+json',
        'User-Agent': 'wuc656-vitepress-build'
      }
      if (process.env.GITHUB_TOKEN) {
        headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`
      }
      const res = await fetch('https://api.github.com/users/wuc656/repos?sort=updated&per_page=4', {
        headers
      })
      if (!res.ok) return FALLBACK_REPOS
      const raw = await res.json()
      if (!Array.isArray(raw) || raw.length === 0) return FALLBACK_REPOS
      return raw.slice(0, 4).map((r: any) => ({
        id: r.id,
        name: r.name,
        description: r.description ?? null,
        html_url: r.html_url,
        language: r.language ?? null,
        stargazers_count: Number(r.stargazers_count || 0)
      }))
    } catch {
      return FALLBACK_REPOS
    }
  }
}
