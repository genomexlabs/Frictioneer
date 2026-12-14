import React, { useState, useRef } from 'react'
import { createPortal } from 'react-dom'

interface TooltipProps {
  label: string
  side?: 'top' | 'bottom'
  className?: string
  children: React.ReactElement
}

export const Tooltip: React.FC<TooltipProps> = ({
  label,
  side = 'top',
  className = '',
  children
}) => {
  const [coords, setCoords] = useState<{ x: number; y: number } | null>(null)
  const triggerRef = useRef<HTMLSpanElement | null>(null)

  const show = () => {
    const el = triggerRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    const x = Math.min(Math.max(rect.left + rect.width / 2, 56), window.innerWidth - 56)
    const y = side === 'top' ? rect.top - 8 : rect.bottom + 8
    setCoords({ x, y })
  }

  const hide = () => setCoords(null)

  return (
    <span
      ref={triggerRef}
      onMouseEnter={show}
      onMouseLeave={hide}
      onMouseDown={hide}
      className={`inline-flex items-center justify-center ${className}`}
    >
      {children}
      {coords &&
        createPortal(
          <div
            style={{
              left: `${coords.x}px`,
              top: `${coords.y}px`,
              transform:
                side === 'top' ? 'translate(-50%, -100%)' : 'translate(-50%, 0%)'
            }}
            className="pointer-events-none fixed z-[9999] px-2.5 py-1 rounded-[7px] bg-[#1E1E24] border border-white/[0.12] text-[11.5px] font-medium text-[#F2F2F5] whitespace-nowrap shadow-[0_8px_24px_rgba(0,0,0,0.6)]"
          >
            {label}
          </div>,
          document.body
        )}
    </span>
  )
}
