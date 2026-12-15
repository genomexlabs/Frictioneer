import { initializeApp } from 'firebase/app'
import {
  getAuth,
  GoogleAuthProvider,
  GithubAuthProvider,
  signInWithPopup,
  signInWithCredential,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  User
} from 'firebase/auth'
import {
  getFirestore,
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  setDoc,
  deleteDoc,
  query,
  orderBy,
  limit,
  serverTimestamp
} from 'firebase/firestore'
import type { ChatMessage, ThreadItem, WrittenFileRecord } from '../store/useStudioStore'

const firebaseConfig = {
  apiKey: 'AIzaSyAv834fADkP-kqIA5EpJ-Y940bpM8hAQtw',
  authDomain: 'traceguard-ea3cb.firebaseapp.com',
  projectId: 'traceguard-ea3cb',
  storageBucket: 'traceguard-ea3cb.firebasestorage.app',
  messagingSenderId: '1007386353965',
  appId: '1:1007386353965:web:00b0e0acd6838583a873a4',
  measurementId: 'G-Z1MLBPP6JM'
}

export const firebaseApp = initializeApp(firebaseConfig)
export const auth = getAuth(firebaseApp)
export const db = getFirestore(firebaseApp)

const googleProvider = new GoogleAuthProvider()
googleProvider.setCustomParameters({ prompt: 'select_account' })

const githubProvider = new GithubAuthProvider()

export async function signInWithGoogle() {
  return signInWithPopup(auth, googleProvider)
}

export async function signInWithGithub() {
  return signInWithPopup(auth, githubProvider)
}

export async function signInWithOAuthCredential(
  provider: 'google' | 'github',
  idToken?: string | null,
  accessToken?: string | null
) {
  if (provider === 'google' && (idToken || accessToken)) {
    const cred = GoogleAuthProvider.credential(idToken || null, accessToken || undefined)
    return signInWithCredential(auth, cred)
  }
  if (provider === 'github' && accessToken) {
    const cred = GithubAuthProvider.credential(accessToken)
    return signInWithCredential(auth, cred)
  }
  return null
}

export async function signInWithEmail(email: string, password: string) {
  return signInWithEmailAndPassword(auth, email, password)
}

export async function signUpWithEmail(email: string, password: string) {
  return createUserWithEmailAndPassword(auth, email, password)
}

export async function signOutUser() {
  return signOut(auth)
}

export function subscribeAuthState(cb: (user: User | null) => void) {
  return onAuthStateChanged(auth, cb)
}

function formatRelativeAgo(ms?: number): string {
  if (!ms || Number.isNaN(ms)) return 'now'
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000))
  if (diffSec < 60) return 'now'
  const mins = Math.floor(diffSec / 60)
  if (mins < 60) return `${mins}m`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return `${hrs}h`
  const days = Math.floor(hrs / 24)
  return `${days}d`
}

function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value
      .filter((v) => v !== undefined)
      .map((v) => stripUndefinedDeep(v)) as unknown as T
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v)
      }
    }
    return out as T
  }
  return value
}

function sanitizeFileRecord(file: WrittenFileRecord): WrittenFileRecord {
  const MAX_CONTENT = 18000
  return {
    relativePath: file.relativePath,
    fullPath: file.fullPath,
    addedLines: file.addedLines,
    removedLines: file.removedLines,
    content:
      file.content && file.content.length > MAX_CONTENT
        ? `${file.content.slice(0, MAX_CONTENT)}\n// ... [truncated for cloud sync]`
        : file.content || ''
  }
}

function sanitizeMessageForCloud(msg: ChatMessage): ChatMessage {
  const cleanSteps = msg.steps?.slice(-40).map((st) => ({
    ...st,
    outputPreview:
      st.outputPreview && st.outputPreview.length > 4000
        ? `${st.outputPreview.slice(0, 4000)}...`
        : st.outputPreview,
    file: st.file ? sanitizeFileRecord(st.file) : undefined
  }))

  const cleanFiles = msg.writtenFiles?.slice(0, 16).map(sanitizeFileRecord)

  const cleanPreview = msg.inlinePreview
    ? {
        ...msg.inlinePreview,
        htmlContent:
          msg.inlinePreview.htmlContent && msg.inlinePreview.htmlContent.length > 24000
            ? msg.inlinePreview.htmlContent.slice(0, 24000)
            : msg.inlinePreview.htmlContent
      }
    : undefined

  return stripUndefinedDeep<ChatMessage>({
    id: msg.id,
    role: msg.role,
    content: msg.content,
    reasoning:
      msg.reasoning && msg.reasoning.length > 12000
        ? `${msg.reasoning.slice(0, 12000)}...`
        : msg.reasoning,
    durationSec: msg.durationSec,
    timestamp: msg.timestamp,
    captainBadge: msg.captainBadge,
    toolCalls: msg.toolCalls,
    writtenFiles: cleanFiles,
    steps: cleanSteps,
    inlinePreview: cleanPreview,
    isError: msg.isError
  })
}

export async function saveThreadToFirestore(uid: string, thread: ThreadItem): Promise<void> {
  if (!uid || !thread?.id) return
  const payload = stripUndefinedDeep({
    id: thread.id,
    title: thread.title,
    projectTag: thread.projectTag,
    engineTag: thread.engineTag,
    pinned: Boolean(thread.pinned),
    archived: Boolean(thread.archived),
    tokensUsed: thread.tokensUsed || 0,
    messages: thread.messages.filter((m) => !m.isPending).slice(-80).map(sanitizeMessageForCloud),
    sideMessages: thread.sideMessages
      .filter((m) => !m.isPending)
      .slice(-40)
      .map(sanitizeMessageForCloud),
    updatedAtMs: Date.now()
  })

  await setDoc(
    doc(db, 'users', uid, 'threads', thread.id),
    {
      ...payload,
      updatedAt: serverTimestamp()
    },
    { merge: true }
  )
}

export async function loadUserThreadsFromFirestore(uid: string): Promise<ThreadItem[]> {
  if (!uid) return []
  const q = query(
    collection(db, 'users', uid, 'threads'),
    orderBy('updatedAtMs', 'desc'),
    limit(50)
  )
  const snap = await getDocs(q)
  const list: ThreadItem[] = []
  snap.forEach((docSnap) => {
    const data = docSnap.data()
    list.push({
      id: typeof data.id === 'string' ? data.id : docSnap.id,
      title: typeof data.title === 'string' ? data.title : 'Untitled thread',
      updatedAgo: formatRelativeAgo(typeof data.updatedAtMs === 'number' ? data.updatedAtMs : undefined),
      projectTag: typeof data.projectTag === 'string' ? data.projectTag : 'FrictioneerRoot',
      engineTag: typeof data.engineTag === 'string' ? data.engineTag : 'Unity 6',
      pinned: Boolean(data.pinned),
      archived: Boolean(data.archived),
      tokensUsed: typeof data.tokensUsed === 'number' ? data.tokensUsed : 0,
      messages: Array.isArray(data.messages) ? (data.messages as ChatMessage[]) : [],
      sideMessages: Array.isArray(data.sideMessages) ? (data.sideMessages as ChatMessage[]) : []
    })
  })
  return list
}

export async function deleteThreadFromFirestore(uid: string, threadId: string): Promise<void> {
  if (!uid || !threadId) return
  await deleteDoc(doc(db, 'users', uid, 'threads', threadId))
}

export interface UserOnboardingProfile {
  fullName: string
  phone?: string
  role: string
  focusAreas: string[]
  teamSize: string
  organization?: string
  primaryEngine: string
  referralSource?: string
  referralOther?: string
  completedAtMs: number
}

export async function saveUserOnboardingToFirestore(
  uid: string,
  profile: UserOnboardingProfile
): Promise<void> {
  if (!uid) return
  await setDoc(
    doc(db, 'users', uid, 'profile', 'onboarding'),
    {
      ...stripUndefinedDeep(profile),
      updatedAt: serverTimestamp()
    },
    { merge: true }
  )
}

export async function loadUserOnboardingFromFirestore(
  uid: string
): Promise<UserOnboardingProfile | null> {
  if (!uid) return null
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'profile', 'onboarding'))
    if (!snap.exists()) return null
    return snap.data() as UserOnboardingProfile
  } catch {
    return null
  }
}

export interface RemoteReleaseConfig {
  latestVersion: string
  releaseNotes?: string
  downloadUrl?: string
  feedUrl?: string
  mandatory?: boolean
}

/**
 * Real-time Firestore listener on `app_config/release`.
 * Updating `latestVersion` in Firebase Console immediately pings all open Frictioneer apps.
 */
export function subscribeAppRelease(cb: (release: RemoteReleaseConfig | null) => void): () => void {
  try {
    return onSnapshot(
      doc(db, 'app_config', 'release'),
      (snap) => {
        if (!snap.exists()) {
          cb(null)
          return
        }
        const data = snap.data()
        if (typeof data?.latestVersion === 'string' && data.latestVersion.trim()) {
          cb({
            latestVersion: data.latestVersion.trim(),
            releaseNotes: typeof data.releaseNotes === 'string' ? data.releaseNotes : undefined,
            downloadUrl: typeof data.downloadUrl === 'string' ? data.downloadUrl : undefined,
            feedUrl: typeof data.feedUrl === 'string' ? data.feedUrl : undefined,
            mandatory: Boolean(data.mandatory)
          })
        } else {
          cb(null)
        }
      },
      () => {
        // Silently ignore permission errors if app_config/release isn't created yet
      }
    )
  } catch {
    return () => {}
  }
}
