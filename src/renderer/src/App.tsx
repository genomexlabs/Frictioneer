import React, { useEffect, useRef, useState } from 'react'
import { TitleBar } from './components/TitleBar'
import { Sidebar } from './components/Sidebar'
import { NewThreadView } from './components/NewThreadView'
import { ConversationView } from './components/ConversationView'
import { ExploreView } from './components/ExploreView'
import { SettingsView } from './components/SettingsView'
import { CaptainModal } from './components/CaptainModal'
import { OnboardingFlow } from './components/OnboardingFlow'
import { PostLoginOnboarding } from './components/PostLoginOnboarding'
import { PixelSwarmCanvas } from './components/PixelSwarmCanvas'
import {
  loadUserOnboardingFromFirestore,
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
    setAppUpdate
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
    </div>
  )
}

export default App
