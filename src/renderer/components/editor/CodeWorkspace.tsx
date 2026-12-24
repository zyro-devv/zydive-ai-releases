import React, { useMemo } from "react";
import CodeMirror from "@uiw/react-codemirror";
import { javascript } from "@codemirror/lang-javascript";
import { python } from "@codemirror/lang-python";
import { html } from "@codemirror/lang-html";
import { css } from "@codemirror/lang-css";
import { cpp } from "@codemirror/lang-cpp";
import { java } from "@codemirror/lang-java";
import { json } from "@codemirror/lang-json";
import { sql } from "@codemirror/lang-sql";
import { oneDark } from "@codemirror/theme-one-dark";
import {
  Code2,
  GitCompare,
  Eye,
  X,
  Save,
} from "lucide-react";
import { useStudioStore } from "../../store/useStudioStore";
import { WelcomeTemplates } from "./WelcomeTemplates";
import { DiffViewer } from "./DiffViewer";

function getLanguageExtension(filePath: string | null) {
  if (!filePath) return [javascript({ jsx: true, typescript: true })];
  const lower = filePath.toLowerCase();
  if (lower.endsWith(".py")) return [python()];
  if (lower.endsWith(".html") || lower.endsWith(".htm")) return [html()];
  if (lower.endsWith(".css") || lower.endsWith(".scss")) return [css()];
  if (lower.endsWith(".cpp") || lower.endsWith(".cc") || lower.endsWith(".h") || lower.endsWith(".hpp") || lower.endsWith(".cs")) {
    return [cpp()];
  }
  if (lower.endsWith(".java")) return [java()];
  if (lower.endsWith(".json")) return [json()];
  if (lower.endsWith(".sql")) return [sql()];
  return [javascript({ jsx: true, typescript: true })];
}

interface CodeWorkspaceProps {
  onQuickTemplate?: (prompt: string, stack: string) => void;
  onPickTemplate?: (stack: string, prompt: string) => void;
}

export const CodeWorkspace: React.FC<CodeWorkspaceProps> = ({
  onQuickTemplate,
  onPickTemplate,
}) => {
  const {
    openTabs,
    activeTabPath,
    updateTabContent,
    closeTab,
    editorViewMode,
    setEditorViewMode,
    pendingDiffs,
    workspaceRoot,
    refreshTreeAndCheckpoints,
    openFileTab,
    t,
  } = useStudioStore();

  const activeTab = useMemo(
    () => openTabs.find((tab) => tab.relativePath === activeTabPath) || null,
    [openTabs, activeTabPath]
  );

  const __zydivePreviewGuard = `<script>(function(){document.addEventListener("click",function(e){var a=e.target&&e.target.closest?e.target.closest("a[href]"):null;if(!a)return;e.preventDefault();e.stopPropagation();var h=(a.getAttribute("href")||"").trim();if(h.startsWith("#")&&h.length>1){try{var el=document.querySelector(h);if(el)el.scrollIntoView({behavior:"smooth"});}catch(_){}}else if(/^https?:\/\//i.test(h)){try{window.parent&&window.parent.postMessage({type:"zydive-open-external",url:h},"*");}catch(_){}}return false;},true);window.addEventListener("beforeunload",function(e){e.preventDefault();e.returnValue="";});})();</script>`;
const __withGuard = (html: string): string => {
  if (!html) return html;
  if (html.includes("__zydivePreviewGuard") || html.includes("zydive-open-external")) return html;
  return html.includes("</body>") ? html.replace("</body>", __zydivePreviewGuard + "</body>") : html + __zydivePreviewGuard;
};
  const __zydiveStrongGuard = `<script>(function(){function findLink(ev){var path=(typeof ev.composedPath==="function"?ev.composedPath():[])||[];for(var i=0;i<path.length;i++){var n=path[i];if(n&&n.tagName&&String(n.tagName).toLowerCase()==="a"&&n.hasAttribute("href"))return n;}return ev.target&&ev.target.closest?ev.target.closest("a[href]"):null;}document.addEventListener("click",function(e){var a=findLink(e);if(!a)return;e.preventDefault();e.stopPropagation();if(typeof e.stopImmediatePropagation==="function")e.stopImmediatePropagation();var h=String(a.getAttribute("href")||"").trim();if(h.charAt(0)==="#"&&h.length>1){try{var id=decodeURIComponent(h.slice(1));var el=document.getElementById(id);if(el){el.scrollIntoView({behavior:"smooth",block:"start"});}}catch(_){}}else if(/^https?:\/\//i.test(h)){try{window.parent&&window.parent.postMessage({type:"zydive-open-external",url:h},"*");}catch(_){}}return false;},true);})();</script>`;
const __withStrongGuard = (raw: string): string => {
  if (!raw) return raw;
  if (raw.includes("findLink(ev)")) return raw;
  return raw.includes("</body>") ? raw.replace("</body>", __zydiveStrongGuard + "</body>") : raw + __zydiveStrongGuard;
};
  const __zydiveLockGuard = `<script>(function(){function getAnchor(ev){var p=(typeof ev.composedPath==="function"?ev.composedPath():[])||[];for(var i=0;i<p.length;i++){var el=p[i];if(el&&el.tagName&&/^(a|area)$/i.test(el.tagName)&&el.hasAttribute("href"))return el;}return ev.target&&ev.target.closest?ev.target.closest("a[href],area[href]"):null;}function handleLink(ev){var a=getAnchor(ev);if(!a)return;ev.preventDefault();ev.stopPropagation();if(typeof ev.stopImmediatePropagation==="function")ev.stopImmediatePropagation();var rawHref=String(a.getAttribute("href")||"").trim();if(rawHref.charAt(0)==="#"&&rawHref.length>1){try{var targetId=decodeURIComponent(rawHref.slice(1));var targetEl=document.getElementById(targetId);if(targetEl)targetEl.scrollIntoView({behavior:"smooth",block:"start"});}catch(_){}}else if(/^https?:\/\//i.test(rawHref)){try{window.parent&&window.parent.postMessage({type:"zydive-open-external",url:rawHref},"*");}catch(_){}}return false;}document.addEventListener("click",handleLink,true);document.addEventListener("auxclick",handleLink,true);document.addEventListener("submit",function(ev){ev.preventDefault();ev.stopPropagation();},true);})();</script>`;
const __zydiveApplyLock = (raw: string): string => {
  if (!raw) return raw;
  if (raw.includes("getAnchor(ev)")) return raw;
  return raw.includes("</body>") ? raw.replace("</body>", __zydiveLockGuard + "</body>") : raw + __zydiveLockGuard;
};
  const __zydiveAnchorGuard = `<script>(function(){function findA(ev){var p=(typeof ev.composedPath==="function"?ev.composedPath():[])||[];for(var i=0;i<p.length;i++){var n=p[i];if(n&&n.tagName&&/^(a|area)$/i.test(n.tagName)&&n.hasAttribute("href"))return n;}return ev.target&&ev.target.closest?ev.target.closest("a[href],area[href]"):null;}function scrollToHash(h){var id=decodeURIComponent(h.slice(1));var el=document.getElementById(id);if(!el)return;var rect=el.getBoundingClientRect();var top=(window.pageYOffset||document.documentElement.scrollTop||0)+rect.top-76;if(typeof window.scrollTo==="function"){window.scrollTo({top:Math.max(0,top),behavior:"smooth"});}else{document.documentElement.scrollTop=Math.max(0,top);}}function onClick(ev){var a=findA(ev);if(!a)return;ev.preventDefault();ev.stopPropagation();if(typeof ev.stopImmediatePropagation==="function")ev.stopImmediatePropagation();var href=String(a.getAttribute("href")||"").trim();if(href.charAt(0)==="#"&&href.length>1){try{scrollToHash(href);}catch(_){}}else if(/^https?:\/\//i.test(href)){try{window.parent&&window.parent.postMessage({type:"zydive-open-external",url:href},"*");}catch(_){}}return false;}document.addEventListener("click",onClick,true);document.addEventListener("auxclick",onClick,true);document.addEventListener("submit",function(ev){ev.preventDefault();ev.stopPropagation();},true);})();</script>`;
const __zydiveWrapPreview = (raw: string): string => {
  if (!raw) return raw;
  if (raw.includes("scrollToHash")) return raw;
  return raw.includes("</body>") ? raw.replace("</body>", __zydiveAnchorGuard + "</body>") : raw + __zydiveAnchorGuard;
};
  const previewHtml = useMemo(() => {
    const injectGuard = (raw: string): string => {
      const guard = `<script>(function(){document.addEventListener("click",function(e){var a=e.target&&e.target.closest?e.target.closest("a[href]"):null;if(!a)return;var h=a.getAttribute("href")||"";if(h.startsWith("#")){e.preventDefault();var el=document.querySelector(h);if(el)el.scrollIntoView({behavior:"smooth"});return;}if(/^https?:\/\//i.test(h)){e.preventDefault();try{window.parent&&window.parent.postMessage({type:"zydive-open-external",url:h},"*");}catch(_){}}e.preventDefault();},true);})();</script>`;
      if (raw.includes("zydive-open-external")) return raw;
      return raw.includes("</body>") ? raw.replace("</body>", `${guard}</body>`) : `${raw}${guard}`;
    };

    const htmlDiff = pendingDiffs.find((d) => d.relativePath.toLowerCase().endsWith(".html"));
    if (htmlDiff) return __zydiveWrapPreview(htmlDiff.newContent);

    const htmlTab = openTabs.find((tab) => tab.relativePath.toLowerCase().endsWith(".html"));
    if (htmlTab) return __zydiveWrapPreview(htmlTab.content);

    if (activeTab && (activeTab.content.includes("<html") || activeTab.content.includes("<div"))) {
      return __zydiveWrapPreview(activeTab.content);
    }

    return `<!DOCTYPE html><html><body style="background:#09090b;color:#a1a1aa;font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;"><div>Open or generate an HTML/UI file to see Live Preview.</div></body></html>`;
  }, [pendingDiffs, openTabs, activeTab]);

  const handleSaveCurrentFile = async () => {
    if (!workspaceRoot || !activeTab) return;
    const res = await window.zydive.applyChanges(
      workspaceRoot,
      [{ relativePath: activeTab.relativePath, content: activeTab.content, action: "modify" as const }],
      `Save ${activeTab.relativePath}`
    );
    refreshTreeAndCheckpoints(res.tree, res.checkpoints);
    openFileTab(activeTab.relativePath, activeTab.content);
  };

  const handleTemplateSelect = (stack: string, prompt: string) => {
    if (onQuickTemplate) {
      onQuickTemplate(prompt, stack);
    } else if (onPickTemplate) {
      onPickTemplate(stack, prompt);
    }
  };

  return (
    <div className="flex flex-col h-full bg-studio-bg min-w-0">
      <div className="h-10 bg-studio-surface/80 border-b border-studio-border px-2 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1 overflow-x-auto min-w-0">
          {openTabs.map((tab) => {
            const isActive = tab.relativePath === activeTabPath && editorViewMode === "code";
            const shortName = tab.relativePath.split("/").pop() || tab.relativePath;
            return (
              <div
                key={tab.relativePath}
                onClick={() => {
                  openFileTab(tab.relativePath, tab.content);
                  setEditorViewMode("code");
                }}
                className={`group flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs cursor-pointer transition shrink-0 ${
                  isActive
                    ? "bg-studio-elevated text-white border border-zinc-700/70"
                    : "text-zinc-400 hover:text-zinc-200 hover:bg-studio-elevated/50"
                }`}
              >
                <span className="truncate max-w-[140px]">
                  {shortName}
                  {tab.dirty ? " *" : ""}
                </span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    closeTab(tab.relativePath);
                  }}
                  className="opacity-60 hover:opacity-100 hover:text-studio-danger"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            );
          })}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {activeTab && editorViewMode === "code" && workspaceRoot && (
            <button
              type="button"
              onClick={handleSaveCurrentFile}
              title="Save file"
              className="flex items-center gap-1 px-2 py-1 rounded-lg bg-studio-elevated hover:bg-studio-surface border border-studio-hairline text-[11px] text-zinc-200 mr-1 transition"
            >
              <Save className="w-3 h-3 text-indigo-400" />
              <span>Save</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setEditorViewMode("code")}
            className={`flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium transition ${
              editorViewMode === "code"
                ? "bg-indigo-500/20 text-indigo-300 border border-indigo-500/40"
                : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            <Code2 className="w-3.5 h-3.5" />
            <span>{t("codeTab")}</span>
          </button>

          <button
            type="button"
            onClick={() => setEditorViewMode("diff")}
            className={`flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium transition ${
              editorViewMode === "diff"
                ? "bg-indigo-500/20 text-indigo-300 border border-indigo-500/40"
                : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            <GitCompare className="w-3.5 h-3.5" />
            <span>{t("diffTab")}</span>
            {pendingDiffs.length > 0 && (
              <span className="ml-0.5 px-1.5 py-0.2 rounded-full bg-indigo-500 text-white text-[10px]">
                {pendingDiffs.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setEditorViewMode("preview")}
            className={`flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium transition ${
              editorViewMode === "preview"
                ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>{t("previewTab")}</span>
          </button>
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-hidden">
        {editorViewMode === "preview" ? (
          <iframe
            title="Live Preview"
            sandbox="allow-scripts"
            srcDoc={__zydiveWrapPreview(previewHtml)}
            className="w-full h-full bg-white border-0"
          />
        ) : editorViewMode === "diff" ? (
          <DiffViewer />
        ) : activeTab ? (
          <CodeMirror
            value={activeTab.content}
            height="100%"
            theme={oneDark}
            extensions={getLanguageExtension(activeTab.relativePath)}
            onChange={(val) => updateTabContent(activeTab.relativePath, val)}
            className="h-full"
          />
        ) : (
          <WelcomeTemplates onPickTemplate={handleTemplateSelect} />
        )}
      </div>
    </div>
  );
};