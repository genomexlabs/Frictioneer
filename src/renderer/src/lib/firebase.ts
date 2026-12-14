import { initializeApp } from 'firebase/app'
import {
  getAuth,
  GoogleAuthProvider,
  GithubAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  User
} from 'firebase/auth'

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

const googleProvider = new GoogleAuthProvider()
googleProvider.setCustomParameters({ prompt: 'select_account' })

const githubProvider = new GithubAuthProvider()

export async function signInWithGoogle() {
  return signInWithPopup(auth, googleProvider)
}

export async function signInWithGithub() {
  return signInWithPopup(auth, githubProvider)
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
