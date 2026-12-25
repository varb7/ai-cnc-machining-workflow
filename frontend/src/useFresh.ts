import { useEffect, useRef } from 'react'

/** Calls refresh every so often while the page is on screen, and at once when the reader comes back to it. */
export function useFresh(refresh: () => void, everyMs: number) {
  const latest = useRef(refresh)
  useEffect(() => { latest.current = refresh })
  useEffect(() => {
    const go = () => { if (!document.hidden) latest.current() }
    const t = setInterval(go, everyMs)
    document.addEventListener('visibilitychange', go)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', go) }
  }, [everyMs])
}
