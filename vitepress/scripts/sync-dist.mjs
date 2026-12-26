import { cpSync, existsSync, rmSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const vitepressRoot = resolve(__dirname, '..')
const distDir = resolve(vitepressRoot, '.vitepress', 'dist')
const repoRoot = resolve(vitepressRoot, '..')
const targetAssetsDir = resolve(repoRoot, 'assets')

if (!existsSync(distDir)) {
  console.error(`Build output not found: ${distDir}`)
  process.exit(1)
}

if (existsSync(targetAssetsDir)) {
  rmSync(targetAssetsDir, { recursive: true, force: true })
}

cpSync(distDir, repoRoot, { recursive: true, force: true })
console.log(`Synced ${distDir} -> ${repoRoot}`)
