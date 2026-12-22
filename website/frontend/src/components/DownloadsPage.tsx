import React, { useEffect, useState } from 'react'
import {
  ArrowLeft,
  ArrowUpRight,
  Download,
  HardDrive,
  History,
  Loader2,
  Monitor,
  Package,
  RefreshCw,
  Tag
} from 'lucide-react'
import HalftoneWordmarkFooter from './ui/halftone-wordmark-footer'
import { MicrosoftStoreBadge } from './ui/MicrosoftStoreBadge'

const GITHUB_RELEASES_API = 'https://api.github.com/repos/genomexlabs/Frictioneer/releases?per_page=30'
const GITHUB_RELEASES_PAGE = 'https://github.com/genomexlabs/Frictioneer/releases'
const BACKEND_URL = (
  import.meta.env.VITE_BACKEND_URL || 'https://frictioneer.onrender.com'
).replace(/\/+$/, '')

// Microsoft Store listing URL (override with VITE_MS_STORE_URL in Vercel if needed)
const MS_STORE_URL = (
  import.meta.env.VITE_MS_STORE_URL ||
  'https://apps.microsoft.com/detail/9nk76bnflwgc?hl=en-US&gl=US'
).trim()

interface GitHubAsset {
  id: number
  name: string
  size: number
  download_count: number
  browser_download_url: string
}

interface GitHubRelease {
  id: number
  tag_name: string
  name: string
  body: string
  draft: boolean
  prerelease: boolean
  published_at: string
  html_url: string
  assets: GitHubAsset[]
}

const FALLBACK_RELEASES: GitHubRelease[] = [
  {
    id: 1,
    tag_name: 'v1.0.0',
    name: 'Frictioneer v1.0.0',
    body: 'Initial public release of Frictioneer — Heavy-Physics Agentic 3D Game Studio for Unity 6.',
    draft: false,
    prerelease: false,
    published_at: '2026-12-20T00:00:00Z',
    html_url: `${GITHUB_RELEASES_PAGE}/tag/v1.0.0`,
    assets: [
      {
        id: 101,
        name: 'Frictioneer-Setup-1.0.0.exe',
        size: 0,
        download_count: 0,
        browser_download_url: `${BACKEND_URL}/downloads/v1.0.0/Frictioneer-Setup-1.0.0.exe`
      }
    ]
  }
]

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return 'Windows x64'
  const mb = bytes / (1024 * 1024)
  if (mb >= 1024) return `${(mb / 1024).toFixed(2)} GB`
  return `${mb.toFixed(1)} MB`
}

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    })
  } catch {
    return iso
  }
}

function getProxyUrl(tag: string, asset: GitHubAsset): string {
  if (asset.browser_download_url.startsWith(BACKEND_URL)) {
    return asset.browser_download_url
  }
  return `${BACKEND_URL}/downloads/${encodeURIComponent(tag)}/${encodeURIComponent(asset.name)}`
}

function findPrimaryExe(release: GitHubRelease): GitHubAsset | undefined {
  return (
    release.assets.find((a) => a.name.toLowerCase().endsWith('.exe') && a.name.toLowerCase().includes('setup')) ||
    release.assets.find((a) => a.name.toLowerCase().endsWith('.exe'))
  )
}

function findAppx(release: GitHubRelease): GitHubAsset | undefined {
  return release.assets.find(
    (a) => a.name.toLowerCase().endsWith('.appx') || a.name.toLowerCase().endsWith('.msix')
  )
}

export const DownloadsPage: React.FC = () => {
  const [releases, setReleases] = useState<GitHubRelease[]>([])
  const [loading, setLoading] = useState(true)
  const [fetchError, setFetchError] = useState<string | null>(null)

  const loadReleases = async () => {
    setLoading(true)
    setFetchError(null)
    try {
      const res = await fetch(GITHUB_RELEASES_API, {
        headers: { Accept: 'application/vnd.github+json' }
      })
      if (!res.ok) {
        throw new Error(`GitHub API returned ${res.status}`)
      }
      const data = (await res.json()) as GitHubRelease[]
      const published = (Array.isArray(data) ? data : []).filter((r) => !r.draft)
      setReleases(published.length > 0 ? published : FALLBACK_RELEASES)
    } catch {
      setFetchError('Could not reach GitHub Releases live right now — showing cached release links.')
      setReleases(FALLBACK_RELEASES)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadReleases()
  }, [])

  const latest = releases[0] || FALLBACK_RELEASES[0]
  const latestExe = findPrimaryExe(latest)
  const latestAppx = findAppx(latest)
  const olderReleases = releases.slice(1)

  const storeHref = MS_STORE_URL || (latestAppx ? getProxyUrl(latest.tag_name, latestAppx) : GITHUB_RELEASES_PAGE)

  return (
    <div className="min-h-screen bg-[#060709] text-[#ececef] flex flex-col">
      {/* Minimal Header */}
      <header className="sticky top-0 z-40 h-[62px] border-b border-white/[0.06] bg-[#060709]/85 backdrop-blur-md">
        <div className="max-w-[1180px] mx-auto h-full px-5 flex items-center justify-between">
          <a href="/" className="flex items-center gap-2.5 text-white font-semibold tracking-tight">
            <img src="/logo.png" alt="Frictioneer" className="w-6 h-6 rounded-[6px]" />
            <span>Frictioneer</span>
          </a>

          <div className="flex items-center gap-3">
            <a
              href="/pricing"
              className="text-[12.5px] text-[#9A9EAA] hover:text-white transition-colors"
            >
              Pricing
            </a>
            <a
              href="/login?next=/pricing"
              className="h-[32px] px-4 rounded-full bg-white text-[#0a0a0b] text-[12px] font-semibold hover:bg-[#e5e5eb] inline-flex items-center transition-colors"
            >
              Sign in
            </a>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-[1100px] w-full mx-auto px-6 pt-8 pb-20 space-y-14">
        <div className="flex items-center justify-between gap-4">
          <a
            href="/"
            className="inline-flex items-center gap-1.5 text-[12.5px] text-[#8E929E] hover:text-white transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to home</span>
          </a>
          <button
            type="button"
            onClick={loadReleases}
            disabled={loading}
            className="inline-flex items-center gap-1.5 text-[12px] text-[#8E929E] hover:text-white transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh releases</span>
          </button>
        </div>

        {/* Hero: Latest Release Card */}
        <section
          className="rounded-[24px] border border-[#2DB4FF]/35 p-8 md:p-11 relative overflow-hidden"
          style={{
            background:
              'radial-gradient(120% 90% at 85% 115%, rgba(45,180,255,0.28) 0%, rgba(12,62,110,0.25) 40%, #0D0F14 82%)'
          }}
        >
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-8">
            <div className="space-y-4 max-w-[560px]">
              <div className="inline-flex items-center gap-2 text-[11px] font-mono tracking-[0.14em] uppercase text-[#7DD3FC]">
                <Tag className="w-3.5 h-3.5" />
                <span>Latest release · {latest.tag_name}</span>
                {latest.published_at && (
                  <span className="text-[#8EA6C2]">· {formatDate(latest.published_at)}</span>
                )}
              </div>
              <h1 className="text-[36px] md:text-[44px] font-semibold text-white tracking-[-0.03em] leading-[1.05]">
                Download Frictioneer
              </h1>
              <p className="text-[14.5px] text-[#A9B8CA] leading-relaxed">
                Install the latest Windows build from the Microsoft Store or grab the direct{' '}
                <code className="text-white/90 font-mono text-[13px]">.exe</code> installer. All previous versions are archived below.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row lg:flex-col items-stretch sm:items-center lg:items-stretch gap-3 shrink-0">
              <a
                href={storeHref}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Get Frictioneer from Microsoft Store"
              >
                <MicrosoftStoreBadge variant="dark" className="w-full justify-center" />
              </a>

              {latestExe ? (
                <a
                  href={getProxyUrl(latest.tag_name, latestExe)}
                  className="h-[52px] px-5 rounded-[8px] bg-white hover:bg-[#E8EBF0] text-[#0A0B0E] font-semibold text-[14px] inline-flex items-center justify-center gap-2.5 transition-colors shadow-[0_8px_24px_rgba(0,0,0,0.3)]"
                >
                  <Download className="w-4 h-4 shrink-0" />
                  <span>Direct .exe ({latest.tag_name})</span>
                </a>
              ) : (
                <a
                  href={latest.html_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="h-[52px] px-5 rounded-[8px] bg-white hover:bg-[#E8EBF0] text-[#0A0B0E] font-semibold text-[14px] inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <Download className="w-4 h-4 shrink-0" />
                  <span>Open release ({latest.tag_name})</span>
                </a>
              )}

              <div className="flex items-center justify-center gap-3 text-[11.5px] text-[#8EA6C2] pt-0.5">
                <span className="inline-flex items-center gap-1">
                  <Monitor className="w-3.5 h-3.5" />
                  Windows 10 / 11 (x64)
                </span>
                {latestExe && latestExe.size > 0 && (
                  <span className="inline-flex items-center gap-1">
                    <HardDrive className="w-3.5 h-3.5" />
                    {formatBytes(latestExe.size)}
                  </span>
                )}
              </div>
            </div>
          </div>
        </section>

        {fetchError && (
          <div className="p-3.5 rounded-[12px] bg-[#F59E0B]/10 border border-[#F59E0B]/25 text-[12.5px] text-[#FCD34D]">
            {fetchError}
          </div>
        )}

        {/* All Releases List (Latest + Old) */}
        <section className="space-y-5">
          <div className="flex items-center justify-between border-b border-white/[0.08] pb-4">
            <div className="flex items-center gap-2.5">
              <History className="w-4 h-4 text-[#4AC8FF]" />
              <h2 className="text-[20px] font-semibold text-white tracking-[-0.01em]">
                All Releases
              </h2>
              <span className="text-[11.5px] font-mono text-[#7E8391] px-2 py-0.5 rounded-full bg-white/[0.05] border border-white/[0.08]">
                {releases.length}
              </span>
            </div>
            <a
              href={GITHUB_RELEASES_PAGE}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[12px] text-[#8E929E] hover:text-white inline-flex items-center gap-1 transition-colors"
            >
              <span>GitHub Releases</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </a>
          </div>

          {loading ? (
            <div className="py-16 flex items-center justify-center gap-2 text-[13.5px] text-[#8E929E]">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Loading releases…</span>
            </div>
          ) : (
            <div className="divide-y divide-white/[0.07]">
              {[latest, ...olderReleases].map((rel, idx) => {
                const isLatest = idx === 0
                const downloadableAssets = rel.assets.filter((a) =>
                  /\.(exe|appx|msix|msi|zip|blockmap)$/i.test(a.name) &&
                  !a.name.toLowerCase().endsWith('.blockmap')
                )
                return (
                  <article key={rel.id} className="py-7 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex items-center flex-wrap gap-2.5">
                        <h3 className="text-[19px] font-semibold text-white font-mono tracking-[-0.02em]">
                          {rel.tag_name}
                        </h3>
                        {isLatest && (
                          <span className="px-2 py-0.5 rounded-full bg-[#2DB4FF]/15 border border-[#2DB4FF]/35 text-[#7DD3FC] text-[10.5px] font-mono uppercase tracking-[0.08em]">
                            Latest
                          </span>
                        )}
                        {rel.prerelease && (
                          <span className="px-2 py-0.5 rounded-full bg-[#F59E0B]/15 border border-[#F59E0B]/30 text-[#FCD34D] text-[10.5px] font-mono uppercase tracking-[0.08em]">
                            Pre-release
                          </span>
                        )}
                        {rel.name && rel.name !== rel.tag_name && (
                          <span className="text-[13.5px] text-[#9A9EAA]">{rel.name}</span>
                        )}
                      </div>
                      <div className="flex items-center gap-4 text-[12px] text-[#7E8391] font-mono">
                        <span>{formatDate(rel.published_at)}</span>
                        <a
                          href={rel.html_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[#9A9EAA] hover:text-white inline-flex items-center gap-1"
                        >
                          <span>Release notes</span>
                          <ArrowUpRight className="w-3 h-3" />
                        </a>
                      </div>
                    </div>

                    {rel.body && (
                      <p className="text-[13.5px] text-[#9A9EAA] leading-relaxed whitespace-pre-line max-w-[780px] line-clamp-4">
                        {rel.body.trim()}
                      </p>
                    )}

                    {/* Assets grid */}
                    {downloadableAssets.length > 0 ? (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                        {downloadableAssets.map((asset) => {
                          const isExe = asset.name.toLowerCase().endsWith('.exe')
                          return (
                            <a
                              key={asset.id}
                              href={getProxyUrl(rel.tag_name, asset)}
                              className="flex items-center justify-between gap-3 px-4 py-3 rounded-[12px] border border-white/[0.09] bg-[#0D0F14] hover:border-[#2DB4FF]/45 hover:bg-[#11151E] transition-colors group"
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <span
                                  className={`w-8 h-8 rounded-[8px] flex items-center justify-center shrink-0 ${
                                    isExe
                                      ? 'bg-[#2DB4FF]/15 text-[#4AC8FF]'
                                      : 'bg-white/[0.07] text-[#C8CAD2]'
                                  }`}
                                >
                                  <Package className="w-4 h-4" />
                                </span>
                                <div className="min-w-0">
                                  <div className="text-[13px] font-medium text-white truncate">
                                    {asset.name}
                                  </div>
                                  <div className="text-[11px] font-mono text-[#7E8391]">
                                    {formatBytes(asset.size)}
                                    {asset.download_count > 0
                                      ? ` · ${asset.download_count.toLocaleString()} downloads`
                                      : ''}
                                  </div>
                                </div>
                              </div>
                              <Download className="w-4 h-4 text-[#7E8391] group-hover:text-[#4AC8FF] shrink-0 transition-colors" />
                            </a>
                          )
                        })}
                      </div>
                    ) : (
                      <a
                        href={rel.html_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-[12.5px] text-[#4AC8FF] hover:underline"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>View assets on GitHub</span>
                      </a>
                    )}
                  </article>
                )
              })}
            </div>
          )}
        </section>
      </main>

      <HalftoneWordmarkFooter />
    </div>
  )
}
