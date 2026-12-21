import { spawn } from 'child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'fs'
import { join, resolve } from 'path'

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
            if (EditorApplication.timeSinceStartup - _lastCaptureTime < 0.04) return;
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

const UNITY_AUTO_SCENE_BUILDER_CS = `using System;
using System.IO;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.SceneManagement;

namespace Frictioneer.Bridge
{
    /// <summary>
    /// Automatically scaffolds and opens Assets/Scenes/Main.unity with lighting, camera,
    /// ground plane, and any Sculta/Blender models placed inside Assets/Models/.
    /// </summary>
    [InitializeOnLoad]
    public static class FrictioneerAutoSceneBuilder
    {
        private const string MainScenePath = "Assets/Scenes/Main.unity";
        private const string BuiltKey = "Frictioneer_AutoBuiltMainScene_v1";

        static FrictioneerAutoSceneBuilder()
        {
            EditorApplication.delayCall += () =>
            {
                if (!File.Exists(MainScenePath) || !SessionState.GetBool(BuiltKey, false))
                {
                    SessionState.SetBool(BuiltKey, true);
                    if (!File.Exists(MainScenePath))
                    {
                        BuildAndOpenMainScene();
                    }
                    else
                    {
                        EditorSceneManager.OpenScene(MainScenePath, OpenSceneMode.Single);
                    }
                }
            };
        }

        [MenuItem("Frictioneer/Build & Open Main Scene")]
        public static void BuildAndOpenMainScene()
        {
            try
            {
                Directory.CreateDirectory("Assets/Scenes");
                Directory.CreateDirectory("Assets/Models");

                var scene = EditorSceneManager.NewScene(NewSceneSetup.DefaultGameObjects, NewSceneMode.Single);
                scene.name = "Main";

                // Ground plane (new empty scene, so no GameObject.Find needed — satisfies AAA-01)
                var ground = GameObject.CreatePrimitive(PrimitiveType.Plane);
                ground.name = "Frictioneer_Ground";
                ground.transform.position = Vector3.zero;
                ground.transform.localScale = new Vector3(8f, 1f, 8f);

                // Import & spawn any exported models inside Assets/Models/
                var root = new GameObject("Frictioneer_Models");
                string modelsDir = Path.Combine(Application.dataPath, "Models");
                if (Directory.Exists(modelsDir))
                {
                    string[] assetGuids = AssetDatabase.FindAssets("t:GameObject", new[] { "Assets/Models" });
                    int idx = 0;
                    foreach (string guid in assetGuids)
                    {
                        string path = AssetDatabase.GUIDToAssetPath(guid);
                        var prefab = AssetDatabase.LoadAssetAtPath<GameObject>(path);
                        if (prefab == null) continue;
                        var inst = (GameObject)PrefabUtility.InstantiatePrefab(prefab);
                        if (inst == null) continue;
                        inst.transform.SetParent(root.transform, false);
                        float x = (idx % 4) * 3.5f - 3.5f;
                        float z = (idx / 4) * 3.5f;
                        inst.transform.position = new Vector3(x, 0f, z);
                        if (inst.GetComponentInChildren<Collider>() == null)
                        {
                            inst.AddComponent<BoxCollider>();
                        }
                        idx++;
                    }
                }

                var cam = Camera.main;
                if (cam != null)
                {
                    cam.transform.position = new Vector3(0f, 5f, -11f);
                    cam.transform.LookAt(new Vector3(0f, 1f, 0f));
                }

                EditorSceneManager.SaveScene(scene, MainScenePath);
                AssetDatabase.Refresh();
                Debug.Log($"[Frictioneer] Built and opened {MainScenePath}");
            }
            catch (Exception ex)
            {
                Debug.LogWarning($"[Frictioneer] AutoSceneBuilder error: {ex.Message}");
            }
        }
    }
}
`

const UNITY_MCP_BRIDGE_CS = `using System;
using System.Collections.Concurrent;
using System.IO;
using System.Net;
using System.Text;
using System.Threading;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.SceneManagement;

namespace Frictioneer.Bridge
{
    /// <summary>
    /// Built-in local Unity Editor control server on http://127.0.0.1:8080/
    /// Lets Frictioneer inspect hierarchy, spawn primitives/models, rebuild scenes, and toggle Play Mode.
    /// Zero external dependencies required.
    /// </summary>
    [InitializeOnLoad]
    public static class FrictioneerMcpServer
    {
        private static HttpListener _listener;
        private static Thread _thread;
        private static readonly ConcurrentQueue<Action> MainThreadQueue = new ConcurrentQueue<Action>();
        private const int Port = 8080;

        static FrictioneerMcpServer()
        {
            StartServer();
            EditorApplication.update += ProcessQueue;
            AssemblyReloadEvents.beforeAssemblyReload += StopServer;
        }

        [MenuItem("Frictioneer/Start Control Bridge (:8080)")]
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
                Debug.Log($"[Frictioneer] Unity Control Bridge listening on http://127.0.0.1:{Port}/");
            }
            catch (Exception ex)
            {
                Debug.LogWarning($"[Frictioneer] Control bridge could not bind :{Port}: {ex.Message}");
            }
        }

        private static void StopServer()
        {
            try { _listener?.Stop(); _listener?.Close(); } catch { }
            _listener = null;
        }

        private static void ProcessQueue()
        {
            while (MainThreadQueue.TryDequeue(out var act))
            {
                try { act?.Invoke(); } catch (Exception ex) { Debug.LogWarning(ex.Message); }
            }
        }

        private static string RunOnMainThread(Func<string> fn, int timeoutMs = 4000)
        {
            string result = "{\\"error\\":\\"timeout\\"}";
            var done = new ManualResetEventSlim(false);
            MainThreadQueue.Enqueue(() =>
            {
                try { result = fn(); }
                catch (Exception ex) { result = "{\\"error\\":\\"" + ex.Message.Replace("\\"", "'") + "\\"}"; }
                finally { done.Set(); }
            });
            done.Wait(timeoutMs);
            return result;
        }

        private static void ListenLoop()
        {
            while (_listener != null && _listener.IsListening)
            {
                try
                {
                    var ctx = _listener.GetContext();
                    ctx.Response.AddHeader("Access-Control-Allow-Origin", "*");
                    ctx.Response.ContentType = "application/json";

                    string path = ctx.Request.Url.AbsolutePath.ToLowerInvariant();
                    string responseJson = "{\\"ok\\":true,\\"engine\\":\\"Unity\\"}";

                    if (path == "/health" || path == "/ping")
                    {
                        responseJson = RunOnMainThread(() =>
                            $"{{\\"ok\\":true,\\"scene\\":\\"{SceneManager.GetActiveScene().name}\\",\\"playing\\":{(Application.isPlaying ? "true" : "false")}}}"
                        );
                    }
                    else if (path == "/mcp" || path == "/rpc")
                    {
                        using var reader = new StreamReader(ctx.Request.InputStream, Encoding.UTF8);
                        string body = reader.ReadToEnd();
                        responseJson = RunOnMainThread(() => HandleCommand(body));
                    }

                    byte[] bytes = Encoding.UTF8.GetBytes(responseJson);
                    ctx.Response.OutputStream.Write(bytes, 0, bytes.Length);
                    ctx.Response.OutputStream.Close();
                }
                catch { }
            }
        }

        private static string HandleCommand(string body)
        {
            if (body.Contains("get_hierarchy"))
            {
                var roots = SceneManager.GetActiveScene().GetRootGameObjects();
                var names = new string[roots.Length];
                for (int i = 0; i < roots.Length; i++) names[i] = "\\"" + roots[i].name + "\\"";
                return "{\\"ok\\":true,\\"roots\\":[" + string.Join(",", names) + "]}";
            }
            if (body.Contains("rebuild_scene"))
            {
                FrictioneerAutoSceneBuilder.BuildAndOpenMainScene();
                return "{\\"ok\\":true,\\"action\\":\\"rebuild_scene\\"}";
            }
            if (body.Contains("play_mode"))
            {
                EditorApplication.isPlaying = !EditorApplication.isPlaying;
                return $"{{\\"ok\\":true,\\"playing\\":{(EditorApplication.isPlaying ? "true" : "false")}}}";
            }
            if (body.Contains("save_scene"))
            {
                EditorSceneManager.SaveOpenScenes();
                return "{\\"ok\\":true,\\"action\\":\\"save_scene\\"}";
            }
            return "{\\"ok\\":true,\\"scene\\":\\"" + SceneManager.GetActiveScene().name + "\\"}";
        }
    }
}
`

export interface UnityDetectionResult {
  found: boolean
  executablePath: string | null
  version: string | null
}

export function detectUnityEditor(): UnityDetectionResult {
  const candidates: Array<{ root: string; exeSuffix: string[] }> =
    process.platform === 'win32'
      ? [
          { root: 'C:\\Program Files\\Unity\\Hub\\Editor', exeSuffix: ['Editor', 'Unity.exe'] },
          { root: 'D:\\Program Files\\Unity\\Hub\\Editor', exeSuffix: ['Editor', 'Unity.exe'] },
          { root: 'D:\\Unity\\Hub\\Editor', exeSuffix: ['Editor', 'Unity.exe'] }
        ]
      : process.platform === 'darwin'
      ? [
          {
            root: '/Applications/Unity/Hub/Editor',
            exeSuffix: ['Unity.app', 'Contents', 'MacOS', 'Unity']
          }
        ]
      : [{ root: join(process.env.HOME || '', 'Unity', 'Hub', 'Editor'), exeSuffix: ['Editor', 'Unity'] }]

  const found: Array<{ version: string; exe: string }> = []
  for (const c of candidates) {
    if (!existsSync(c.root)) continue
    try {
      for (const entry of readdirSync(c.root)) {
        const exe = join(c.root, entry, ...c.exeSuffix)
        if (existsSync(exe)) {
          found.push({ version: entry, exe })
        }
      }
    } catch {
      // ignore
    }
  }

  if (found.length === 0) {
    return { found: false, executablePath: null, version: null }
  }
  found.sort((a, b) => b.version.localeCompare(a.version, undefined, { numeric: true }))
  return { found: true, executablePath: found[0].exe, version: found[0].version }
}

export function installFrictioneerUnityBridge(projectRoot: string): {
  installedFiles: string[]
  updatedManifest: boolean
  scaffoldedProject: boolean
} {
  const root = resolve(projectRoot)
  const editorDir = join(root, 'Assets', 'FrictioneerBridge', 'Editor')
  const scenesDir = join(root, 'Assets', 'Scenes')
  const modelsDir = join(root, 'Assets', 'Models')
  const scriptsDir = join(root, 'Assets', 'Scripts')
  const projectSettingsDir = join(root, 'ProjectSettings')
  const packagesDir = join(root, 'Packages')

  mkdirSync(editorDir, { recursive: true })
  mkdirSync(scenesDir, { recursive: true })
  mkdirSync(modelsDir, { recursive: true })
  mkdirSync(scriptsDir, { recursive: true })
  mkdirSync(projectSettingsDir, { recursive: true })
  mkdirSync(packagesDir, { recursive: true })

  const installedFiles: string[] = []
  let scaffoldedProject = false

  // Ensure ProjectSettings/ProjectVersion.txt matches the installed Unity Editor version
  const versionFile = join(projectSettingsDir, 'ProjectVersion.txt')
  const detected = detectUnityEditor()
  const editorVersion = detected.version || '6000.7.0f1'
  let needsVersionWrite = !existsSync(versionFile)
  if (!needsVersionWrite && detected.version) {
    try {
      const curVer = readFileSync(versionFile, 'utf-8')
      if (!curVer.includes(detected.version)) needsVersionWrite = true
    } catch {
      needsVersionWrite = true
    }
  }
  if (needsVersionWrite) {
    writeFileSync(
      versionFile,
      `m_EditorVersion: ${editorVersion}\nm_EditorVersionWithRevision: ${editorVersion} (frictioneer)\n`,
      'utf-8'
    )
    installedFiles.push(versionFile)
    scaffoldedProject = true
  }

  const viewportPath = join(editorDir, 'FrictioneerLiveViewportServer.cs')
  writeFileSync(viewportPath, UNITY_LIVE_VIEWPORT_CS, 'utf-8')
  installedFiles.push(viewportPath)

  const sceneBuilderPath = join(editorDir, 'FrictioneerAutoSceneBuilder.cs')
  writeFileSync(sceneBuilderPath, UNITY_AUTO_SCENE_BUILDER_CS, 'utf-8')
  installedFiles.push(sceneBuilderPath)

  const mcpServerPath = join(editorDir, 'FrictioneerMcpServer.cs')
  writeFileSync(mcpServerPath, UNITY_MCP_BRIDGE_CS, 'utf-8')
  installedFiles.push(mcpServerPath)

  let updatedManifest = false
  const manifestPath = join(packagesDir, 'manifest.json')
  if (!existsSync(manifestPath)) {
    const defaultManifest = {
      dependencies: {
        'com.unity.ide.visualstudio': '2.0.22',
        'com.unity.modules.animation': '1.0.0',
        'com.unity.modules.audio': '1.0.0',
        'com.unity.modules.imageconversion': '1.0.0',
        'com.unity.modules.imgui': '1.0.0',
        'com.unity.modules.jsonserialize': '1.0.0',
        'com.unity.modules.particlesystem': '1.0.0',
        'com.unity.modules.physics': '1.0.0',
        'com.unity.modules.ui': '1.0.0',
        'com.unity.modules.uielements': '1.0.0',
        'com.unity.modules.unitywebrequest': '1.0.0'
      }
    }
    writeFileSync(manifestPath, JSON.stringify(defaultManifest, null, 2), 'utf-8')
    installedFiles.push(manifestPath)
    updatedManifest = true
    scaffoldedProject = true
  } else {
    try {
      const manifest = JSON.parse(readFileSync(manifestPath, 'utf-8')) as {
        dependencies?: Record<string, string>
      }
      manifest.dependencies = manifest.dependencies || {}
      if (!manifest.dependencies['com.unity.modules.physics']) {
        manifest.dependencies['com.unity.modules.physics'] = '1.0.0'
        writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), 'utf-8')
        updatedManifest = true
      }
    } catch {
      // ignore malformed manifest
    }
  }

  return { installedFiles, updatedManifest, scaffoldedProject }
}

export function launchUnityEditor(projectRoot: string): {
  ok: boolean
  projectPath: string
  unityVersion?: string | null
  executablePath?: string | null
  scaffolded?: boolean
  error?: string
} {
  const root = resolve(projectRoot)
  const detected = detectUnityEditor()
  if (!detected.found || !detected.executablePath) {
    return {
      ok: false,
      projectPath: root,
      error:
        'Unity Editor not found in standard Hub folders (e.g. C:\\Program Files\\Unity\\Hub\\Editor). Install Unity 6 via Unity Hub.'
    }
  }

  const bridge = installFrictioneerUnityBridge(root)

  try {
    const child = spawn(detected.executablePath, ['-projectPath', root], {
      detached: true,
      stdio: 'ignore',
      windowsHide: false
    })
    child.unref()
    return {
      ok: true,
      projectPath: root,
      unityVersion: detected.version,
      executablePath: detected.executablePath,
      scaffolded: bridge.scaffoldedProject
    }
  } catch (err) {
    return {
      ok: false,
      projectPath: root,
      error: err instanceof Error ? err.message : String(err)
    }
  }
}
