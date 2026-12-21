import React from 'react'

export const FileLangIcon: React.FC<{ fileName: string; className?: string }> = ({
  fileName,
  className = 'w-3.5 h-3.5'
}) => {
  const lower = (fileName || '').toLowerCase()
  const base = lower.split(/[\\/]/).pop() || lower

  // TypeScript definition files (.d.ts)
  if (base.endsWith('.d.ts')) {
    return (
      <svg viewBox="0 0 24 24" className={`${className} shrink-0`} fill="none">
        <rect x="2" y="2" width="20" height="20" rx="3.5" fill="#16A34A" />
        <text
          x="12"
          y="16.2"
          textAnchor="middle"
          fill="#FFFFFF"
          fontSize="10.5"
          fontWeight="800"
          fontFamily="ui-sans-serif, system-ui, sans-serif"
        >
          TS
        </text>
      </svg>
    )
  }

  const ext = base.includes('.') ? base.split('.').pop() || '' : ''

  // React TSX / JSX
  if (ext === 'tsx' || ext === 'jsx') {
    const color = ext === 'tsx' ? '#38BDF8' : '#FACC15'
    return (
      <svg viewBox="0 0 24 24" className={`${className} shrink-0`} fill="none">
        <circle cx="12" cy="12" r="2.2" fill={color} />
        <ellipse cx="12" cy="12" rx="10" ry="4" stroke={color} strokeWidth="1.6" />
        <ellipse
          cx="12"
          cy="12"
          rx="10"
          ry="4"
          stroke={color}
          strokeWidth="1.6"
          transform="rotate(60 12 12)"
        />
        <ellipse
          cx="12"
          cy="12"
          rx="10"
          ry="4"
          stroke={color}
          strokeWidth="1.6"
          transform="rotate(120 12 12)"
        />
      </svg>
    )
  }

  // TypeScript
  if (ext === 'ts' || ext === 'mts' || ext === 'cts') {
    return (
      <svg viewBox="0 0 24 24" className={`${className} shrink-0`} fill="none">
        <rect x="2" y="2" width="20" height="20" rx="3.5" fill="#3178C6" />
        <text
          x="12"
          y="16.4"
          textAnchor="middle"
          fill="#FFFFFF"
          fontSize="10.5"
          fontWeight="800"
          fontFamily="ui-sans-serif, system-ui, sans-serif"
        >
          TS
        </text>
      </svg>
    )
  }

  // JavaScript
  if (ext === 'js' || ext === 'mjs' || ext === 'cjs') {
    return (
      <svg viewBox="0 0 24 24" className={`${className} shrink-0`} fill="none">
        <rect x="2" y="2" width="20" height="20" rx="3.5" fill="#F7DF1E" />
        <text
          x="12"
          y="16.4"
          textAnchor="middle"
          fill="#1A1A1A"
          fontSize="10.5"
          fontWeight="800"
          fontFamily="ui-sans-serif, system-ui, sans-serif"
        >
          JS
        </text>
      </svg>
    )
  }

  // C#
  if (ext === 'cs') {
    return (
      <svg viewBox="0 0 24 24" className={`${className} shrink-0`} fill="none">
        <path d="M12 2L21 7V17L12 22L3 17V7L12 2Z" fill="#7C3AED" />
        <text
          x="12"
          y="15.3"
          textAnchor="middle"
          fill="#FFFFFF"
          fontSize="9.2"
          fontWeight="800"
          fontFamily="ui-sans-serif, system-ui, sans-serif"
        >
          C#
        </text>
      </svg>
    )
  }

  // Python
  if (ext === 'py') {
    return (
      <svg viewBox="0 0 24 24" className={`${className} shrink-0`} fill="none">
        <path
          d="M11.9 2C7.4 2 7.7 3.9 7.7 3.9V6.5H12.1V7.3H5.9C5.9 7.3 3 7 3 11.5C3 16 5.5 15.8 5.5 15.8H7.2V13.7C7.2 13.7 7.1 11.2 9.7 11.2H14.1C14.1 11.2 16.5 11.2 16.5 8.8V4.6C16.5 4.6 16.9 2 11.9 2Z"
          fill="#3776AB"
        />
        <circle cx="9.6" cy="4.4" r="0.95" fill="#FFFFFF" />
        <path
          d="M12.1 22C16.6 22 16.3 20.1 16.3 20.1V17.5H11.9V16.7H18.1C18.1 16.7 21 17 21 12.5C21 8 18.5 8.2 18.5 8.2H16.8V10.3C16.8 10.3 16.9 12.8 14.3 12.8H9.9C9.9 12.8 7.5 12.8 7.5 15.2V19.4C7.5 19.4 7.1 22 12.1 22Z"
          fill="#FFD43B"
        />
        <circle cx="14.4" cy="19.6" r="0.95" fill="#1F2937" />
      </svg>
    )
  }

  // HTML
  if (ext === 'html' || ext === 'htm') {
    return (
      <svg viewBox="0 0 24 24" className={`${className} shrink-0`} fill="none">
        <path d="M3 2L4.6 19.8L12 22L19.4 19.8L21 2H3Z" fill="#E34F26" />
        <path d="M12 3.7V20.2L17.9 18.5L19.2 3.7H12Z" fill="#EF652A" />
        <path
          d="M7.2 6.8H16.8L16.5 9.6H9.9L10.2 12.2H16.2L15.6 17.2L12 18.2L8.4 17.2L8.1 14.2H10.6L10.8 15.7L12 16L13.2 15.7L13.4 14.1H7.9L7.2 6.8Z"
          fill="#FFFFFF"
        />
      </svg>
    )
  }

  // CSS / SCSS
  if (ext === 'css' || ext === 'scss') {
    return (
      <svg viewBox="0 0 24 24" className={`${className} shrink-0`} fill="none">
        <path d="M3 2L4.6 19.8L12 22L19.4 19.8L21 2H3Z" fill="#264DE4" />
        <path d="M12 3.7V20.2L17.9 18.5L19.2 3.7H12Z" fill="#2965F1" />
        <path
          d="M7.4 7H16.6L16.3 9.7H11.5L16.1 11.7L15.5 17.2L12 18.2L8.5 17.2L8.2 14.3H10.7L10.8 15.6L12 16L13.2 15.6L13.4 13.7H8L7.4 7Z"
          fill="#FFFFFF"
        />
      </svg>
    )
  }

  // Unity Assembly / Scene / Prefab / Meta
  if (ext === 'asmdef' || ext === 'unity' || ext === 'prefab' || ext === 'asset' || ext === 'mat') {
    return (
      <svg viewBox="0 0 24 24" className={`${className} shrink-0`} fill="none">
        <path
          d="M12 2.5L20 7.2V16.8L12 21.5L4 16.8V7.2L12 2.5Z"
          fill="#22252E"
          stroke="#9CA3AF"
          strokeWidth="1.6"
        />
        <path d="M12 12L20 7.2M12 12L4 7.2M12 12V21.5" stroke="#E5E7EB" strokeWidth="1.5" />
      </svg>
    )
  }

  // JSON
  if (ext === 'json') {
    return (
      <svg viewBox="0 0 24 24" className={`${className} shrink-0`} fill="none">
        <path
          d="M9 4C6.8 4 6.5 5.4 6.5 7V9.5C6.5 10.7 5.7 11.6 4.5 12C5.7 12.4 6.5 13.3 6.5 14.5V17C6.5 18.6 6.8 20 9 20"
          stroke="#F59E0B"
          strokeWidth="2.1"
          strokeLinecap="round"
        />
        <path
          d="M15 4C17.2 4 17.5 5.4 17.5 7V9.5C17.5 10.7 18.3 11.6 19.5 12C18.3 12.4 17.5 13.3 17.5 14.5V17C17.5 18.6 17.2 20 15 20"
          stroke="#F59E0B"
          strokeWidth="2.1"
          strokeLinecap="round"
        />
      </svg>
    )
  }

  // Shaders (HLSL / GLSL / Shader)
  if (ext === 'shader' || ext === 'hlsl' || ext === 'glsl' || ext === 'cginc') {
    return (
      <svg viewBox="0 0 24 24" className={`${className} shrink-0`} fill="none">
        <path d="M12 2L21 19H3L12 2Z" fill="#EC4899" fillOpacity="0.22" stroke="#EC4899" strokeWidth="1.8" strokeLinejoin="round" />
        <path d="M12 2L16.5 19H7.5L12 2Z" fill="#EC4899" fillOpacity="0.45" />
      </svg>
    )
  }

  // Rust / WASM
  if (ext === 'rs' || ext === 'wasm') {
    const color = ext === 'rs' ? '#F97316' : '#8B5CF6'
    return (
      <svg viewBox="0 0 24 24" className={`${className} shrink-0`} fill="none">
        <circle cx="12" cy="12" r="8.5" stroke={color} strokeWidth="2.1" />
        <text
          x="12"
          y="15.3"
          textAnchor="middle"
          fill={color}
          fontSize="8.5"
          fontWeight="800"
          fontFamily="ui-monospace, monospace"
        >
          {ext === 'rs' ? 'RS' : 'WA'}
        </text>
      </svg>
    )
  }

  // 3D Models & Sculta / Blender
  if (
    ext === 'glb' ||
    ext === 'gltf' ||
    ext === 'fbx' ||
    ext === 'obj' ||
    ext === 'stl' ||
    ext === 'step' ||
    ext === '3mf' ||
    ext === 'blend' ||
    ext === 'sculta'
  ) {
    const color = ext === 'blend' ? '#F97316' : '#5EEAD4'
    return (
      <svg viewBox="0 0 24 24" className={`${className} shrink-0`} fill="none">
        <path
          d="M12 2.5L20.5 7.4V16.6L12 21.5L3.5 16.6V7.4L12 2.5Z"
          fill={color}
          fillOpacity="0.18"
          stroke={color}
          strokeWidth="1.7"
          strokeLinejoin="round"
        />
        <path d="M12 12L20.5 7.4M12 12L3.5 7.4M12 12V21.5" stroke={color} strokeWidth="1.4" />
      </svg>
    )
  }

  // Markdown
  if (ext === 'md' || ext === 'mdx') {
    return (
      <svg viewBox="0 0 24 24" className={`${className} shrink-0`} fill="none">
        <rect x="2" y="4.5" width="20" height="15" rx="2.5" stroke="#94A3B8" strokeWidth="1.8" />
        <path
          d="M5.5 15V9L8.2 12.2L10.9 9V15M15.8 9V14.8M15.8 14.8L13.6 12.6M15.8 14.8L18 12.6"
          stroke="#CBD5E1"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    )
  }

  // Shell / PowerShell
  if (ext === 'ps1' || ext === 'sh' || ext === 'bat' || ext === 'cmd') {
    return (
      <svg viewBox="0 0 24 24" className={`${className} shrink-0`} fill="none">
        <rect x="2" y="4" width="20" height="16" rx="3" fill="#1E293B" stroke="#64748B" strokeWidth="1.5" />
        <path
          d="M6.5 9L10 12L6.5 15M12 15H17"
          stroke="#38BDF8"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    )
  }

  // Fallback clean file icon
  return (
    <svg viewBox="0 0 24 24" className={`${className} shrink-0`} fill="none">
      <path
        d="M6 2.5H14L19 7.5V21.5H6V2.5Z"
        fill="#1F2128"
        stroke="#787A86"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path d="M14 2.5V7.5H19" stroke="#787A86" strokeWidth="1.6" strokeLinejoin="round" />
    </svg>
  )
}
