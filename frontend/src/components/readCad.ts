// Reads STEP and IGES in the browser with occt-import-js (Open CASCADE built to WebAssembly),
// in a worker so a big file does not freeze the page. Loaded only when a file is opened.
import jsUrl from 'occt-import-js/dist/occt-import-js.js?url'
import wasmUrl from 'occt-import-js/dist/occt-import-js.wasm?url'

export type CadMesh = {
  name: string
  attributes: { position: { array: number[] }; normal?: { array: number[] } }
  index: { array: number[] }
}
export type CadResult = { success: boolean; meshes: CadMesh[] }

const abs = (u: string) => new URL(u, location.href).href

// a classic worker, so it can load the library's plain script; it keeps the library loaded between files
const SOURCE = `
importScripts(${JSON.stringify(abs(jsUrl))});
let occt;
onmessage = async (ev) => {
  try {
    occt ??= await occtimportjs({ locateFile: () => ${JSON.stringify(abs(wasmUrl))} });
    const r = occt.ReadFile(ev.data.format, ev.data.buffer, { linearDeflectionType: 'bounding_box_ratio', linearDeflection: 0.002, angularDeflection: 0.25 });
    postMessage({ ok: true, result: r });
  } catch (e) {
    postMessage({ ok: false, error: String(e && e.message || e) });
  }
};`

let worker: Worker | null = null
let queue = Promise.resolve() as Promise<unknown>

/**
 * One file at a time through the one worker. Aborting (the viewer closed) drops a file still waiting
 * and stops one being read, so a big STEP does not hold up the next file opened.
 */
export function readCad(format: 'step' | 'iges', bytes: ArrayBuffer, signal?: AbortSignal): Promise<CadResult> {
  const job = queue.then(() => new Promise<CadResult>((resolve, reject) => {
    if (signal?.aborted) return reject(new Error('closed'))
    worker ??= new Worker(URL.createObjectURL(new Blob([SOURCE], { type: 'text/javascript' })))
    const w = worker
    const stop = (why: string) => { if (worker === w) worker = null; w.terminate(); reject(new Error(why)) }
    const onAbort = () => stop('closed')
    signal?.addEventListener('abort', onAbort, { once: true })
    const done = () => signal?.removeEventListener('abort', onAbort)
    w.onmessage = ev => { done(); if (ev.data.ok) resolve(ev.data.result); else reject(new Error(ev.data.error)) }
    w.onerror = ev => { ev.preventDefault(); done(); stop(ev.message || 'the reader stopped') }
    w.postMessage({ format, buffer: new Uint8Array(bytes) }, [bytes])
  }))
  queue = job.catch(() => undefined)
  return job
}
