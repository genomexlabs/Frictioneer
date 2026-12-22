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
  updateDoc,
  arrayUnion,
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

function sanitizeMessageForCloud(
  msg: ChatMessage,
  opts?: { includeLiveState?: boolean }
): ChatMessage {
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

  const safeImages = Array.isArray(msg.images)
    ? msg.images
        .slice(0, 5)
        .filter((im) => im?.dataUrl && im.dataUrl.length < 180_000)
    : undefined

  return stripUndefinedDeep<ChatMessage>({
    id: msg.id,
    role: msg.role,
    content: msg.content,
    authorName: msg.authorName,
    isSteer: msg.isSteer,
    isPending: opts?.includeLiveState ? msg.isPending : undefined,
    liveStatus: opts?.includeLiveState ? msg.liveStatus : undefined,
    images: safeImages && safeImages.length > 0 ? safeImages : undefined,
    reasoning:
      msg.reasoning && msg.reasoning.length > 12000
        ? `${msg.reasoning.slice(0, 12000)}...`
        : msg.reasoning,
    durationSec: msg.durationSec,
    timestamp: msg.timestamp,
    createdAtMs: msg.createdAtMs,
    feedback: msg.feedback,
    captainBadge: msg.captainBadge,
    toolCalls: msg.toolCalls,
    writtenFiles: cleanFiles,
    steps: cleanSteps,
    inlinePreview: cleanPreview,
    isError: msg.isError
  })
}

function finalizeInterruptedForCloud(msg: ChatMessage): ChatMessage {
  if (!msg.isPending) return msg
  return {
    ...msg,
    isPending: false,
    liveStatus: undefined,
    content: msg.content || (msg.steps && msg.steps.length > 0 ? 'Stopped before final reply.' : 'Closed before reply.')
  }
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
    shareId: thread.shareId,
    shareMode: thread.shareMode,
    isRemoteJoined: thread.isRemoteJoined,
    ownerName: thread.ownerName,
    messages: thread.messages
      .slice(-80)
      .map(finalizeInterruptedForCloud)
      .map((m) => sanitizeMessageForCloud(m)),
    sideMessages: thread.sideMessages
      .slice(-40)
      .map(finalizeInterruptedForCloud)
      .map((m) => sanitizeMessageForCloud(m)),
    updatedAtMs: thread.updatedAtMs || Date.now()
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
    const updatedAtMs = typeof data.updatedAtMs === 'number' ? data.updatedAtMs : Date.now()
    list.push({
      id: typeof data.id === 'string' ? data.id : docSnap.id,
      title: typeof data.title === 'string' ? data.title : 'Untitled thread',
      updatedAgo: formatRelativeAgo(updatedAtMs),
      updatedAtMs,
      projectTag: typeof data.projectTag === 'string' ? data.projectTag : 'FrictioneerRoot',
      engineTag: typeof data.engineTag === 'string' ? data.engineTag : 'Unity 6',
      pinned: Boolean(data.pinned),
      archived: Boolean(data.archived),
      tokensUsed: typeof data.tokensUsed === 'number' ? data.tokensUsed : 0,
      shareId: typeof data.shareId === 'string' ? data.shareId : undefined,
      shareMode: (data.shareMode as TeamShareMode | undefined) || undefined,
      isRemoteJoined: Boolean(data.isRemoteJoined),
      ownerName: typeof data.ownerName === 'string' ? data.ownerName : undefined,
      messages: Array.isArray(data.messages) ? (data.messages as ChatMessage[]) : [],
      sideMessages: Array.isArray(data.sideMessages) ? (data.sideMessages as ChatMessage[]) : []
    })
  })
  return list
}

export async function saveMessageFeedbackToFirestore(
  uid: string,
  entry: {
    messageId: string
    threadId: string
    feedback: 'up' | 'down' | null
    prompt?: string
    responseSnippet?: string
    modelId?: string
    updatedAtMs: number
  }
): Promise<void> {
  if (!uid || !entry.messageId) return
  if (entry.feedback === null) {
    await deleteDoc(doc(db, 'users', uid, 'feedback', entry.messageId)).catch(() => {})
    return
  }
  await setDoc(
    doc(db, 'users', uid, 'feedback', entry.messageId),
    stripUndefinedDeep({
      ...entry,
      updatedAt: serverTimestamp()
    }),
    { merge: true }
  )
}

export type BillingTier = 'free' | 'pro' | 'teams'

export interface UserBillingPlan {
  plan: BillingTier
  status: 'active' | 'trialing' | 'canceling'
  trialEndsAtMs?: number | null
  currentPeriodEndMs?: number | null
  cancelAtPeriodEnd?: boolean
  couponCode?: string | null
  monthlyTokenCap?: number
  updatedAtMs: number
}

export async function ensureUserBillingPlan(uid: string): Promise<UserBillingPlan> {
  const fallback: UserBillingPlan = {
    plan: 'free',
    status: 'active',
    cancelAtPeriodEnd: false,
    monthlyTokenCap: 100_000_000,
    updatedAtMs: Date.now()
  }
  if (!uid) return fallback
  try {
    const ref = doc(db, 'users', uid, 'billing', 'plan')
    const snap = await getDoc(ref)
    if (!snap.exists()) {
      await setDoc(ref, { ...fallback, updatedAt: serverTimestamp() }, { merge: true })
      return fallback
    }
    const d = snap.data() as Partial<UserBillingPlan>
    const periodEnd = typeof d.currentPeriodEndMs === 'number' ? d.currentPeriodEndMs : null
    // If user canceled and period has ended, revert cleanly to Free
    if (d.cancelAtPeriodEnd && periodEnd && Date.now() > periodEnd && d.plan !== 'free') {
      const downgraded: UserBillingPlan = {
        plan: 'free',
        status: 'active',
        cancelAtPeriodEnd: false,
        currentPeriodEndMs: null,
        trialEndsAtMs: null,
        monthlyTokenCap: 100_000_000,
        updatedAtMs: Date.now()
      }
      await setDoc(ref, { ...downgraded, updatedAt: serverTimestamp() }, { merge: true })
      return downgraded
    }
    return {
      plan: d.plan === 'pro' || d.plan === 'teams' ? d.plan : 'free',
      status: d.status === 'trialing' || d.status === 'canceling' ? d.status : 'active',
      trialEndsAtMs: typeof d.trialEndsAtMs === 'number' ? d.trialEndsAtMs : null,
      currentPeriodEndMs: periodEnd,
      cancelAtPeriodEnd: Boolean(d.cancelAtPeriodEnd),
      couponCode: typeof d.couponCode === 'string' ? d.couponCode : null,
      monthlyTokenCap:
        typeof d.monthlyTokenCap === 'number'
          ? d.monthlyTokenCap
          : d.plan === 'pro'
          ? 5_000_000
          : 100_000_000,
      updatedAtMs: typeof d.updatedAtMs === 'number' ? d.updatedAtMs : Date.now()
    }
  } catch {
    return fallback
  }
}

export function subscribeUserBillingPlan(
  uid: string,
  cb: (plan: UserBillingPlan) => void
): () => void {
  if (!uid) return () => {}
  try {
    ensureUserBillingPlan(uid).then(cb).catch(() => {})
    return onSnapshot(
      doc(db, 'users', uid, 'billing', 'plan'),
      (snap) => {
        if (!snap.exists()) return
        const d = snap.data() as Partial<UserBillingPlan>
        const periodEnd = typeof d.currentPeriodEndMs === 'number' ? d.currentPeriodEndMs : null
        if (d.cancelAtPeriodEnd && periodEnd && Date.now() > periodEnd && d.plan !== 'free') {
          cb({
            plan: 'free',
            status: 'active',
            cancelAtPeriodEnd: false,
            monthlyTokenCap: 100_000_000,
            updatedAtMs: Date.now()
          })
          return
        }
        cb({
          plan: d.plan === 'pro' || d.plan === 'teams' ? d.plan : 'free',
          status: d.status === 'trialing' || d.status === 'canceling' ? d.status : 'active',
          trialEndsAtMs: typeof d.trialEndsAtMs === 'number' ? d.trialEndsAtMs : null,
          currentPeriodEndMs: periodEnd,
          cancelAtPeriodEnd: Boolean(d.cancelAtPeriodEnd),
          couponCode: typeof d.couponCode === 'string' ? d.couponCode : null,
          monthlyTokenCap:
            typeof d.monthlyTokenCap === 'number'
              ? d.monthlyTokenCap
              : d.plan === 'pro'
              ? 5_000_000
              : 100_000_000,
          updatedAtMs: typeof d.updatedAtMs === 'number' ? d.updatedAtMs : Date.now()
        })
      },
      () => {}
    )
  } catch {
    return () => {}
  }
}

export async function cancelUserBillingPlan(uid: string): Promise<void> {
  if (!uid) return
  const ref = doc(db, 'users', uid, 'billing', 'plan')
  const snap = await getDoc(ref)
  const d = snap.exists() ? (snap.data() as Partial<UserBillingPlan>) : {}
  const periodEnd =
    typeof d.currentPeriodEndMs === 'number' && d.currentPeriodEndMs > Date.now()
      ? d.currentPeriodEndMs
      : Date.now()
  await setDoc(
    ref,
    {
      cancelAtPeriodEnd: true,
      status: 'canceling',
      currentPeriodEndMs: periodEnd,
      updatedAtMs: Date.now(),
      updatedAt: serverTimestamp()
    },
    { merge: true }
  )
}

export async function renewUserBillingPlan(uid: string): Promise<UserBillingPlan> {
  const ref = doc(db, 'users', uid, 'billing', 'plan')
  const snap = await getDoc(ref)
  const d = snap.exists() ? (snap.data() as Partial<UserBillingPlan>) : {}
  const periodEnd =
    typeof d.currentPeriodEndMs === 'number' && d.currentPeriodEndMs > Date.now()
      ? d.currentPeriodEndMs
      : Date.now() + 30 * 86_400_000
  const updated: UserBillingPlan = {
    plan: d.plan === 'teams' ? 'teams' : 'pro',
    status: 'active',
    cancelAtPeriodEnd: false,
    trialEndsAtMs: d.trialEndsAtMs || null,
    currentPeriodEndMs: periodEnd,
    couponCode: d.couponCode || null,
    monthlyTokenCap: d.plan === 'teams' ? 15_000_000 : 5_000_000,
    updatedAtMs: Date.now()
  }
  await setDoc(ref, { ...updated, updatedAt: serverTimestamp() }, { merge: true })
  return updated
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

export type TeamShareMode = 'private' | 'view' | 'queue' | 'steer'

export interface RemoteCollabAction {
  id: string
  type: 'queue' | 'steer'
  text: string
  author: string
  createdAtMs: number
}

export interface SharedThreadPayload {
  shareId: string
  threadId: string
  title: string
  shareMode: TeamShareMode
  ownerUid: string
  ownerName: string
  isRunning: boolean
  messages: ChatMessage[]
  queuedMessages: Array<{ id: string; text: string; author?: string }>
  remoteActions: RemoteCollabAction[]
  updatedAtMs: number
}

export async function publishSharedThread(
  shareId: string,
  thread: ThreadItem,
  shareMode: TeamShareMode,
  ownerUid: string,
  ownerName: string,
  queuedMessages: Array<{ id: string; text: string; author?: string }>,
  isRunning: boolean
): Promise<void> {
  const code = (shareId || '').trim().toUpperCase()
  if (!code || !ownerUid) return
  if (shareMode === 'private') {
    await deleteDoc(doc(db, 'shared_threads', code))
    return
  }
  const cleanPayload = stripUndefinedDeep({
    shareId: code,
    threadId: thread.id,
    title: thread.title,
    shareMode,
    ownerUid,
    ownerName,
    isRunning,
    messages: thread.messages
      .slice(-80)
      .map((m) => sanitizeMessageForCloud(m, { includeLiveState: true })),
    queuedMessages: queuedMessages.slice(0, 20),
    updatedAtMs: Date.now()
  })
  await setDoc(
    doc(db, 'shared_threads', code),
    {
      ...cleanPayload,
      updatedAt: serverTimestamp()
    },
    { merge: true }
  )
}

export async function pushRemoteCollabAction(
  shareId: string,
  action: RemoteCollabAction
): Promise<void> {
  const code = (shareId || '').trim().toUpperCase()
  if (!code) return
  await updateDoc(doc(db, 'shared_threads', code), {
    remoteActions: arrayUnion(stripUndefinedDeep(action)),
    updatedAtMs: Date.now()
  })
}

export function subscribeSharedThread(
  shareId: string,
  cb: (payload: SharedThreadPayload | null) => void,
  onError?: (err: Error) => void
): () => void {
  const code = (shareId || '').trim().toUpperCase()
  if (!code) return () => {}
  try {
    return onSnapshot(
      doc(db, 'shared_threads', code),
      (snap) => {
        if (!snap.exists()) {
          cb(null)
          return
        }
        const d = snap.data()
        cb({
          shareId: String(d.shareId || code),
          threadId: String(d.threadId || code),
          title: String(d.title || 'Shared Team Chat'),
          shareMode: (d.shareMode as TeamShareMode) || 'view',
          ownerUid: String(d.ownerUid || ''),
          ownerName: String(d.ownerName || 'Host'),
          isRunning: Boolean(d.isRunning),
          messages: Array.isArray(d.messages) ? (d.messages as ChatMessage[]) : [],
          queuedMessages: Array.isArray(d.queuedMessages) ? d.queuedMessages : [],
          remoteActions: Array.isArray(d.remoteActions) ? d.remoteActions : [],
          updatedAtMs: typeof d.updatedAtMs === 'number' ? d.updatedAtMs : Date.now()
        })
      },
      (err) => {
        if (onError) onError(err)
        else cb(null)
      }
    )
  } catch (err) {
    if (onError) onError(err instanceof Error ? err : new Error(String(err)))
    return () => {}
  }
}
