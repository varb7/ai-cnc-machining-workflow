import type { ReactNode } from 'react'

/** The white plate with registration crosshairs on its corners (DESIGN.md, "The Plate"). */
export function Plate({ className = '', children }: { className?: string; children: ReactNode }) {
  return (
    <div className={`plate ${className}`}>
      <i className="cross tl" /><i className="cross tr" /><i className="cross bl" /><i className="cross br" />
      {children}
    </div>
  )
}
