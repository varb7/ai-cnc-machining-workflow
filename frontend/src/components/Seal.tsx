import { fmtTime } from '../pages/schedule/time'

/** The plan's seal, stamped half off the schedule plate's corner: when the plan was last calculated. */
export function Seal({ at }: { at?: string }) {
  const day = at && new Date(at).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
  const ring = at ? `ShopPlan · plan of ${day} · ` : 'ShopPlan · plan not calculated · '
  return (
    // keyed on the time, so a recalculated plan stamps again
    <svg key={at} className="seal" viewBox="0 0 120 120" role="img"
      aria-label={at ? `Plan calculated ${day} at ${fmtTime(at)}` : 'Plan not calculated yet'}>
      <defs><path id="ring" d="M60,60 m-44,0 a44,44 0 1,1 88,0 a44,44 0 1,1 -88,0" /></defs>
      <circle cx="60" cy="60" r="59" />
      <text><textPath href="#ring" textLength="276" lengthAdjust="spacing">{ring}</textPath></text>
      <text className="mid" x="60" y="56" textAnchor="middle">{at ? 'Planned' : 'No plan'}</text>
      <text className="mid" x="60" y="70" textAnchor="middle">{at ? fmtTime(at) : 'yet'}</text>
    </svg>
  )
}
