// Serialize refreshes, pause background tabs and spread reconnects across devices.
export function refreshVisible(task: (signal: AbortSignal) => Promise<number>, health?: (ok:boolean)=>void) {
  let stopped = false, busy = false, pending = false, failures = 0
  let timer: ReturnType<typeof setTimeout>
  let controller: AbortController | undefined
  function schedule(ms: number) {
    clearTimeout(timer)
    if (!stopped && !document.hidden && navigator.onLine !== false)
      timer = setTimeout(run, ms * (1 + Math.random() * .25))
  }
  async function run() {
    if (stopped || busy || document.hidden || navigator.onLine === false) return
    busy = true
    controller = new AbortController()
    const timeout = setTimeout(() => controller?.abort(), 12000)
    try {
      const delay = await task(controller.signal)
      if (!stopped) health?.(true)
      failures = 0
      schedule(delay)
    } catch {
      if (!stopped) health?.(false)
      schedule(Math.min(60000, 2000 * 2 ** failures++))
    } finally {
      clearTimeout(timeout)
      busy = false
      if (pending) { pending=false; schedule(0) }
    }
  }
  const wake = () => {
    if (busy) pending=true
    else schedule(0)
  }
  window.addEventListener('online', wake)
  document.addEventListener('visibilitychange', wake)
  schedule(0)
  const stop = () => {
    stopped = true
    clearTimeout(timer)
    controller?.abort()
    window.removeEventListener('online', wake)
    document.removeEventListener('visibilitychange', wake)
  }
  return Object.assign(stop,{wake})
}
