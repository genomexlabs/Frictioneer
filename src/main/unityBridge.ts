import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs'
import { join } from 'path'

const UNITY_LIVE_VIEWPORT_CS = `using System;
using System.Net;
using System.Threading;
using UnityEditor;
using UnityEngine;

namespace Frictioneer.Bridge
{
    /// <summary>
    /// Real-time Unity Editor Viewport Streamer for Frictioneer Electron IDE.
    /// Captures the active SceneView / GameView RenderTexture at 24-30 FPS
    /// and serves JPEG frames on http://127.0.0.1:8090/frame.jpg with zero external packages.
    /// </summary>
    [InitializeOnLoad]
    public static class FrictioneerLiveViewportServer
    {
        private static HttpListener _listener;
        private static Thread _thread;
        private static volatile byte[] _latestJpeg;
        private static RenderTexture _rt;
        private static Texture2D _tex;
        private static double _lastCaptureTime;
        private const int Port = 8090;

        static FrictioneerLiveViewportServer()
        {
            StartServer();
            EditorApplication.update += CaptureViewportFrame;
            AssemblyReloadEvents.beforeAssemblyReload += StopServer;
        }

        [MenuItem("Frictioneer/Start Live Viewport Stream (:8090)")]
        public static void StartServer()
        {
            if (_listener != null && _listener.IsListening) return;
            try
            {
                _listener = new HttpListener();
                _listener.Prefixes.Add($"http://127.0.0.1:{Port}/");
                _listener.Start();
                _thread = new Thread(ListenLoop) { IsBackground = true };
                _thread.Start();
                Debug.Log($"[Frictioneer] Live Viewport Streamer active at http://127.0.0.1:{Port}/frame.jpg");
            }
            catch (Exception ex)
            {
                Debug.LogWarning($"[Frictioneer] Viewport streamer could not bind :{Port}: {ex.Message}");
            }
        }

        private static void StopServer()
        {
            try { _listener?.Stop(); _listener?.Close(); } catch { }
            _listener = null;
        }

        private static void CaptureViewportFrame()
        {
            if (_listener == null || !_listener.IsListening) return;
            if (EditorApplication.timeSinceStartup - _lastCaptureTime < 0.04) return; // ~25 FPS
            _lastCaptureTime = EditorApplication.timeSinceStartup;

            Camera cam = Application.isPlaying ? Camera.main : SceneView.lastActiveSceneView?.camera;
            if (cam == null) return;

            const int w = 960;
            const int h = 540;
            if (_rt == null || _rt.width != w) _rt = new RenderTexture(w, h, 24);
            if (_tex == null || _tex.width != w) _tex = new Texture2D(w, h, TextureFormat.RGB24, false);

            var prevTarget = cam.targetTexture;
            var prevActive = RenderTexture.active;
            cam.targetTexture = _rt;
            cam.Render();
            RenderTexture.active = _rt;
            _tex.ReadPixels(new Rect(0, 0, w, h), 0, 0);
            _tex.Apply();
            cam.targetTexture = prevTarget;
            RenderTexture.active = prevActive;

            _latestJpeg = _tex.EncodeToJPG(72);
        }

        private static void ListenLoop()
        {
            while (_listener != null && _listener.IsListening)
            {
                try
                {
                    var ctx = _listener.GetContext();
                    ctx.Response.AddHeader("Access-Control-Allow-Origin", "*");
                    ctx.Response.AddHeader("Cache-Control", "no-store");

                    if (ctx.Request.Url.AbsolutePath == "/health")
                    {
                        byte[] ok = System.Text.Encoding.UTF8.GetBytes("{\\"status\\":\\"live\\",\\"engine\\":\\"Unity\\"}");
                        ctx.Response.ContentType = "application/json";
                        ctx.Response.OutputStream.Write(ok, 0, ok.Length);
                    }
                    else if (_latestJpeg != null)
                    {
                        ctx.Response.ContentType = "image/jpeg";
                        ctx.Response.OutputStream.Write(_latestJpeg, 0, _latestJpeg.Length);
                    }
                    else
                    {
                        ctx.Response.StatusCode = 204;
                    }
                    ctx.Response.OutputStream.Close();
                }
                catch { }
            }
        }
    }
}
`

export function installFrictioneerUnityBridge(projectRoot: string): {
  installedFiles: string[]
  updatedManifest: boolean
} {
  const editorDir = join(projectRoot, 'Assets', 'FrictioneerBridge', 'Editor')
  mkdirSync(editorDir, { recursive: true })

  const scriptPath = join(editorDir, 'FrictioneerLiveViewportServer.cs')
  writeFileSync(scriptPath, UNITY_LIVE_VIEWPORT_CS, 'utf-8')

  const installedFiles = [scriptPath]
  let updatedManifest = false

  // If this is a Unity project with Packages/manifest.json, inject IvanMurzak Unity-MCP + OpenKCC
  const manifestPath = join(projectRoot, 'Packages', 'manifest.json')
  if (existsSync(manifestPath)) {
    try {
      const manifest = JSON.parse(readFileSync(manifestPath, 'utf-8')) as {
        dependencies?: Record<string, string>
      }
      manifest.dependencies = manifest.dependencies || {}
      if (!manifest.dependencies['com.ivanmurzak.unity.mcp']) {
        manifest.dependencies['com.ivanmurzak.unity.mcp'] =
          'https://github.com/IvanMurzak/Unity-MCP.git?path=/Unity-MCP-Plugin'
      }
      if (!manifest.dependencies['com.nicholas-maltbie.openkcc']) {
        manifest.dependencies['com.nicholas-maltbie.openkcc'] =
          'https://github.com/nicholas-maltbie/OpenKCC.git?path=/Packages/com.nickmaltbie.openkcc'
      }
      writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), 'utf-8')
      updatedManifest = true
    } catch {
      // ignore malformed manifest
    }
  }

  return { installedFiles, updatedManifest }
}
