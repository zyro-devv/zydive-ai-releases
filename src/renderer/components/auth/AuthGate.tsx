const APP_VERSION: string = (globalThis as { __APP_VERSION__?: string }).__APP_VERSION__ || "2.1.0";
import React, { useState } from "react";
import { KeyRound, ShoppingBag, CheckCircle2, AlertCircle, ShieldCheck } from "lucide-react";
import { useStudioStore } from "../../store/useStudioStore";
import { LANGUAGES } from "../../i18n/locales";

export const AuthGate: React.FC = () => {
  const { lang, t, hwid, setLicenseSuccess, isDev } = useStudioStore();

  const [mode, setMode] = useState<"signin" | "order">("signin");
  const [licenseKey, setLicenseKey] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [copiedHwid, setCopiedHwid] = useState(false);

  const [buyerName, setBuyerName] = useState("");
  const [contact, setContact] = useState("");
  const [plan, setPlan] = useState("PRO 30 Days");
  const [paymentMethod, setPaymentMethod] = useState("Card / Bank Transfer");
  const [orderSent, setOrderSent] = useState(false);

  const handleCopyHwid = async () => {
    if (!hwid) return;
    try { await navigator.clipboard.writeText(hwid); }
    catch {
      const ta = document.createElement("textarea");
      ta.value = hwid; document.body.appendChild(ta); ta.select();
      try { document.execCommand("copy"); } catch {}
      document.body.removeChild(ta);
    }
    setCopiedHwid(true);
    setTimeout(() => setCopiedHwid(false), 1800);
  };

  const handleActivate = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    if (!licenseKey.trim()) { setErrorMsg(t("licensePlaceholder")); return; }
    setLoading(true);
    try {
      const res = await window.zydive.verifyLicense(licenseKey.trim().toUpperCase());
      if (!res.ok) {
        const err = res.error;
        const rc = err.rootCause || "IPC_ERROR";
        if (rc === "HWID_MISMATCH") setErrorMsg("Key is bound to another PC. Contact support to reset HWID.");
        else if (rc === "OFFLINE") setErrorMsg("No connection to license server. Check internet and retry.");
        else if (rc === "AUTH_INVALID") setErrorMsg(err.message || "Invalid license key.");
        else if (rc === "RATE_LIMITED") setErrorMsg("Too many attempts. Wait 1 minute and retry.");
        else if (rc === "SERVER_5XX") setErrorMsg("License server error. Retry in a few minutes.");
        else setErrorMsg((err.message || "Internal error") + (err.requestId ? " (ref " + err.requestId + ")" : ""));
      } else {
        setLicenseSuccess(licenseKey.trim().toUpperCase(), res.data);
      }
    } catch (err) {
      setErrorMsg("IPC error: " + (err instanceof Error ? err.message : String(err)));
    } finally { setLoading(false); }
  };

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
    <div className="h-full w-full flex items-center justify-center bg-studio-bg relative overflow-hidden p-6">
      <div className="pointer-events-none absolute -top-40 left-1/2 -translate-x-1/2 w-[680px] h-[340px] rounded-full bg-indigo-500/10 blur-[120px]" />
      <div className="w-full max-w-md bg-studio-surface/95 border border-studio-border rounded-2xl p-6 shadow-panel backdrop-blur animate-fade-in">
        <div className="flex items-center gap-4 mb-4">
          <img src="./zydive_logo.png" alt="zYDive AI" className="w-14 h-14 object-contain mix-blend-lighten shrink-0" />
          <div>
            <h1 className="text-lg font-semibold tracking-tight text-white">{t("signInTitle")}</h1>
            <p className="text-xs text-zinc-400">{t("signInSub")}</p>
          </div>
        </div>

        <div className="mb-4 rounded-xl bg-studio-bg/80 border border-studio-border/80 p-3 text-[11px] text-zinc-300 space-y-1">
          <div className="flex items-center gap-1.5 font-semibold text-white">
            <ShieldCheck className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
            <span>Plans &amp; Access</span>
          </div>
          <p className="text-zinc-400 leading-relaxed">
            <strong className="text-zinc-200">Basic:</strong> 100 requests/day (Code &amp; Chat).{" "}
            <strong className="text-zinc-200">Pro:</strong> 250 requests/day + MCP/Studio actions.{" "}
            <strong className="text-zinc-200">Lifetime:</strong> 250 requests/day + MCP/Studio actions, never expires.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-1.5 bg-studio-bg p-1 rounded-xl border border-studio-border mb-5">
          <button type="button" onClick={() => { setMode("signin"); setErrorMsg(""); }}
            className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-medium transition ${mode === "signin" ? "bg-studio-elevated text-white border border-studio-hairline shadow-sm" : "text-zinc-400 hover:text-zinc-200"}`}>
            <KeyRound className="w-3.5 h-3.5" />{t("signInTab")}
          </button>
          <button type="button" onClick={() => { setMode("order"); setErrorMsg(""); }}
            className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-medium transition ${mode === "order" ? "bg-studio-elevated text-white border border-studio-hairline shadow-sm" : "text-zinc-400 hover:text-zinc-200"}`}>
            <ShoppingBag className="w-3.5 h-3.5" />{t("getLicenseTab")}
          </button>
        </div>

        {errorMsg && (
          <div className="mb-4 flex items-center gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2.5 text-xs text-red-300">
            <AlertCircle className="w-4 h-4 shrink-0 text-red-400" /><span>{errorMsg}</span>
          </div>
        )}
        {orderSent && (
          <div className="mb-4 flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2.5 text-xs text-emerald-300">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" /><span>{t("orderSuccess")}</span>
          </div>
        )}

        {mode === "signin" ? (
          <form onSubmit={handleActivate} className="space-y-4">
            <div>
              <label className="block text-xs text-zinc-400 mb-1.5">License Key</label>
              <input type="text" value={licenseKey} onChange={(e) => setLicenseKey(e.target.value)} placeholder={t("licensePlaceholder")}
                className="w-full rounded-xl bg-studio-bg border border-studio-border px-3.5 py-2.5 text-sm font-mono text-white placeholder:text-zinc-600 focus:outline-none focus:border-studio-accent/60 transition" />
            </div>
            <button type="submit" disabled={loading}
              className="w-full rounded-xl bg-zinc-100 hover:bg-gradient-to-r from-[#7C3AED] to-[#6366F1] text-zinc-950 font-semibold disabled:opacity-50 py-2.5 text-sm font-semibold transition">
              {loading ? t("verifying") : t("activateBtn")}
            </button>
          </form>
        ) : (
          <div className="space-y-4">
            <div>
              <button type="button" onClick={() => window.zydive.openExternal("https://zydive-ai.zyroxcor.workers.dev")}
                className="w-full rounded-xl bg-gradient-to-r from-[#7C3AED] to-[#6366F1] hover:opacity-90 text-white font-semibold py-2.5 text-sm transition shadow-sm">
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
                className="w-full mt-2 rounded-xl bg-zinc-100 hover:bg-gradient-to-r from-[#7C3AED] to-[#6366F1] text-zinc-950 font-semibold disabled:opacity-50 py-2.5 text-sm font-semibold transition">
                {loading ? "..." : t("submitOrder")}
              </button>
              <p className="text-[11px] text-zinc-500 text-center leading-relaxed">
                Manual orders are sent to our Discord team and delivered within 1-12h after payment confirmation.
              </p>
            </form>
          </div>
        )}

        <div className="mt-5 pt-3.5 border-t border-studio-border/80 flex items-center justify-center text-[11px] text-zinc-500 font-mono">
          <span>zYDive AI v{APP_VERSION}</span>
        </div>

        {isDev && (
          <div className="mt-3 pt-3 border-t border-studio-border/60 text-[10px] text-zinc-500 space-y-1">
            <div className="flex items-center gap-2 text-yellow-300/80">
              <span className="px-1.5 py-0.5 rounded bg-yellow-500/15 border border-yellow-500/30 font-semibold">DEV</span>
              <span>Development build — not for release</span>
            </div>
            <div className="text-zinc-600 leading-relaxed">
              HWID mismatch? Use <button type="button" onClick={() => void handleCopyHwid()} className="text-zinc-300 underline hover:text-white">Copy HWID</button> and contact support to reset.
            </div>
          </div>
        )}
      </div>
    </div>
  );
};