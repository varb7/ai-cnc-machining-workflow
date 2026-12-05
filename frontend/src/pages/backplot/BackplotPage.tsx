import { useEffect, useRef, useState } from 'react'
import { api, send } from '../../api'
import { Plate } from '../../components/Plate'
import type { BackplotResult, Machine } from '../../types'
import example from './example.nc?raw'
import { Workspace } from './Workspace'

// the last program and machine, so a reload does not lose a pasted program (an operation's viewer sets them too)
export const KEPT = 'shopplan.backplot', KEPT_MACHINE = 'shopplan.backplot.machine'

export function BackplotPage() {
  const [machines, setMachines] = useState<Machine[] | null>(null)
  const [loadError, setLoadError] = useState('')
  const [machineId, setMachineId] = useState(() => localStorage.getItem(KEPT_MACHINE) ?? '')
  const [program, setProgram] = useState(() => localStorage.getItem(KEPT) ?? '')
  const [result, setResult] = useState<BackplotResult | null>(null)
  const [state, setState] = useState<'idle' | 'drawing' | 'ready' | { error: string }>('idle')
  const [fitKey, setFitKey] = useState(0)
  const asked = useRef(0)

  useEffect(() => {
    api<Machine[]>('/machines').then(all => {
      const lathes = all.filter(m => m.type === 'lathe' && m.active)
      setMachines(lathes)
      setMachineId(id => (lathes.some(m => m.id === id) ? id : lathes[0]?.id ?? ''))
    }, (e: Error) => setLoadError(e.message))
  }, [])

  // drawn again a moment after typing stops; only the latest answer is shown
  useEffect(() => {
    localStorage.setItem(KEPT, program)
    localStorage.setItem(KEPT_MACHINE, machineId)
    if (!machineId || !program.trim()) return
    const ask = ++asked.current
    const t = setTimeout(() => {
      setState('drawing')
      send<BackplotResult>('/backplot', 'POST', { machine_id: machineId, program }).then(
        r => { if (ask === asked.current) { setResult(r); setState('ready') } },
        (e: Error) => { if (ask === asked.current) setState({ error: e.message }) },
      )
    }, 400)
    return () => clearTimeout(t)
  }, [program, machineId])

  const replace = (p: string) => { setProgram(p); setFitKey(k => k + 1) }

  if (loadError) {
    return (
      <Plate>
        <div className="notice">
          <p><span className="label late">Not loaded</span> {loadError}</p>
          <p>Start it from the <code>backend</code> folder with <code>uv run uvicorn app.main:app --reload --port 8000</code>, then reload this page.</p>
        </div>
      </Plate>
    )
  }
  if (machines && !machines.length) {
    return (
      <Plate>
        <div className="notice">
          <p><span className="label">No lathe</span> The backplot checks a program against a machine's limits.</p>
          <p>Add a lathe under <a href="#shop">Shop</a>, then come back here.</p>
        </div>
      </Plate>
    )
  }

  return (
    <Plate className="backplot">
      <Workspace program={program} onChange={setProgram} result={result} state={state} fitKey={fitKey}
        machine={machines?.find(m => m.id === machineId)}
        empty="Paste a lathe program on the left, or load the example, to see its tool path and cycle time."
        bar={
          <div className="bp-bar">
            <label className="field">
              <span className="label">Machine</span>
              <span className="ctl">
                <select value={machineId} onChange={e => { setMachineId(e.target.value); setFitKey(k => k + 1) }}>
                  {machines?.map(m => <option key={m.id} value={m.id}>{m.id} · {m.name}</option>)}
                </select>
              </span>
            </label>
            <button className="btn" type="button" onClick={() => replace(example)}>Load the example</button>
            {program && <button className="btn quiet" type="button" onClick={() => replace('')}>Clear</button>}
          </div>
        } />
    </Plate>
  )
}
