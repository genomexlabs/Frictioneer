/**
 * Frictioneer Multi-Agent Collaboration Routing Optimizer
 * Implements the exact mathematical scoring & constraint model from
 * ICPC 2026 Problem A (Multi-Agent Collaboration Routing):
 *
 *   T_k    = L0 + sum_{h=1..k-1} O_{pi_h}
 *   Cost   = sum_{k=1..N} (pin_{pi_k} * T_k + pout_{pi_k} * O_{pi_k})
 *   Q      = sum_{i=1..N} Q_i
 *   G      = sum_{k=1..N-1} S_{pi_k, pi_{k+1}}
 *   E      = sum_{k=1..N-1} R_{pi_k, pi_{k+1}}
 *   U      = Q + 100 * (N - 1)
 *   Points = 100 * ((Q + G) / U) * exp(-Cost / B) * exp(-0.002 * E)
 */

export interface AgentNodeSpec {
  id: string
  name: string
  /** Capability score Q_i in [0, 100] */
  Q: number
  /** Expected output tokens O_i */
  O: number
  /** Input token price weight p_in */
  pin: number
  /** Output token price weight p_out */
  pout: number
  /** Allowed 1-based position interval [l_i, r_i] */
  minPos: number
  maxPos: number
}

export interface RoutingInstance {
  L0: number
  B: number
  agents: AgentNodeSpec[]
  /** Collaboration gain matrix S[i][j] in [0, 100], S[i][i] = 0 */
  S: number[][]
  /** Error-propagation risk matrix R[i][j] in [0, 1], R[i][i] = 0 */
  R: number[][]
  /** Directed precedence constraints [u, v] (0-based indices): pos(u) < pos(v) */
  precedence: Array<[number, number]>
}

export interface RoutingEvaluation {
  valid: boolean
  reason?: string
  order: number[]
  Q: number
  G: number
  E: number
  Cost: number
  U: number
  points: number
}

export function evaluateRoutingOrder(
  inst: RoutingInstance,
  order: number[]
): RoutingEvaluation {
  const N = inst.agents.length
  if (order.length !== N) {
    return { valid: false, reason: 'Invalid permutation length', order, Q: 0, G: 0, E: 0, Cost: Infinity, U: 1, points: 0 }
  }

  const pos = new Int32Array(N).fill(-1)
  for (let k = 0; k < N; k++) {
    const a = order[k]
    if (a < 0 || a >= N || pos[a] !== -1) {
      return { valid: false, reason: 'Duplicate or out-of-range agent', order, Q: 0, G: 0, E: 0, Cost: Infinity, U: 1, points: 0 }
    }
    pos[a] = k + 1 // 1-based position
    const spec = inst.agents[a]
    if (pos[a] < spec.minPos || pos[a] > spec.maxPos) {
      return {
        valid: false,
        reason: `Agent ${spec.id} at pos ${pos[a]} violates [${spec.minPos}, ${spec.maxPos}]`,
        order,
        Q: 0,
        G: 0,
        E: 0,
        Cost: Infinity,
        U: 1,
        points: 0
      }
    }
  }

  for (const [u, v] of inst.precedence) {
    if (pos[u] >= pos[v]) {
      return {
        valid: false,
        reason: `Precedence violated: ${inst.agents[u].id} -> ${inst.agents[v].id}`,
        order,
        Q: 0,
        G: 0,
        E: 0,
        Cost: Infinity,
        U: 1,
        points: 0
      }
    }
  }

  let Q = 0
  let G = 0
  let E = 0
  let Cost = 0
  let T = inst.L0

  for (let k = 0; k < N; k++) {
    const idx = order[k]
    const ag = inst.agents[idx]
    Q += ag.Q
    Cost += ag.pin * T + ag.pout * ag.O
    T += ag.O
    if (k > 0) {
      const prev = order[k - 1]
      G += inst.S[prev][idx]
      E += inst.R[prev][idx]
    }
  }

  if (Cost > inst.B) {
    return {
      valid: false,
      reason: `Budget exceeded: Cost=${Cost} > B=${inst.B}`,
      order,
      Q,
      G,
      E,
      Cost,
      U: Q + 100 * (N - 1),
      points: 0
    }
  }

  const U = Q + 100 * Math.max(0, N - 1)
  const qualityFactor = U > 0 ? (Q + G) / U : 1
  const points = 100 * qualityFactor * Math.exp(-Cost / inst.B) * Math.exp(-0.002 * E)

  return { valid: true, order: [...order], Q, G, E, Cost, U, points }
}

/**
 * Constraint-aware multi-start topological constructor + local search (adjacent swaps & relocations)
 * that finds high-scoring, budget-feasible agent execution orders in milliseconds.
 */
export function optimizeAgentRouting(inst: RoutingInstance): RoutingEvaluation {
  const N = inst.agents.length
  const adj: number[][] = Array.from({ length: N }, () => [])
  const indegBase = new Int32Array(N)
  const effMin = inst.agents.map((a) => a.minPos)
  const effMax = inst.agents.map((a) => a.maxPos)

  for (const [u, v] of inst.precedence) {
    adj[u].push(v)
    indegBase[v]++
  }

  // Tighten intervals along precedence DAG
  for (let pass = 0; pass < N; pass++) {
    let changed = false
    for (const [u, v] of inst.precedence) {
      if (effMin[v] < effMin[u] + 1) {
        effMin[v] = effMin[u] + 1
        changed = true
      }
      if (effMax[u] > effMax[v] - 1) {
        effMax[u] = effMax[v] - 1
        changed = true
      }
    }
    if (!changed) break
  }

  // Exact backtracking for small N <= 8 (e.g. Frictioneer's 5-agent team -> guaranteed global optimum!)
  if (N <= 8) {
    let best: RoutingEvaluation | null = null
    const used = new Uint8Array(N)
    const indeg = Int32Array.from(indegBase)
    const cur: number[] = []

    const dfs = (depth: number, curT: number, curCost: number) => {
      if (curCost > inst.B) return
      if (depth === N) {
        const ev = evaluateRoutingOrder(inst, cur)
        if (ev.valid && (!best || ev.points > best.points)) {
          best = ev
        }
        return
      }
      const pos1 = depth + 1
      // Early feasibility check: any unused node with effMax < pos1 cannot be placed later
      for (let i = 0; i < N; i++) {
        if (!used[i] && effMax[i] < pos1) return
      }
      for (let i = 0; i < N; i++) {
        if (used[i] || indeg[i] !== 0) continue
        if (pos1 < effMin[i] || pos1 > effMax[i]) continue
        used[i] = 1
        cur.push(i)
        for (const nxt of adj[i]) indeg[nxt]--
        const ag = inst.agents[i]
        dfs(depth + 1, curT + ag.O, curCost + ag.pin * curT + ag.pout * ag.O)
        for (const nxt of adj[i]) indeg[nxt]++
        cur.pop()
        used[i] = 0
      }
    }

    dfs(0, inst.L0, 0)
    if (best) return best
  }

  // Multi-strategy greedy topological construction for larger N (up to 500)
  type Strategy = 'smith_cost' | 'collab_gain' | 'earliest_deadline' | 'balanced'
  const strategies: Strategy[] = ['smith_cost', 'balanced', 'collab_gain', 'earliest_deadline']
  let bestEval: RoutingEvaluation | null = null

  for (const strat of strategies) {
    const indeg = Int32Array.from(indegBase)
    const placed = new Uint8Array(N)
    const order: number[] = []
    let failed = false

    for (let step = 0; step < N; step++) {
      const pos1 = step + 1
      const candidates: number[] = []
      for (let i = 0; i < N; i++) {
        if (!placed[i] && indeg[i] === 0 && pos1 >= effMin[i] && pos1 <= effMax[i]) {
          candidates.push(i)
        }
      }
      if (candidates.length === 0) {
        failed = true
        break
      }

      // Must pick any candidate whose deadline equals pos1 immediately
      const urgent = candidates.filter((c) => effMax[c] === pos1)
      const pool = urgent.length > 0 ? urgent : candidates
      const prev = order.length > 0 ? order[order.length - 1] : -1

      let chosen = pool[0]
      let bestKey = -Infinity
      for (const c of pool) {
        const ag = inst.agents[c]
        // Smith's Rule: placing high p_in / O ratio earlier minimizes cumulative token cost!
        const smithScore = ag.pin / Math.max(1, ag.O)
        const gain = prev >= 0 ? inst.S[prev][c] : 0
        const risk = prev >= 0 ? inst.R[prev][c] : 0
        const slack = effMax[c] - pos1

        let key = 0
        if (strat === 'smith_cost') {
          key = smithScore * 1000 - slack * 0.01
        } else if (strat === 'collab_gain') {
          key = gain - risk * 50 + smithScore * 5
        } else if (strat === 'earliest_deadline') {
          key = -effMax[c] * 100 + gain + smithScore
        } else {
          key = gain * 1.2 - risk * 35 + Math.log1p(smithScore) * 18 - slack * 0.15
        }
        if (key > bestKey) {
          bestKey = key
          chosen = c
        }
      }

      placed[chosen] = 1
      order.push(chosen)
      for (const nxt of adj[chosen]) indeg[nxt]--
    }

    if (!failed) {
      const ev = evaluateRoutingOrder(inst, order)
      if (ev.valid && (!bestEval || ev.points > bestEval.points)) {
        bestEval = ev
      }
    }
  }

  // Local search refinement (adjacent swaps + single-node relocations)
  if (bestEval && bestEval.valid && N > 8) {
    let current = bestEval
    let improved = true
    let rounds = 0
    while (improved && rounds < 20) {
      improved = false
      rounds++
      for (let i = 0; i < N - 1; i++) {
        const swapped = [...current.order]
        const tmp = swapped[i]
        swapped[i] = swapped[i + 1]
        swapped[i + 1] = tmp
        const ev = evaluateRoutingOrder(inst, swapped)
        if (ev.valid && ev.points > current.points + 1e-9) {
          current = ev
          improved = true
        }
      }
    }
    bestEval = current
  }

  return (
    bestEval || {
      valid: false,
      reason: 'No valid execution order found within constraints',
      order: [],
      Q: 0,
      G: 0,
      E: 0,
      Cost: Infinity,
      U: 1,
      points: 0
    }
  )
}

export interface FrictioneerPipelinePlan {
  optimalOrder: Array<{
    position: number
    id: string
    name: string
    role: string
    estimatedTokens: number
  }>
  parallelizablePairs: Array<[string, string]>
  scorePoints: number
  collaborationGain: number
  errorRisk: number
  estimatedTokenCost: number
  budgetTokens: number
  baselineComparison: {
    naiveOrder: string[]
    naiveScore: number
    improvementPct: number
  }
}

/**
 * Plans the optimal multi-agent execution path for a Frictioneer 3D game task
 * using the exact Problem A routing scorer, comparing against naive sequential order.
 */
export function planFrictioneerPipeline(
  taskDescription: string,
  budgetTokens = 180_000
): FrictioneerPipelinePlan {
  const lower = taskDescription.toLowerCase()
  const needsBlender =
    /city|building|blender|3d|model|animat|rig|character|world|level|car|vehicle|asset/i.test(lower)
  const needsRepoMining =
    /clone|open.?source|multiplayer|netcode|fps|platformer|rpg|gta|chop|boss room|refactor/i.test(lower)

  // 0: Architect, 1: AssetScout, 2: BlenderArtist, 3: UnityCoder, 4: PhysicsQA
  const agents: AgentNodeSpec[] = [
    {
      id: 'architect',
      name: 'Architect (AGENTS.md + Scope)',
      Q: 88,
      O: 650,
      pin: 3,
      pout: 4,
      minPos: 1,
      maxPos: 2
    },
    {
      id: 'asset_scout',
      name: 'Asset & Repo Scout (CC0 / Meshy / GitHub)',
      Q: needsRepoMining ? 92 : 84,
      O: 900,
      pin: 2,
      pout: 2,
      minPos: 1,
      maxPos: 3
    },
    {
      id: 'blender_artist',
      name: 'Blender 3D & Animation Artist',
      Q: needsBlender ? 95 : 75,
      O: needsBlender ? 1800 : 500,
      pin: 3,
      pout: 5,
      minPos: 2,
      maxPos: 4
    },
    {
      id: 'unity_coder',
      name: 'Unity 6 C# & PhysX 5 Engineer',
      Q: 94,
      O: 2400,
      pin: 4,
      pout: 6,
      minPos: 2,
      maxPos: 4
    },
    {
      id: 'physics_qa',
      name: 'C# Verifier, Zero-GC & Preview QA',
      Q: 90,
      O: 700,
      pin: 2,
      pout: 3,
      minPos: 4,
      maxPos: 5
    }
  ]

  // Collaboration Gain S[i][j] (0..100)
  const S: number[][] = [
    [0, 82, 86, 88, 30], // Architect -> Scout / Blender / Unity
    [45, 0, 94, 78, 25], // AssetScout -> BlenderArtist (kitbashing!) / UnityCoder
    [20, 35, 0, 92, 65], // BlenderArtist -> UnityCoder (FBX/GLB + NLA clips!)
    [25, 30, 52, 0, 96], // UnityCoder -> PhysicsQA (verify_csharp + preview.html!)
    [30, 15, 40, 60, 0]  // PhysicsQA
  ]

  // Error-Propagation Risk R[i][j] (0..1)
  const R: number[][] = [
    [0.0, 0.04, 0.06, 0.07, 0.25],
    [0.12, 0.0, 0.03, 0.06, 0.20],
    [0.18, 0.14, 0.0, 0.04, 0.09],
    [0.20, 0.18, 0.11, 0.0, 0.02],
    [0.15, 0.22, 0.14, 0.08, 0.0]
  ]

  // Precedence: Architect -> UnityCoder, AssetScout -> BlenderArtist, UnityCoder -> PhysicsQA
  const precedence: Array<[number, number]> = [
    [0, 3],
    [1, 2],
    [3, 4],
    [2, 4]
  ]

  const L0 = Math.max(400, Math.round(taskDescription.length / 3) + 600)
  const inst: RoutingInstance = { L0, B: budgetTokens, agents, S, R, precedence }

  const best = optimizeAgentRouting(inst)
  // Compare against naive fixed order [0, 3, 1, 2, 4] (coding before scouting/blender)
  const naiveIdx = [0, 3, 1, 2, 4]
  const naiveEval = evaluateRoutingOrder(inst, naiveIdx)

  const roles: Record<string, string> = {
    architect: 'Update AGENTS.md, load skills, define scene & script interfaces',
    asset_scout: 'Search/download CC0 models, Meshy MCP assets, or clone open-source Unity refs',
    blender_artist: 'Run iterative bmesh/instancing city & NLA animation scripts, export FBX/GLB',
    unity_coder: 'Write AssetPostprocessor, Unity 6 C# gameplay, PhysX 5 colliders & preview.html',
    physics_qa: 'Run verify_csharp, fix Zero-GC/syntax issues, verify playable viewport'
  }

  const improvementPct =
    naiveEval.valid && naiveEval.points > 0
      ? Number((((best.points - naiveEval.points) / naiveEval.points) * 100).toFixed(2))
      : 0

  return {
    optimalOrder: best.order.map((idx, k) => ({
      position: k + 1,
      id: agents[idx].id,
      name: agents[idx].name,
      role: roles[agents[idx].id],
      estimatedTokens: agents[idx].O
    })),
    parallelizablePairs: [
      ['architect', 'asset_scout'],
      ['blender_artist', 'unity_coder']
    ],
    scorePoints: Number(best.points.toFixed(4)),
    collaborationGain: best.G,
    errorRisk: Number(best.E.toFixed(3)),
    estimatedTokenCost: Math.round(best.Cost),
    budgetTokens,
    baselineComparison: {
      naiveOrder: naiveIdx.map((i) => agents[i].id),
      naiveScore: Number(naiveEval.points.toFixed(4)),
      improvementPct
    }
  }
}
