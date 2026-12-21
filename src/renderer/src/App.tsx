import React, { useEffect, useRef, useState } from 'react'
import { ShieldCheck, Terminal, X } from 'lucide-react'
import { TitleBar } from './components/TitleBar'
import { Sidebar } from './components/Sidebar'
import { NewThreadView } from './components/NewThreadView'
import { ConversationView } from './components/ConversationView'
import { ExploreView } from './components/ExploreView'
import { SettingsView } from './components/SettingsView'
import { CaptainModal } from './components/CaptainModal'
import { ShareChatModal } from './components/ShareChatModal'
import { OnboardingFlow } from './components/OnboardingFlow'
import { PostLoginOnboarding } from './components/PostLoginOnboarding'
import { PixelSwarmCanvas } from './components/PixelSwarmCanvas'
import {
  loadUserOnboardingFromFirestore,
  saveThreadToFirestore,
  subscribeAppRelease,
  subscribeAuthState
} from './lib/firebase'
import { useStudioStore } from './store/useStudioStore'

function isNewerVersion(latest: string, current: string): boolean {
  const a = latest.replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0)
  const b = current.replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0)
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const av = a[i] || 0
    const bv = b[i] || 0
    if (av > bv) return true
    if (av < bv) return false
  }
  return false
}

export const App: React.FC = () => {
  const {
    topTabs,
    activeTopTabId,
    activeTheme,
    authUser,
    setDefaultProjectsRoot,
    setAuthUser,
    hydrateThreadsFromCloud,
    setAppUpdate,
    pendingPermissionPrompt,
    setPendingPermissionPrompt,
    replyPermissionPrompt
  } = useStudioStore()
  const [authChecked, setAuthChecked] = useState(false)
  const [showOnboarding, setShowOnboarding] = useState(false)
  const [showProfileOnboarding, setShowProfileOnboarding] = useState(false)
  const [showFishCanvas, setShowFishCanvas] = useState(true)
  const hydratedUidRef = useRef<string | null>(null)

  useEffect(() => {
    const saved = localStorage.getItem('Frictioneer_auth_user')
    if (saved) {
      try {
        setAuthUser(JSON.parse(saved))
        setShowOnboarding(false)
        setAuthChecked(true)
      } catch {
        // ignore malformed cache
      }
    }

    const unsub = subscribeAuthState((user) => {
      if (user) {
        const profile = {
          uid: user.uid,
          email: user.email,
          displayName: user.displayName,
          photoURL: user.photoURL
        }
        setAuthUser(profile)
        localStorage.setItem('Frictioneer_auth_user', JSON.stringify(profile))
        setShowOnboarding(false)
      } else if (!localStorage.getItem('Frictioneer_auth_user')) {
        setAuthUser(null)
        setShowOnboarding(true)
      }
      setAuthChecked(true)
    })
    return () => unsub()
  }, [setAuthUser])

  useEffect(() => {
    if (authUser?.uid && hydratedUidRef.current !== authUser.uid) {
      hydratedUidRef.current = authUser.uid
      hydrateThreadsFromCloud(authUser.uid)

      // Check if this user has completed first-time profile onboarding
      const localKey = `frictioneer_profile_onboarded_${authUser.uid}`
      if (!localStorage.getItem(localKey)) {
        loadUserOnboardingFromFirestore(authUser.uid)
          .then((existing) => {
            if (existing) {
              localStorage.setItem(localKey, JSON.stringify(existing))
              setShowProfileOnboarding(false)
            } else {
              setShowProfileOnboarding(true)
            }
          })
          .catch(() => {
            setShowProfileOnboarding(true)
          })
      } else {
        setShowProfileOnboarding(false)
      }
    }
    if (!authUser) {
      hydratedUidRef.current = null
      setShowProfileOnboarding(false)
    }
  }, [authUser, hydrateThreadsFromCloud])

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', activeTheme)
  }, [activeTheme])

  useEffect(() => {
    window.Frictioneer?.creds
      .get()
      .then((res) => {
        if (res?.credentials?.defaultProjectsRoot) {
          setDefaultProjectsRoot(res.credentials.defaultProjectsRoot)
        }
      })
      .catch(() => {})
  }, [setDefaultProjectsRoot])

  useEffect(() => {
    const onReplay = () => setShowOnboarding(true)
    window.addEventListener('Frictioneer:replay-onboarding', onReplay)
    return () => window.removeEventListener('Frictioneer:replay-onboarding', onReplay)
  }, [])

  // Subscribe to interactive command permission prompts & save in-progress chats on close
  useEffect(() => {
    const offPerm = window.Frictioneer?.agent.onPermissionPrompt((req) => {
      setPendingPermissionPrompt(req)
    })

    const onBeforeUnload = () => {
      const state = useStudioStore.getState()
      const uid = state.authUser?.uid
      const finalized = state.threads
        .filter((t) => !t.isRemoteJoined)
        .slice(0, 40)
        .map((t) => ({
          ...t,
          updatedAtMs: t.updatedAtMs || Date.now(),
          messages: t.messages.slice(-60).map((m) =>
            m.isPending
              ? {
                  ...m,
                  isPending: false,
                  liveStatus: undefined,
                  content:
                    m.content ||
                    (m.steps && m.steps.length > 0
                      ? 'Closed before final reply.'
                      : 'Closed before reply.')
                }
              : m
          ),
          sideMessages: t.sideMessages.slice(-30).map((m) =>
            m.isPending
              ? { ...m, isPending: false, liveStatus: undefined, content: m.content || 'Closed before reply.' }
              : m
          )
        }))
      try {
        localStorage.setItem('frictioneer_threads_v1', JSON.stringify(finalized))
      } catch {
        // ignore quota errors
      }
      if (uid) {
        for (const t of finalized.slice(0, 5)) {
          saveThreadToFirestore(uid, t).catch(() => {})
        }
      }
    }

    window.addEventListener('beforeunload', onBeforeUnload)
    return () => {
      offPerm?.()
      window.removeEventListener('beforeunload', onBeforeUnload)
    }
  }, [setPendingPermissionPrompt])

  // Live Auto-Updater + Real-Time Firestore Release Ping
  useEffect(() => {
    let currentVersion = '1.0.0'
    window.Frictioneer?.updater
      .getVersion()
      .then((v) => {
        if (v) {
          currentVersion = v
          setAppUpdate({ currentVersion: v })
        }
      })
      .catch(() => {})

    const unsubNative = window.Frictioneer?.updater.onStatus((status) => {
      setAppUpdate({
        ...status,
        dismissed: status.phase === 'available' || status.phase === 'downloaded' ? false : undefined,
        isPreview: false
      })
    })

    const unsubFirestore = subscribeAppRelease((release) => {
      if (!release) return
      if (isNewerVersion(release.latestVersion, currentVersion)) {
        setAppUpdate({
          phase: 'available',
          currentVersion,
          latestVersion: release.latestVersion,
          releaseNotes: release.releaseNotes,
          downloadUrl: release.downloadUrl,
          dismissed: false,
          isPreview: false
        })
        // Trigger electron-updater background download in packaged builds
        window.Frictioneer?.updater.check(release.feedUrl).catch(() => {})
      }
    })

    return () => {
      unsubNative?.()
      unsubFirestore()
    }
  }, [setAppUpdate])

  const activeTab = topTabs.find((t) => t.id === activeTopTabId) ?? topTabs[0]
  const isSettings = activeTab?.kind === 'settings'
  const isNewThread = activeTab?.kind === 'new-thread'

  useEffect(() => {
    if (isNewThread) {
      setShowFishCanvas(true)
    } else if (activeTab?.kind === 'explore' || isSettings) {
      setShowFishCanvas(false)
    }
  }, [isNewThread, activeTab?.kind, isSettings])

  if (!authChecked) {
    return <div className="h-screen w-screen bg-[#0A0A0B]" />
  }

  if (showOnboarding) {
    return <OnboardingFlow onComplete={() => setShowOnboarding(false)} />
  }

  if (showProfileOnboarding && authUser) {
    return (
      <PostLoginOnboarding
        user={authUser}
        onComplete={() => setShowProfileOnboarding(false)}
      />
    )
  }

  return (
    <div
      className="h-screen w-screen flex flex-col overflow-hidden"
      style={{ backgroundColor: 'var(--bg-chrome)' }}
    >
      <TitleBar />

      {isSettings ? (
        <div className="flex-1 flex min-h-0 overflow-hidden">
          <SettingsView />
        </div>
      ) : (
        <div className="flex-1 flex min-h-0 overflow-hidden">
          <Sidebar />

          {/* Inset Rounded Main Workspace Container */}
          <main
            className="relative flex-1 min-w-0 h-full rounded-tl-[12px] border-t border-l overflow-hidden flex flex-col"
            style={{
              backgroundColor: 'var(--bg-canvas)',
              borderColor: 'var(--border-subtle)'
            }}
          >
            {activeTab?.kind === 'explore' ? (
              <ExploreView />
            ) : activeTab?.kind === 'conversation' ? (
              <ConversationView />
            ) : (
              <NewThreadView />
            )}
            {showFishCanvas && (
              <PixelSwarmCanvas
                exiting={!isNewThread}
                onExitComplete={() => setShowFishCanvas(false)}
              />
            )}
          </main>
        </div>
      )}

      <CaptainModal />
      <ShareChatModal />

      {/* Interactive Command Permission Prompt */}
      {pendingPermissionPrompt && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div
            className="w-full max-w-[460px] rounded-[12px] border shadow-2xl overflow-hidden"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-strong)'
            }}
          >
            <div className="px-4 py-3 border-b border-white/[0.08] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#5EEAD4]" />
                <span className="text-[13px] font-semibold text-[#F4F4F6]">
                  Permission required
                </span>
              </div>
              <button
                onClick={() => replyPermissionPrompt('deny')}
                className="w-6 h-6 rounded flex items-center justify-center text-[#80808C] hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="p-4 space-y-3">
              <p className="text-[12.5px] text-[#B8B8C4]">{pendingPermissionPrompt.reason}</p>
              <div className="rounded-[8px] bg-[#0B0B0E] border border-white/[0.08] p-3 font-mono text-[11.5px] text-[#5EEAD4] break-all flex items-start gap-2">
                <Terminal className="w-3.5 h-3.5 mt-0.5 shrink-0 text-[#787884]" />
                <span>{pendingPermissionPrompt.command}</span>
              </div>
              <div className="text-[11px] font-mono text-[#767684] truncate">
                Folder: {pendingPermissionPrompt.cwd}
              </div>
              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  onClick={() => replyPermissionPrompt('deny')}
                  className="h-[32px] px-3 rounded-[7px] bg-[#1E1E24] hover:bg-[#2A2A32] border border-white/[0.09] text-[12px] text-[#D8D8E2]"
                >
                  Deny
                </button>
                <button
                  onClick={() => replyPermissionPrompt('allow-always')}
                  className="h-[32px] px-3 rounded-[7px] bg-[#142A27] hover:bg-[#1A3833] border border-[#2B948B]/40 text-[12px] text-[#5EEAD4]"
                >
                  Always allow
                </button>
                <button
                  onClick={() => replyPermissionPrompt('allow-once')}
                  className="h-[32px] px-3.5 rounded-[7px] bg-white hover:bg-[#E8E8EE] text-[#0A0A0B] text-[12px] font-semibold"
                >
                  Allow once
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default App
