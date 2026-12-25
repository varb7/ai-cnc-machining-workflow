import { useEffect, useRef, useState, type RefObject } from 'react'
import type { ApiError } from './api'

// a form with edits not yet saved, so leaving it by a click elsewhere can ask first
let unsaved = false
export const mayLeave = () => !unsaved || window.confirm('This job has changes that are not saved. Leave without saving them?')

/** Marks the open form as having unsaved edits; also guards closing or reloading the browser tab. */
export function useUnsaved(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return
    unsaved = true
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    addEventListener('beforeunload', warn)
    return () => { unsaved = false; removeEventListener('beforeunload', warn) }
  }, [dirty])
}

// shared by every record panel (machines, operators, jobs)

/** Runs a save or delete, keeping the busy flag and error; marks and focuses the field the backend rejected. */
export function useSubmit(form: RefObject<HTMLFormElement | null>) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const run = async (work: () => Promise<void>) => {
    setBusy(true); setError('')
    form.current?.querySelectorAll('[aria-invalid]').forEach(el => el.removeAttribute('aria-invalid'))
    try { await work() } catch (e) {
      setError((e as Error).message)
      const field = (e as ApiError).field
      const input = field && form.current?.querySelector<HTMLElement>(`[name="${CSS.escape(field)}"]`)
      if (input) { input.setAttribute('aria-invalid', 'true'); input.focus() }
    } finally { setBusy(false) }
  }
  return { busy, error, run }
}

/** On open: bring the whole panel into view (under the table below 1100px, beside it above) and focus its heading. */
export function usePanelFocus(isNew: boolean) {
  const form = useRef<HTMLFormElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    form.current?.scrollIntoView({ block: 'start' }) // lands below the top bar via the panel's scroll-margin-top
    if (!isNew) heading.current?.focus({ preventScroll: true }) // a new record focuses its first field instead
  }, [isNew])
  return { form, heading }
}
