import type { ReactNode } from 'react'
import { Plate } from './Plate'

/** A titled list on a plate, with a side panel beside it while a record is open. */
export function Section({ id, title, count, addLabel, onAdd, open, panel, tools, children }: {
  id: string; title: string; count: ReactNode; addLabel?: string; onAdd?: () => void
  open: boolean; panel: ReactNode; tools?: ReactNode; children: ReactNode
}) {
  return (
    <section aria-labelledby={`${id}-h`}>
      <div className="sec-head">
        <h2 id={`${id}-h`}>{title}</h2>
        <span className="label">{count}</span>
        {onAdd && <button className="btn" onClick={onAdd}>{addLabel}</button>}
      </div>
      {tools}
      <Plate className={open ? 'split' : ''}>
        <div className="records-wrap">{children}</div>
        {panel}
      </Plate>
    </section>
  )
}
