import openrouterSvg from '../assets/providers/openrouter.svg'
import tinkerIco from '../assets/providers/tinker.ico'

export const PROVIDER_ICONS = {
  OpenRouter: openrouterSvg,
  Tinker: tinkerIco,
  Anthropic: 'https://cdn.jsdelivr.net/gh/homarr-labs/dashboard-icons/svg/anthropic.svg',
  OpenAI: 'https://cdn.jsdelivr.net/gh/homarr-labs/dashboard-icons/svg/openai-light.svg',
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

export const MODELS: ModelOption[] = [
  // TOP SECTION: OpenRouter Models
  {
    id: 'or-claude-sonnet-4-5',
    apiModelId: 'anthropic/claude-sonnet-4.5',
    name: 'OR · Claude Sonnet 4.5',
    provider: 'OpenRouter',
    badge: 'Top Pick',
    badgeType: 'pro',
    pricing: '$3 / $15',
    contextWindow: '1.0M',
    iconBg: '#1D1E26',
    iconGlyph: 'OR',
    iconUrl: PROVIDER_ICONS.OpenRouter,
    iconFit: 'contain',
    description: 'OpenRouter unified routing — best precision for Unity C# & heavy physics'
  },
  {
    id: 'or-deepseek-r1',
    apiModelId: 'deepseek/deepseek-r1',
    name: 'OR · DeepSeek R1',
    provider: 'OpenRouter',
    badge: 'Reasoning',
    badgeType: 'free',
    pricing: '$0.55 / $2.19',
    contextWindow: '164K',
    iconBg: '#1D1E26',
    iconGlyph: 'OR',
    iconUrl: PROVIDER_ICONS.OpenRouter,
    iconFit: 'contain',
    description: 'Deep mathematical physics & XPBD solver reasoning via OpenRouter'
  },
  {
    id: 'or-gemini-2-5-pro',
    apiModelId: 'google/gemini-2.5-pro',
    name: 'OR · Gemini 2.5 Pro',
    provider: 'OpenRouter',
    pricing: '$1.25 / $10',
    contextWindow: '1.0M',
    iconBg: '#1D1E26',
    iconGlyph: 'OR',
    iconUrl: PROVIDER_ICONS.OpenRouter,
    iconFit: 'contain',
    description: 'Massive 1M context window for full Unity project audits via OpenRouter'
  },
  {
    id: 'or-qwen3-coder-free',
    apiModelId: 'qwen/qwen3-coder:free',
    name: 'OR · Qwen3 Coder',
    provider: 'OpenRouter',
    badge: 'Free',
    badgeType: 'free',
    contextWindow: '256K',
    iconBg: '#1D1E26',
    iconGlyph: 'OR',
    iconUrl: PROVIDER_ICONS.OpenRouter,
    iconFit: 'contain',
    description: 'Zero-cost agentic C# & Shader code generation on OpenRouter'
  },

  // THINKING MACHINES LAB — TINKER MODELS
  {
    id: 'tinker-inkling-2-small',
    apiModelId: 'thinkingmachines/Inkling-2-Small',
    name: 'Inkling-2-Small (Tinker)',
    provider: 'Tinker',
    badge: 'Tinker API',
    badgeType: 'free',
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
    badge: 'Tinker API',
    badgeType: 'pro',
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
    badge: 'Tinker API',
    badgeType: 'pro',
    contextWindow: '1.0M',
    iconBg: '#FFFFFF',
    iconGlyph: 'TM',
    iconUrl: PROVIDER_ICONS.Tinker,
    iconFit: 'contain',
    description: 'Flagship Thinking Machines Lab reasoning model with deep physics synthesis'
  },

  // ANTHROPIC
  {
    id: 'claude-opus-4-6',
    apiModelId: 'anthropic/claude-opus-4.6',
    name: 'Claude Opus 4.6',
    provider: 'Anthropic',
    pricing: '$5 / $25',
    contextWindow: '1.0M',
    iconBg: '#23201E',
    iconGlyph: 'A\\',
    iconUrl: PROVIDER_ICONS.Anthropic,
    iconFit: 'contain',
    description: 'Deep multi-file C# architecture, DOTS physics & multi-agent orchestration'
  },

  // OPENAI
  {
    id: 'gpt-5-2-codex',
    apiModelId: 'openai/gpt-5.2-codex',
    name: 'GPT-5.2 Game Codex',
    provider: 'OpenAI',
    pricing: '$2.50 / $10',
    contextWindow: '1.1M',
    iconBg: '#192236',
    iconGlyph: 'OA',
    iconUrl: PROVIDER_ICONS.OpenAI,
    iconFit: 'contain',
    description: 'Autonomous multi-step Unity/Godot debugging & Roslyn auto-fix'
  },

  // META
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

  // AMAZON ERGO
  {
    id: 'amazon-ergo-pro',
    apiModelId: 'amazon/nova-pro-v1',
    name: 'Amazon Ergo Pro',
    provider: 'Amazon',
    pricing: '$0.80 / $3.20',
    contextWindow: '300K',
    iconBg: '#1E232B',
    iconGlyph: 'AZ',
    iconUrl: PROVIDER_ICONS.Amazon,
    iconFit: 'contain',
    description: 'Fast enterprise shader synthesis, asset validation & physics tuning'
  },

  // OLLAMA LOCAL
  {
    id: 'qwen-coder-local',
    apiModelId: 'qwen2.5-coder:14b',
    name: 'Qwen Coder (Ollama Local)',
    provider: 'Local',
    badge: 'Offline',
    badgeType: 'local',
    contextWindow: '128K',
    iconBg: '#F4F4F6',
    iconGlyph: 'OL',
    iconUrl: PROVIDER_ICONS.Local,
    iconFit: 'contain',
    description: '100% offline local C# & Shader generation via localhost:11434'
  }
]
