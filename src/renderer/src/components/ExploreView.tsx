import React, { useMemo, useState } from 'react'
import {
  Search,
  ChevronDown,
  ArrowRight,
  Check,
  ChevronRight,
  Plus,
  Star
} from 'lucide-react'
import { useStudioStore } from '../store/useStudioStore'
import { THEMES_CATALOG, PluginItem, ThemeItem } from '../data/explore'

export const ExploreView: React.FC = () => {
  const {
    exploreSection,
    setExploreSection,
    plugins,
    togglePluginInstalled,
    skills,
    toggleSkillEnabled,
    activeTheme,
    setActiveTheme
  } = useStudioStore()

  const [query, setQuery] = useState('')
  const [selectedCategory, setSelectedCategory] = useState<string>('All')
  const [catOpen, setCatOpen] = useState(false)
  const [sectionMenuOpen, setSectionMenuOpen] = useState(false)
  const [detailTheme, setDetailTheme] = useState<ThemeItem | null>(null)

  const categories = [
    'All',
    'Game Engines & MCPs',
    '3D Generation & Assets',
    'Heavy Physics Packs',
    'Audio, VFX & Shaders',
    'Integrations & Cloud'
  ]

  const filteredPlugins = useMemo(() => {
    const q = query.trim().toLowerCase()
    return plugins.filter((p) => {
      const matchesCat = selectedCategory === 'All' || p.category === selectedCategory
      const matchesQuery =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
      return matchesCat && matchesQuery
    })
  }, [plugins, query, selectedCategory])

  const groupedPlugins = useMemo(() => {
    const groups: Array<{ title: string; items: PluginItem[] }> = []

    if (selectedCategory === 'All' && !query.trim()) {
      const featuredIds = ['unity-mcp', 'tripo3d', 'libre-fracture', 'unity-render-streaming']
      groups.push({
        title: 'Featured',
        items: plugins.filter((p) => featuredIds.includes(p.id))
      })
    }

    const cats =
      selectedCategory === 'All'
        ? categories.slice(1)
        : [selectedCategory]

    for (const c of cats) {
      const items = filteredPlugins.filter((p) => p.category === c)
      if (items.length > 0) {
        groups.push({ title: c, items })
      }
    }
    return groups
  }, [filteredPlugins, plugins, selectedCategory, query])

  const filteredSkills = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return skills
    return skills.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.description.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q)
    )
  }, [skills, query])

  const sectionLabel =
    exploreSection === 'plugins'
      ? 'Plugins'
      : exploreSection === 'skills'
      ? 'Skills'
      : 'Themes'

  return (
    <div
      className="flex-1 h-full flex flex-col overflow-hidden"
      style={{ backgroundColor: 'var(--bg-canvas)' }}
    >
      {/* Top Breadcrumb Strip (Clickable: Explore > Plugins / Skills / Themes > Category / Detail) */}
      <div
        className="h-[42px] px-5 flex items-center gap-1.5 border-b text-[12px] shrink-0 select-none relative app-no-drag"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <button
          type="button"
          onClick={() => {
            setDetailTheme(null)
            setSelectedCategory('All')
            setQuery('')
            setSectionMenuOpen(false)
            setExploreSection('plugins')
          }}
          className="px-2 py-1 rounded-md text-[#8A8A96] hover:text-white hover:bg-white/[0.06] transition-colors cursor-pointer"
        >
          Explore
        </button>
        <ChevronRight className="w-3.5 h-3.5 text-[#545460] shrink-0" />
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              if (detailTheme || selectedCategory !== 'All') {
                setDetailTheme(null)
                setSelectedCategory('All')
              } else {
                setSectionMenuOpen((v) => !v)
              }
            }}
            className={`px-2 py-1 rounded-md flex items-center gap-1 transition-colors cursor-pointer ${
              detailTheme || (exploreSection === 'plugins' && selectedCategory !== 'All')
                ? 'text-[#8A8A96] hover:text-white hover:bg-white/[0.06]'
                : 'text-[#EAEAEF] font-medium hover:bg-white/[0.06]'
            }`}
          >
            <span>{sectionLabel}</span>
            <ChevronDown className="w-3 h-3 opacity-60" />
          </button>

          {sectionMenuOpen && (
            <>
              <div className="fixed inset-0 z-30" onClick={() => setSectionMenuOpen(false)} />
              <div
                className="absolute left-0 top-[calc(100%+4px)] z-40 w-[148px] rounded-[9px] border shadow-xl py-1"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  borderColor: 'var(--border-strong)'
                }}
              >
                {(['plugins', 'skills', 'themes'] as const).map((sec) => {
                  const lbl = sec === 'plugins' ? 'Plugins' : sec === 'skills' ? 'Skills' : 'Themes'
                  const active = exploreSection === sec
                  return (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => {
                        setExploreSection(sec)
                        setDetailTheme(null)
                        setSelectedCategory('All')
                        setSectionMenuOpen(false)
                      }}
                      className={`w-full px-3 py-1.5 text-left text-[12px] flex items-center justify-between transition-colors ${
                        active ? 'text-white bg-white/[0.08]' : 'text-[#A8A8B4] hover:text-white hover:bg-white/[0.04]'
                      }`}
                    >
                      <span>{lbl}</span>
                      {active && <Check className="w-3 h-3 text-[#5EEAD4]" />}
                    </button>
                  )
                })}
              </div>
            </>
          )}
        </div>
        {exploreSection === 'plugins' && selectedCategory !== 'All' && (
          <>
            <ChevronRight className="w-3.5 h-3.5 text-[#545460] shrink-0" />
            <button
              type="button"
              onClick={() => setSelectedCategory('All')}
              title="Click to show all categories"
              className="px-2 py-1 rounded-md text-[#EAEAEF] font-medium hover:bg-white/[0.06] transition-colors"
            >
              {selectedCategory}
            </button>
          </>
        )}
        {detailTheme && (
          <>
            <ChevronRight className="w-3.5 h-3.5 text-[#545460] shrink-0" />
            <span className="px-2 py-1 text-[#EAEAEF] font-medium">{detailTheme.name}</span>
          </>
        )}
      </div>

      {/* DEDICATED THEME DETAIL PAGE (Ditto to Fuji Theme Detail Screenshot) */}
      {detailTheme ? (
        <div className="flex-1 overflow-y-auto px-8 py-8">
          <div className="max-w-[780px] mx-auto space-y-6 pb-12">
            {/* Hero 16:9 Wallpaper Showcase + Floating Mini-IDE Window */}
            <div
              className="relative aspect-[16/9] w-full rounded-[14px] overflow-hidden border border-white/[0.09] shadow-2xl"
              style={{ background: detailTheme.wallpaperCss }}
            >
              {detailTheme.hasDitherOverlay && (
                <div
                  className="absolute inset-0 opacity-65 pointer-events-none"
                  style={{
                    backgroundImage:
                      'radial-gradient(rgba(255,255,255,0.22) 1px, transparent 1px)',
                    backgroundSize: '4px 4px'
                  }}
                />
              )}

              {/* Floating Mini-IDE Preview */}
              <div
                className="absolute right-[6%] bottom-[8%] w-[42%] h-[46%] rounded-[9px] border border-white/[0.15] shadow-[0_18px_40px_rgba(0,0,0,0.72)] overflow-hidden flex"
                style={{ backgroundColor: detailTheme.chromeColor }}
              >
                <div className="w-[24%] h-full border-r border-white/[0.07] p-2 space-y-1.5">
                  <div className="w-full h-1.5 rounded bg-white/[0.18]" />
                  <div className="w-3/4 h-1 rounded bg-white/[0.09]" />
                  <div className="w-4/5 h-1 rounded bg-white/[0.09]" />
                  <div className="w-2/3 h-1 rounded bg-white/[0.09]" />
                </div>
                <div
                  className="flex-1 h-full p-2.5 flex flex-col justify-between"
                  style={{ backgroundColor: detailTheme.canvasColor }}
                >
                  <div className="space-y-1.5">
                    <div className="w-1/2 h-1.5 rounded bg-white/[0.22]" />
                    <div className="w-4/5 h-1 rounded bg-white/[0.1]" />
                    <div className="w-2/3 h-1 rounded bg-white/[0.1]" />
                  </div>
                  <div
                    className="h-5 rounded-[5px] border border-white/[0.08] px-1.5 flex items-center justify-between"
                    style={{ backgroundColor: detailTheme.surfaceColor }}
                  >
                    <span className="w-10 h-1 rounded bg-white/[0.14]" />
                    <span
                      className="w-3.5 h-3 rounded-[3px]"
                      style={{ backgroundColor: detailTheme.accentColor }}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Title + Description + Add/Active Button */}
            <div className="flex items-start justify-between gap-4">
              <div>
                <h1 className="text-[22px] font-semibold text-[#F4F4F7] tracking-[-0.02em]">
                  {detailTheme.name}
                </h1>
                <p className="text-[13px] text-[#8A8A98] mt-1">{detailTheme.description}</p>
              </div>
              <button
                onClick={() => setActiveTheme(detailTheme.id)}
                className={`h-[34px] px-4 rounded-[8px] text-[12.5px] font-medium flex items-center gap-1.5 border transition-colors shrink-0 ${
                  activeTheme === detailTheme.id
                    ? 'bg-[#143322] text-[#4ADE80] border-[#22C55E]/30'
                    : 'bg-[#1D1E26] hover:bg-[#262732] text-[#F2F2F5] border-white/[0.1]'
                }`}
              >
                {activeTheme === detailTheme.id ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>Active</span>
                  </>
                ) : (
                  <>
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add</span>
                  </>
                )}
              </button>
            </div>

            {/* 4-Column Metadata Strip (Made by | Wallpaper | Effect | Version) */}
            <div
              className="grid grid-cols-4 gap-4 py-4 border-y"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <div>
                <div className="text-[11px] text-[#767684]">Made by</div>
                <div className="text-[12.5px] font-medium text-[#ECECF0] mt-0.5">
                  {detailTheme.author}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#767684]">Wallpaper</div>
                <div className="text-[12.5px] font-medium text-[#ECECF0] mt-0.5">
                  {detailTheme.wallpaperName}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#767684]">Effect</div>
                <div className="text-[12.5px] font-medium text-[#ECECF0] mt-0.5">
                  {detailTheme.effect}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#767684]">Version</div>
                <div className="text-[12.5px] font-medium text-[#ECECF0] mt-0.5">
                  {detailTheme.version}
                </div>
              </div>
            </div>

            {/* Light and Dark Mode Preview Pair */}
            <div className="space-y-3">
              <div>
                <h2 className="text-[13.5px] font-medium text-[#ECECF0]">Light and dark</h2>
                <p className="text-[12px] text-[#7E7E8C] mt-0.5">
                  Adding it applies these colors with the wallpaper and effect
                </p>
              </div>
              <div className="grid grid-cols-2 gap-4">
                {/* Light Preview */}
                <div
                  className="h-[156px] rounded-[11px] p-4 pb-0 overflow-hidden border border-white/[0.08] flex flex-col justify-end"
                  style={{ background: detailTheme.wallpaperCss }}
                >
                  <div className="h-[118px] rounded-t-[8px] bg-[#F6F7FA] border border-black/10 shadow-xl flex overflow-hidden">
                    <div className="w-[24%] bg-[#ECEEF2] border-r border-black/5 p-2 space-y-1.5">
                      <div className="w-full h-1.5 rounded bg-black/15" />
                      <div className="w-2/3 h-1 rounded bg-black/10" />
                    </div>
                    <div className="flex-1 p-3 space-y-2">
                      <div className="w-1/2 h-2 rounded bg-black/15" />
                      <div className="w-3/4 h-1.5 rounded bg-black/10" />
                      <div
                        className="w-12 h-3 rounded"
                        style={{ backgroundColor: detailTheme.accentColor }}
                      />
                    </div>
                  </div>
                </div>

                {/* Dark Preview */}
                <div
                  className="h-[156px] rounded-[11px] p-4 pb-0 overflow-hidden border border-white/[0.08] flex flex-col justify-end"
                  style={{ background: detailTheme.wallpaperCss }}
                >
                  <div
                    className="h-[118px] rounded-t-[8px] border border-white/[0.12] shadow-xl flex overflow-hidden"
                    style={{ backgroundColor: detailTheme.canvasColor }}
                  >
                    <div
                      className="w-[24%] border-r border-white/[0.07] p-2 space-y-1.5"
                      style={{ backgroundColor: detailTheme.chromeColor }}
                    >
                      <div className="w-full h-1.5 rounded bg-white/15" />
                      <div className="w-2/3 h-1 rounded bg-white/10" />
                    </div>
                    <div className="flex-1 p-3 space-y-2">
                      <div className="w-1/2 h-2 rounded bg-white/15" />
                      <div className="w-3/4 h-1.5 rounded bg-white/10" />
                      <div
                        className="w-12 h-3 rounded"
                        style={{ backgroundColor: detailTheme.accentColor }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : (
      /* Scrollable Marketplace Body */
      <div className="flex-1 overflow-y-auto px-8 py-9">
        <div className="max-w-[780px] mx-auto">
          {/* Header Row */}
          <div className="flex items-start justify-between gap-4 mb-5">
            <div>
              <h1 className="text-[22px] font-semibold text-[#F4F4F7] tracking-[-0.02em]">
                {sectionLabel}
              </h1>
              <p className="text-[12.5px] text-[#848492] mt-1">
                {exploreSection === 'plugins'
                  ? 'Extend what Frictioneer can do with engines, 3D generators, heavy physics packs, and cloud tools'
                  : exploreSection === 'skills'
                  ? 'Reusable AAA game-dev procedures that guide Captains through destruction, colliders, and QA'
                  : 'Palettes for light and dark, some with a wallpaper'}
              </p>
            </div>

            {/* Search Input */}
            <div className="w-[228px] h-[34px] rounded-[8px] bg-[#16161B] border border-white/[0.08] px-3 flex items-center gap-2 focus-within:border-white/[0.18] transition-colors">
              <Search className="w-3.5 h-3.5 text-[#6D6D7A]" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={`Search ${sectionLabel.toLowerCase()}`}
                className="flex-1 bg-transparent text-[12.5px] text-[#EDEDEF] placeholder:text-[#646470] outline-none"
              />
            </div>
          </div>

          {/* Sub-Nav Pills (Plugins | Skills | Themes) + Categories Dropdown */}
          <div className="flex items-center justify-between mb-7">
            <div className="flex items-center gap-1">
              {(['plugins', 'skills', 'themes'] as const).map((sec) => {
                const active = exploreSection === sec
                return (
                  <button
                    key={sec}
                    onClick={() => setExploreSection(sec)}
                    className={`h-[30px] px-3 rounded-[7px] text-[12.5px] font-medium capitalize transition-colors ${
                      active
                        ? 'bg-[#222229] text-white border border-white/[0.08]'
                        : 'text-[#848490] hover:text-[#DFDFE6] border border-transparent'
                    }`}
                  >
                    {sec}
                  </button>
                )
              })}
            </div>

            {exploreSection === 'plugins' && (
              <div className="relative">
                <button
                  onClick={() => setCatOpen((v) => !v)}
                  className="h-[30px] px-2.5 rounded-[7px] text-[12px] text-[#9898A6] hover:text-white hover:bg-white/[0.05] flex items-center gap-1.5 transition-colors"
                >
                  <span>{selectedCategory === 'All' ? 'Categories' : selectedCategory}</span>
                  <ChevronDown className="w-3.5 h-3.5 opacity-70" />
                </button>

                {catOpen && (
                  <>
                    <div className="fixed inset-0 z-20" onClick={() => setCatOpen(false)} />
                    <div className="absolute right-0 top-[calc(100%+6px)] z-30 w-[210px] py-1 rounded-[9px] bg-[#18181E] border border-white/[0.1] shadow-2xl">
                      {categories.map((cat) => (
                        <button
                          key={cat}
                          onClick={() => {
                            setSelectedCategory(cat)
                            setCatOpen(false)
                          }}
                          className={`w-full px-3 py-1.5 text-left text-[12px] flex items-center justify-between hover:bg-white/[0.06] ${
                            selectedCategory === cat ? 'text-white font-medium' : 'text-[#9A9AA8]'
                          }`}
                        >
                          <span>{cat}</span>
                          {selectedCategory === cat && (
                            <Check className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                          )}
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>
            )}
          </div>

          {/* PLUGINS TAB */}
          {exploreSection === 'plugins' && (
            <div className="space-y-8 pb-10">
              {groupedPlugins.map((group) => (
                <section key={group.title}>
                  <div className="flex items-center justify-between mb-3">
                    <h2 className="text-[12.5px] font-medium text-[#9A9AA8]">{group.title}</h2>
                    <button
                      onClick={() =>
                        setSelectedCategory(
                          group.title === 'Featured' ? 'All' : group.title
                        )
                      }
                      className="text-[11.5px] text-[#787886] hover:text-[#DFDFE8] flex items-center gap-1 transition-colors"
                    >
                      <span>View all</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>

                  <div className="group/list grid grid-cols-1 md:grid-cols-2 gap-1.5">
                    {group.items.map((plugin) => (
                      <div
                        key={`${group.title}-${plugin.id}`}
                        onClick={() => togglePluginInstalled(plugin.id)}
                        className="group p-2.5 rounded-[10px] flex items-center gap-3.5 cursor-pointer border border-transparent transition-all duration-150 group-hover/list:opacity-50 hover:!opacity-100 hover:bg-[#1E1F22] hover:border-white/[0.06]"
                      >
                        {/* 40x40 Brand Icon Tile + Verified/Installed Corner Badge */}
                        <div className="relative shrink-0">
                          <div
                            className="w-[40px] h-[40px] rounded-[9px] flex items-center justify-center font-mono font-bold text-[13px] shadow-sm border border-white/[0.08]"
                            style={{ backgroundColor: plugin.iconBg, color: plugin.iconFg }}
                          >
                            {plugin.iconLabel}
                          </div>
                          {plugin.verified && (
                            <span
                              className={`absolute -bottom-1 -right-1 w-[15px] h-[15px] rounded-full flex items-center justify-center border-2 border-[#111114] ${
                                plugin.installed
                                  ? 'bg-[#EDEDEF] text-[#0A0A0C]'
                                  : 'bg-[#2A2A34] text-[#8E8E9B]'
                              }`}
                            >
                              <Check className="w-2.5 h-2.5 stroke-[3]" />
                            </span>
                          )}
                        </div>

                        {/* Text */}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="text-[13px] font-medium text-[#F0F0F4] truncate">
                              {plugin.name}
                            </span>
                            {plugin.installed && (
                              <span className="text-[10px] font-medium px-1.5 py-[1px] rounded bg-[#143322] text-[#4ADE80] border border-[#22C55E]/20 shrink-0">
                                Active
                              </span>
                            )}
                          </div>
                          <p className="text-[12px] text-[#7D7D8A] truncate mt-0.5">
                            {plugin.description}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              ))}
            </div>
          )}

          {/* SKILLS TAB (Exact 2-column compact row layout with spotlight focus hover & star counts) */}
          {exploreSection === 'skills' && (
            <div className="group/list grid grid-cols-1 md:grid-cols-2 gap-1.5 pb-10">
              {filteredSkills.map((skill) => (
                <div
                  key={skill.id}
                  onClick={() => toggleSkillEnabled(skill.id)}
                  className="group p-2.5 rounded-[10px] flex items-center gap-3.5 cursor-pointer border border-transparent transition-all duration-150 group-hover/list:opacity-50 hover:!opacity-100 hover:bg-[#1E1F22] hover:border-white/[0.06]"
                >
                  {/* 40x40 Icon Tile + Verified Checkmark Badge */}
                  <div className="relative shrink-0">
                    <div
                      className="w-[40px] h-[40px] rounded-[9px] flex items-center justify-center font-mono font-semibold text-[12px] text-[#ECECF0] border border-white/[0.1]"
                      style={{ backgroundColor: skill.iconBg }}
                    >
                      {skill.iconLabel}
                    </div>
                    <span
                      className={`absolute -bottom-1 -right-1 w-[15px] h-[15px] rounded-full flex items-center justify-center border-2 border-[#131314] ${
                        skill.enabled
                          ? 'bg-[#EDEDEF] text-[#0A0A0B]'
                          : 'bg-[#2A2A34] text-[#8E8E9B]'
                      }`}
                    >
                      <Check className="w-2.5 h-2.5 stroke-[3]" />
                    </span>
                  </div>

                  {/* Title & 1-line Description */}
                  <div className="min-w-0 flex-1">
                    <div className="text-[13px] font-medium text-[#ECECF0] group-hover:text-white truncate">
                      {skill.name}
                    </div>
                    <p className="text-[12px] text-[#7D7D8A] group-hover:text-[#9C9CA8] truncate mt-0.5">
                      {skill.description}
                    </p>
                  </div>

                  {/* Right Star Count & Author */}
                  <div className="text-right shrink-0 pl-2">
                    <div className="inline-flex items-center gap-1 text-[11.5px] font-mono text-[#8C8C98] group-hover:text-[#D8D8E2]">
                      <Star className="w-3 h-3" />
                      <span>{skill.stars}</span>
                    </div>
                    <div className="text-[11px] text-[#6E6E7C] group-hover:text-[#9898A6] mt-0.5">
                      {skill.author}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* THEMES TAB (Exact wallpaper cards + floating mini-IDE preview matching reference screenshot) */}
          {exploreSection === 'themes' && (
            <div className="space-y-7 pb-10">
              {(['Popular', 'By Frictioneer'] as const).map((groupName) => {
                const items = THEMES_CATALOG.filter(
                  (t) =>
                    t.group === groupName &&
                    (!query.trim() ||
                      t.name.toLowerCase().includes(query.trim().toLowerCase()) ||
                      t.author.toLowerCase().includes(query.trim().toLowerCase()))
                )
                if (items.length === 0) return null
                return (
                  <section key={groupName}>
                    <h2 className="text-[12.5px] font-medium text-[#9A9AA8] mb-3.5">
                      {groupName}
                    </h2>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                      {items.map((theme) => {
                        const active = activeTheme === theme.id
                        return (
                          <button
                            key={theme.id}
                            onClick={() => setDetailTheme(theme)}
                            className="group text-left focus:outline-none"
                          >
                            {/* 16:10 Wallpaper Card with Floating Mini-IDE Window */}
                            <div
                              className={`relative aspect-[16/10] w-full rounded-[12px] overflow-hidden border transition-all ${
                                active
                                  ? 'border-white/[0.32] ring-2 ring-white/[0.12]'
                                  : 'border-white/[0.08] group-hover:border-white/[0.2]'
                              }`}
                              style={{ background: theme.wallpaperCss }}
                            >
                              {theme.hasDitherOverlay && (
                                <div
                                  className="absolute inset-0 opacity-65 pointer-events-none"
                                  style={{
                                    backgroundImage:
                                      'radial-gradient(rgba(255,255,255,0.22) 1px, transparent 1px)',
                                    backgroundSize: '4px 4px'
                                  }}
                                />
                              )}

                              {/* Floating Miniature IDE Window (Bottom-Right) */}
                              <div
                                className="absolute bottom-3 right-3 w-[44%] h-[42%] rounded-[7px] border border-white/[0.14] shadow-[0_12px_28px_rgba(0,0,0,0.65)] overflow-hidden flex"
                                style={{ backgroundColor: theme.chromeColor }}
                              >
                                <div className="w-[26%] h-full border-r border-white/[0.07] p-1.5 space-y-1">
                                  <div className="w-full h-1.5 rounded-sm bg-white/[0.15]" />
                                  <div className="w-3/4 h-1 rounded-sm bg-white/[0.08]" />
                                  <div className="w-4/5 h-1 rounded-sm bg-white/[0.08]" />
                                </div>
                                <div
                                  className="flex-1 h-full p-2 flex flex-col justify-between"
                                  style={{ backgroundColor: theme.canvasColor }}
                                >
                                  <div className="space-y-1">
                                    <div className="w-2/3 h-1.5 rounded-sm bg-white/[0.2]" />
                                    <div className="w-1/2 h-1 rounded-sm bg-white/[0.1]" />
                                  </div>
                                  <div
                                    className="h-3.5 rounded-[4px] border border-white/[0.08] px-1 flex items-center justify-between"
                                    style={{ backgroundColor: theme.surfaceColor }}
                                  >
                                    <span className="w-6 h-1 rounded bg-white/[0.12]" />
                                    <span
                                      className="w-2.5 h-2 rounded-[2px]"
                                      style={{ backgroundColor: theme.accentColor }}
                                    />
                                  </div>
                                </div>
                              </div>

                              {active && (
                                <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-full bg-black/70 backdrop-blur-md border border-white/[0.15] text-[10.5px] font-medium text-white">
                                  Active
                                </span>
                              )}
                            </div>

                            {/* Single Clean Metadata Row Below Card */}
                            <div className="mt-2.5 px-0.5 flex items-center justify-between text-[12.5px]">
                              <div className="flex items-center gap-2">
                                {/* 2x2 Mini Palette Swatch */}
                                <span className="w-[15px] h-[15px] rounded-[4px] overflow-hidden grid grid-cols-2 grid-rows-2 border border-white/[0.14] shrink-0">
                                  <span style={{ backgroundColor: theme.chromeColor }} />
                                  <span style={{ backgroundColor: theme.canvasColor }} />
                                  <span style={{ backgroundColor: theme.surfaceColor }} />
                                  <span style={{ backgroundColor: theme.accentColor }} />
                                </span>
                                <span className="font-medium text-[#ECECF0] group-hover:text-white">
                                  {theme.name}
                                </span>
                              </div>
                              <span className="text-[11.5px] text-[#6E6E7B]">{theme.author}</span>
                            </div>
                          </button>
                        )
                      })}
                    </div>
                  </section>
                )
              })}
            </div>
          )}
        </div>
      </div>
      )}
    </div>
  )
}
