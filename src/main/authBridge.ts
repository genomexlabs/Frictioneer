import http from 'http'
import { BrowserWindow, shell } from 'electron'

export interface BrowserAuthUser {
  uid: string
  email: string | null
  displayName: string | null
  photoURL: string | null
  provider: string
  oauthIdToken?: string | null
  oauthAccessToken?: string | null
}

const AUTH_PORT = 45821

function buildAuthPageHtml(provider: 'google' | 'github'): string {
  const providerLabel = provider === 'google' ? 'Google' : 'GitHub'
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Sign in to Frictioneer</title>
  <style>
    body {
      margin: 0; height: 100vh; display: flex; align-items: center; justify-content: center;
      background: #0A0A0B; color: #ECECEF; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
    }
    .card {
      width: 360px; padding: 30px; border-radius: 14px; background: #131315;
      border: 1px solid rgba(255,255,255,0.08); text-align: center;
    }
    h1 { font-size: 18px; margin: 0 0 8px; font-weight: 600; }
    p { font-size: 13px; color: #9898A4; margin: 0 0 20px; line-height: 1.5; }
    button {
      width: 100%; height: 40px; border-radius: 8px; border: none; background: #F2F2F5;
      color: #0A0A0B; font-size: 13.5px; font-weight: 600; cursor: pointer;
    }
    button:hover { background: #FFFFFF; }
    button:disabled { opacity: 0.6; cursor: wait; }
    .err { color: #EF4444; font-size: 12.5px; margin-top: 14px; line-height: 1.45; }
    .ok { color: #4ADE80; font-size: 13px; font-weight: 500; margin-top: 8px; }
  </style>
</head>
<body>
  <div class="card">
    <h1 id="title">Sign in to Frictioneer</h1>
    <p id="desc">Authenticate with ${providerLabel} to return directly to Frictioneer Desktop.</p>
    <button id="btn">Continue with ${providerLabel}</button>
    <div id="status"></div>
  </div>

  <script type="module">
    import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-app.js';
    import {
      getAuth,
      GoogleAuthProvider,
      GithubAuthProvider,
      signInWithPopup,
      signOut
    } from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-auth.js';

    const firebaseConfig = {
      apiKey: "AIzaSyAv834fADkP-kqIA5EpJ-Y940bpM8hAQtw",
      authDomain: "traceguard-ea3cb.firebaseapp.com",
      projectId: "traceguard-ea3cb",
      storageBucket: "traceguard-ea3cb.firebasestorage.app",
      messagingSenderId: "1007386353965",
      appId: "1:1007386353965:web:00b0e0acd6838583a873a4"
    };

    const app = initializeApp(firebaseConfig);
    const auth = getAuth(app);
    const prov = "${provider}" === "google" ? new GoogleAuthProvider() : new GithubAuthProvider();
    if ("${provider}" === "google") prov.setCustomParameters({ prompt: "select_account" });

    const btn = document.getElementById('btn');
    const title = document.getElementById('title');
    const desc = document.getElementById('desc');
    const status = document.getElementById('status');

    async function deliverToApp(result) {
      const user = result.user;
      const cred = "${provider}" === "google"
        ? GoogleAuthProvider.credentialFromResult(result)
        : GithubAuthProvider.credentialFromResult(result);

      await fetch('/callback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          uid: user.uid,
          email: user.email,
          displayName: user.displayName,
          photoURL: user.photoURL,
          provider: "${provider}",
          oauthIdToken: cred?.idToken || null,
          oauthAccessToken: cred?.accessToken || null
        })
      });
      title.textContent = 'Signed in to Frictioneer';
      desc.textContent = 'You can close this tab and return to Frictioneer.';
      btn.style.display = 'none';
      status.className = 'ok';
      status.textContent = 'Authenticated as ' + (user.email || user.displayName || user.uid);
      setTimeout(() => { try { window.close(); } catch {} }, 700);
    }

    async function runPopup(isAuto) {
      btn.disabled = true;
      btn.textContent = 'Waiting for ${providerLabel}…';
      status.className = '';
      status.textContent = '';
      try {
        await signOut(auth).catch(() => {});
        const res = await signInWithPopup(auth, prov);
        await deliverToApp(res);
      } catch (err) {
        btn.disabled = false;
        btn.textContent = 'Continue with ${providerLabel}';
        const msg = (err && err.message) ? err.message.replace(/^Firebase:\\s*/i, '') : String(err);
        if (isAuto && /popup-blocked/i.test(msg)) {
          // Browser blocked auto-popup; button is ready for 1 click without showing an error
          return;
        }
        status.className = 'err';
        status.textContent = msg;
      }
    }

    btn.addEventListener('click', () => runPopup(false));
    // Attempt immediate popup on load (zero third-party cookies required, works in Brave Shields)
    runPopup(true);
  </script>
</body>
</html>`
}

export class SystemBrowserAuthBridge {
  private server: http.Server | null = null

  startBrowserSignIn(
    mainWindow: BrowserWindow,
    provider: 'google' | 'github'
  ): Promise<BrowserAuthUser> {
    this.stop()

    return new Promise((resolve, reject) => {
      const server = http.createServer((req, res) => {
        const pathname = (req.url || '/').split('?')[0]

        if (req.method === 'GET' && (pathname === '/' || pathname === '/auth')) {
          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
          res.end(buildAuthPageHtml(provider))
          return
        }

        if (req.method === 'POST' && pathname === '/callback') {
          let body = ''
          req.on('data', (chunk) => {
            body += chunk.toString('utf-8')
          })
          req.on('end', () => {
            try {
              const user = JSON.parse(body) as BrowserAuthUser
              res.writeHead(200, { 'Content-Type': 'application/json' })
              res.end(JSON.stringify({ ok: true }))
              this.stop()
              if (mainWindow && !mainWindow.isDestroyed()) {
                if (mainWindow.isMinimized()) mainWindow.restore()
                mainWindow.focus()
              }
              resolve(user)
            } catch (err) {
              res.writeHead(400)
              res.end('Invalid payload')
              this.stop()
              reject(err)
            }
          })
          return
        }

        res.writeHead(404)
        res.end('Not found')
      })

      this.server = server

      server.on('error', (err) => {
        this.stop()
        reject(err)
      })

      server.listen(AUTH_PORT, '127.0.0.1', () => {
        const url = `http://localhost:${AUTH_PORT}/auth`
        shell.openExternal(url).catch((err) => {
          this.stop()
          reject(err)
        })
      })
    })
  }

  stop(): void {
    if (this.server) {
      try {
        this.server.close()
      } catch {
        // ignore
      }
      this.server = null
    }
  }
}
