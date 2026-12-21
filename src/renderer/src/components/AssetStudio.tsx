import React, { useEffect, useState } from 'react'
import {
  Sparkles,
  Box,
  Layers,
  CheckCircle2,
  ArrowRight,
  Upload,
  Globe,
  Search,
  Download,
  RefreshCw,
  Package,
  Image as ImageIcon,
  X,
  FolderOpen,
  Loader2
} from 'lucide-react'
import { useStudioStore, GeneratedAsset } from '../store/useStudioStore'
import { FREE_UNITY_ASSET_PACKS } from '../data/aaaAgentSystem'
import { LiveViewport } from './LiveViewport'
import { ScultaStudioPanel } from './ScultaStudioPanel'

type StudioMode = 'free-cc0' | 'unity-packs' | 'ai-3d' | 'sculta'

interface PolyAssetItem {
  id: string
  name: string
  type: 'models' | 'textures' | 'hdris'
  categories: string[]
  tags: string[]
  downloadCount: number
  thumbnailUrl: string
  assetUrl: string
}

export const AssetStudio: React.FC = () => {
  const { assets, activeAssetId, activeProject, selectAsset, addGeneratedAsset, setActiveSubTab } =
    useStudioStore()

  const [mode, setMode] = useState<StudioMode>('free-cc0')

  // Live Poly Haven CC0 state
  const [polyType, setPolyType] = useState<'models' | 'textures' | 'hdris'>('models')
  const [polyQuery, setPolyQuery] = useState('')
  const [polyAssets, setPolyAssets] = useState<PolyAssetItem[]>([])
  const [polyLoading, setPolyLoading] = useState(false)
  const [polyError, setPolyError] = useState<string | null>(null)
  const [importedIds, setImportedIds] = useState<string[]>([])
  const [downloadFolder, setDownloadFolder] = useState<string>(() => {
    try {
      return localStorage.getItem('frictioneer_asset_download_dir') || ''
    } catch {
      return ''
    }
  })
  const [downloadingId, setDownloadingId] = useState<string | null>(null)
  const [savedPaths, setSavedPaths] = useState<
    Record<string, { fullPath: string; folderPath: string; sizeKB: number }>
  >({})
  const [downloadError, setDownloadError] = useState<string | null>(null)

  // Image-to-3D Synthesis state
  const [prompt, setPrompt] = useState('')
  const [refImageName, setRefImageName] = useState<string | null>(null)
  const [provider, setProvider] = useState<'Tripo3D' | 'Meshy' | 'Rodin' | 'Hunyuan3D'>('Tripo3D')
  const [coacdThreshold, setCoacdThreshold] = useState('0.05')
  const [generating, setGenerating] = useState(false)

  const selected = assets.find((a) => a.id === activeAssetId) ?? assets[0]

  const loadPolyHaven = async (
    t: 'models' | 'textures' | 'hdris' = polyType,
    q: string = polyQuery
  ) => {
    setPolyLoading(true)
    setPolyError(null)
    try {
      if (window.Frictioneer?.assets.fetchPolyHaven) {
        const items = await window.Frictioneer.assets.fetchPolyHaven(t, q)
        setPolyAssets(items)
      } else {
        const res = await fetch(`https://api.polyhaven.com/assets?t=${t}`)
        const raw = (await res.json()) as Record<
          string,
          {
            name?: string
            categories?: string[]
            tags?: string[]
            download_count?: number
            thumbnail_url?: string
          }
        >
        const ql = q.trim().toLowerCase()
        const list = Object.entries(raw)
          .map(([id, meta]) => ({
            id,
            name: meta.name || id.replace(/_/g, ' '),
            type: t,
            categories: Array.isArray(meta.categories) ? meta.categories : [],
            tags: Array.isArray(meta.tags) ? meta.tags : [],
            downloadCount: meta.download_count ?? 0,
            thumbnailUrl:
              meta.thumbnail_url ||
              `https://cdn.polyhaven.com/asset_img/thumbs/${id}.png?width=512&height=512&format=webp`,
            assetUrl: `https://polyhaven.com/a/${id}`
          }))
          .filter(
            (item) =>
              !ql || item.name.toLowerCase().includes(ql) || item.id.toLowerCase().includes(ql)
          )
          .sort((a, b) => b.downloadCount - a.downloadCount)
          .slice(0, 24)
        setPolyAssets(list)
      }
    } catch {
      setPolyError('Could not reach api.polyhaven.com — check internet connection or retry.')
    } finally {
      setPolyLoading(false)
    }
  }

  useEffect(() => {
    if (mode === 'free-cc0' && polyAssets.length === 0) {
      loadPolyHaven(polyType, polyQuery)
    }
  }, [mode])

  const effectiveDownloadFolder = downloadFolder || activeProject?.path || ''

  const handlePickDownloadFolder = async () => {
    const picked = await window.Frictioneer?.project.selectRootFolder()
    if (picked) {
      setDownloadFolder(picked)
      try {
        localStorage.setItem('frictioneer_asset_download_dir', picked)
      } catch {
        // ignore storage errors
      }
    }
  }

  const handleImportPolyAsset = async (item: PolyAssetItem) => {
    const existing = savedPaths[item.id]
    if (existing) {
      await window.Frictioneer?.project.openInExplorer(existing.folderPath)
      return
    }
    if (downloadingId) return

    setDownloadingId(item.id)
    setDownloadError(null)
    try {
      if (window.Frictioneer?.assets.downloadModel) {
        const res = await window.Frictioneer.assets.downloadModel(
          item.id,
          effectiveDownloadFolder || undefined,
          !effectiveDownloadFolder
        )
        if (res.cancelled) return
        if (!res.ok) {
          setDownloadError(res.error || `Failed to download ${item.name}`)
          return
        }
        const finalFolder = res.folderPath || effectiveDownloadFolder
        if (finalFolder && !activeProject?.path) {
          setDownloadFolder(finalFolder)
          try {
            localStorage.setItem('frictioneer_asset_download_dir', finalFolder)
          } catch {
            // ignore storage errors
          }
        }
        if (res.fullPath && finalFolder) {
          setSavedPaths((prev) => ({
            ...prev,
            [item.id]: {
              fullPath: res.fullPath!,
              folderPath: finalFolder,
              sizeKB: res.sizeKB ?? 0
            }
          }))
        }
      }

      setImportedIds((prev) => (prev.includes(item.id) ? prev : [...prev, item.id]))
      addGeneratedAsset({
        id: `ph-${item.id}-${Date.now()}`,
        name: `${item.id}.${item.type === 'models' ? 'glb' : item.type === 'hdris' ? 'hdr' : 'jpg'}`,
        provider: 'Poly Haven',
        polyCount: item.type === 'models' ? 'CC0 LOD0–LOD2' : '4K PBR / HDRI',
        convexHulls: item.type === 'models' ? 12 : 0,
        pbrMaps: ['Albedo 4K', 'Normal', 'Roughness', 'AO'],
        status: 'ready',
        geometryType: 'pillar',
        accentColor: '#2B948B'
      })
    } catch (err) {
      setDownloadError(err instanceof Error ? err.message : `Failed to download ${item.name}`)
    } finally {
      setDownloadingId(null)
    }
  }

  const handlePickRefImage = async () => {
    const picked = await window.Frictioneer?.project.selectReferenceImage()
    if (picked) {
      const fileName = picked.split(/[/\\]/).pop() || picked
      setRefImageName(fileName)
      if (!prompt.trim()) {
        setPrompt(`3D game-ready mesh from ${fileName} with CoACD hulls`)
      }
    }
  }

  const handleGenerateAI = () => {
    if ((!prompt.trim() && !refImageName) || generating) return
    setGenerating(true)
    setTimeout(() => {
      const base = prompt.trim() || refImageName || 'Hero_Prop'
      const slug = base.replace(/[^a-zA-Z0-9]+/g, '_').slice(0, 22)
      const created: GeneratedAsset = {
        id: `asset-${Date.now()}`,
        name: `${slug || 'Hero_Prop'}.glb`,
        provider,
        polyCount: '18,640 tris',
        convexHulls: 16,
        pbrMaps: ['Albedo 4K', 'Normal', 'Roughness', 'Metallic'],
        status: 'ready',
        geometryType: 'mech',
        accentColor: '#2B948B'
      }
      addGeneratedAsset(created)
      setPrompt('')
      setRefImageName(null)
      setGenerating(false)
    }, 850)
  }

  return (
    <div
      className="h-full w-full flex flex-col overflow-hidden"
      style={{ backgroundColor: 'var(--bg-canvas)' }}
    >
      {/* Top Mode Bar (Pure Neutral Obsidian) */}
      <div
        className="h-[42px] px-4 flex items-center justify-between border-b shrink-0 select-none"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setMode('free-cc0')}
            className={`h-[28px] px-3 rounded-[7px] text-[12px] font-medium flex items-center gap-1.5 transition-colors ${
              mode === 'free-cc0'
                ? 'bg-[#1F1F21] text-white border border-white/[0.08]'
                : 'text-[#84848A] hover:text-white'
            }`}
          >
            <Globe className="w-3.5 h-3.5 text-[#5EEAD4]" />
            <span>Free CC0 Assets</span>
          </button>

          <button
            onClick={() => setMode('unity-packs')}
            className={`h-[28px] px-3 rounded-[7px] text-[12px] font-medium flex items-center gap-1.5 transition-colors ${
              mode === 'unity-packs'
                ? 'bg-[#1F1F21] text-white border border-white/[0.08]'
                : 'text-[#84848A] hover:text-white'
            }`}
          >
            <Package className="w-3.5 h-3.5 text-[#9A9AA2]" />
            <span>Unity Free Packs</span>
          </button>

          <button
            onClick={() => setMode('ai-3d')}
            className={`h-[28px] px-3 rounded-[7px] text-[12px] font-medium flex items-center gap-1.5 transition-colors ${
              mode === 'ai-3d'
                ? 'bg-[#1F1F21] text-white border border-white/[0.08]'
                : 'text-[#84848A] hover:text-white'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 text-[#5EEAD4]" />
            <span>Image to 3D</span>
          </button>

          <button
            onClick={() => setMode('sculta')}
            className={`h-[28px] px-3 rounded-[7px] text-[12px] font-medium flex items-center gap-1.5 transition-colors ${
              mode === 'sculta'
                ? 'bg-[#1F1F21] text-white border border-white/[0.08]'
                : 'text-[#84848A] hover:text-white'
            }`}
          >
            <Box className="w-3.5 h-3.5 text-[#5EEAD4]" />
            <span>Sculta 3D</span>
          </button>
        </div>

        <span className="text-[11px] font-mono text-[#6E6E74] hidden lg:inline">
          CC0 First · Custom Folder · Blender + Unity
        </span>
      </div>

      {/* MODE 1: LIVE FREE CC0 WEB ASSETS (POLY HAVEN REST API — UNIFORM UNCROPPED CARDS) */}
      {mode === 'free-cc0' && (
        <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
          <div
            className="px-5 py-3 flex items-center justify-between gap-3 border-b bg-[#111112] shrink-0"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <div className="flex items-center gap-1.5">
              {(['models', 'textures', 'hdris'] as const).map((t) => (
                <button
                  key={t}
                  onClick={() => {
                    setPolyType(t)
                    loadPolyHaven(t, polyQuery)
                  }}
                  className={`h-[28px] px-3 rounded-[7px] text-[12px] font-medium transition-colors ${
                    polyType === t
                      ? 'bg-[#222224] text-white border border-white/[0.08]'
                      : 'text-[#84848A] hover:text-white bg-white/[0.02]'
                  }`}
                >
                  {t === 'models' ? '3D Models' : t === 'textures' ? '4K PBR Textures' : 'HDRI Skyboxes'}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <div className="w-[240px] h-[30px] rounded-[7px] bg-[#0D0D0E] border border-white/[0.08] px-2.5 flex items-center gap-2">
                <Search className="w-3.5 h-3.5 text-[#6D6D74]" />
                <input
                  value={polyQuery}
                  onChange={(e) => setPolyQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') loadPolyHaven(polyType, polyQuery)
                  }}
                  placeholder="Search concrete, barrel, crate…"
                  className="flex-1 bg-transparent text-[12px] text-[#EDEDEF] placeholder:text-[#5E5E64] outline-none"
                />
              </div>
              <button
                onClick={handlePickDownloadFolder}
                title={
                  effectiveDownloadFolder
                    ? `Download folder: ${effectiveDownloadFolder}`
                    : 'Select custom download folder'
                }
                className="h-[30px] max-w-[200px] px-2.5 rounded-[7px] bg-[#1C1C1E] hover:bg-[#242427] border border-white/[0.08] text-[12px] text-[#E4E4E8] flex items-center gap-1.5 transition-colors"
              >
                <FolderOpen className="w-3.5 h-3.5 text-[#5EEAD4] shrink-0" />
                <span className="truncate">
                  {effectiveDownloadFolder
                    ? effectiveDownloadFolder.split(/[/\\]/).filter(Boolean).pop() ||
                      effectiveDownloadFolder
                    : 'Choose Folder'}
                </span>
              </button>
              <button
                onClick={() => loadPolyHaven(polyType, polyQuery)}
                className="h-[30px] px-3 rounded-[7px] bg-[#1C1C1E] hover:bg-[#242427] border border-white/[0.08] text-[12px] text-[#E4E4E8] flex items-center gap-1.5 transition-colors"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${polyLoading ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-5">
            {polyError && <p className="mb-4 text-[12.5px] text-[#F87171]">{polyError}</p>}
            {downloadError && (
              <div className="mb-4 px-3 py-2 rounded-[8px] bg-[#261416] border border-[#F87171]/30 text-[12px] text-[#FCA5A5] flex items-center justify-between gap-2">
                <span>{downloadError}</span>
                <button
                  onClick={() => setDownloadError(null)}
                  className="text-[#FCA5A5] hover:text-white"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {polyLoading ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {Array.from({ length: 8 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-[256px] rounded-[10px] bg-[#181819] border border-white/[0.06] animate-pulse"
                  />
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {polyAssets.map((item) => {
                  const imported = importedIds.includes(item.id)
                  const isDownloading = downloadingId === item.id
                  const saved = savedPaths[item.id]
                  return (
                    <div
                      key={item.id}
                      className="rounded-[10px] bg-[#171719] border border-white/[0.07] hover:border-white/[0.15] overflow-hidden flex flex-col transition-all group"
                    >
                      {/* Uniform 4:3 Uncropped Preview Frame (object-contain so nothing is ever cut!) */}
                      <div className="aspect-[4/3] w-full bg-[#0C0C0D] relative flex items-center justify-center p-3 overflow-hidden">
                        <img
                          src={item.thumbnailUrl}
                          alt={item.name}
                          loading="lazy"
                          className="max-w-full max-h-full w-auto h-auto object-contain group-hover:scale-[1.03] transition-transform duration-300"
                        />
                        <span className="absolute top-2.5 left-2.5 px-1.5 py-[1px] rounded text-[10px] font-mono bg-black/75 text-[#5EEAD4] border border-[#2B948B]/30">
                          CC0
                        </span>
                      </div>

                      <div className="p-3 flex-1 flex flex-col justify-between gap-2.5 border-t border-white/[0.05]">
                        <div>
                          <div className="text-[12.5px] font-medium text-[#EFEFF2] truncate">
                            {item.name}
                          </div>
                          <div className="text-[10.5px] text-[#78787E] font-mono mt-0.5 truncate">
                            {(item.downloadCount / 1000).toFixed(1)}k downloads ·{' '}
                            {item.categories[0] || item.type}
                          </div>
                        </div>
                        <button
                          onClick={() => handleImportPolyAsset(item)}
                          disabled={Boolean(downloadingId) && !saved}
                          title={saved ? `Open folder: ${saved.folderPath}` : undefined}
                          className={`w-full h-[28px] rounded-[6px] text-[11.5px] font-medium flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50 ${
                            imported || saved
                              ? 'bg-[#142A27] hover:bg-[#193531] text-[#5EEAD4] border border-[#2B948B]/35'
                              : 'bg-[#202022] hover:bg-[#2A2A2D] text-[#E4E4E8] border border-white/[0.07]'
                          }`}
                        >
                          {isDownloading ? (
                            <>
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              <span>Downloading…</span>
                            </>
                          ) : saved ? (
                            <>
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Saved ({saved.sizeKB} KB) · Open</span>
                            </>
                          ) : imported ? (
                            <>
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Staged + CoACD</span>
                            </>
                          ) : (
                            <>
                              <Download className="w-3.5 h-3.5" />
                              <span>{effectiveDownloadFolder ? 'Download to Folder' : 'Choose Folder & Save'}</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODE 2: UNITY OFFICIAL & CURATED FREE CC0 PACKS */}
      {mode === 'unity-packs' && (
        <div className="flex-1 overflow-y-auto p-6">
          <div className="max-w-[920px] mx-auto space-y-4">
            <div>
              <h2 className="text-[16px] font-semibold text-[#F4F4F6]">
                Official Unity Free Kits &amp; CC0 Libraries
              </h2>
              <p className="text-[12px] text-[#84848A] mt-0.5">
                Frictioneer pulls from these commercial-safe repositories before generating bespoke
                geometry, ensuring clean topology, rigs, and URP shaders.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {FREE_UNITY_ASSET_PACKS.map((pack) => {
                const imported = importedIds.includes(pack.id)
                return (
                  <div
                    key={pack.id}
                    className="p-4 rounded-[10px] bg-[#171719] border border-white/[0.07] hover:border-white/[0.14] flex flex-col justify-between gap-3 transition-all"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[13px] font-semibold text-[#F1F1F4]">
                          {pack.name}
                        </span>
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-white/[0.06] text-[#5EEAD4] shrink-0">
                          {pack.source}
                        </span>
                      </div>
                      <p className="text-[12px] text-[#86868C] mt-1.5 leading-relaxed">
                        {pack.highlights}
                      </p>
                    </div>

                    <div className="pt-2.5 border-t border-white/[0.06] flex items-center justify-between gap-2">
                      <span className="text-[10.5px] font-mono text-[#6E6E74] truncate">
                        {pack.license} · {pack.repoOrUrl}
                      </span>
                      <button
                        onClick={() => {
                          setImportedIds((p) => (p.includes(pack.id) ? p : [...p, pack.id]))
                          addGeneratedAsset({
                            id: `pack-${pack.id}-${Date.now()}`,
                            name: `${pack.id}.upm`,
                            provider: 'Poly Haven',
                            polyCount: pack.category,
                            convexHulls: 18,
                            pbrMaps: ['URP/HDRP Ready'],
                            status: 'ready',
                            geometryType: 'vehicle',
                            accentColor: '#2B948B'
                          })
                        }}
                        className={`h-[27px] px-3 rounded-[6px] text-[11px] font-medium shrink-0 transition-colors ${
                          imported
                            ? 'bg-[#142A27] text-[#5EEAD4] border border-[#2B948B]/35'
                            : 'text-white'
                        }`}
                        style={!imported ? { backgroundColor: 'var(--accent)' } : undefined}
                      >
                        {imported ? 'Installed' : 'Install Pack'}
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      )}

      {/* MODE 3: NATIVE FRICTIONEER IMAGE-TO-3D WORKBENCH (ZERO AI-SLOP KPI CARDS) */}
      {mode === 'ai-3d' && (
        <div className="flex-1 flex min-h-0 overflow-hidden">
          {/* Left Synthesis Controls & Staged Mesh List */}
          <div
            className="w-[310px] shrink-0 border-r bg-[#0F0F10] p-4 flex flex-col gap-4 overflow-y-auto"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <div className="space-y-3">
              {/* Provider Switcher */}
              <div className="grid grid-cols-4 gap-1 p-1 rounded-[8px] bg-[#161618] border border-white/[0.07]">
                {(['Tripo3D', 'Meshy', 'Rodin', 'Hunyuan3D'] as const).map((p) => (
                  <button
                    key={p}
                    onClick={() => setProvider(p)}
                    className={`h-[24px] rounded-[5px] text-[10.5px] font-medium transition-colors ${
                      provider === p ? 'bg-[#252528] text-white' : 'text-[#7E7E84] hover:text-white'
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>

              {/* Reference Image Drop/Pick Zone */}
              <div className="rounded-[9px] border border-dashed border-white/[0.12] bg-[#141416] p-3">
                {refImageName ? (
                  <div className="flex items-center justify-between gap-2 text-[12px]">
                    <span className="inline-flex items-center gap-2 text-[#ECECEF] truncate">
                      <ImageIcon className="w-3.5 h-3.5 text-[#5EEAD4] shrink-0" />
                      <span className="truncate">{refImageName}</span>
                    </span>
                    <button
                      onClick={() => setRefImageName(null)}
                      className="text-[#78787E] hover:text-white"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={handlePickRefImage}
                    className="w-full py-2 flex flex-col items-center justify-center gap-1 text-[#84848A] hover:text-white transition-colors"
                  >
                    <Upload className="w-4 h-4 text-[#78787E]" />
                    <span className="text-[11.5px] font-medium">Attach concept image</span>
                    <span className="text-[10px] font-mono text-[#606066]">PNG, JPG, WEBP</span>
                  </button>
                )}
              </div>

              {/* Prompt Input */}
              <textarea
                rows={3}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="Describe geometry, wear, and scale (e.g. reinforced concrete bridge pillar, 4m tall)…"
                className="w-full rounded-[8px] bg-[#151517] border border-white/[0.08] focus:border-white/[0.18] px-3 py-2 text-[12px] text-[#EDEDEF] placeholder:text-[#5E5E64] outline-none resize-none transition-colors"
              />

              {/* CoACD & LOD Settings Row */}
              <div className="flex items-center justify-between text-[11px] font-mono text-[#7E7E84] px-0.5">
                <span>CoACD Threshold</span>
                <div className="flex items-center gap-1">
                  {['0.03', '0.05', '0.08'].map((val) => (
                    <button
                      key={val}
                      onClick={() => setCoacdThreshold(val)}
                      className={`px-1.5 py-0.5 rounded text-[10.5px] transition-colors ${
                        coacdThreshold === val
                          ? 'bg-[#1F1F22] text-[#5EEAD4] border border-[#2B948B]/40'
                          : 'text-[#6E6E74] hover:text-white'
                      }`}
                    >
                      {val}
                    </button>
                  ))}
                </div>
              </div>

              <button
                onClick={handleGenerateAI}
                disabled={generating || (!prompt.trim() && !refImageName)}
                className="w-full h-[34px] rounded-[8px] text-[12px] font-medium text-white flex items-center justify-center gap-1.5 transition-opacity disabled:opacity-45"
                style={{ backgroundColor: 'var(--accent)' }}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{generating ? 'Synthesizing + CoACD…' : 'Generate 3D Mesh'}</span>
              </button>
            </div>

            {/* Staged Meshes List */}
            <div className="pt-3 border-t border-white/[0.06] space-y-1.5">
              <div className="text-[11px] font-medium text-[#76767C] px-1">
                Staged Meshes ({assets.length})
              </div>
              {assets.map((asset) => {
                const active = asset.id === selected.id
                return (
                  <button
                    key={asset.id}
                    onClick={() => selectAsset(asset.id)}
                    className={`w-full px-2.5 py-2 rounded-[7px] text-left border transition-colors ${
                      active
                        ? 'bg-[#1C1C1E] border-white/[0.1]'
                        : 'bg-transparent border-transparent hover:bg-white/[0.04]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12px] font-medium text-[#ECECEF] truncate">
                        {asset.name}
                      </span>
                      <span className="text-[10px] font-mono text-[#78787E] shrink-0">
                        {asset.provider}
                      </span>
                    </div>
                    <div className="mt-0.5 flex items-center gap-2 text-[10.5px] text-[#6E6E74] font-mono">
                      <span>{asset.polyCount}</span>
                      <span>·</span>
                      <span className="text-[#5EEAD4]">{asset.convexHulls} hulls</span>
                    </div>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Right Workspace: Full Interactive 3D Mesh + CoACD Preview + Slim Spec Footer */}
          <div className="flex-1 flex flex-col min-w-0 bg-[#131314]">
            {/* Interactive 3D Canvas fills the entire preview space */}
            <div className="flex-1 min-h-0 relative">
              <LiveViewport compact />
            </div>

            {/* Slim Native Inspector Footer Bar */}
            <div
              className="h-[52px] px-4 border-t bg-[#101011] flex items-center justify-between gap-4 shrink-0"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <div className="flex items-center gap-4 min-w-0 text-[12px]">
                <span className="font-medium text-[#F1F1F4] truncate">{selected.name}</span>
                <span className="hidden sm:inline-flex items-center gap-1.5 font-mono text-[11px] text-[#8A8A90]">
                  <Box className="w-3.5 h-3.5 text-[#78787E]" />
                  {selected.polyCount}
                </span>
                <span className="hidden md:inline-flex items-center gap-1.5 font-mono text-[11px] text-[#5EEAD4]">
                  <Layers className="w-3.5 h-3.5" />
                  {selected.convexHulls} CoACD hulls ({coacdThreshold})
                </span>
                <span className="hidden xl:inline font-mono text-[11px] text-[#6E6E74] truncate">
                  {selected.pbrMaps.join(' · ')}
                </span>
              </div>

              <button
                onClick={() => setActiveSubTab('viewport')}
                className="h-[30px] px-3 rounded-[7px] text-[11.5px] font-medium text-white flex items-center gap-1.5 shrink-0"
                style={{ backgroundColor: 'var(--accent)' }}
              >
                <span>Open in Viewport</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}
      {mode === 'sculta' && <ScultaStudioPanel />}
    </div>
  )
}
