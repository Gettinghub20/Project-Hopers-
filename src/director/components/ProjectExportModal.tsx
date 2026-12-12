import { useMemo, useState } from 'react';
import { AlertTriangle, Check, Copy, FileText, ListTodo, RotateCcw, Upload, X } from 'lucide-react';
import {
  collectDirectorTodoEntries,
  generateDirectorTodoMarkdown,
  parseDirectorSceneJson,
  serializeDirectorScene,
} from '../sceneSerializer';
import type { DirectorScene } from '../types';

interface ProjectExportModalProps {
  scene: DirectorScene;
  onImportScene: (scene: DirectorScene) => void;
  onResetToAct1: () => void;
  onUpdateSceneMeta: (patch: { title?: string; note?: string }) => void;
  onClose: () => void;
}

export function ProjectExportModal({
  scene,
  onImportScene,
  onResetToAct1,
  onUpdateSceneMeta,
  onClose,
}: ProjectExportModalProps) {
  const [tab, setTab] = useState<'json' | 'todo'>('json');
  const [importText, setImportText] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const [copiedWhich, setCopiedWhich] = useState<'json' | 'todo' | null>(null);

  const sceneJson = useMemo(() => serializeDirectorScene(scene), [scene]);
  const todoEntries = useMemo(() => collectDirectorTodoEntries([scene]), [scene]);
  const todoMarkdown = useMemo(() => generateDirectorTodoMarkdown([scene]), [scene]);

  const copyText = async (text: string, which: 'json' | 'todo') => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Fallback ignored if clipboard blocked; textarea remains selectable
    }
    setCopiedWhich(which);
    window.setTimeout(() => setCopiedWhich((prev) => (prev === which ? null : prev)), 2000);
  };

  const handleImport = () => {
    const res = parseDirectorSceneJson(importText);
    if (!res.ok) {
      setImportError(res.error);
      return;
    }
    setImportError(null);
    setImportText('');
    onImportScene(res.scene);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Scene Export, Import and DIRECTOR_TODO"
      data-testid="director-export-modal"
      onPointerDown={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
      className="fixed inset-0 z-50 bg-[#050306]/[0.93] flex items-center justify-center p-3 sm:p-6 pointer-events-auto"
    >
      <div className="w-full max-w-2xl max-h-[90vh] flex flex-col bg-[#0e080c] border border-[#54243a] text-[#ede5ea] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-4 py-3 border-b border-[#341724] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-[#ff477e]" />
            <h2 className="font-mono-tabular text-sm uppercase tracking-[0.16em] font-semibold">
              Scene File &amp; AI Notes
            </h2>
          </div>
          <button
            type="button"
            aria-label="Close export modal"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center bg-[#1b0e14] border border-[#4a2033] text-[#f0dde4] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {/* Mandatory Permanent Save Warning */}
          <div
            data-testid="director-permanent-save-warning"
            className="p-3 bg-[#261308] border border-[#c26e22] text-[#ffdcb8] flex items-start gap-2.5 text-xs font-mono-tabular leading-relaxed"
          >
            <AlertTriangle className="w-5 h-5 text-[#ffaa4c] shrink-0 mt-0.5" />
            <div>
              <strong className="uppercase tracking-[0.1em] text-white">
                Browser Autosave Is Temporary:
              </strong>{' '}
              An exported scene must be pasted into{' '}
              <code className="px-1 py-0.5 bg-black/50 text-[#ffe08a]">
                src/director/scenes/{scene.id}.scene.json
              </code>{' '}
              in the project to be permanent.
            </div>
          </div>

          {/* Scene Title & Scene Note for AI */}
          <div className="p-3 bg-[#150b10] border border-[#3a1a29] space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <label className="text-xs font-mono-tabular text-[#cbb9c1] flex flex-col gap-1">
                Scene Title
                <input
                  type="text"
                  value={scene.title}
                  onChange={(e) => onUpdateSceneMeta({ title: e.target.value })}
                  className="min-h-[40px] px-2.5 bg-[#0b0609] border border-[#4a2033] text-white"
                />
              </label>
              <label className="text-xs font-mono-tabular text-[#cbb9c1] flex flex-col gap-1">
                Scene Note for AI (prefix NEEDS: for TODO)
                <input
                  type="text"
                  data-testid="director-scene-note-input"
                  placeholder="NEEDS: tighter roof wind loop during fade-in"
                  value={scene.note ?? ''}
                  onChange={(e) => onUpdateSceneMeta({ note: e.target.value })}
                  className="min-h-[40px] px-2.5 bg-[#0b0609] border border-[#4a2033] text-white"
                />
              </label>
            </div>
          </div>

          {/* Modal Tabs */}
          <div className="flex items-center gap-2 border-b border-[#341724] pb-2">
            <button
              type="button"
              data-testid="director-tab-json"
              onClick={() => setTab('json')}
              className={`min-h-[44px] px-3.5 flex items-center gap-1.5 text-xs font-mono-tabular uppercase border cursor-pointer ${
                tab === 'json'
                  ? 'bg-[#e02458] border-[#ff8aad] text-white font-semibold'
                  : 'bg-[#170c12] border-[#3d1c2b] text-[#baa6af]'
              }`}
            >
              <FileText className="w-4 h-4" /> Scene JSON
            </button>
            <button
              type="button"
              data-testid="director-tab-todo"
              onClick={() => setTab('todo')}
              className={`min-h-[44px] px-3.5 flex items-center gap-1.5 text-xs font-mono-tabular uppercase border cursor-pointer ${
                tab === 'todo'
                  ? 'bg-[#e02458] border-[#ff8aad] text-white font-semibold'
                  : 'bg-[#170c12] border-[#3d1c2b] text-[#baa6af]'
              }`}
            >
              <ListTodo className="w-4 h-4" /> DIRECTOR_TODO.md ({todoEntries.length})
            </button>
          </div>

          {tab === 'json' ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-mono-tabular text-[#cbb9c1]">
                  Export plain-text JSON ({sceneJson.length} chars)
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    data-testid="director-copy-scene-btn"
                    onClick={() => copyText(sceneJson, 'json')}
                    className="min-h-[44px] px-3.5 flex items-center gap-1.5 bg-[#e02458] text-white text-xs font-mono-tabular uppercase font-semibold cursor-pointer"
                  >
                    {copiedWhich === 'json' ? (
                      <>
                        <Check className="w-4 h-4" /> Copied JSON
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4" /> Copy Scene JSON
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    data-testid="director-reset-act1-btn"
                    onClick={onResetToAct1}
                    className="min-h-[44px] px-3 flex items-center gap-1.5 bg-[#1b0e14] border border-[#4a2033] text-xs font-mono-tabular text-[#e5cfd7] cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" /> Reset {scene.id}
                  </button>
                </div>
              </div>

              <textarea
                readOnly
                aria-label="Exported Scene JSON"
                value={sceneJson}
                rows={7}
                className="w-full p-2.5 bg-[#080406] border border-[#3a1a29] font-mono-tabular text-[11px] text-[#e7dae0]"
              />

              <div className="pt-2 border-t border-[#341724] space-y-2">
                <label className="text-xs font-mono-tabular text-[#cbb9c1] block">
                  Import Scene JSON (paste plain text below):
                </label>
                <textarea
                  data-testid="director-import-textarea"
                  rows={4}
                  placeholder='{ "schemaVersion": 1, "id": "act1_scene1_drop", ... }'
                  value={importText}
                  onChange={(e) => {
                    setImportText(e.target.value);
                    if (importError) setImportError(null);
                  }}
                  className="w-full p-2.5 bg-[#080406] border border-[#4a2033] font-mono-tabular text-xs text-white"
                />
                {importError && (
                  <p className="text-xs font-mono-tabular text-[#ff7396]">
                    Import error: {importError}
                  </p>
                )}
                <button
                  type="button"
                  data-testid="director-import-btn"
                  onClick={handleImport}
                  className="min-h-[44px] px-4 flex items-center gap-1.5 bg-[#23111a] border border-[#ff477e] text-xs font-mono-tabular uppercase text-white cursor-pointer"
                >
                  <Upload className="w-4 h-4" /> Load Pasted Scene
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3" data-testid="director-todo-panel">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-mono-tabular text-[#cbb9c1]">
                  {todoEntries.length} `NEEDS:` action item(s) collected from notes
                </span>
                <button
                  type="button"
                  data-testid="director-copy-todo-btn"
                  onClick={() => copyText(todoMarkdown, 'todo')}
                  className="min-h-[44px] px-3.5 flex items-center gap-1.5 bg-[#e02458] text-white text-xs font-mono-tabular uppercase font-semibold cursor-pointer"
                >
                  {copiedWhich === 'todo' ? (
                    <>
                      <Check className="w-4 h-4" /> Copied TODO
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4" /> Copy DIRECTOR_TODO.md
                    </>
                  )}
                </button>
              </div>
              <textarea
                readOnly
                aria-label="DIRECTOR_TODO.md Markdown"
                value={todoMarkdown}
                rows={10}
                className="w-full p-3 bg-[#080406] border border-[#3a1a29] font-mono-tabular text-xs text-[#f2e8ed]"
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
