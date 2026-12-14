export interface ScriptFile {
  id: string
  path: string
  language: 'csharp' | 'hlsl' | 'json'
  roslynStatus: 'valid' | 'checking'
  lines: number
  content: string
}

export const SAMPLE_SCRIPTS: ScriptFile[] = [
  {
    id: 'fracture-bridge',
    path: 'Assets/Scripts/Physics/LibreFractureBridge.cs',
    language: 'csharp',
    roslynStatus: 'valid',
    lines: 48,
    content: `using UnityEngine;
using LibreFracture;

namespace Frictioneer.HeavyPhysics
{
    /// <summary>
    /// Structural Voronoi fracture controller with stress-graph propagation
    /// and pooled chunk recycling for 60fps heavy destruction.
    /// </summary>
    [RequireComponent(typeof(FractureGeometry))]
    public class LibreFractureBridge : MonoBehaviour
    {
        [Header("Structural Integrity")]
        [SerializeField] private float breakImpulseThreshold = 18.5f;
        [SerializeField] private int maxActiveDebrisChunks = 140;
        [SerializeField] private float chunkSleepVelocity = 0.08f;

        private FractureGeometry _fracture;
        private bool _hasCollapsed;

        private void Awake()
        {
            _fracture = GetComponent<FractureGeometry>();
            _fracture.ConfigurePool(maxActiveDebrisChunks);
        }

        private void OnCollisionEnter(Collision collision)
        {
            if (_hasCollapsed) return;

            float impactForce = collision.impulse.magnitude;
            if (impactForce >= breakImpulseThreshold)
            {
                _hasCollapsed = true;
                Vector3 hitPoint = collision.GetContact(0).point;
                _fracture.TriggerFracture(hitPoint, collision.relativeVelocity * 1.15f);
                FrictioneerTelemetry.ReportEvent("FractureTriggered", impactForce);
            }
        }
    }
}`
  },
  {
    id: 'articulation-rig',
    path: 'Assets/Scripts/Vehicles/ArticulationSuspensionRig.cs',
    language: 'csharp',
    roslynStatus: 'valid',
    lines: 41,
    content: `using UnityEngine;

namespace Frictioneer.HeavyPhysics
{
    /// <summary>
    /// PhysX 5 ArticulationBody suspension controller — eliminates joint
    /// jitter under extreme off-road loads and multi-ton collisions.
    /// </summary>
    public class ArticulationSuspensionRig : MonoBehaviour
    {
        [SerializeField] private ArticulationBody[] wheelHubs;
        [SerializeField] private float springStiffness = 42000f;
        [SerializeField] private float damperStrength = 4800f;
        [SerializeField] private float maxDriveTorque = 1650f;

        private void FixedUpdate()
        {
            float throttle = Input.GetAxis("Vertical");
            foreach (var hub in wheelHubs)
            {
                var drive = hub.xDrive;
                drive.stiffness = springStiffness;
                drive.damping = damperStrength;
                drive.forceLimit = maxDriveTorque;
                drive.targetVelocity = throttle * 640f;
                hub.xDrive = drive;
            }
        }
    }
}`
  },
  {
    id: 'soa-event-channel',
    path: 'Assets/Scripts/Core/Events/FloatEventChannelSO.cs',
    language: 'csharp',
    roslynStatus: 'valid',
    lines: 27,
    content: `using UnityEngine;
using UnityEngine.Events;

namespace Frictioneer.Core.Events
{
    /// <summary>
    /// [AAA-01 SOA Pattern — Unity Open Project 1 / Chop Chop]
    /// Decoupled ScriptableObject Event Channel so Physics, Audio, and UI
    /// never call GameObject.Find() or hold cross-scene references.
    /// </summary>
    [CreateAssetMenu(menuName = "Frictioneer/Events/Float Event Channel")]
    public class FloatEventChannelSO : ScriptableObject
    {
        public UnityAction<float> OnEventRaised;

        public void RaiseEvent(float value)
        {
            OnEventRaised?.Invoke(value);
        }
    }
}`
  },
  {
    id: 'nonalloc-physics',
    path: 'Assets/Scripts/Physics/NonAllocBlastScanner.cs',
    language: 'csharp',
    roslynStatus: 'valid',
    lines: 36,
    content: `using UnityEngine;

namespace Frictioneer.HeavyPhysics
{
    /// <summary>
    /// [AAA-03 Zero-GC Pattern — Unity FPSSample & BoatAttack]
    /// Uses pre-allocated Collider[] buffers and Physics.OverlapSphereNonAlloc
    /// to eliminate heap allocations and GC stutter during heavy explosions.
    /// </summary>
    public class NonAllocBlastScanner : MonoBehaviour
    {
        [SerializeField] private LayerMask destructibleMask;
        [SerializeField] private float blastRadius = 12f;
        [SerializeField] private float blastForce = 850f;

        private readonly Collider[] _hitBuffer = new Collider[64];

        public void Detonate(Vector3 origin)
        {
            int count = Physics.OverlapSphereNonAlloc(
                origin, blastRadius, _hitBuffer, destructibleMask, QueryTriggerInteraction.Ignore
            );

            for (int i = 0; i < count; i++)
            {
                if (_hitBuffer[i].TryGetComponent<Rigidbody>(out var rb))
                {
                    rb.AddExplosionForce(blastForce, origin, blastRadius, 1.2f, ForceMode.Impulse);
                }
            }
        }
    }
}`
  },
  {
    id: 'asmdef-physics',
    path: 'Assets/Scripts/Physics/Frictioneer.HeavyPhysics.asmdef',
    language: 'json',
    roslynStatus: 'valid',
    lines: 14,
    content: `{
  "name": "Frictioneer.HeavyPhysics",
  "rootNamespace": "Frictioneer.HeavyPhysics",
  "references": [
    "Frictioneer.Core",
    "Unity.Burst",
    "Unity.Mathematics",
    "LibreFracture.Runtime"
  ],
  "autoReferenced": false,
  "allowUnsafeCode": false
}`
  },
  {
    id: 'viewport-streamer',
    path: 'Packages/com.Frictioneer.bridge/Editor/FrictioneerViewportStreamer.cs',
    language: 'csharp',
    roslynStatus: 'valid',
    lines: 34,
    content: `using Unity.RenderStreaming;
using UnityEditor;
using UnityEngine;

namespace Frictioneer.Bridge
{
    /// <summary>
    /// Streams active Unity SceneView & Play Mode GameView directly into
    /// Frictioneer Electron IDE over localhost WebRTC with DataChannel input.
    /// </summary>
    [InitializeOnLoad]
    public static class FrictioneerViewportStreamer
    {
        public const string SignalingUrl = "ws://127.0.0.1:8090";

        static FrictioneerViewportStreamer()
        {
            EditorApplication.playModeStateChanged += OnPlayModeChanged;
        }

        private static void OnPlayModeChanged(PlayModeStateChange state)
        {
            if (state == PlayModeStateChange.EnteredPlayMode)
            {
                Debug.Log("[FrictioneerBridge] Switching Electron viewport to 60fps WebRTC Play Stream");
            }
        }
    }
}`
  }
]
