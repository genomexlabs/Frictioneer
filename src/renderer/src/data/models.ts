import openrouterSvg from '../assets/providers/openrouter.svg'
import tinkerIco from '../assets/providers/tinker.ico'
import nvidiaSvg from '../assets/providers/nvidia.svg'
import cloudflareSvg from '../assets/providers/cloudflare.svg'
import groqSvg from '../assets/providers/groq.svg'
import cohereSvg from '../assets/providers/cohere.svg'
import requestySvg from '../assets/providers/requesty.svg'
import routewaySvg from '../assets/providers/routeway.svg'
import tokenHarborSvg from '../assets/providers/tokenharbor.svg'

export const PROVIDER_ICONS = {
  OpenRouter: openrouterSvg,
  NVIDIA: nvidiaSvg,
  Cloudflare: cloudflareSvg,
  Groq: groqSvg,
  Cohere: cohereSvg,
  Requesty: requestySvg,
  Routeway: routewaySvg,
  TokenHarbor: tokenHarborSvg,
  Tinker: tinkerIco,
  Anthropic: 'https://cdn.jsdelivr.net/gh/homarr-labs/dashboard-icons/svg/anthropic.svg',
  OpenAI: 'https://cdn.jsdelivr.net/gh/homarr-labs/dashboard-icons/svg/openai-light.svg',
  Google: 'https://cdn.jsdelivr.net/gh/homarr-labs/dashboard-icons/svg/google.svg',
  Meta: 'https://cdn.jsdelivr.net/gh/homarr-labs/dashboard-icons/svg/meta.svg',
  Amazon: 'https://cdn.jsdelivr.net/gh/homarr-labs/dashboard-icons/svg/amazon-light.svg',
  Local: 'https://cdn.jsdelivr.net/gh/homarr-labs/dashboard-icons/svg/ollama.svg'
} as const

export type ModelProvider = keyof typeof PROVIDER_ICONS

export interface ModelOption {
  id: string
  apiModelId: string
  name: string
  provider: ModelProvider
  badge?: string
  badgeType?: 'free' | 'local' | 'pro'
  pricing?: string
  contextWindow: string
  iconBg: string
  iconGlyph: string
  iconUrl: string
  iconFit?: 'contain' | 'cover'
  description: string
}

export type ReasoningLevel = 'Low' | 'Medium' | 'High' | 'Max'

function formatCtx(ctx?: number): string {
  if (!ctx || ctx <= 0) return '128K'
  if (ctx >= 1_000_000) return `${(ctx / 1_000_000).toFixed(ctx % 1_000_000 === 0 ? 0 : 1)}M`
  return `${Math.round(ctx / 1024)}K`
}

/**
 * NVIDIA NIM Direct Models (uses NVIDIA_API_KEY from .env / Render backend)
 * 5 active NVIDIA NIM models (free tier supported).
 */
export const NVIDIA_NIM_MODELS: ModelOption[] = [
  {
    id: 'nv-nemotron-3-ultra-550b',
    apiModelId: 'nvidia/nemotron-3-ultra-550b-a55b',
    name: 'NVIDIA NIM · Nemotron 3 Ultra 550B',
    provider: 'NVIDIA',
    badge: 'Free',
    badgeType: 'free',
    pricing: 'Free',
    contextWindow: '1M',
    iconBg: '#121810',
    iconGlyph: 'NV',
    iconUrl: PROVIDER_ICONS.NVIDIA,
    iconFit: 'contain',
    description: 'Flagship 550B MoE NVIDIA model direct on NVIDIA NIM for Unity 6 + Blender pipelines'
  },
  {
    id: 'nv-nemotron-35-lightning',
    apiModelId: 'nvidia/nemotron-3.5-lightning-30b-a3b',
    name: 'NVIDIA NIM · Nemotron 3.5 Lightning',
    provider: 'NVIDIA',
    badge: 'Free',
    badgeType: 'free',
    pricing: 'Free',
    contextWindow: '1M',
    iconBg: '#121810',
    iconGlyph: 'NV',
    iconUrl: PROVIDER_ICONS.NVIDIA,
    iconFit: 'contain',
    description: 'Ultra-fast 30B MoE coding & tool-use model direct on NVIDIA NIM'
  },
  {
    id: 'nv-nemotron-35-super-vl',
    apiModelId: 'nvidia/nemotron-3.5-super-vl-120b-a12b',
    name: 'NVIDIA NIM · Nemotron 3.5 Super VL',
    provider: 'NVIDIA',
    badge: 'Free',
    badgeType: 'free',
    pricing: 'Free',
    contextWindow: '1M',
    iconBg: '#121810',
    iconGlyph: 'NV',
    iconUrl: PROVIDER_ICONS.NVIDIA,
    iconFit: 'contain',
    description: '120B Vision-Language model on NVIDIA NIM for concept-art & 3D scene workflows'
  },
  {
    id: 'nv-qwen4-35b',
    apiModelId: 'qwen/qwen4-35b-a3b',
    name: 'NVIDIA NIM · Qwen 4 35B',
    provider: 'NVIDIA',
    badge: 'Free',
    badgeType: 'free',
    pricing: 'Free',
    contextWindow: '256K',
    iconBg: '#121810',
    iconGlyph: 'NV',
    iconUrl: PROVIDER_ICONS.NVIDIA,
    iconFit: 'contain',
    description: 'Fast Qwen 4 C# & Blender Python coding accelerated on NVIDIA NIM'
  },
  {
    id: 'nv-kimi-k31-pro',
    apiModelId: 'moonshotai/kimi-k3.1-pro',
    name: 'NVIDIA NIM · Kimi K3.1 Pro',
    provider: 'NVIDIA',
    badge: 'Free',
    badgeType: 'free',
    pricing: 'Free',
    contextWindow: '256K',
    iconBg: '#121810',
    iconGlyph: 'NV',
    iconUrl: PROVIDER_ICONS.NVIDIA,
    iconFit: 'contain',
    description: 'High-precision agentic reasoning & multi-file refactoring via NVIDIA NIM'
  }
]

/**
 * Curated models per company (3 to 5 real models per provider).
 * OpenRouter Free models appear later in the list and stay dynamically refreshed.
 */
export const MODELS: ModelOption[] = [
  // Requesty.ai Router Models (3)
  {
    id: 'rq-gpt4o',
    apiModelId: 'openai/gpt-4o',
    name: 'GPT-4o (Requesty)',
    provider: 'Requesty',
    pricing: 'Router',
    contextWindow: '128K',
    iconBg: '#141524',
    iconGlyph: 'RQ',
    iconUrl: PROVIDER_ICONS.Requesty,
    iconFit: 'contain',
    description: 'OpenAI GPT-4o routed through Requesty.ai gateway with analytics & failover'
  },
  {
    id: 'rq-claude-sonnet-4',
    apiModelId: 'anthropic/claude-sonnet-4-20250514',
    name: 'Claude Sonnet 4 (Requesty)',
    provider: 'Requesty',
    pricing: 'Router',
    contextWindow: '200K',
    iconBg: '#141524',
    iconGlyph: 'RQ',
    iconUrl: PROVIDER_ICONS.Requesty,
    iconFit: 'contain',
    description: 'Anthropic Claude Sonnet 4 via Requesty.ai unified LLM router'
  },
  {
    id: 'rq-gemini-25-flash',
    apiModelId: 'google/gemini-2.5-flash',
    name: 'Gemini 2.5 Flash (Requesty)',
    provider: 'Requesty',
    pricing: 'Router',
    contextWindow: '1M',
    iconBg: '#141524',
    iconGlyph: 'RQ',
    iconUrl: PROVIDER_ICONS.Requesty,
    iconFit: 'contain',
    description: 'Fast 1M-context Gemini 2.5 Flash via Requesty.ai router'
  },

  // Routeway AI Models (4 live verified — includes :free models)
  {
    id: 'rw-deepseek-v41-flash',
    apiModelId: 'deepseek-v4.1-flash-1017-fast',
    name: 'DeepSeek V4.1 Flash Fast',
    provider: 'Routeway',
    badge: 'Free',
    badgeType: 'free',
    pricing: 'Free',
    contextWindow: '128K',
    iconBg: '#0E1822',
    iconGlyph: 'RW',
    iconUrl: PROVIDER_ICONS.Routeway,
    iconFit: 'contain',
    description: 'Fast DeepSeek V4.1 Flash routed via Routeway AI'
  },
  {
    id: 'rw-kimi-k31-pro',
    apiModelId: 'kimi-k3.1-pro',
    name: 'Kimi K3.1 Pro',
    provider: 'Routeway',
    pricing: 'Router',
    contextWindow: '256K',
    iconBg: '#0E1822',
    iconGlyph: 'RW',
    iconUrl: PROVIDER_ICONS.Routeway,
    iconFit: 'contain',
    description: 'Agentic Kimi K3.1 Pro routed via Routeway AI'
  },
  {
    id: 'rw-glm-54',
    apiModelId: 'glm-5.4',
    name: 'GLM 5.4',
    provider: 'Routeway',
    pricing: 'Router',
    contextWindow: '128K',
    iconBg: '#0E1822',
    iconGlyph: 'RW',
    iconUrl: PROVIDER_ICONS.Routeway,
    iconFit: 'contain',
    description: 'GLM 5.4 coding & reasoning routed through Routeway AI'
  },
  {
    id: 'rw-gemma4-free',
    apiModelId: 'gemma-4-26b-a4b-it-luminous:free',
    name: 'Gemma 4 26B Luminous',
    provider: 'Routeway',
    badge: 'Free',
    badgeType: 'free',
    pricing: 'Free',
    contextWindow: '128K',
    iconBg: '#0E1822',
    iconGlyph: 'RW',
    iconUrl: PROVIDER_ICONS.Routeway,
    iconFit: 'contain',
    description: 'Free Gemma 4 26B MoE model hosted on Routeway AI'
  },

  // Token Harbor Models (4 live verified)
  {
    id: 'th-qwen37-max',
    apiModelId: 'qwen3.7-max',
    name: 'Qwen 3.7 Max',
    provider: 'TokenHarbor',
    pricing: 'Router',
    contextWindow: '256K',
    iconBg: '#0D1E1D',
    iconGlyph: 'TH',
    iconUrl: PROVIDER_ICONS.TokenHarbor,
    iconFit: 'contain',
    description: 'Flagship Qwen 3.7 Max via Token Harbor OpenAI-compatible gateway'
  },
  {
    id: 'th-claude-sonnet-46',
    apiModelId: 'claude-sonnet-4.6',
    name: 'Claude Sonnet 4.6',
    provider: 'TokenHarbor',
    pricing: 'Router',
    contextWindow: '200K',
    iconBg: '#0D1E1D',
    iconGlyph: 'TH',
    iconUrl: PROVIDER_ICONS.TokenHarbor,
    iconFit: 'contain',
    description: 'Claude Sonnet 4.6 routed via Token Harbor'
  },
  {
    id: 'th-deepseek-v4-flash',
    apiModelId: 'deepseek-v4-flash',
    name: 'DeepSeek V4 Flash',
    provider: 'TokenHarbor',
    pricing: 'Router',
    contextWindow: '128K',
    iconBg: '#0D1E1D',
    iconGlyph: 'TH',
    iconUrl: PROVIDER_ICONS.TokenHarbor,
    iconFit: 'contain',
    description: 'Fast DeepSeek V4 Flash routed via Token Harbor'
  },
  {
    id: 'th-gemini-38-flash',
    apiModelId: 'gemini-3.8-flash',
    name: 'Gemini 3.8 Flash',
    provider: 'TokenHarbor',
    pricing: 'Router',
    contextWindow: '1M',
    iconBg: '#0D1E1D',
    iconGlyph: 'TH',
    iconUrl: PROVIDER_ICONS.TokenHarbor,
    iconFit: 'contain',
    description: 'Fast Gemini 3.8 Flash routed via Token Harbor'
  },

  // Cloudflare Workers AI Models (5 verified HTTP 200 on Workers Free plan)
  {
    id: 'cf-gpt-oss-120b',
    apiModelId: '@cf/openai/gpt-oss-120b',
    name: 'GPT-OSS 120B',
    provider: 'Cloudflare',
    badge: 'Free',
    badgeType: 'free',
    pricing: 'Free',
    contextWindow: '128K',
    iconBg: '#1D140E',
    iconGlyph: 'CF',
    iconUrl: PROVIDER_ICONS.Cloudflare,
    iconFit: 'contain',
    description: '120B open-weights flagship model verified on Cloudflare Workers Free'
  },
  {
    id: 'cf-llama-33-70b',
    apiModelId: '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
    name: 'Llama 3.3 70B Instruct FP8',
    provider: 'Cloudflare',
    badge: 'Free',
    badgeType: 'free',
    pricing: 'Free',
    contextWindow: '128K',
    iconBg: '#1D140E',
    iconGlyph: 'CF',
    iconUrl: PROVIDER_ICONS.Cloudflare,
    iconFit: 'contain',
    description: 'Fast quantized Llama 3.3 70B verified on Cloudflare Workers Free'
  },
  {
    id: 'cf-qwen25-coder-32b',
    apiModelId: '@cf/qwen/qwen2.5-coder-32b-instruct',
    name: 'Qwen 2.5 Coder 32B',
    provider: 'Cloudflare',
    badge: 'Free',
    badgeType: 'free',
    pricing: 'Free',
    contextWindow: '32K',
    iconBg: '#1D140E',
    iconGlyph: 'CF',
    iconUrl: PROVIDER_ICONS.Cloudflare,
    iconFit: 'contain',
    description: 'Code-specialized Qwen 2.5 32B verified on Cloudflare Workers Free'
  },
  {
    id: 'cf-gemma4-26b',
    apiModelId: '@cf/google/gemma-4-26b-a4b-it',
    name: 'Gemma 4 26B',
    provider: 'Cloudflare',
    badge: 'Free',
    badgeType: 'free',
    pricing: 'Free',
    contextWindow: '128K',
    iconBg: '#1D140E',
    iconGlyph: 'CF',
    iconUrl: PROVIDER_ICONS.Cloudflare,
    iconFit: 'contain',
    description: 'Google Gemma 4 26B MoE verified on Cloudflare Workers Free'
  },
  {
    id: 'cf-glm-47-flash',
    apiModelId: '@cf/zai-org/glm-4.7-flash',
    name: 'GLM 4.7 Flash',
    provider: 'Cloudflare',
    badge: 'Free',
    badgeType: 'free',
    pricing: 'Free',
    contextWindow: '128K',
    iconBg: '#1D140E',
    iconGlyph: 'CF',
    iconUrl: PROVIDER_ICONS.Cloudflare,
    iconFit: 'contain',
    description: 'Fast GLM 4.7 Flash model verified on Cloudflare Workers Free'
  },

  // Groq Ultra-Fast Inference Models (3 live verified free-tier)
  {
    id: 'groq-gpt-oss-120b',
    apiModelId: 'openai/gpt-oss-120b',
    name: 'GPT-OSS 120B',
    provider: 'Groq',
    badge: 'Free',
    badgeType: 'free',
    pricing: 'Free',
    contextWindow: '128K',
    iconBg: '#1F1210',
    iconGlyph: 'GQ',
    iconUrl: PROVIDER_ICONS.Groq,
    iconFit: 'contain',
    description: 'Ultra-low-latency 120B open-weights model on Groq LPU hardware'
  },
  {
    id: 'groq-qwen38-27b',
    apiModelId: 'qwen/qwen3.8-27b',
    name: 'Qwen 3.8 27B',
    provider: 'Groq',
    badge: 'Free',
    badgeType: 'free',
    pricing: 'Free',
    contextWindow: '128K',
    iconBg: '#1F1210',
    iconGlyph: 'GQ',
    iconUrl: PROVIDER_ICONS.Groq,
    iconFit: 'contain',
    description: 'Fast coding & agentic tool-calling Qwen 3.8 27B on Groq LPUs'
  },
  {
    id: 'groq-gpt-oss-20b',
    apiModelId: 'openai/gpt-oss-20b',
    name: 'GPT-OSS 20B',
    provider: 'Groq',
    badge: 'Free',
    badgeType: 'free',
    pricing: 'Free',
    contextWindow: '128K',
    iconBg: '#1F1210',
    iconGlyph: 'GQ',
    iconUrl: PROVIDER_ICONS.Groq,
    iconFit: 'contain',
    description: 'Blazing-fast 20B model for quick edits & rapid iteration on Groq'
  },

  // Cohere Models (4 live verified)
  {
    id: 'cohere-command-a-plus',
    apiModelId: 'command-a-plus-05-2026',
    name: 'Command A+',
    provider: 'Cohere',
    badge: 'Free',
    badgeType: 'free',
    pricing: 'Free',
    contextWindow: '256K',
    iconBg: '#141B18',
    iconGlyph: 'CO',
    iconUrl: PROVIDER_ICONS.Cohere,
    iconFit: 'contain',
    description: 'Latest Cohere Command A+ flagship model for agentic coding & tools'
  },
  {
    id: 'cohere-command-a-reasoning',
    apiModelId: 'command-a-reasoning-08-2025',
    name: 'Command A Reasoning',
    provider: 'Cohere',
    badge: 'Free',
    badgeType: 'free',
    pricing: 'Free',
    contextWindow: '256K',
    iconBg: '#141B18',
    iconGlyph: 'CO',
    iconUrl: PROVIDER_ICONS.Cohere,
    iconFit: 'contain',
    description: 'Cohere deep-reasoning model for physics, shaders & multi-file debugging'
  },
  {
    id: 'cohere-command-a',
    apiModelId: 'command-a-03-2025',
    name: 'Command A',
    provider: 'Cohere',
    badge: 'Free',
    badgeType: 'free',
    pricing: 'Free',
    contextWindow: '256K',
    iconBg: '#141B18',
    iconGlyph: 'CO',
    iconUrl: PROVIDER_ICONS.Cohere,
    iconFit: 'contain',
    description: 'Cohere enterprise agentic & tool-use model'
  },
  {
    id: 'cohere-command-r-plus',
    apiModelId: 'command-r-plus-08-2024',
    name: 'Command R+',
    provider: 'Cohere',
    badge: 'Free',
    badgeType: 'free',
    pricing: 'Free',
    contextWindow: '128K',
    iconBg: '#141B18',
    iconGlyph: 'CO',
    iconUrl: PROVIDER_ICONS.Cohere,
    iconFit: 'contain',
    description: 'Strong multi-step RAG & tool-calling model from Cohere'
  },

  // NVIDIA NIM Direct Models (5)
  ...NVIDIA_NIM_MODELS,

  // OPENAI — Real official models (5)
  {
    id: 'openai-gpt-4-1',
    apiModelId: 'openai/gpt-4.1',
    name: 'GPT-4.1',
    provider: 'OpenAI',
    pricing: '$2 / $8',
    contextWindow: '1.0M',
    iconBg: '#192236',
    iconGlyph: 'OA',
    iconUrl: PROVIDER_ICONS.OpenAI,
    iconFit: 'contain',
    description: 'OpenAI flagship 1M-context coding, instruction following & multi-file editing'
  },
  {
    id: 'openai-gpt-4o',
    apiModelId: 'openai/gpt-4o',
    name: 'GPT-4o',
    provider: 'OpenAI',
    pricing: '$2.50 / $10',
    contextWindow: '128K',
    iconBg: '#192236',
    iconGlyph: 'OA',
    iconUrl: PROVIDER_ICONS.OpenAI,
    iconFit: 'contain',
    description: 'Multimodal OpenAI model for vision UI analysis & rapid prototyping'
  },
  {
    id: 'openai-o3',
    apiModelId: 'openai/o3',
    name: 'o3',
    provider: 'OpenAI',
    pricing: '$2 / $8',
    contextWindow: '200K',
    iconBg: '#192236',
    iconGlyph: 'OA',
    iconUrl: PROVIDER_ICONS.OpenAI,
    iconFit: 'contain',
    description: 'OpenAI frontier reasoning model for physics math, shaders & architecture'
  },
  {
    id: 'openai-o4-mini',
    apiModelId: 'openai/o4-mini',
    name: 'o4-mini',
    provider: 'OpenAI',
    pricing: '$1.10 / $4.40',
    contextWindow: '200K',
    iconBg: '#192236',
    iconGlyph: 'OA',
    iconUrl: PROVIDER_ICONS.OpenAI,
    iconFit: 'contain',
    description: 'Fast cost-efficient OpenAI reasoning & tool-calling model'
  },
  {
    id: 'openai-gpt-4o-mini',
    apiModelId: 'openai/gpt-4o-mini',
    name: 'GPT-4o mini',
    provider: 'OpenAI',
    pricing: '$0.15 / $0.60',
    contextWindow: '128K',
    iconBg: '#192236',
    iconGlyph: 'OA',
    iconUrl: PROVIDER_ICONS.OpenAI,
    iconFit: 'contain',
    description: 'Lightweight OpenAI model for fast iterations and asset helper tasks'
  },

  // ANTHROPIC — Real Claude models (4)
  {
    id: 'claude-opus-4',
    apiModelId: 'anthropic/claude-opus-4',
    name: 'Claude Opus 4',
    provider: 'Anthropic',
    pricing: '$15 / $75',
    contextWindow: '200K',
    iconBg: '#23201E',
    iconGlyph: 'AN',
    iconUrl: PROVIDER_ICONS.Anthropic,
    iconFit: 'contain',
    description: 'Flagship Claude model for deep C# architecture & multi-agent orchestration'
  },
  {
    id: 'claude-sonnet-4',
    apiModelId: 'anthropic/claude-sonnet-4',
    name: 'Claude Sonnet 4',
    provider: 'Anthropic',
    pricing: '$3 / $15',
    contextWindow: '200K',
    iconBg: '#23201E',
    iconGlyph: 'AN',
    iconUrl: PROVIDER_ICONS.Anthropic,
    iconFit: 'contain',
    description: 'Balanced high-precision Claude coding model for Unity & Blender scripts'
  },
  {
    id: 'claude-3-7-sonnet',
    apiModelId: 'anthropic/claude-3.7-sonnet',
    name: 'Claude 3.7 Sonnet',
    provider: 'Anthropic',
    pricing: '$3 / $15',
    contextWindow: '200K',
    iconBg: '#23201E',
    iconGlyph: 'AN',
    iconUrl: PROVIDER_ICONS.Anthropic,
    iconFit: 'contain',
    description: 'Hybrid extended-thinking Claude model for debugging & physics systems'
  },
  {
    id: 'claude-3-5-haiku',
    apiModelId: 'anthropic/claude-3.5-haiku',
    name: 'Claude 3.5 Haiku',
    provider: 'Anthropic',
    pricing: '$0.80 / $4',
    contextWindow: '200K',
    iconBg: '#23201E',
    iconGlyph: 'AN',
    iconUrl: PROVIDER_ICONS.Anthropic,
    iconFit: 'contain',
    description: 'Ultra-fast Anthropic model for quick edits and code inspections'
  },

  // GOOGLE — Real Gemini models (4)
  {
    id: 'google-gemini-2-5-pro',
    apiModelId: 'google/gemini-3.1-pro-preview',
    name: 'Gemini 3.1 Pro Preview',
    provider: 'Google',
    badge: 'Free',
    badgeType: 'free',
    pricing: 'Free',
    contextWindow: '1.0M',
    iconBg: '#172235',
    iconGlyph: 'G',
    iconUrl: PROVIDER_ICONS.Google,
    iconFit: 'contain',
    description: 'Google flagship thinking model with 1M context for full-repo game engineering'
  },
  {
    id: 'google-gemini-2-5-flash',
    apiModelId: 'google/gemini-3.5-flash-lite',
    name: 'Gemini 3.5 Flash Lite',
    provider: 'Google',
    badge: 'Free',
    badgeType: 'free',
    pricing: 'Free',
    contextWindow: '1.0M',
    iconBg: '#172235',
    iconGlyph: 'G',
    iconUrl: PROVIDER_ICONS.Google,
    iconFit: 'contain',
    description: 'High-speed 1M-context multimodal Gemini model for rapid scene generation'
  },
  {
    id: 'google-gemini-2-0-flash',
    apiModelId: 'google/gemini-3-flash-preview',
    name: 'Gemini 3 Flash Preview',
    provider: 'Google',
    badge: 'Free',
    badgeType: 'free',
    pricing: 'Free',
    contextWindow: '1.0M',
    iconBg: '#172235',
    iconGlyph: 'G',
    iconUrl: PROVIDER_ICONS.Google,
    iconFit: 'contain',
    description: 'Low-latency multimodal Gemini model for quick tool orchestration'
  },
  {
    id: 'google-gemma-3-27b',
    apiModelId: 'google/gemini-3.1-flash-lite',
    name: 'Gemini 3.1 Flash Lite',
    provider: 'Google',
    badge: 'Free',
    badgeType: 'free',
    pricing: 'Free',
    contextWindow: '128K',
    iconBg: '#172235',
    iconGlyph: 'G',
    iconUrl: PROVIDER_ICONS.Google,
    iconFit: 'contain',
    description: 'Google open-weights multimodal model for fast local/API tasks'
  },

  // META — Real Llama models (4)
  {
    id: 'meta-llama-4-maverick',
    apiModelId: 'meta-llama/llama-4-maverick',
    name: 'Llama 4 Maverick',
    provider: 'Meta',
    pricing: '$0.20 / $0.60',
    contextWindow: '1.0M',
    iconBg: '#162033',
    iconGlyph: 'M',
    iconUrl: PROVIDER_ICONS.Meta,
    iconFit: 'contain',
    description: 'High-throughput multimodal spatial reasoning & scene layout generation'
  },
  {
    id: 'meta-llama-4-scout',
    apiModelId: 'meta-llama/llama-4-scout',
    name: 'Llama 4 Scout',
    provider: 'Meta',
    pricing: '$0.10 / $0.30',
    contextWindow: '512K',
    iconBg: '#162033',
    iconGlyph: 'M',
    iconUrl: PROVIDER_ICONS.Meta,
    iconFit: 'contain',
    description: 'Fast long-context Meta Llama 4 model for codebase summarization & tools'
  },
  {
    id: 'meta-llama-3-3-70b',
    apiModelId: 'meta-llama/llama-3.3-70b-instruct',
    name: 'Llama 3.3 70B Instruct',
    provider: 'Meta',
    pricing: '$0.12 / $0.30',
    contextWindow: '128K',
    iconBg: '#162033',
    iconGlyph: 'M',
    iconUrl: PROVIDER_ICONS.Meta,
    iconFit: 'contain',
    description: 'Proven 70B Meta open model for C# scripting & gameplay logic'
  },
  {
    id: 'meta-llama-3-1-405b',
    apiModelId: 'meta-llama/llama-3.1-405b-instruct',
    name: 'Llama 3.1 405B Instruct',
    provider: 'Meta',
    pricing: '$0.80 / $0.80',
    contextWindow: '128K',
    iconBg: '#162033',
    iconGlyph: 'M',
    iconUrl: PROVIDER_ICONS.Meta,
    iconFit: 'contain',
    description: 'Large 405B Llama dense model for complex architectural planning'
  },

  // AMAZON — Real Amazon Nova models (4)
  {
    id: 'amazon-nova-premier',
    apiModelId: 'amazon/nova-premier-v1',
    name: 'Amazon Nova Premier',
    provider: 'Amazon',
    pricing: '$2.50 / $12.50',
    contextWindow: '1.0M',
    iconBg: '#1E232B',
    iconGlyph: 'AZ',
    iconUrl: PROVIDER_ICONS.Amazon,
    iconFit: 'contain',
    description: 'Flagship Amazon Nova model for deep multi-file game systems'
  },
  {
    id: 'amazon-nova-pro',
    apiModelId: 'amazon/nova-pro-v1',
    name: 'Amazon Nova Pro',
    provider: 'Amazon',
    pricing: '$0.80 / $3.20',
    contextWindow: '300K',
    iconBg: '#1E232B',
    iconGlyph: 'AZ',
    iconUrl: PROVIDER_ICONS.Amazon,
    iconFit: 'contain',
    description: 'Fast enterprise shader synthesis, asset validation & physics tuning'
  },
  {
    id: 'amazon-nova-lite',
    apiModelId: 'amazon/nova-lite-v1',
    name: 'Amazon Nova Lite',
    provider: 'Amazon',
    pricing: '$0.06 / $0.24',
    contextWindow: '300K',
    iconBg: '#1E232B',
    iconGlyph: 'AZ',
    iconUrl: PROVIDER_ICONS.Amazon,
    iconFit: 'contain',
    description: 'Cost-efficient multimodal Amazon Nova model for rapid scripts'
  },
  {
    id: 'amazon-nova-micro',
    apiModelId: 'amazon/nova-micro-v1',
    name: 'Amazon Nova Micro',
    provider: 'Amazon',
    pricing: '$0.035 / $0.14',
    contextWindow: '128K',
    iconBg: '#1E232B',
    iconGlyph: 'AZ',
    iconUrl: PROVIDER_ICONS.Amazon,
    iconFit: 'contain',
    description: 'Ultra-low-latency text model on Amazon Bedrock / OpenRouter'
  },

  // THINKING MACHINES LAB — TINKER MODELS (3)
  {
    id: 'tinker-inkling-2-small',
    apiModelId: 'thinkingmachines/Inkling-2-Small',
    name: 'Inkling-2-Small (Tinker)',
    provider: 'Tinker',
    pricing: 'Tinker API',
    contextWindow: '256K',
    iconBg: '#FFFFFF',
    iconGlyph: 'TM',
    iconUrl: PROVIDER_ICONS.Tinker,
    iconFit: 'contain',
    description: 'Thinking Machines Lab fast reasoning & tool-use model on Tinker API'
  },
  {
    id: 'tinker-inkling-2-medium',
    apiModelId: 'thinkingmachines/Inkling-2-Medium',
    name: 'Inkling-2-Medium (Tinker)',
    provider: 'Tinker',
    pricing: 'Tinker API',
    contextWindow: '512K',
    iconBg: '#FFFFFF',
    iconGlyph: 'TM',
    iconUrl: PROVIDER_ICONS.Tinker,
    iconFit: 'contain',
    description: 'Balanced Thinking Machines Lab model for multi-file Unity architectures'
  },
  {
    id: 'tinker-inkling-2-large',
    apiModelId: 'thinkingmachines/Inkling-2-Large',
    name: 'Inkling-2-Large (Tinker)',
    provider: 'Tinker',
    pricing: 'Tinker API',
    contextWindow: '1.0M',
    iconBg: '#FFFFFF',
    iconGlyph: 'TM',
    iconUrl: PROVIDER_ICONS.Tinker,
    iconFit: 'contain',
    description: 'Flagship Thinking Machines Lab reasoning model with deep physics synthesis'
  },

  // OPENROUTER FREE MODELS (Placed later, capped at 5)
  {
    id: 'or-nvidia-nemotron-3-ultra-free',
    apiModelId: 'nvidia/nemotron-3-ultra-550b-a55b:free',
    name: 'NVIDIA Nemotron 3 Ultra 550B',
    provider: 'OpenRouter',
    badge: 'Free',
    badgeType: 'free',
    pricing: 'Free',
    contextWindow: '1M',
    iconBg: '#121810',
    iconGlyph: 'NV',
    iconUrl: PROVIDER_ICONS.NVIDIA,
    iconFit: 'contain',
    description: '550B MoE flagship NVIDIA model with 1M context window — 100% free via OpenRouter'
  },
  {
    id: 'or-nvidia-nemotron-35-lightning-free',
    apiModelId: 'nvidia/nemotron-3.5-lightning:free',
    name: 'NVIDIA Nemotron 3.5 Lightning',
    provider: 'OpenRouter',
    badge: 'Free',
    badgeType: 'free',
    pricing: 'Free',
    contextWindow: '1M',
    iconBg: '#121810',
    iconGlyph: 'NV',
    iconUrl: PROVIDER_ICONS.NVIDIA,
    iconFit: 'contain',
    description: 'Ultra-fast 1M-context NVIDIA model for rapid Unity & Blender iteration (free)'
  },
  {
    id: 'or-nvidia-nemotron-35-super-vl-free',
    apiModelId: 'nvidia/nemotron-3.5-super-vl:free',
    name: 'NVIDIA Nemotron 3.5 Super VL',
    provider: 'OpenRouter',
    badge: 'Free',
    badgeType: 'free',
    pricing: 'Free',
    contextWindow: '1M',
    iconBg: '#121810',
    iconGlyph: 'NV',
    iconUrl: PROVIDER_ICONS.NVIDIA,
    iconFit: 'contain',
    description: 'Vision-language 1M-context NVIDIA model for concept-art & 3D scene workflows (free)'
  },
  {
    id: 'or-z-ai-glm-53-free',
    apiModelId: 'z-ai/glm-5.3:free',
    name: 'Z.ai GLM 5.3',
    provider: 'OpenRouter',
    badge: 'Free',
    badgeType: 'free',
    pricing: 'Free',
    contextWindow: '1M',
    iconBg: '#1D1E26',
    iconGlyph: 'OR',
    iconUrl: PROVIDER_ICONS.OpenRouter,
    iconFit: 'contain',
    description: '1M-context coding & agentic model via OpenRouter (free)'
  },
  {
    id: 'or-gemma-4-31b-free',
    apiModelId: 'google/gemma-4-31b-it:free',
    name: 'Google Gemma 4 31B',
    provider: 'OpenRouter',
    badge: 'Free',
    badgeType: 'free',
    pricing: 'Free',
    contextWindow: '256K',
    iconBg: '#1D1E26',
    iconGlyph: 'OR',
    iconUrl: PROVIDER_ICONS.OpenRouter,
    iconFit: 'contain',
    description: 'Strong open-weights reasoning & C#/Python coding via OpenRouter (free)'
  },

  // OLLAMA LOCAL (4 real local models)
  {
    id: 'qwen-coder-14b-local',
    apiModelId: 'qwen2.5-coder:14b',
    name: 'Qwen 2.5 Coder 14B',
    provider: 'Local',
    badge: 'Free',
    badgeType: 'free',
    pricing: 'Offline',
    contextWindow: '128K',
    iconBg: '#F4F4F6',
    iconGlyph: 'OL',
    iconUrl: PROVIDER_ICONS.Local,
    iconFit: 'contain',
    description: '100% offline local C# & Shader generation via localhost:11434'
  },
  {
    id: 'qwen-coder-32b-local',
    apiModelId: 'qwen2.5-coder:32b',
    name: 'Qwen 2.5 Coder 32B',
    provider: 'Local',
    badge: 'Free',
    badgeType: 'free',
    pricing: 'Offline',
    contextWindow: '128K',
    iconBg: '#F4F4F6',
    iconGlyph: 'OL',
    iconUrl: PROVIDER_ICONS.Local,
    iconFit: 'contain',
    description: 'High-accuracy local 32B coding model running on Ollama'
  },
  {
    id: 'deepseek-r1-14b-local',
    apiModelId: 'deepseek-r1:14b',
    name: 'DeepSeek R1 14B',
    provider: 'Local',
    badge: 'Free',
    badgeType: 'free',
    pricing: 'Offline',
    contextWindow: '128K',
    iconBg: '#F4F4F6',
    iconGlyph: 'OL',
    iconUrl: PROVIDER_ICONS.Local,
    iconFit: 'contain',
    description: 'Offline local reasoning model via Ollama localhost:11434'
  },
  {
    id: 'llama-3-1-8b-local',
    apiModelId: 'llama3.1:8b',
    name: 'Llama 3.1 8B',
    provider: 'Local',
    badge: 'Free',
    badgeType: 'free',
    pricing: 'Offline',
    contextWindow: '128K',
    iconBg: '#F4F4F6',
    iconGlyph: 'OL',
    iconUrl: PROVIDER_ICONS.Local,
    iconFit: 'contain',
    description: 'Fast lightweight local Meta Llama model on Ollama'
  }
]

/**
 * Fetches live free OpenRouter models from https://openrouter.ai/api/v1/models
 * and merges them with NVIDIA NIM models so ONLY free OpenRouter + NVIDIA models are shown.
 */
export async function fetchLiveFreeOpenRouterModels(): Promise<ModelOption[]> {
  try {
    const res = await fetch('https://openrouter.ai/api/v1/models', {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(10_000)
    })
    if (!res.ok) return MODELS
    const json = (await res.json()) as {
      data?: Array<{
        id: string
        name?: string
        description?: string
        context_length?: number
        pricing?: { prompt?: string; completion?: string }
      }>
    }
    const raw = Array.isArray(json.data) ? json.data : []

    const freeOpenRouter: ModelOption[] = raw
      .filter((m) => {
        if (!m.id || m.id.startsWith('~')) return false
        const isFreeSuffix = m.id.endsWith(':free') || m.id === 'openrouter/free'
        const isZeroPrice = m.pricing?.prompt === '0' && m.pricing?.completion === '0'
        // Skip audio-only models like lyria
        if (/lyria|whisper|tts/i.test(m.id)) return false
        return isFreeSuffix || isZeroPrice
      })
      .sort((a, b) => {
        // Prioritize NVIDIA free models and largest context windows
        const aNv = a.id.startsWith('nvidia/') ? 1 : 0
        const bNv = b.id.startsWith('nvidia/') ? 1 : 0
        if (aNv !== bNv) return bNv - aNv
        return (b.context_length || 0) - (a.context_length || 0)
      })
      .slice(0, 5)
      .map((m) => {
        const isNvidiaModel = m.id.toLowerCase().includes('nvidia/')
        const cleanName = (m.name || m.id)
          .replace(/\s*\(free\)\s*/gi, '')
          .replace(/^NVIDIA:\s*/i, 'NVIDIA ')
          .trim()
        const canonicalId =
          m.id === 'nvidia/nemotron-3-ultra-550b-a55b:free'
            ? 'or-nvidia-nemotron-3-ultra-free'
            : `or-free-${m.id.replace(/[^a-zA-Z0-9]+/g, '-').toLowerCase()}`
        return {
          id: canonicalId,
          apiModelId: m.id,
          name: cleanName,
          provider: 'OpenRouter' as const,
          badge: 'Free',
          badgeType: 'free' as const,
          pricing: 'Free',
          contextWindow: formatCtx(m.context_length),
          iconBg: isNvidiaModel ? '#121810' : '#1D1E26',
          iconGlyph: isNvidiaModel ? 'NV' : 'OR',
          iconUrl: isNvidiaModel ? PROVIDER_ICONS.NVIDIA : PROVIDER_ICONS.OpenRouter,
          iconFit: 'contain' as const,
          description:
            (m.description || `${cleanName} — zero-cost free model on OpenRouter`).slice(0, 140)
        }
      })

    if (freeOpenRouter.length === 0) return MODELS
    const nonOpenRouter = MODELS.filter((m) => m.provider !== 'OpenRouter')
    const localModels = nonOpenRouter.filter((m) => m.provider === 'Local')
    const cloudCompanies = nonOpenRouter.filter((m) => m.provider !== 'Local')
    return [...cloudCompanies, ...freeOpenRouter, ...localModels]
  } catch {
    return MODELS
  }
}
