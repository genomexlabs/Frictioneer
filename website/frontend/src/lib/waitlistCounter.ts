import { initializeApp, getApps } from 'firebase/app'
import { doc, getFirestore, runTransaction, serverTimestamp } from 'firebase/firestore'

const firebaseConfig = {
  apiKey: 'AIzaSyAv834fADkP-kqIA5EpJ-Y940bpM8hAQtw',
  authDomain: 'traceguard-ea3cb.firebaseapp.com',
  projectId: 'traceguard-ea3cb',
  storageBucket: 'traceguard-ea3cb.firebasestorage.app',
  messagingSenderId: '1007386353965',
  appId: '1:1007386353965:web:00b0e0acd6838583a873a4'
}

const app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig)
const db = getFirestore(app)

const LOCAL_COUNTER_KEY = 'frictioneer_waitlist_seq_v1'
const LOCAL_MAP_KEY = 'frictioneer_waitlist_emails_v1'

function nextLocalSequentialId(email: string): number {
  const key = email.toLowerCase()
  try {
    const mapRaw = localStorage.getItem(LOCAL_MAP_KEY)
    const emailMap: Record<string, number> = mapRaw ? JSON.parse(mapRaw) : {}
    if (typeof emailMap[key] === 'number' && emailMap[key] > 0) {
      return emailMap[key]
    }
    const prev = Number(localStorage.getItem(LOCAL_COUNTER_KEY) || '0')
    const next = Number.isFinite(prev) && prev >= 0 ? prev + 1 : 1
    emailMap[key] = next
    localStorage.setItem(LOCAL_COUNTER_KEY, String(next))
    localStorage.setItem(LOCAL_MAP_KEY, JSON.stringify(emailMap))
    return next
  } catch {
    return 1
  }
}

/**
 * Claims a real sequential waitlist number (#1, #2, #3...) in Cloud Firestore
 * via an atomic transaction. Deduplicates by email so repeat signups get their
 * original number. Falls back cleanly to a local sequential counter if Firestore
 * rules block unauthenticated writes or the client is offline.
 */
export async function claimSequentialWaitlistNumber(
  email: string,
  role: string,
  track: string
): Promise<string> {
  const normalizedEmail = email.trim().toLowerCase()
  const emailDocId = normalizedEmail.replace(/[^a-z0-9@._-]/g, '_')

  try {
    const counterRef = doc(db, 'waitlist_meta', 'counter')
    const entryRef = doc(db, 'waitlist_entries', emailDocId)

    const assignedNum = await runTransaction(db, async (tx) => {
      const existingSnap = await tx.get(entryRef)
      if (existingSnap.exists()) {
        const existingNumber = existingSnap.data()?.number
        if (typeof existingNumber === 'number' && existingNumber > 0) {
          return existingNumber
        }
      }

      const counterSnap = await tx.get(counterRef)
      const currentCount =
        counterSnap.exists() && typeof counterSnap.data()?.count === 'number'
          ? (counterSnap.data().count as number)
          : 0
      const nextNum = currentCount + 1

      tx.set(counterRef, { count: nextNum, updatedAt: serverTimestamp() }, { merge: true })
      tx.set(entryRef, {
        email: normalizedEmail,
        role,
        track,
        number: nextNum,
        createdAt: serverTimestamp()
      })
      return nextNum
    })

    return `#${assignedNum}`
  } catch {
    const fallbackNum = nextLocalSequentialId(normalizedEmail)
    return `#${fallbackNum}`
  }
}
