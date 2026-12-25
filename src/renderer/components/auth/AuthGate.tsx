const APP_VERSION: string = (globalThis as { __APP_VERSION__?: string }).__APP_VERSION__ || "3.0.0";
import React, { useState } from "react";
import { CheckCircle2, AlertCircle } from "lucide-react"
import { useStudioStore } from "../../store/useStudioStore";
import { LANGUAGES } from "../../i18n/locales";
import { useState as dcUseState, useEffect as dcUseEffect } from 'react'

// @depth-calibration
const DC_CSS = "\n.dc-root{position:fixed;inset:0;z-index:50;display:flex;overflow:auto;padding:32px 16px;color:#e4e6eb;background-color:#0B0D11;\nbackground-image:radial-gradient(ellipse 70% 55% at 50% 40%,rgba(99,102,241,.055),transparent 70%),linear-gradient(rgba(255,255,255,.018) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.018) 1px,transparent 1px),linear-gradient(180deg,#0B0D11,#11151C);\nbackground-size:100% 100%,32px 32px,32px 32px,100% 100%}\n.dc-root *{box-sizing:border-box}\n.dc-drag{position:fixed;top:0;left:0;right:140px;height:32px;-webkit-app-region:drag}\n.dc-card{margin:auto;width:100%;max-width:400px;background:#111318;border:1px solid #232730;border-radius:12px;padding:24px;box-shadow:0 8px 24px rgba(0,0,0,.25);-webkit-app-region:no-drag}\n.dc-head{display:flex;align-items:center;gap:12px;margin-bottom:20px}\n.dc-logo{width:36px;height:36px;border-radius:8px;border:1px solid #232730;object-fit:contain}\n.dc-titles{flex:1;min-width:0}\n.dc-titles h1{margin:0;font-size:15px;font-weight:600;letter-spacing:-.01em}\n.dc-titles p{margin:2px 0 0;font-size:12px;color:#8b919e}\n.dc-pill{align-self:flex-start;font:10px ui-monospace,Consolas,monospace;color:#737a87;border:1px solid #232730;border-radius:999px;padding:2px 7px}\n.dc-tabs{display:grid;grid-template-columns:1fr 1fr;gap:2px;padding:2px;background:#0B0D11;border:1px solid #232730;border-radius:8px;margin-bottom:18px}\n.dc-tab{border:1px solid transparent;background:transparent;color:#8b919e;border-radius:6px;padding:6px;font-size:12px;cursor:pointer}\n.dc-tab[aria-selected=\"true\"]{background:#1a1d25;border-color:#2e3340;color:#e4e6eb}\n.dc-label{display:block;font-size:12px;color:#8b919e;margin-bottom:6px}\n.dc-input,.dc-order input,.dc-order select,.dc-order textarea{width:100%;background:#0B0D11!important;border:1px solid #232730!important;border-radius:8px!important;color:#e4e6eb!important;padding:9px 11px;font-size:13px;outline:none}\n.dc-input{font-family:ui-monospace,Consolas,monospace;letter-spacing:.06em;text-transform:uppercase}\n.dc-order input[type=\"radio\"],.dc-order input[type=\"checkbox\"]{width:auto}\n.dc-input:focus,.dc-order input:focus,.dc-order select:focus,.dc-order textarea:focus{border-color:rgba(129,140,248,.6)!important;box-shadow:0 0 0 3px rgba(129,140,248,.18)!important}\n.dc-primary,.dc-order button[type=\"submit\"]{width:100%;margin-top:12px;background:#5b63d3!important;border:1px solid #6b73e0!important;border-radius:8px!important;color:#fff!important;padding:9px;font-size:13px;font-weight:500;cursor:pointer}\n.dc-primary:hover:not(:disabled){background:#666edb!important}\n.dc-primary:disabled{opacity:.45;cursor:default}\n.dc-root button:focus-visible{outline:2px solid rgba(129,140,248,.6);outline-offset:2px}\n.dc-banner{margin-top:12px;border:1px solid;border-radius:8px;padding:9px 11px;font-size:12px;line-height:1.5}\n.dc-err{background:#1a1316;border-color:#3d272c;color:#d6a9ae}\n.dc-ok{background:#111916;border-color:#24372f;color:#a3c9b7}\n.dc-order{font-size:13px}\n.dc-order *{text-shadow:none!important}\n.dc-plans{margin:18px 0 0;padding:14px 0 0;border-top:1px solid #232730;list-style:none;font-size:11px;line-height:1.7;color:#737a87}\n.dc-plans b{color:#aeb3be;font-weight:500}\n.dc-dev{display:flex;justify-content:space-between;align-items:center;margin-top:14px;font:11px ui-monospace,Consolas,monospace;color:#737a87}\n.dc-quiet{background:transparent;border:1px solid #232730;border-radius:6px;color:#8b919e;font:11px ui-monospace,Consolas,monospace;padding:3px 8px;cursor:pointer}\n.dc-quiet:hover{color:#e4e6eb;border-color:#343a47}\n"

function dcErrorCode(value: unknown, depth = 0): string {
  if (depth > 3 || value == null) return ''
  if (typeof value === 'string') {
    const hit = value.match(/HWID_MISMATCH|OFFLINE|AUTH_INVALID|SERVER_5(?:XX|\d\d)/)
    if (!hit) return ''
    return hit[0].indexOf('SERVER_') === 0 ? 'SERVER_5XX' : hit[0]
  }
  if (typeof value !== 'object') return ''
  const source = value as Record<string, unknown>
  for (const key of ['code', 'error', 'message', 'data']) {
    const found = dcErrorCode(source[key], depth + 1)
    if (found) return found
  }
  return ''
}


export const AuthGate: React.FC = () => {
  const { lang, t, hwid, setLicenseSuccess, isDev } = useStudioStore()

  const [dcKey, setDcKey] = dcUseState('')
  const [dcBusy, setDcBusy] = dcUseState(false)
  const [dcError, setDcError] = dcUseState('')
  const [dcOk, setDcOk] = dcUseState(false)
  const [dcCopied, setDcCopied] = dcUseState(false)

  dcUseEffect(() => {
    if (!dcCopied) return undefined
    const id = window.setTimeout(() => setDcCopied(false), 1800)
    return () => window.clearTimeout(id)
  }, [dcCopied])

  const dcMessage = (code: string): string => {
    switch (code) {
      case 'HWID_MISMATCH': return "This license is bound to another device."
      case 'OFFLINE': return "You appear to be offline. Check your connection and try again."
      case 'AUTH_INVALID': return "That license key is not valid."
      case 'SERVER_5XX': return "The license server is unavailable. Try again shortly."
      default: return 'Activation failed. Please try again.'
    }
  }

  const dcActivate = async (event: { preventDefault: () => void }) => {
    event.preventDefault()
    const licenseKey = dcKey
    if (!licenseKey.trim() || dcBusy) return
    setDcBusy(true)
    setDcError('')
    setDcOk(false)
    try {
      const res: any = await window.zydive.verifyLicense(licenseKey.trim().toUpperCase())
      if (res && res.ok) {
        setDcOk(true)
        setLicenseSuccess(licenseKey.trim().toUpperCase(), res.data)
      } else {
        setDcError(dcErrorCode(res) || 'UNKNOWN')
      }
    } catch (err) {
      setDcError(dcErrorCode(err) || 'UNKNOWN')
    } finally {
      setDcBusy(false)
    }
  }

  const dcFallbackCopy = (text: string) => {
    const area = document.createElement('textarea')
    area.value = text
    area.style.position = 'fixed'
    area.style.opacity = '0'
    document.body.appendChild(area)
    area.select()
    const copied = document.execCommand('copy')
    document.body.removeChild(area)
    if (copied) setDcCopied(true)
  }

  const dcCopyHwid = async () => {
    const text = String(hwid || '')
    if (!text) return
    try {
      await navigator.clipboard.writeText(text)
      setDcCopied(true)
    } catch {
      dcFallbackCopy(text)
    }
  }

  const [mode, setMode] = useState<"signin" | "order">("signin");
  const [licenseKey] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  
  const [buyerName, setBuyerName] = useState("");
  const [contact, setContact] = useState("");
  const [plan, setPlan] = useState("PRO 30 Days");
  const [paymentMethod, setPaymentMethod] = useState("Card / Bank Transfer");
  const [orderSent, setOrderSent] = useState(false);
  
  
  const handleOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    setOrderSent(false);
    setLoading(true);
    try {
      const langName = LANGUAGES.find((l) => l.code === lang)?.label || "English";
      const res = await window.zydive.submitOrder({
        name: buyerName.trim(), contact: contact.trim(),
        plan, method: paymentMethod, lang: langName,
      });
      if (!res.ok) {
        const err = res.error;
        const rc = err.rootCause || "IPC_ERROR";
        if (rc === "HWID_MISMATCH") setErrorMsg("Key is bound to another PC. Contact support to reset HWID.");
        else if (rc === "OFFLINE") setErrorMsg("No connection to order server. Check internet and retry.");
        else if (rc === "AUTH_INVALID") setErrorMsg(err.message || "Invalid order fields.");
        else if (rc === "RATE_LIMITED") setErrorMsg("Too many attempts. Wait 1 minute and retry.");
        else if (rc === "SERVER_5XX") setErrorMsg("Order server error. Retry in a few minutes.");
        else setErrorMsg((err.message || "Internal error") + (err.requestId ? " (ref " + err.requestId + ")" : ""));
      } else {
        setOrderSent(true); setBuyerName(""); setContact("");
      }
    } catch (err) {
      setErrorMsg("IPC error: " + (err instanceof Error ? err.message : String(err)));
    } finally { setLoading(false); }
  };

  return (
    <div className="dc-root" dir={String(lang) === 'ar' ? 'rtl' : 'ltr'}>
      <style>{DC_CSS}</style>
      
      <main className="dc-card">
        <header className="dc-head">
          <img className="dc-logo" src="./zydive_logo.png" alt="zYDive AI" />
          <div className="dc-titles">
            <h1>{t("signInTitle")}</h1>
            <p>{t("signInSub")}</p>
          </div>
          <span className="dc-pill">v3.0.0</span>
        </header>

        <div className="dc-tabs" role="tablist">
          <button type="button" role="tab" className="dc-tab" aria-selected={mode === 'signin'} onClick={() => { setMode('signin'); setErrorMsg('') }}>{t("signInTab")}</button>
          <button type="button" role="tab" className="dc-tab" aria-selected={mode === 'order'} onClick={() => { setMode('order'); setErrorMsg('') }}>{t("getLicenseTab")}</button>
        </div>

        {mode === 'signin' && (
          <form onSubmit={dcActivate}>
            <label className="dc-label" htmlFor="dc-license">License key</label>
            <input id="dc-license" className="dc-input" value={dcKey} autoFocus autoComplete="off" spellCheck={false}
              placeholder="XXXX-XXXX-XXXX-XXXX" onChange={(e) => { setDcKey(e.target.value); setDcError('') }} />
            <button type="submit" className="dc-primary" disabled={dcBusy || !dcKey.trim()}>
              {dcBusy ? 'Verifying...' : 'Activate license'}
            </button>
            {dcError && (
              <div className="dc-banner dc-err" role="alert">
                {dcMessage(dcError)}
                {dcError === 'HWID_MISMATCH' && !isDev && (
                  <div><button type="button" className="dc-quiet" onClick={dcCopyHwid}>{dcCopied ? 'Copied' : 'Copy HWID'}</button></div>
                )}
              </div>
            )}
            {dcOk && <div className="dc-banner dc-ok" role="status">License activated.</div>}
          </form>
        )}

        {mode === 'order' && (
          <div className="dc-order">
            {(errorMsg && (
          <div className="mb-4 flex items-center gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2.5 text-xs text-red-300">
            <AlertCircle className="w-4 h-4 shrink-0 text-red-400" /><span>{errorMsg}</span>
          </div>
        ))}
            {(orderSent && (
          <div className="mb-4 flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2.5 text-xs text-emerald-300">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" /><span>{t("orderSuccess")}</span>
          </div>
        ))}
            {((
          <div className="space-y-4">
            <div>
              <button type="button" onClick={() => window.zydive.openExternal("https://zydive-ai.zyroxcor.workers.dev")}
                className="w-full rounded-xl bg-indigo-500   hover:opacity-90 text-white font-semibold py-2.5 text-sm transition ">
                Instant Buy (Crypto - Auto Delivery)
              </button>
              <p className="mt-1.5 text-[11px] text-zinc-500 text-center">Instant key delivery via LTC / BTC</p>
            </div>
            <div className="flex items-center gap-2">
              <div className="flex-1 h-px bg-studio-border" />
              <span className="text-[10px] tracking-wider text-zinc-500 font-semibold">OR SUBMIT MANUAL ORDER</span>
              <div className="flex-1 h-px bg-studio-border" />
            </div>
            <form onSubmit={handleOrder} className="space-y-3">
              <div>
                <label className="block text-xs text-zinc-400 mb-1">{t("buyerName")}</label>
                <input type="text" required value={buyerName} onChange={(e) => setBuyerName(e.target.value)}
                  className="w-full rounded-xl bg-studio-bg border border-studio-border px-3 py-2 text-xs text-white focus:outline-none focus:border-studio-accent/60" />
              </div>
              <div>
                <label className="block text-xs text-zinc-400 mb-1">{t("buyerContact")}</label>
                <input type="text" required value={contact} onChange={(e) => setContact(e.target.value)}
                  className="w-full rounded-xl bg-studio-bg border border-studio-border px-3 py-2 text-xs text-white focus:outline-none focus:border-studio-accent/60" />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Plan</label>
                  <select value={plan} onChange={(e) => setPlan(e.target.value)}
                    className="w-full rounded-xl bg-studio-bg border border-studio-border px-2.5 py-2 text-xs text-white focus:outline-none focus:border-studio-accent/60">
                    <option value="Basic 30 Days">Basic (30d)</option>
                    <option value="PRO 30 Days">Pro (30d)</option>
                    <option value="LIFETIME">Lifetime</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">{t("paymentMethod")}</label>
                  <select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)}
                    className="w-full rounded-xl bg-studio-bg border border-studio-border px-2.5 py-2 text-xs text-white focus:outline-none focus:border-studio-accent/60">
                    <option value="Card / Bank Transfer">Card / Bank Transfer</option>
                    <option value="CS2 Skins / Discord Nitro">CS2 Skins / Discord Nitro</option>
                  </select>
                </div>
              </div>
              <button type="submit" disabled={loading}
                className="w-full mt-2 rounded-xl bg-zinc-100 hover:bg-indigo-500   text-zinc-950 font-semibold disabled:opacity-50 py-2.5 text-sm font-semibold transition">
                {loading ? "..." : t("submitOrder")}
              </button>
              <p className="text-[11px] text-zinc-500 text-center leading-relaxed">
                Manual orders are sent to our Discord team and delivered within 1-12h after payment confirmation.
              </p>
            </form>
          </div>
        ))}
          </div>
        )}

        

        {isDev && (<div className="dc-dev">
            <span>DEV</span>
          </div>)}
          {mode === 'order' && (<ul className="dc-plans">
          <li><b>Basic</b> - 100 req/day Code &amp; Chat</li>
          <li><b>Pro</b> - 250 req/day + MCP/Studio actions</li>
          <li><b>Lifetime</b> - 250 req/day + MCP/Studio actions, never expires</li>
        </ul>)}
        <div className="dc-dev">
            <span>DEV</span>
            <button type="button" className="dc-quiet" onClick={dcCopyHwid}>{dcCopied ? 'Copied' : 'Copy HWID'}</button>
          </div>
      </main>
    </div>
  )
};
