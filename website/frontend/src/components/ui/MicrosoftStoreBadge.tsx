import React from 'react'

interface MicrosoftStoreBadgeProps {
  variant?: 'dark' | 'light'
  className?: string
}

/**
 * Clean vector "Get it from Microsoft" badge (no external image, zero watermark).
 */
export const MicrosoftStoreBadge: React.FC<MicrosoftStoreBadgeProps> = ({
  variant = 'dark',
  className = ''
}) => {
  const isLight = variant === 'light'
  return (
    <span
      className={`inline-flex items-center gap-3 px-4 h-[52px] rounded-[8px] border select-none transition-transform duration-150 ${
        isLight
          ? 'bg-white text-[#0A0A0B] border-[#0A0A0B]/20 hover:bg-[#F5F5F7]'
          : 'bg-[#08090C] text-white border-white/25 hover:border-white/50 hover:bg-[#101218]'
      } ${className}`}
    >
      <svg
        width="26"
        height="26"
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect x="1" y="1" width="10" height="10" fill="#F25022" />
        <rect x="13" y="1" width="10" height="10" fill="#7FBA00" />
        <rect x="1" y="13" width="10" height="10" fill="#00A4EF" />
        <rect x="13" y="13" width="10" height="10" fill="#FFB900" />
      </svg>
      <span className="flex flex-col items-start leading-none">
        <span
          className={`text-[10.5px] font-medium tracking-[0.01em] ${
            isLight ? 'text-[#2C2F36]' : 'text-[#D6D8DE]'
          }`}
        >
          Get it from
        </span>
        <span className="text-[19px] font-semibold tracking-[-0.02em] mt-[2px]">
          Microsoft
        </span>
      </span>
    </span>
  )
}
