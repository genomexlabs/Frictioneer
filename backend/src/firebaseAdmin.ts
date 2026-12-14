import admin from 'firebase-admin'
import type { Request, Response, NextFunction } from 'express'

export interface AuthedRequest extends Request {
  uid?: string
  userEmail?: string
}

let initialized = false

function initFirebaseAdmin(): boolean {
  if (initialized) return true
  if (admin.apps.length > 0) {
    initialized = true
    return true
  }

  const rawJson = (process.env.FIREBASE_SERVICE_ACCOUNT_JSON || '').trim()
  if (rawJson) {
    try {
      const parsed = JSON.parse(rawJson)
      admin.initializeApp({
        credential: admin.credential.cert(parsed)
      })
      initialized = true
      return true
    } catch (err) {
      console.error('[FirebaseAdmin] Failed to parse FIREBASE_SERVICE_ACCOUNT_JSON:', err)
      return false
    }
  }

  const projectId = (process.env.FIREBASE_PROJECT_ID || '').trim()
  const clientEmail = (process.env.FIREBASE_CLIENT_EMAIL || '').trim()
  const privateKey = (process.env.FIREBASE_PRIVATE_KEY || '').replace(/\\n/g, '\n').trim()

  if (projectId && clientEmail && privateKey) {
    admin.initializeApp({
      credential: admin.credential.cert({ projectId, clientEmail, privateKey })
    })
    initialized = true
    return true
  }

  return false
}

export function isFirebaseAdminReady(): boolean {
  return initFirebaseAdmin()
}

export function getAdminDb() {
  if (!initFirebaseAdmin()) {
    throw new Error('Firebase Admin is not configured on the server.')
  }
  return admin.firestore()
}

export async function requireFirebaseAuth(
  req: AuthedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  if (!initFirebaseAdmin()) {
    res.status(503).json({
      error: 'Backend Firebase Admin credentials are not configured yet.'
    })
    return
  }

  const header = req.headers.authorization || ''
  if (!header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Missing Authorization Bearer token.' })
    return
  }

  const token = header.slice('Bearer '.length).trim()
  if (!token) {
    res.status(401).json({ error: 'Empty Bearer token.' })
    return
  }

  try {
    const decoded = await admin.auth().verifyIdToken(token)
    req.uid = decoded.uid
    req.userEmail = decoded.email
    next()
  } catch (err) {
    res.status(401).json({
      error: 'Invalid or expired Firebase ID token.',
      detail: err instanceof Error ? err.message : String(err)
    })
  }
}
