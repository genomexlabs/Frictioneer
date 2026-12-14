import crypto from 'crypto'

const ALGO = 'aes-256-gcm'

export interface EncryptedBlob {
  iv: string
  authTag: string
  ciphertext: string
  version: number
}

function getMasterKey(): Buffer {
  const raw = (process.env.CREDENTIAL_MASTER_KEY || '').trim()
  if (!raw) {
    throw new Error('CREDENTIAL_MASTER_KEY is not configured on the server.')
  }
  if (/^[0-9a-fA-F]{64}$/.test(raw)) {
    return Buffer.from(raw, 'hex')
  }
  // Fallback: derive deterministic 32-byte key via SHA-256 if user provided a passphrase
  return crypto.createHash('sha256').update(raw, 'utf8').digest()
}

export function isMasterKeyConfigured(): boolean {
  return Boolean((process.env.CREDENTIAL_MASTER_KEY || '').trim())
}

export function encryptJSON(payload: Record<string, unknown>): EncryptedBlob {
  const key = getMasterKey()
  const iv = crypto.randomBytes(12)
  const cipher = crypto.createCipheriv(ALGO, key, iv)

  const plaintext = JSON.stringify(payload)
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()])
  const authTag = cipher.getAuthTag()

  return {
    iv: iv.toString('base64'),
    authTag: authTag.toString('base64'),
    ciphertext: encrypted.toString('base64'),
    version: 1
  }
}

export function decryptJSON<T = Record<string, unknown>>(blob: EncryptedBlob): T {
  const key = getMasterKey()
  const iv = Buffer.from(blob.iv, 'base64')
  const authTag = Buffer.from(blob.authTag, 'base64')
  const ciphertext = Buffer.from(blob.ciphertext, 'base64')

  const decipher = crypto.createDecipheriv(ALGO, key, iv)
  decipher.setAuthTag(authTag)

  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()])
  return JSON.parse(decrypted.toString('utf8')) as T
}
