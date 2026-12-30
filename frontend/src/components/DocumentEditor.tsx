import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import { EditorContent, useEditor, useEditorState } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Placeholder from '@tiptap/extension-placeholder';
import CharacterCount from '@tiptap/extension-character-count';
import {
  AlertCircle,
  Check,
  ChevronDown,
  Download,
  FileCode2,
  FileText,
  Loader2,
  Printer,
  Save,
  Share2,
} from 'lucide-react';
import type { DocumentDetail, User } from '../types';
import type { WsConnectionState } from '../api/ws';
import {
  downloadMarkdownFile,
  downloadTextFile,
  formatTimestamp,
} from '../utils/formatters';
import { EditorToolbar } from './EditorToolbar';
import { Avatar } from './Avatar';

export interface DocumentEditorHandle {
  flushPendingSave: () => Promise<void>;
  hasPendingChanges: () => boolean;
}

export interface LiveDraftUpdate {
  document_id: string;
  title?: string;
  content_html?: string;
  seq: number;
}

interface DocumentEditorProps {
  document: DocumentDetail;
  onSave: (
    docId: string,
    payload: { title?: string; content_html?: string }
  ) => Promise<DocumentDetail>;
  onOpenShare: () => void;
  wsStatus?: WsConnectionState;
  liveCollaborators?: User[];
  typingUsers?: User[];
  liveDraft?: LiveDraftUpdate | null;
  onSendLiveEdit?: (payload: { title?: string; content_html?: string }) => void;
  onSendTyping?: (isTyping: boolean) => void;
}

type SaveStatus = 'saved' | 'unsaved' | 'saving' | 'error';

const AUTOSAVE_DELAY_MS = 800;

export const DocumentEditor = forwardRef<
  DocumentEditorHandle,
  DocumentEditorProps
>(function DocumentEditor(
  {
    document,
    onSave,
    onOpenShare,
    wsStatus = 'disconnected',
    liveCollaborators = [],
    typingUsers = [],
    liveDraft = null,
    onSendLiveEdit,
    onSendTyping,
  },
  ref
) {
  const isViewer = document.access_role === 'viewer';
  const [title, setTitle] = useState(document.title);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('saved');
  const [saveError, setSaveError] = useState<string | null>(null);
  const [titleWarning, setTitleWarning] = useState<string | null>(null);
  const [exportOpen, setExportOpen] = useState(false);

  const autosaveTimerRef = useRef<number | null>(null);
  const isProgrammaticRef = useRef(false);
  const activeDocIdRef = useRef(document.id);
  const pendingHtmlRef = useRef<string | null>(null);
  const lastSavedTitleRef = useRef(document.title);
  const lastSyncedUpdatedAtRef = useRef(document.updated_at);
  const lastSyncedHtmlRef = useRef(document.content_html || '<p></p>');
  const isTitleFocusedRef = useRef(false);
  const exportMenuRef = useRef<HTMLDivElement | null>(null);
  const isViewerRef = useRef(isViewer);
  isViewerRef.current = isViewer;
  const onSendLiveEditRef = useRef(onSendLiveEdit);
  onSendLiveEditRef.current = onSendLiveEdit;
  const onSendTypingRef = useRef(onSendTyping);
  onSendTypingRef.current = onSendTyping;
  const liveDraftTimerRef = useRef<number | null>(null);
  const lastLiveEditSentRef = useRef<number>(0);
  const stopTypingTimerRef = useRef<number | null>(null);
  const lastTypingEmitRef = useRef<number>(0);

  const performSave = useCallback(
    async (
      docId: string,
      payload: { title?: string; content_html?: string }
    ) => {
      if (isViewerRef.current) return;
      if (autosaveTimerRef.current) {
        window.clearTimeout(autosaveTimerRef.current);
        autosaveTimerRef.current = null;
      }

      setSaveStatus('saving');
      setSaveError(null);
      try {
        const updated = await onSave(docId, payload);
        lastSyncedUpdatedAtRef.current = updated.updated_at;
        if (
          payload.content_html !== undefined &&
          pendingHtmlRef.current === payload.content_html
        ) {
          lastSyncedHtmlRef.current = payload.content_html;
          pendingHtmlRef.current = null;
        }
        if (payload.title !== undefined) {
          lastSavedTitleRef.current = updated.title;
        }
        if (activeDocIdRef.current === docId) {
          setSaveStatus(pendingHtmlRef.current === null ? 'saved' : 'unsaved');
        }
      } catch (err) {
        if (activeDocIdRef.current === docId) {
          setSaveStatus('error');
          setSaveError(
            err instanceof Error ? err.message : 'Unable to save changes.'
          );
        }
      }
    },
    [onSave]
  );

  const performSaveRef = useRef(performSave);
  performSaveRef.current = performSave;

  const editor = useEditor({
    extensions: [
      StarterKit,
      Placeholder.configure({
        placeholder: 'Start writing your document...',
      }),
      CharacterCount,
    ],
    content: document.content_html || '<p></p>',
    editable: !isViewer,
    onUpdate: ({ editor: ed }) => {
      if (isProgrammaticRef.current || isViewerRef.current) return;
      const html = ed.getHTML();
      if (pendingHtmlRef.current === null && html === lastSyncedHtmlRef.current) {
        return;
      }
      pendingHtmlRef.current = html;
      setSaveStatus('unsaved');
      setSaveError(null);

      if (autosaveTimerRef.current) {
        window.clearTimeout(autosaveTimerRef.current);
      }
      const targetDocId = activeDocIdRef.current;

      // Real-time live draft streaming over WebSocket (leading+trailing 80ms throttle -> <0.1s sync)
      const now = Date.now();
      const elapsedSinceLiveEdit = now - lastLiveEditSentRef.current;
      if (liveDraftTimerRef.current) {
        window.clearTimeout(liveDraftTimerRef.current);
        liveDraftTimerRef.current = null;
      }
      if (elapsedSinceLiveEdit >= 80) {
        lastLiveEditSentRef.current = now;
        onSendLiveEditRef.current?.({ content_html: html });
      } else {
        liveDraftTimerRef.current = window.setTimeout(() => {
          lastLiveEditSentRef.current = Date.now();
          onSendLiveEditRef.current?.({ content_html: html });
        }, 80 - elapsedSinceLiveEdit);
      }

      // Typing indicator over WebSocket
      if (now - lastTypingEmitRef.current > 700) {
        lastTypingEmitRef.current = now;
        onSendTypingRef.current?.(true);
      }
      if (stopTypingTimerRef.current) {
        window.clearTimeout(stopTypingTimerRef.current);
      }
      stopTypingTimerRef.current = window.setTimeout(() => {
        onSendTypingRef.current?.(false);
      }, 1800);

      autosaveTimerRef.current = window.setTimeout(() => {
        void performSaveRef.current(targetDocId, { content_html: html });
      }, AUTOSAVE_DELAY_MS);
    },
  });

  const counts = useEditorState({
    editor,
    selector: (ctx) => {
      const storage = ctx.editor?.storage as
        | {
            characterCount?: {
              words: () => number;
              characters: () => number;
            };
          }
        | undefined;
      return {
        words: storage?.characterCount?.words() ?? 0,
        characters: storage?.characterCount?.characters() ?? 0,
      };
    },
  });

  const flushPendingSave = useCallback(async () => {
    if (isViewerRef.current) return;
    if (autosaveTimerRef.current) {
      window.clearTimeout(autosaveTimerRef.current);
      autosaveTimerRef.current = null;
    }

    const docId = activeDocIdRef.current;
    const trimmedTitle = title.trim();
    const titleChanged =
      trimmedTitle.length > 0 && trimmedTitle !== lastSavedTitleRef.current;
    const htmlChanged = pendingHtmlRef.current !== null;

    if (!titleChanged && !htmlChanged) return;

    const payload: { title?: string; content_html?: string } = {};
    if (titleChanged) payload.title = trimmedTitle;
    if (htmlChanged && pendingHtmlRef.current !== null) {
      payload.content_html = pendingHtmlRef.current;
    }
    await performSave(docId, payload);
  }, [isViewer, performSave, title]);

  const hasPendingChanges = useCallback(() => {
    const trimmedTitle = title.trim();
    const titleChanged =
      trimmedTitle.length > 0 && trimmedTitle !== lastSavedTitleRef.current;
    return (
      titleChanged ||
      pendingHtmlRef.current !== null ||
      autosaveTimerRef.current !== null ||
      saveStatus === 'saving' ||
      saveStatus === 'unsaved'
    );
  }, [saveStatus, title]);

  useImperativeHandle(
    ref,
    () => ({
      flushPendingSave,
      hasPendingChanges,
    }),
    [flushPendingSave, hasPendingChanges]
  );

  // Sync editor when active document changes
  useEffect(() => {
    if (autosaveTimerRef.current) {
      window.clearTimeout(autosaveTimerRef.current);
      autosaveTimerRef.current = null;
    }
    activeDocIdRef.current = document.id;
    pendingHtmlRef.current = null;
    lastSavedTitleRef.current = document.title;
    lastSyncedUpdatedAtRef.current = document.updated_at;
    setTitle(document.title);
    setSaveStatus('saved');
    setSaveError(null);
    setTitleWarning(null);

    if (editor) {
      editor.setEditable(!isViewer);
      const targetHtml = document.content_html || '<p></p>';
      if (editor.getHTML() !== targetHtml) {
        isProgrammaticRef.current = true;
        editor.commands.setContent(targetHtml, {
          emitUpdate: false,
        });
        isProgrammaticRef.current = false;
      }
      lastSyncedHtmlRef.current = editor.getHTML();
    }
  }, [document.id, document.access_role, editor]);

  // Apply remote document updates when background sync fetches a newer revision
  useEffect(() => {
    if (document.id !== activeDocIdRef.current) return;
    if (document.updated_at === lastSyncedUpdatedAtRef.current) return;

    lastSyncedUpdatedAtRef.current = document.updated_at;

    if (!isTitleFocusedRef.current && title === lastSavedTitleRef.current) {
      lastSavedTitleRef.current = document.title;
      setTitle(document.title);
    }

    if (
      editor &&
      pendingHtmlRef.current === null &&
      autosaveTimerRef.current === null
    ) {
      const incoming = document.content_html || '<p></p>';
      if (editor.getHTML() !== incoming) {
        isProgrammaticRef.current = true;
        editor.commands.setContent(incoming, { emitUpdate: false });
        lastSyncedHtmlRef.current = editor.getHTML();
        isProgrammaticRef.current = false;
      }
    }
  }, [
    document.id,
    document.updated_at,
    document.title,
    document.content_html,
    editor,
    title,
  ]);

  // Keep editable flag synced if permission changes
  useEffect(() => {
    if (editor) {
      editor.setEditable(!isViewer);
    }
  }, [editor, isViewer]);

  // Apply incoming WebSocket live_edit drafts immediately when no local unsaved edits conflict
  useEffect(() => {
    if (!liveDraft || liveDraft.document_id !== activeDocIdRef.current) return;

    if (
      liveDraft.title !== undefined &&
      !isTitleFocusedRef.current &&
      (isViewerRef.current || title === lastSavedTitleRef.current)
    ) {
      lastSavedTitleRef.current = liveDraft.title;
      setTitle(liveDraft.title);
    }

    if (
      liveDraft.content_html !== undefined &&
      editor &&
      (isViewerRef.current ||
        (pendingHtmlRef.current === null && autosaveTimerRef.current === null))
    ) {
      const incoming = liveDraft.content_html || '<p></p>';
      if (editor.getHTML() !== incoming) {
        isProgrammaticRef.current = true;
        editor.commands.setContent(incoming, { emitUpdate: false });
        lastSyncedHtmlRef.current = editor.getHTML();
        isProgrammaticRef.current = false;
      }
    }
  }, [liveDraft, editor, title]);

  // Clear pending timers on unmount
  useEffect(() => {
    return () => {
      if (autosaveTimerRef.current) {
        window.clearTimeout(autosaveTimerRef.current);
      }
      if (liveDraftTimerRef.current) {
        window.clearTimeout(liveDraftTimerRef.current);
      }
      if (stopTypingTimerRef.current) {
        window.clearTimeout(stopTypingTimerRef.current);
      }
    };
  }, []);

  // Close export menu on outside click
  useEffect(() => {
    if (!exportOpen) return;
    function handleClickOutside(event: MouseEvent) {
      if (
        exportMenuRef.current &&
        !exportMenuRef.current.contains(event.target as Node)
      ) {
        setExportOpen(false);
      }
    }
    window.addEventListener('mousedown', handleClickOutside);
    return () => window.removeEventListener('mousedown', handleClickOutside);
  }, [exportOpen]);

  async function handleTitleCommit() {
    if (isViewer) return;
    const trimmed = title.trim();
    if (!trimmed) {
      setTitle(lastSavedTitleRef.current);
      setTitleWarning('Document title cannot be empty.');
      return;
    }
    setTitleWarning(null);
    if (trimmed !== lastSavedTitleRef.current) {
      setTitle(trimmed);
      await performSave(document.id, { title: trimmed });
    }
  }

  async function handleManualSave() {
    if (isViewer) return;
    const trimmed = title.trim() || lastSavedTitleRef.current;
    const html = editor ? editor.getHTML() : document.content_html;
    setTitle(trimmed);
    setTitleWarning(null);
    await performSave(document.id, {
      title: trimmed,
      content_html: html,
    });
  }

  return (
    <div className="flex flex-1 flex-col min-w-0 bg-[#F7F5F0] overflow-hidden">
      {/* Document Header */}
      <div className="no-print flex min-h-14 flex-wrap items-center justify-between gap-4 border-b border-[#E3DFD6] bg-[#FCFBF8] px-4 py-2 sm:px-6">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <FileText className="h-[18px] w-[18px] text-[#8A837A] shrink-0" />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <input
                type="text"
                aria-label="Document title"
                maxLength={255}
                value={title}
                disabled={isViewer}
                onChange={(e) => {
                  const nextTitle = e.target.value;
                  setTitle(nextTitle);
                  setTitleWarning(null);
                  onSendLiveEditRef.current?.({ title: nextTitle });
                }}
                onFocus={() => {
                  isTitleFocusedRef.current = true;
                }}
                onBlur={() => {
                  isTitleFocusedRef.current = false;
                  void handleTitleCommit();
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.currentTarget.blur();
                  }
                }}
                className="font-display min-w-0 max-w-md flex-1 truncate rounded-lg border border-transparent bg-transparent px-2 py-1 -ml-1 text-[17px] font-semibold tracking-[-0.02em] text-[#1A1918] hover:bg-[#F7F5F0] focus:border-[#D8D2C6] focus:bg-[#F7F5F0] focus:outline-none transition-colors disabled:hover:bg-transparent disabled:text-[#1A1918]"
              />
              <span className="hidden sm:inline-flex items-center rounded-full border border-[#E3DFD6] bg-[#EFECE4] px-2 py-0.5 font-mono text-[11px] text-[#57534E] shrink-0">
                {document.access_role === 'owner'
                  ? 'Owner'
                  : document.access_role === 'editor'
                    ? 'Editor'
                    : 'View only'}
              </span>
              {document.source_filename && (
                <span className="hidden lg:inline-flex items-center rounded-full border border-[#E3DFD6] bg-[#EFECE4] px-2.5 py-0.5 font-mono text-[10.5px] text-[#57534E] shrink-0">
                  {document.source_filename}
                </span>
              )}
            </div>
            {titleWarning && (
              <p className="text-[11px] text-[#A94328] px-1 mt-0.5">
                {titleWarning}
              </p>
            )}
          </div>
        </div>

        {/* Status & Actions */}
        <div className="flex items-center gap-2 shrink-0">
          {/* Real-Time Typing Indicator */}
          {typingUsers.length > 0 && (
            <div
              role="status"
              className="hidden md:inline-flex items-center gap-1.5 rounded-full bg-[#F9EBE6] px-2.5 py-1 text-[11px] font-medium text-[#A94328] ring-1 ring-[#C45335]/30"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-[#C45335] animate-ping" />
              <span>
                {typingUsers.map((u) => u.name.split(' ')[0]).join(', ')} typing...
              </span>
            </div>
          )}

          {/* Save status indicator */}
          {!isViewer && (
            <div
              className="hidden sm:flex items-center gap-1.5 text-[12.5px] font-medium px-1.5 transition-opacity duration-150"
              aria-live="polite"
            >
              {saveStatus === 'saving' && (
                <span className="inline-flex items-center gap-1.5 text-[#57534E] whitespace-nowrap">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#C45335]" />
                  Saving...
                </span>
              )}
              {saveStatus === 'saved' && (
                <span className="inline-flex items-center gap-1.5 text-[#2B644D] whitespace-nowrap">
                  <Check className="h-3.5 w-3.5" />
                  Saved
                </span>
              )}
              {saveStatus === 'unsaved' && (
                <span className="inline-flex items-center gap-1.5 text-[#A94328] whitespace-nowrap">
                  <span className="h-2 w-2 rounded-full bg-[#C45335]" />
                  Unsaved changes
                </span>
              )}
              {saveStatus === 'error' && (
                <button
                  type="button"
                  onClick={() => void handleManualSave()}
                  className="inline-flex items-center gap-1 text-[#A94328] hover:underline whitespace-nowrap cursor-pointer"
                  title={saveError || 'Retry save'}
                >
                  <AlertCircle className="h-3.5 w-3.5" />
                  Retry save
                </button>
              )}
            </div>
          )}

          {/* Explicit Save Button */}
          {!isViewer && (
            <button
              type="button"
              disabled={saveStatus === 'saving'}
              onClick={() => void handleManualSave()}
              className="inline-flex h-[34px] items-center gap-1.5 rounded-lg border border-[#D8D2C6] bg-[#FCFBF8] px-3 text-[13px] font-medium text-[#1A1918] hover:bg-[#EFECE4] transition-all duration-150 active:scale-[0.98] disabled:opacity-50 cursor-pointer"
            >
              <Save className="h-3.5 w-3.5 text-[#57534E]" />
              Save
            </button>
          )}

          {/* Export Dropdown */}
          <div className="relative" ref={exportMenuRef}>
            <button
              type="button"
              onClick={() => setExportOpen((prev) => !prev)}
              aria-expanded={exportOpen}
              className="inline-flex h-[34px] items-center gap-1.5 rounded-lg border border-[#D8D2C6] bg-[#FCFBF8] px-3 text-[13px] font-medium text-[#1A1918] hover:bg-[#EFECE4] transition-all duration-150 active:scale-[0.98] cursor-pointer"
            >
              <Download className="h-3.5 w-3.5 text-[#57534E]" />
              Export
              <ChevronDown
                className={`h-3.5 w-3.5 text-[#8A837A] transition-transform duration-150 ${
                  exportOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {exportOpen && (
              <div className="popover-enter absolute right-0 mt-1.5 w-56 rounded-xl border border-[#E3DFD6] bg-[#FCFBF8] p-1.5 shadow-[0_12px_32px_-8px_rgba(26,25,24,0.12)] z-30">
                <button
                  type="button"
                  onClick={() => {
                    const currentHtml = editor
                      ? editor.getHTML()
                      : document.content_html;
                    downloadMarkdownFile(title, currentHtml);
                    setExportOpen(false);
                  }}
                  className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[#1A1918] hover:bg-[#EFECE4] cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <FileCode2 className="h-3.5 w-3.5 text-[#57534E]" />
                    Export as Markdown
                  </span>
                  <span className="font-mono text-[10.5px] rounded bg-[#EFECE4] px-1.5 py-0.5 text-[#57534E]">
                    .md
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setExportOpen(false);
                    window.print();
                  }}
                  className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[#1A1918] hover:bg-[#EFECE4] cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <Printer className="h-3.5 w-3.5 text-[#57534E]" />
                    Print / Save as PDF
                  </span>
                  <span className="font-mono text-[10.5px] rounded bg-[#EFECE4] px-1.5 py-0.5 text-[#57534E]">
                    .pdf
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const currentHtml = editor
                      ? editor.getHTML()
                      : document.content_html;
                    downloadTextFile(title, currentHtml);
                    setExportOpen(false);
                  }}
                  className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[#1A1918] hover:bg-[#EFECE4] cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <FileText className="h-3.5 w-3.5 text-[#57534E]" />
                    Export Plain Text
                  </span>
                  <span className="font-mono text-[10.5px] rounded bg-[#EFECE4] px-1.5 py-0.5 text-[#57534E]">
                    .txt
                  </span>
                </button>
              </div>
            )}
          </div>

          {/* Live Collaborator Presence Stack */}
          <div className="hidden xl:flex items-center -space-x-1.5 px-1">
            {(() => {
              const activeIds = new Set(liveCollaborators.map((u) => u.id));
              const people = [
                { user: document.owner, role: 'Owner' },
                ...document.shares.slice(0, 3).map((s) => ({
                  user: s.user,
                  role: s.permission === 'editor' ? 'Editor' : 'Viewer',
                })),
              ];
              return (
                <>
                  {people.map(({ user: person, role }) => {
                    const online = activeIds.has(person.id);
                    const label = `${person.name} · ${role}${online ? ' (Online)' : ''}`;
                    return (
                      <div
                        key={person.id}
                        className="group/av relative shrink-0 transition-transform duration-150 hover:-translate-y-0.5 hover:z-10 cursor-default"
                        title={label}
                      >
                        <div className="rounded-full ring-2 ring-[#FCFBF8]">
                          <Avatar
                            name={person.name}
                            color={person.avatar_color}
                            size="sm"
                          />
                        </div>
                        {online && (
                          <span
                            aria-hidden="true"
                            className="absolute -bottom-0.5 -right-0.5 h-[7px] w-[7px] rounded-full bg-[#357A5E] ring-[1.5px] ring-[#FCFBF8]"
                          />
                        )}
                        <div
                          role="tooltip"
                          className="pointer-events-none absolute left-1/2 top-full mt-2 -translate-x-1/2 whitespace-nowrap rounded-md bg-[#1A1918] px-2 py-1 text-[11px] font-medium text-[#FCFBF8] opacity-0 shadow-md transition-opacity duration-150 group-hover/av:opacity-100 z-40"
                        >
                          {label}
                        </div>
                      </div>
                    );
                  })}
                  {document.shares.length > 3 && (
                    <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#EFECE4] text-[10.5px] font-semibold text-[#57534E] ring-2 ring-[#FCFBF8]">
                      +{document.shares.length - 3}
                    </span>
                  )}
                </>
              );
            })()}
          </div>

          {/* Primary Terracotta Share CTA */}
          <button
            type="button"
            onClick={onOpenShare}
            className="inline-flex h-[34px] items-center gap-2 rounded-lg bg-[#C45335] px-3.5 text-[13px] font-medium text-[#FCFBF8] shadow-[0_1px_2px_rgba(26,25,24,0.12)] hover:bg-[#A94328] transition-all duration-150 active:scale-[0.98] cursor-pointer"
          >
            <Share2 className="h-3.5 w-3.5" />
            <span>Share</span>
            {document.shares.length > 0 && (
              <span className="rounded-md bg-white/20 px-1.5 py-0.2 font-mono text-[11px] text-[#FCFBF8]">
                {document.shares.length}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Formatting Toolbar (or calm View-only status bar) */}
      <EditorToolbar editor={editor} readOnly={isViewer} />

      {/* Centered Paper Canvas */}
      <div className="flex-1 overflow-y-auto bg-[#F7F5F0] px-6 py-8 sm:px-10 sm:py-10">
        <div
          key={document.id}
          className="print-canvas doc-paper-enter mx-auto max-w-[780px] min-h-[calc(100vh-210px)] rounded-2xl border border-[#E6E2D8] bg-[#FCFBF8] px-10 py-11 shadow-[0_1px_2px_rgba(26,25,24,0.03),0_16px_40px_-16px_rgba(26,25,24,0.07)] sm:px-16 sm:py-14"
        >
          <h1 className="hidden print:block text-2xl font-bold text-[#1A1918] mb-6">
            {title}
          </h1>
          <div className="ajaia-editor">
            <EditorContent editor={editor} />
          </div>
        </div>
      </div>

      {/* Bottom Status Bar */}
      <footer className="no-print flex h-9 shrink-0 items-center justify-between border-t border-[#E3DFD6] bg-[#FCFBF8] px-6 text-[11.5px] font-mono text-[#8A837A] tabular-nums">
        <div className="flex items-center gap-2.5">
          <span
            className={`inline-flex items-center gap-1.5 font-sans text-[12px] font-medium ${
              wsStatus === 'connected'
                ? 'text-[#2B644D]'
                : wsStatus === 'connecting'
                  ? 'text-[#A94328]'
                  : 'text-[#8A837A]'
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                wsStatus === 'connected'
                  ? 'bg-[#357A5E] animate-pulse'
                  : wsStatus === 'connecting'
                    ? 'bg-[#C45335]'
                    : 'bg-[#8A837A]'
              }`}
            />
            {wsStatus === 'connected'
              ? 'Real-time connected'
              : wsStatus === 'connecting'
                ? 'Connecting live...'
                : 'Auto-sync'}
          </span>
          <span className="text-[#D0C9BC]">·</span>
          <span>
            {counts?.words ?? 0} {counts?.words === 1 ? 'word' : 'words'}
          </span>
          <span className="text-[#D0C9BC]">·</span>
          <span>
            {counts?.characters ?? 0}{' '}
            {counts?.characters === 1 ? 'character' : 'characters'}
          </span>
        </div>
        <div>Last updated {formatTimestamp(document.updated_at)}</div>
      </footer>
    </div>
  );
});
