import React, { useEffect, useMemo, useState } from "react";
import { MousePointerClick, Monitor, Tablet, Smartphone, Download, RefreshCw } from "lucide-react";
import { useStudioStore, type SelectedPreviewElement } from "../../store/useStudioStore";

type ViewportMode = "desktop" | "tablet" | "mobile";

const VIEWPORT_WIDTHS: Record<ViewportMode, string> = {
  desktop: "100%",
  tablet: "768px",
  mobile: "375px",
};

const BASE_GUARD_SCRIPT = `<script>(function(){
  document.addEventListener("click",function(e){
    var a=e.target&&e.target.closest?e.target.closest("a[href]"):null;
    if(!a)return;
    var h=(a.getAttribute("href")||"").trim();
    if(h.startsWith("#")&&h.length>1){
      e.preventDefault();
      var el=document.getElementById(h.slice(1));
      if(el)el.scrollIntoView({behavior:"smooth"});
      return;
    }
    if(/^https?:\/\//i.test(h)){
      e.preventDefault();
      try{window.parent&&window.parent.postMessage({type:"zydive-open-external",url:h},"*");}catch(_){}
    }
  },true);
  document.addEventListener("submit",function(ev){ev.preventDefault();ev.stopPropagation();},true);
})();</script>`;

const SELECTOR_SCRIPT = `<script>(function(){
  var overlay=document.createElement("div");
  overlay.id="__zydive_hover_box";
  overlay.style.cssText="position:fixed;pointer-events:none;z-index:2147483646;border:1px solid #8B5CF6;background:rgba(139,92,246,0.08);transition:all 60ms ease;display:none;";
  var badge=document.createElement("div");
  badge.style.cssText="position:absolute;top:-20px;left:-1px;background:#8B5CF6;color:#fff;font:600 10px/1.4 ui-monospace,SFMono-Regular,Menlo,monospace;padding:1px 6px;border-radius:4px 4px 0 0;white-space:nowrap;max-width:260px;overflow:hidden;text-overflow:ellipsis;";
  overlay.appendChild(badge);
  document.documentElement.appendChild(overlay);

  function buildPath(el){
    var parts=[];
    var cur=el;
    while(cur&&cur.nodeType===1&&parts.length<5){
      var seg=cur.tagName.toLowerCase();
      if(cur.id){seg+="#"+cur.id;parts.unshift(seg);break;}
      var cls=String(cur.className||"").trim().split(/\s+/).filter(Boolean).slice(0,2);
      if(cls.length)seg+="."+cls.join(".");
      parts.unshift(seg);
      cur=cur.parentElement;
    }
    return parts.join(" > ");
  }

  document.addEventListener("mousemove",function(e){
    var t=e.target;
    if(!t||t.nodeType!==1||t===overlay||overlay.contains(t)){overlay.style.display="none";return;}
    var rect=t.getBoundingClientRect();
    overlay.style.display="block";
    overlay.style.left=rect.left+"px";
    overlay.style.top=rect.top+"px";
    overlay.style.width=Math.max(0,rect.width)+"px";
    overlay.style.height=Math.max(0,rect.height)+"px";
    var cls=String(t.className||"").trim().split(/\s+/).filter(Boolean).slice(0,2).join(".");
    badge.textContent=t.tagName.toLowerCase()+(cls?"."+cls:"");
  },true);

  document.addEventListener("click",function(e){
    var t=e.target;
    if(!t||t.nodeType!==1||t===overlay||overlay.contains(t))return;
    e.preventDefault();
    e.stopPropagation();
    if(typeof e.stopImmediatePropagation==="function")e.stopImmediatePropagation();
    var clsStr=String(t.className||"").trim().split(/\s+/).filter(Boolean).join(" ");
    var payload={
      type:"zydive-select-element",
      element:{
        tag:t.tagName.toLowerCase(),
        classes:clsStr,
        text:String(t.innerText||t.textContent||"").trim().slice(0,120),
        selectorPath:buildPath(t),
        sourceLoc:t.getAttribute("data-source-loc")||undefined
      }
    };
    try{window.parent&&window.parent.postMessage(payload,"*");}catch(_){}
    return false;
  },true);
})();</script>`;

function injectPreviewScripts(rawHtml: string, selectMode: boolean): string {
  const injection = BASE_GUARD_SCRIPT + (selectMode ? SELECTOR_SCRIPT : "");
  if (/<\/body>/i.test(rawHtml)) {
    return rawHtml.replace(/<\/body>/i, injection + "</body>");
  }
  return rawHtml + injection;
}

export const LivePreview: React.FC = () => {
  const { workspaceRoot, openTabs, activeTabPath, setSelectedPreviewElement } = useStudioStore();
  const [htmlContent, setHtmlContent] = useState<string>("");
  const [reloadTick, setReloadTick] = useState<number>(0);
  const [selectMode, setSelectMode] = useState<boolean>(false);
  const [viewport, setViewport] = useState<ViewportMode>("desktop");
  const [exportNotice, setExportNotice] = useState<string>("");

  const activeTab = useMemo(
    () => openTabs.find((t) => t.relativePath === activeTabPath) || null,
    [openTabs, activeTabPath]
  );

  useEffect(() => {
    let active = true;
    async function loadPreview() {
      if (activeTab && /\.html?$/i.test(activeTab.relativePath)) {
        if (active) setHtmlContent(activeTab.content);
        return;
      }
      if (workspaceRoot && window.zydive?.readFile) {
        try {
          const idx = await window.zydive.readFile(workspaceRoot, "index.html");
          if (active && typeof idx === "string" && idx.trim()) {
            setHtmlContent(idx);
            return;
          }
        } catch {
          // fallback below
        }
      }
      if (active) {
        setHtmlContent(
          `<!DOCTYPE html><html><body style="background:#08090A;color:#a1a1aa;font-family:Inter,sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;"><div>Open, generate, or pick a 1-Click Starter to preview here.</div></body></html>`
        );
      }
    }
    void loadPreview();
    return () => {
      active = false;
    };
  }, [workspaceRoot, activeTabPath, activeTab?.content, reloadTick]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const data = event.data;
      if (!data || typeof data !== "object") return;
      if (data.type === "zydive-open-external" && typeof data.url === "string") {
        window.open(data.url, "_blank", "noopener,noreferrer");
      } else if (data.type === "zydive-select-element" && data.element) {
        setSelectedPreviewElement(data.element as SelectedPreviewElement);
        setSelectMode(false);
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [setSelectedPreviewElement]);

  const handleExportBundle = async () => {
    try {
      const api = window.zydive as unknown as {
        selectFolder?: () => Promise<{ folder?: string } | null>;
        writeFile?: (root: string, rel: string, content: string) => Promise<unknown>;
      };
      let targetDir = "";
      if (api?.selectFolder) {
        const picked = await api.selectFolder();
        if (picked?.folder) targetDir = picked.folder;
      }
      const bundleHtml = htmlContent || "";
      if (targetDir && api?.writeFile) {
        await api.writeFile(targetDir, "index.html", bundleHtml);
        setExportNotice("Exported index.html");
      } else {
        const blob = new Blob([bundleHtml], { type: "text/html;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = "index.html";
        a.click();
        URL.revokeObjectURL(url);
        setExportNotice("Downloaded index.html");
      }
      setTimeout(() => setExportNotice(""), 3000);
    } catch {
      setExportNotice("Export failed");
      setTimeout(() => setExportNotice(""), 3000);
    }
  };

  const finalSrcDoc = useMemo(() => injectPreviewScripts(htmlContent, selectMode), [htmlContent, selectMode]);

  return (
    <div className="h-full w-full flex flex-col bg-[#08090A] text-zinc-200">
      <div className="h-10 px-3 border-b border-white/[0.08] bg-[#0E1013] flex items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSelectMode((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border transition ${
              selectMode
                ? "bg-violet-600/25 border-violet-500 text-violet-200"
                : "bg-[#14171C] border-white/[0.08] text-zinc-300 hover:bg-[#1E2230]"
            }`}
            title="Select Element (Click-to-Edit)"
          >
            <MousePointerClick className="w-3.5 h-3.5" />
            <span>Select Element</span>
          </button>

          <button
            type="button"
            onClick={() => setReloadTick((t) => t + 1)}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[#14171C] border border-white/[0.08] text-zinc-300 hover:bg-[#1E2230] transition"
            title="Reload Preview"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-1 bg-[#14171C] p-0.5 rounded-md border border-white/[0.08]">
          {(
            [
              { id: "desktop", label: "Desktop (100%)", Icon: Monitor },
              { id: "tablet", label: "Tablet (768px)", Icon: Tablet },
              { id: "mobile", label: "Mobile (375px)", Icon: Smartphone },
            ] as const
          ).map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setViewport(id)}
              title={label}
              className={`p-1.5 rounded transition ${
                viewport === id ? "bg-violet-600 text-white" : "text-zinc-400 hover:text-zinc-100"
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          {exportNotice && <span className="text-[11px] text-violet-300">{exportNotice}</span>}
          <button
            type="button"
            onClick={() => void handleExportBundle()}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-violet-600 hover:bg-violet-500 text-white font-medium transition"
            title="Export / Bundle Site"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export / Bundle Site</span>
          </button>
        </div>
      </div>

      <div className="flex-1 w-full overflow-auto bg-[#08090A] flex justify-center p-2">
        <div
          style={{
            width: VIEWPORT_WIDTHS[viewport],
            maxWidth: "100%",
            height: "100%",
            transition: "width 220ms cubic-bezier(0.22, 1, 0.36, 1)",
          }}
          className="h-full rounded-lg overflow-hidden border border-white/[0.08] bg-[#08090A]"
        >
          <iframe
            key={`${reloadTick}-${selectMode ? "sel" : "view"}`}
            srcDoc={finalSrcDoc}
            sandbox="allow-scripts allow-forms allow-modals allow-popups"
            className="w-full h-full border-0 bg-[#08090A]"
            title="Live Preview"
          />
        </div>
      </div>
    </div>
  );
};
