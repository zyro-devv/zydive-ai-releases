import React, { useEffect } from "react";
import { X, Save, Columns, Eye, Code } from "lucide-react";
import { useStudioStore } from "../../store/useStudioStore";
import { WelcomeTemplates } from "./WelcomeTemplates";
import { DiffViewer } from "./DiffViewer";
import { LivePreview } from "./LivePreview";

interface CodeEditorProps {
  onPickTemplate: (stack: string, prompt: string) => void;
}

export const CodeEditor: React.FC<CodeEditorProps> = ({ onPickTemplate }) => {
  const {
    openTabs,
    activeTabPath,
    openFileTab,
    updateTabContent,
    markTabSaved,
    closeTab,
    editorViewMode,
    setEditorViewMode,
    workspaceRoot,
    refreshTreeAndCheckpoints,
    settings,
  } = useStudioStore();

  const activeTab = openTabs.find((t) => t.relativePath === activeTabPath) || null;

  const handleSaveActiveTab = async () => {
    if (!workspaceRoot || !activeTab) return;
    const res = await window.zydive.applyChanges(
      workspaceRoot,
      [{ relativePath: activeTab.relativePath, content: activeTab.content, action: "modify" }],
      "Save " + activeTab.relativePath,
      settings.autoCheckpoint
    );
    markTabSaved(activeTab.relativePath);
    refreshTreeAndCheckpoints(res.tree, res.checkpoints);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        if (activeTab && workspaceRoot) {
          e.preventDefault();
          void handleSaveActiveTab();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  return (
    <div className="h-full flex flex-col bg-studio-bg min-w-0">
      <div className="h-9 bg-studio-surface border-b border-studio-border flex items-center justify-between px-2 shrink-0">
        <div className="flex items-center gap-1 overflow-x-auto min-w-0">
          {openTabs.map((tab) => {
            const isSelected = tab.relativePath === activeTabPath;
            return (
              <div
                key={tab.relativePath}
                onClick={() => openFileTab(tab.relativePath, tab.content)}
                className={
                  isSelected
                    ? "group flex items-center gap-1.5 px-2.5 py-1 rounded-t-lg text-xs cursor-pointer border-t border-x bg-studio-bg text-white border-studio-border"
                    : "group flex items-center gap-1.5 px-2.5 py-1 rounded-t-lg text-xs cursor-pointer border-t border-x bg-transparent text-zinc-500 border-transparent hover:text-zinc-300"
                }
              >
                <span className="truncate max-w-[140px]">
                  {tab.relativePath.split("/").pop()}
                  {tab.dirty ? " *" : ""}
                </span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    closeTab(tab.relativePath);
                  }}
                  className="opacity-60 hover:opacity-100 p-0.5 rounded hover:bg-zinc-800"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            );
          })}
        </div>

        <div className="flex items-center gap-1 shrink-0 ml-2">
          {activeTab && workspaceRoot && (
            <button
              type="button"
              onClick={() => void handleSaveActiveTab()}
              className="flex items-center gap-1 px-2 py-1 rounded-lg bg-studio-elevated hover:bg-zinc-800 border border-studio-border text-[11px] text-zinc-200 transition"
              title="Save File (Ctrl+S)"
            >
              <Save className="w-3 h-3" />
              <span>Save</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setEditorViewMode("code")}
            className={
              editorViewMode === "code"
                ? "flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] border bg-zinc-100/10 border-zinc-600 text-white"
                : "flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] border border-transparent text-zinc-400 hover:text-zinc-200"
            }
          >
            <Code className="w-3 h-3" />
            <span>Code</span>
          </button>
          <button
            type="button"
            onClick={() => setEditorViewMode("diff")}
            className={
              editorViewMode === "diff"
                ? "flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] border bg-zinc-100/10 border-zinc-600 text-white"
                : "flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] border border-transparent text-zinc-400 hover:text-zinc-200"
            }
          >
            <Columns className="w-3 h-3" />
            <span>Diff Review</span>
          </button>
          <button
            type="button"
            onClick={() => setEditorViewMode("preview")}
            className={
              editorViewMode === "preview"
                ? "flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] border bg-zinc-100/10 border-zinc-600 text-white"
                : "flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] border border-transparent text-zinc-400 hover:text-zinc-200"
            }
          >
            <Eye className="w-3 h-3" />
            <span>Live Preview</span>
          </button>
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-hidden">
        {editorViewMode === "diff" ? (
          <DiffViewer />
        ) : editorViewMode === "preview" ? (
          <LivePreview />
        ) : activeTab ? (
          <textarea
            value={activeTab.content}
            onChange={(e) => updateTabContent(activeTab.relativePath, e.target.value)}
            spellCheck={false}
            className="w-full h-full bg-studio-bg text-zinc-100 font-mono text-xs p-4 leading-relaxed resize-none focus:outline-none"
          />
        ) : (
          <WelcomeTemplates onPickTemplate={onPickTemplate} />
        )}
      </div>
    </div>
  );
};
