import { useCallback, useEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
// @ts-ignore - asset import resolved by Vite
import iconUrl from '../../../../resources/icon.png'

interface SplashScreenProps {
  onFinish?: () => void
}

const LINES = ['Starting renderer', 'Loading typefaces', 'Finishing window load']
const TASK_COUNT = 3
const STEP_MS = 300
const HOLD_MS = 750
const EXIT_MS = 180
const STALL_MS = 6000
const EASE = 'cubic-bezier(0.16, 1, 0.3, 1)'
const MONO = 'ui-monospace, SFMono-Regular, Consolas, monospace'

const CSS = `
@keyframes zy-enter { from { opacity: 0; transform: scale(0.92) } to { opacity: 1; transform: scale(1) } }
@keyframes zy-line { from { opacity: 0; transform: translateY(3px) } to { opacity: 1; transform: none } }
.zy-btn { padding: 6px 12px; border: 1px solid #262b35; border-radius: 6px; background: #12161d; color: #d4d7de; font-size: 12px; cursor: pointer }
.zy-btn:hover { border-color: #3a4150 }
.zy-btn:focus-visible { outline: 1px solid #818cf8; outline-offset: 2px }
@media (prefers-reduced-motion: reduce) {
  .zy-boot * { animation: none !important; transition: none !important }
}
`

export function SplashScreen(props: SplashScreenProps) {
  const [reduced] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [done, setDone] = useState(0)
  const [step, setStep] = useState(reduced ? LINES.length : 0)
  const [stalled, setStalled] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const [gone, setGone] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const launched = useRef(false)
  const exitTimer = useRef<number>()
  const doneRef = useRef(props.onFinish)
  doneRef.current = props.onFinish

  const ready = done >= TASK_COUNT && step >= LINES.length
  const showRecovery = stalled && !ready && !leaving

  const launch = useCallback(() => {
    if (launched.current) return
    launched.current = true
    setLeaving(true)
    exitTimer.current = window.setTimeout(() => {
      setGone(true)
      doneRef.current?.()
    }, reduced ? 0 : EXIT_MS)
  }, [reduced])

  useEffect(() => () => window.clearTimeout(exitTimer.current), [])

  useEffect(() => {
    let alive = true
    let onLoad: (() => void) | undefined
    setDone(0)
    const loaded = new Promise<void>((resolve) => {
      if (document.readyState === 'complete') return resolve()
      onLoad = () => resolve()
      window.addEventListener('load', onLoad, { once: true })
    })
    const icon = new Image()
    icon.src = iconUrl
    ;[document.fonts.ready, icon.decode(), loaded].forEach((task) => {
      task.then(() => { if (alive) setDone((n) => n + 1) }, () => { if (alive) setStalled(true) })
    })
    return () => { alive = false; if (onLoad) window.removeEventListener('load', onLoad) }
  }, [])

  useEffect(() => {
    if (step >= LINES.length) return
    const timer = window.setTimeout(() => setStep((n) => n + 1), STEP_MS)
    return () => window.clearTimeout(timer)
  }, [step])

  useEffect(() => {
    if (ready) return
    const timer = window.setTimeout(() => setStalled(true), STALL_MS)
    return () => window.clearTimeout(timer)
  }, [ready])

  useEffect(() => {
    if (!ready) return
    const timer = window.setTimeout(launch, HOLD_MS)
    return () => window.clearTimeout(timer)
  }, [ready, launch])

  useEffect(() => {
    if (gone) return
    rootRef.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      e.stopPropagation()
      const root = rootRef.current
      if (!root) return
      if (e.key === 'Tab') {
        e.preventDefault()
        const buttons = Array.from(root.querySelectorAll('button'))
        if (!buttons.length) return
        const at = buttons.indexOf(document.activeElement as HTMLButtonElement)
        buttons[(at + 1) % buttons.length].focus()
      } else if (e.repeat || !root.contains(e.target as Node)) {
        e.preventDefault()
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [gone])

  if (gone) return null

  const progress = ready ? 1 : (done + step) / (TASK_COUNT + LINES.length)
  let status = LINES[Math.min(step, LINES.length - 1)]
  if (ready) status = 'Ready.'
  else if (showRecovery) status = 'Startup is taking longer than expected'

  const corner: CSSProperties = { position: 'absolute', bottom: 16, color: '#636b7a', fontFamily: MONO, fontSize: 10, letterSpacing: '0.04em' }

  return (
    <div
      ref={rootRef}
      className="zy-boot"
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label="zYDive AI is starting"
      style={{
        position: 'fixed', inset: 0, zIndex: 2147483647, overflow: 'hidden',
        backgroundColor: '#0B0D11', backgroundImage: 'linear-gradient(180deg, #0B0D11, #11151C)',
        outline: 'none', userSelect: 'none', WebkitAppRegion: 'no-drag'
      } as CSSProperties}
    >
      <style>{CSS}</style>
      <div style={{ position: 'absolute', inset: 0, opacity: leaving ? 0 : 1, transition: `opacity ${EXIT_MS}ms ease` }}>
        <div aria-hidden="true" style={{ position: 'absolute', inset: 0, backgroundImage: 'linear-gradient(rgba(148,163,184,0.035) 1px, transparent 1px), linear-gradient(90deg, rgba(148,163,184,0.035) 1px, transparent 1px)', backgroundSize: '32px 32px', backgroundPosition: 'center' }} />
        <div style={{ position: 'relative', height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
          <div style={{ position: 'relative', width: 72, height: 72, animation: `zy-enter 700ms ${EASE} both` }}>
            <div aria-hidden="true" style={{ position: 'absolute', inset: -90, background: 'radial-gradient(circle, rgba(99,102,241,0.14), transparent 68%)' }} />
            <img src={iconUrl} alt="zYDive AI" width={72} height={72} draggable={false} style={{ position: 'relative', display: 'block', borderRadius: 16 }} />
          </div>
          <div role="progressbar" aria-label="Interface loading" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)} style={{ width: 180, height: 1, marginTop: 36, background: '#222732' }}>
            <div style={{ height: 1, background: '#818cf8', transformOrigin: 'left', transform: `scaleX(${progress})`, transition: `transform ${STEP_MS}ms ${EASE}` }} />
          </div>
          <div aria-live="polite" style={{ height: 16, marginTop: 14, color: '#8b93a3', fontFamily: MONO, fontSize: 11 }}>
            <div key={status} style={{ animation: `zy-line 180ms ${EASE} both` }}>{status}</div>
          </div>
          <div style={{ display: 'flex', gap: 8, height: 30, marginTop: 20 }}>
            {showRecovery && (
              <>
                <button type="button" className="zy-btn" onClick={() => window.location.reload()}>Retry</button>
                <button type="button" className="zy-btn" onClick={launch}>Continue offline</button>
              </>
            )}
          </div>
        </div>
        <div style={{ ...corner, left: 18 }}>mcp bridge: not reported / cache hit: not reported</div>
        <div style={{ ...corner, right: 18 }}>v3.0.0</div>
      </div>
    </div>
  )
}

export default SplashScreen
