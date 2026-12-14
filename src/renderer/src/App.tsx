import React, { useEffect, useRef, useState } from 'react'
import { TitleBar } from './components/TitleBar'
import { Sidebar } from './components/Sidebar'
import { NewThreadView } from './components/NewThreadView'
import { ConversationView } from './components/ConversationView'
import { ExploreView } from './components/ExploreView'
import { SettingsView } from './components/SettingsView'
import { CaptainModal } from './components/CaptainModal'
import { OnboardingFlow } from './components/OnboardingFlow'
import { subscribeAuthState } from './lib/firebase'
import { fetchCloudCredentials } from './lib/backendClient'
import { useStudioStore } from './store/useStudioStore'

export const App: React.FC = () => {
  const {
    topTabs,
    activeTopTabId,
    activeTheme,
    authUser,
    setDefaultProjectsRoot,
    setAuthUser,
    hydrateThreadsFromCloud
  } = useStudioStore()
  const [authChecked, setAuthChecked] = useState(false)
  const [showOnboarding, setShowOnboarding] = useState(false)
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

      // Hydrate encrypted credentials from Render cloud vault (if configured)
      fetchCloudCredentials()
        .then(async (cloudCreds) => {
          if (!cloudCreds || !window.Frictioneer?.creds) return
          const localRes = await window.Frictioneer.creds.get()
          const merged = { ...localRes.credentials }
          let changed = false
          const keys = [
            'tinkerApiKey',
            'tinkerBaseUrl',
            'openRouterApiKey',
            'tripoApiKey',
            'meshyApiKey',
            'defaultProjectsRoot'
          ] as const
          for (const k of keys) {
            if (!merged[k] && cloudCreds[k]) {
              merged[k] = cloudCreds[k]!
              changed = true
            }
          }
          if (changed) {
            await window.Frictioneer.creds.save(merged)
            if (merged.defaultProjectsRoot) {
              setDefaultProjectsRoot(merged.defaultProjectsRoot)
            }
          }
        })
        .catch(() => {})
    }
    if (!authUser) {
      hydratedUidRef.current = null
    }
  }, [authUser, hydrateThreadsFromCloud, setDefaultProjectsRoot])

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

  const activeTab = topTabs.find((t) => t.id === activeTopTabId) ?? topTabs[0]
  const isSettings = activeTab?.kind === 'settings'

  if (!authChecked) {
    return <div className="h-screen w-screen bg-[#0A0A0B]" />
  }

  if (showOnboarding) {
    return <OnboardingFlow onComplete={() => setShowOnboarding(false)} />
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
            className="flex-1 min-w-0 h-full rounded-tl-[12px] border-t border-l overflow-hidden flex flex-col"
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
          </main>
        </div>
      )}

      <CaptainModal />
    </div>
  )
}

export default App
