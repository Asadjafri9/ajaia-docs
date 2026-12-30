import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronDown,
  FilePlus2,
  FileText,
  FileUp,
  Loader2,
  LogOut,
  Menu,
  X,
} from 'lucide-react';
import { apiClient } from './api/client';
import {
  WorkspaceSocketClient,
  type WsConnectionState,
  type WsServerMessage,
} from './api/ws';
import { AuthProvider, useAuth } from './context/AuthContext';
import type { DocumentDetail, DocumentSummary, ShareItem, User } from './types';
import { Avatar } from './components/Avatar';
import { BrandMark } from './components/BrandMark';
import { LoginModal } from './components/LoginModal';
import { Sidebar } from './components/Sidebar';
import {
  DocumentEditor,
  type DocumentEditorHandle,
  type LiveDraftUpdate,
} from './components/DocumentEditor';
import { UploadModal } from './components/UploadModal';
import { ShareModal } from './components/ShareModal';

function WorkspaceApp() {
  const {
    user,
    workspaceUsers,
    isLoading: authLoading,
    switchUser,
    logout,
    refreshUsers,
  } = useAuth();

  const [ownedDocs, setOwnedDocs] = useState<DocumentSummary[]>([]);
  const [sharedDocs, setSharedDocs] = useState<DocumentSummary[]>([]);
  const [activeDoc, setActiveDoc] = useState<DocumentDetail | null>(null);
  const [isListLoading, setIsListLoading] = useState(false);
  const [isDocLoading, setIsDocLoading] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);

  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  const [wsStatus, setWsStatus] = useState<WsConnectionState>('disconnected');
  const [activeCollaborators, setActiveCollaborators] = useState<User[]>([]);
  const [typingUsers, setTypingUsers] = useState<User[]>([]);
  const [liveDraft, setLiveDraft] = useState<LiveDraftUpdate | null>(null);

  const editorRef = useRef<DocumentEditorHandle | null>(null);
  const switcherRef = useRef<HTMLDivElement | null>(null);
  const activeDocRef = useRef<DocumentDetail | null>(null);
  const isSyncingRef = useRef(false);
  const wsClientRef = useRef<WorkspaceSocketClient | null>(null);
  const typingTimeoutsRef = useRef<Map<string, number>>(new Map());
  const liveDraftSeqRef = useRef(0);
  activeDocRef.current = activeDoc;

  const loadDocumentList = useCallback(async (preferredDocId?: string | null) => {
    setIsListLoading(true);
    setWorkspaceError(null);
    try {
      const list = await apiClient.listDocuments();
      setOwnedDocs(list.owned);
      setSharedDocs(list.shared);

      const allDocs = [...list.owned, ...list.shared];
      const nextId =
        preferredDocId && allDocs.some((d) => d.id === preferredDocId)
          ? preferredDocId
          : allDocs[0]?.id ?? null;

      if (nextId) {
        setIsDocLoading(true);
        try {
          const detail = await apiClient.getDocument(nextId);
          setActiveDoc(detail);
        } finally {
          setIsDocLoading(false);
        }
      } else {
        setActiveDoc(null);
      }
    } catch (err) {
      setWorkspaceError(
        err instanceof Error ? err.message : 'Failed to load workspace documents.'
      );
    } finally {
      setIsListLoading(false);
    }
  }, []);

  // Load documents whenever active user changes
  useEffect(() => {
    if (!user) {
      setOwnedDocs([]);
      setSharedDocs([]);
      setActiveDoc(null);
      setShareModalOpen(false);
      setUploadModalOpen(false);
      return;
    }
    void loadDocumentList(null);
  }, [user?.id, loadDocumentList]);

  const syncWorkspace = useCallback(
    async (manual = false) => {
      if (!user || isSyncingRef.current) return;
      isSyncingRef.current = true;
      if (manual) setIsRefreshing(true);

      try {
        const list = await apiClient.listDocuments();
        setOwnedDocs(list.owned);
        setSharedDocs(list.shared);

        const allDocs = [...list.owned, ...list.shared];
        const current = activeDocRef.current;

        if (current) {
          const summary = allDocs.find((d) => d.id === current.id);
          if (!summary) {
            setShareModalOpen(false);
            if (allDocs[0]) {
              const fallback = await apiClient.getDocument(allDocs[0].id);
              setActiveDoc(fallback);
            } else {
              setActiveDoc(null);
            }
          } else if (!editorRef.current?.hasPendingChanges()) {
            const changed =
              manual ||
              summary.updated_at !== current.updated_at ||
              summary.title !== current.title ||
              summary.share_count !== current.shares.length ||
              summary.access_role !== current.access_role;

            if (changed) {
              const fresh = await apiClient.getDocument(current.id);
              setActiveDoc((prev) => (prev?.id === fresh.id ? fresh : prev));
            }
          }
        } else if (allDocs[0]) {
          const fresh = await apiClient.getDocument(allDocs[0].id);
          setActiveDoc(fresh);
        }
      } catch (err) {
        if (manual) {
          setWorkspaceError(
            err instanceof Error ? err.message : 'Failed to sync workspace.'
          );
        }
      } finally {
        isSyncingRef.current = false;
        if (manual) setIsRefreshing(false);
      }
    },
    [user]
  );

  // Auto-sync on window focus, tab visibility, and periodic interval fallback
  useEffect(() => {
    if (!user) return;

    function handleFocus() {
      void syncWorkspace(false);
    }

    function handleVisibilityChange() {
      if (document.visibilityState === 'visible') {
        void syncWorkspace(false);
      }
    }

    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void syncWorkspace(false);
      }
    }, 10000);

    return () => {
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.clearInterval(intervalId);
    };
  }, [user, syncWorkspace]);

  // Real-time WebSocket connection for instant presence, typing, live edits, and share sync
  useEffect(() => {
    if (!user) {
      wsClientRef.current?.disconnect();
      wsClientRef.current = null;
      setWsStatus('disconnected');
      setActiveCollaborators([]);
      setTypingUsers([]);
      setLiveDraft(null);
      return;
    }

    const clearTypingForUser = (userId: string) => {
      const existing = typingTimeoutsRef.current.get(userId);
      if (existing !== undefined) {
        window.clearTimeout(existing);
        typingTimeoutsRef.current.delete(userId);
      }
      setTypingUsers((prev) => prev.filter((u) => u.id !== userId));
    };

    const handleWsMessage = (msg: WsServerMessage) => {
      if (msg.type === 'connected') {
        const currentId = activeDocRef.current?.id ?? null;
        if (currentId) {
          wsClientRef.current?.send({
            type: 'join_document',
            document_id: currentId,
          });
        }
        return;
      }

      if (msg.type === 'presence_update') {
        if (msg.document_id === activeDocRef.current?.id) {
          setActiveCollaborators(msg.active_users);
        }
        return;
      }

      if (msg.type === 'typing') {
        if (msg.document_id !== activeDocRef.current?.id) return;
        if (!msg.is_typing) {
          clearTypingForUser(msg.user.id);
          return;
        }
        setTypingUsers((prev) =>
          prev.some((u) => u.id === msg.user.id) ? prev : [...prev, msg.user]
        );
        const existing = typingTimeoutsRef.current.get(msg.user.id);
        if (existing !== undefined) {
          window.clearTimeout(existing);
        }
        const timer = window.setTimeout(() => {
          clearTypingForUser(msg.user.id);
        }, 2500);
        typingTimeoutsRef.current.set(msg.user.id, timer);
        return;
      }

      if (msg.type === 'live_edit') {
        if (msg.document_id === activeDocRef.current?.id) {
          liveDraftSeqRef.current += 1;
          setLiveDraft({
            document_id: msg.document_id,
            title: msg.title,
            content_html: msg.content_html,
            seq: liveDraftSeqRef.current,
          });
        }
        if (msg.title !== undefined) {
          const nextTitle = msg.title;
          setOwnedDocs((prev) =>
            prev.map((d) =>
              d.id === msg.document_id ? { ...d, title: nextTitle } : d
            )
          );
          setSharedDocs((prev) =>
            prev.map((d) =>
              d.id === msg.document_id ? { ...d, title: nextTitle } : d
            )
          );
        }
        return;
      }

      if (msg.type === 'doc_updated') {
        setOwnedDocs((prev) =>
          prev.map((d) =>
            d.id === msg.document_id
              ? { ...d, title: msg.title, updated_at: msg.updated_at }
              : d
          )
        );
        setSharedDocs((prev) =>
          prev.map((d) =>
            d.id === msg.document_id
              ? { ...d, title: msg.title, updated_at: msg.updated_at }
              : d
          )
        );
        const current = activeDocRef.current;
        if (
          current &&
          current.id === msg.document_id &&
          !editorRef.current?.hasPendingChanges()
        ) {
          setActiveDoc((prev) =>
            prev && prev.id === msg.document_id
              ? {
                  ...prev,
                  title: msg.title,
                  content_html: msg.content_html,
                  updated_at: msg.updated_at,
                }
              : prev
          );
        }
        return;
      }

      if (
        msg.type === 'doc_deleted' ||
        msg.type === 'shares_updated' ||
        msg.type === 'workspace_changed'
      ) {
        void syncWorkspace(false);
      }
    };

    const client = new WorkspaceSocketClient({
      onStateChange: setWsStatus,
      onMessage: handleWsMessage,
    });
    wsClientRef.current = client;
    client.connect();

    return () => {
      for (const timer of typingTimeoutsRef.current.values()) {
        window.clearTimeout(timer);
      }
      typingTimeoutsRef.current.clear();
      client.disconnect();
      if (wsClientRef.current === client) {
        wsClientRef.current = null;
      }
    };
  }, [user?.id, syncWorkspace]);

  // Announce active document room membership over WebSocket when switching docs
  useEffect(() => {
    setActiveCollaborators([]);
    setTypingUsers([]);
    setLiveDraft(null);
    if (wsStatus === 'connected') {
      wsClientRef.current?.send({
        type: 'join_document',
        document_id: activeDoc?.id ?? null,
      });
    }
  }, [activeDoc?.id, wsStatus]);

  const handleSendLiveEdit = useCallback(
    (payload: { title?: string; content_html?: string }) => {
      const docId = activeDocRef.current?.id;
      if (!docId) return;
      wsClientRef.current?.send({
        type: 'live_edit',
        document_id: docId,
        ...payload,
      });
    },
    []
  );

  const handleSendTyping = useCallback((isTyping: boolean) => {
    const docId = activeDocRef.current?.id;
    if (!docId) return;
    wsClientRef.current?.send({
      type: 'typing',
      document_id: docId,
      is_typing: isTyping,
    });
  }, []);

  // Close account switcher dropdown on outside click
  useEffect(() => {
    if (!switcherOpen) return;
    function handleOutsideClick(e: MouseEvent) {
      if (
        switcherRef.current &&
        !switcherRef.current.contains(e.target as Node)
      ) {
        setSwitcherOpen(false);
      }
    }
    window.addEventListener('mousedown', handleOutsideClick);
    return () => window.removeEventListener('mousedown', handleOutsideClick);
  }, [switcherOpen]);

  const handleSelectDocument = useCallback(
    async (docId: string) => {
      setMobileSidebarOpen(false);
      if (activeDoc?.id === docId) {
        if (!editorRef.current?.hasPendingChanges()) {
          try {
            const fresh = await apiClient.getDocument(docId);
            setActiveDoc((prev) => (prev?.id === fresh.id ? fresh : prev));
          } catch {
            // ignore silent refresh error on re-selecting active doc
          }
        }
        return;
      }

      try {
        await editorRef.current?.flushPendingSave();
      } catch {
        // Proceed with switch even if flush encountered a transient error
      }

      setIsDocLoading(true);
      setWorkspaceError(null);
      try {
        const detail = await apiClient.getDocument(docId);
        setActiveDoc(detail);
      } catch (err) {
        setWorkspaceError(
          err instanceof Error ? err.message : 'Failed to open document.'
        );
      } finally {
        setIsDocLoading(false);
      }
    },
    [activeDoc?.id]
  );

  const handleCreateDocument = useCallback(async () => {
    setMobileSidebarOpen(false);
    try {
      await editorRef.current?.flushPendingSave();
    } catch {
      // ignore
    }

    setIsCreating(true);
    setWorkspaceError(null);
    try {
      const created = await apiClient.createDocument({
        title: 'Untitled Document',
        content_html: '<p></p>',
      });
      const summary: DocumentSummary = {
        id: created.id,
        title: created.title,
        owner: created.owner,
        access_role: created.access_role,
        source_filename: created.source_filename,
        share_count: created.shares.length,
        created_at: created.created_at,
        updated_at: created.updated_at,
      };
      setOwnedDocs((prev) => [summary, ...prev]);
      setActiveDoc(created);
    } catch (err) {
      setWorkspaceError(
        err instanceof Error ? err.message : 'Failed to create document.'
      );
    } finally {
      setIsCreating(false);
    }
  }, []);

  const handleSaveDocument = useCallback(
    async (
      docId: string,
      payload: { title?: string; content_html?: string }
    ): Promise<DocumentDetail> => {
      const updated = await apiClient.updateDocument(docId, payload);
      setActiveDoc((prev) => (prev?.id === docId ? updated : prev));
      setOwnedDocs((prev) =>
        prev.map((d) =>
          d.id === docId
            ? {
                ...d,
                title: updated.title,
                updated_at: updated.updated_at,
                share_count: updated.shares.length,
              }
            : d
        )
      );
      setSharedDocs((prev) =>
        prev.map((d) =>
          d.id === docId
            ? {
                ...d,
                title: updated.title,
                updated_at: updated.updated_at,
                share_count: updated.shares.length,
              }
            : d
        )
      );
      return updated;
    },
    []
  );

  const handleDeleteDocument = useCallback(
    async (docId: string) => {
      setWorkspaceError(null);
      try {
        await apiClient.deleteDocument(docId);
        const remainingOwned = ownedDocs.filter((d) => d.id !== docId);
        setOwnedDocs(remainingOwned);

        if (activeDoc?.id === docId) {
          const fallbackId = remainingOwned[0]?.id ?? sharedDocs[0]?.id ?? null;
          if (fallbackId) {
            const detail = await apiClient.getDocument(fallbackId);
            setActiveDoc(detail);
          } else {
            setActiveDoc(null);
          }
        }
      } catch (err) {
        setWorkspaceError(
          err instanceof Error ? err.message : 'Failed to delete document.'
        );
      }
    },
    [activeDoc?.id, ownedDocs, sharedDocs]
  );

  const handleUploadedDocument = useCallback(async (doc: DocumentDetail) => {
    try {
      await editorRef.current?.flushPendingSave();
    } catch {
      // ignore flush failure when opening newly uploaded doc
    }
    const summary: DocumentSummary = {
      id: doc.id,
      title: doc.title,
      owner: doc.owner,
      access_role: doc.access_role,
      source_filename: doc.source_filename,
      share_count: doc.shares.length,
      created_at: doc.created_at,
      updated_at: doc.updated_at,
    };
    setOwnedDocs((prev) => [summary, ...prev]);
    setActiveDoc(doc);
  }, []);

  const handleSharesChanged = useCallback(
    (shares: ShareItem[]) => {
      if (!activeDoc) return;
      const updatedDoc: DocumentDetail = { ...activeDoc, shares };
      setActiveDoc(updatedDoc);
      setOwnedDocs((prev) =>
        prev.map((d) =>
          d.id === activeDoc.id ? { ...d, share_count: shares.length } : d
        )
      );
    },
    [activeDoc]
  );

  const handleSwitchAccount = useCallback(
    async (email: string) => {
      setSwitcherOpen(false);
      if (user && email.toLowerCase() === user.email.toLowerCase()) {
        return;
      }
      try {
        await editorRef.current?.flushPendingSave();
      } catch {
        // ignore
      }
      await switchUser(email);
    },
    [switchUser, user]
  );

  const handleLogout = useCallback(async () => {
    setSwitcherOpen(false);
    try {
      await editorRef.current?.flushPendingSave();
    } catch {
      // ignore flush failure on sign out
    }
    logout();
  }, [logout]);

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F7F5F0]">
        <div className="flex items-center gap-2.5 text-sm text-[#57534E]">
          <Loader2 className="h-5 w-5 animate-spin text-[#C45335]" />
          Loading Ajaia Docs...
        </div>
      </div>
    );
  }

  if (!user) {
    return <LoginModal />;
  }

  return (
    <div className="flex h-screen flex-col bg-[#F7F5F0] overflow-hidden">
      {/* Top Navigation Bar */}
      <header className="no-print flex h-14 shrink-0 items-center justify-between border-b border-[#E3DFD6] bg-[#FCFBF8] px-5 z-20">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setMobileSidebarOpen((prev) => !prev)}
            aria-label="Toggle document sidebar"
            className="lg:hidden rounded-lg p-1.5 text-[#57534E] hover:bg-[#EFECE4] cursor-pointer"
          >
            {mobileSidebarOpen ? (
              <X className="h-5 w-5" />
            ) : (
              <Menu className="h-5 w-5" />
            )}
          </button>

          <div className="flex items-center gap-2.5">
            <BrandMark size="sm" />
            <span className="font-display text-[15px] font-bold tracking-tight text-[#1A1918]">
              Ajaia Docs
            </span>
          </div>
        </div>

        {/* Quick Account Switcher */}
        <div className="relative" ref={switcherRef}>
          <button
            type="button"
            onClick={() => setSwitcherOpen((prev) => !prev)}
            aria-expanded={switcherOpen}
            aria-label="Quick switch account"
            className="flex h-10 items-center gap-2.5 rounded-full border border-[#E3DFD6] bg-[#F7F5F0] pl-1.5 pr-3 hover:bg-[#EFECE4] transition-all duration-150 cursor-pointer"
          >
            <Avatar name={user.name} color={user.avatar_color} size="sm" />
            <div className="hidden sm:block text-left">
              <div className="text-[13px] font-semibold text-[#1A1918] leading-none">
                {user.name}
              </div>
              <div className="text-[11px] text-[#8A837A] leading-none mt-0.5">
                Switch account
              </div>
            </div>
            <ChevronDown
              className={`h-3.5 w-3.5 text-[#8A837A] transition-transform duration-150 ${
                switcherOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          {switcherOpen && (
            <div className="popover-enter absolute right-0 mt-1.5 w-64 rounded-xl border border-[#E3DFD6] bg-[#FCFBF8] p-1.5 shadow-[0_12px_32px_-8px_rgba(26,25,24,0.12)] z-40">
              <div className="px-2.5 py-1.5 border-b border-[#E3DFD6]">
                <div className="font-mono text-[10px] font-medium uppercase tracking-[0.08em] text-[#8A837A]">
                  Quick Switch Account
                </div>
              </div>
              <div className="max-h-60 overflow-y-auto py-1 space-y-0.5">
                {workspaceUsers
                  .filter(
                    (account) =>
                      !account.auth_provider || account.auth_provider === 'demo'
                  )
                  .map((account) => {
                    const isCurrent = account.id === user.id;
                    return (
                      <button
                        key={account.id}
                        type="button"
                        onClick={() => void handleSwitchAccount(account.email)}
                        className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs transition-colors cursor-pointer ${
                          isCurrent ? 'bg-[#F9EBE6]/70' : 'hover:bg-[#EFECE4]/70'
                        }`}
                      >
                        <Avatar
                          name={account.name}
                          color={account.avatar_color}
                          size="sm"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="font-semibold text-[#1A1918] truncate">
                            {account.name}
                          </div>
                          <div className="font-mono text-[10.5px] text-[#8A837A] truncate">
                            {account.email}
                          </div>
                        </div>
                        {isCurrent && (
                          <Check className="h-4 w-4 text-[#C45335] shrink-0" />
                        )}
                      </button>
                    );
                  })}
              </div>
              <div className="border-t border-[#E3DFD6] pt-1 mt-1">
                <button
                  type="button"
                  onClick={() => void handleLogout()}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[#A94328] hover:bg-[#F9EBE6] cursor-pointer"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Sign out
                </button>
              </div>
            </div>
          )}
        </div>
      </header>

      {/* Error Toast Notification */}
      {workspaceError && (
        <div
          role="alert"
          className="no-print fixed bottom-5 right-5 z-50 flex max-w-md items-center gap-3 rounded-xl border border-[#33302D] bg-[#1A1918] px-4 py-3 text-xs text-[#FCFBF8] shadow-lg modal-enter"
        >
          <AlertCircle className="h-4 w-4 text-[#C45335] shrink-0" />
          <span className="flex-1">{workspaceError}</span>
          <button
            type="button"
            onClick={() => setWorkspaceError(null)}
            aria-label="Dismiss error"
            className="rounded p-1 text-[#A8A29E] hover:bg-[#242220] hover:text-[#FCFBF8] cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Main Split View */}
      <div className="relative flex flex-1 min-h-0 overflow-hidden">
        {/* Desktop Sidebar */}
        <div className="hidden lg:flex h-full">
          <Sidebar
            owned={ownedDocs}
            shared={sharedDocs}
            activeDocId={activeDoc?.id ?? null}
            isLoading={isListLoading}
            isCreating={isCreating}
            isRefreshing={isRefreshing}
            onSelectDocument={(id) => void handleSelectDocument(id)}
            onCreateDocument={() => void handleCreateDocument()}
            onOpenUpload={() => setUploadModalOpen(true)}
            onDeleteDocument={handleDeleteDocument}
            onRefresh={() => void syncWorkspace(true)}
          />
        </div>

        {/* Mobile Sidebar Drawer */}
        {mobileSidebarOpen && (
          <div className="fixed inset-0 z-30 flex lg:hidden">
            <div
              className="fixed inset-0 bg-[#1A1918]/35 backdrop-blur-[2px]"
              onClick={() => setMobileSidebarOpen(false)}
            />
            <div className="relative z-40 flex h-full">
              <Sidebar
                owned={ownedDocs}
                shared={sharedDocs}
                activeDocId={activeDoc?.id ?? null}
                isLoading={isListLoading}
                isCreating={isCreating}
                isRefreshing={isRefreshing}
                onSelectDocument={(id) => void handleSelectDocument(id)}
                onCreateDocument={() => void handleCreateDocument()}
                onOpenUpload={() => {
                  setMobileSidebarOpen(false);
                  setUploadModalOpen(true);
                }}
                onDeleteDocument={handleDeleteDocument}
                onRefresh={() => void syncWorkspace(true)}
              />
            </div>
          </div>
        )}

        {/* Editor Area */}
        {isDocLoading ? (
          <div className="flex flex-1 items-center justify-center bg-[#F7F5F0]">
            <div className="flex items-center gap-2 text-sm text-[#57534E]">
              <Loader2 className="h-5 w-5 animate-spin text-[#C45335]" />
              Opening document...
            </div>
          </div>
        ) : activeDoc ? (
          <DocumentEditor
            key={activeDoc.id}
            ref={editorRef}
            document={activeDoc}
            onSave={handleSaveDocument}
            onOpenShare={() => setShareModalOpen(true)}
            wsStatus={wsStatus}
            liveCollaborators={activeCollaborators}
            typingUsers={typingUsers}
            liveDraft={liveDraft}
            onSendLiveEdit={handleSendLiveEdit}
            onSendTyping={handleSendTyping}
          />
        ) : (
          <div className="flex flex-1 items-center justify-center bg-[#F7F5F0] p-6">
            <div className="max-w-md text-center space-y-4">
              <div className="mx-auto h-12 w-12 rounded-2xl border border-[#E3DFD6] bg-[#EFECE4] text-[#1A1918] flex items-center justify-center">
                <FileText className="h-6 w-6" />
              </div>
              <div>
                <h2 className="font-display text-lg font-semibold text-[#1A1918]">
                  No document selected
                </h2>
                <p className="mt-1 text-sm text-[#57534E]">
                  Create a fresh document or import a <code>.txt</code>,{' '}
                  <code>.md</code>, or <code>.docx</code> file to start editing.
                </p>
              </div>
              <div className="flex items-center justify-center gap-2.5">
                <button
                  type="button"
                  disabled={isCreating}
                  onClick={() => void handleCreateDocument()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#C45335] px-4 py-2 text-xs font-semibold text-[#FCFBF8] hover:bg-[#A94328] cursor-pointer"
                >
                  <FilePlus2 className="h-4 w-4" />
                  New Document
                </button>
                <button
                  type="button"
                  onClick={() => setUploadModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#D0C9BC] bg-[#FCFBF8] px-4 py-2 text-xs font-semibold text-[#1A1918] hover:bg-[#EFECE4] cursor-pointer"
                >
                  <FileUp className="h-4 w-4" />
                  Import File
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Modals */}
      <UploadModal
        isOpen={uploadModalOpen}
        onClose={() => setUploadModalOpen(false)}
        onUploaded={(doc) => void handleUploadedDocument(doc)}
      />

      {activeDoc && (
        <ShareModal
          isOpen={shareModalOpen}
          document={activeDoc}
          workspaceUsers={workspaceUsers}
          onClose={() => setShareModalOpen(false)}
          onSharesChanged={handleSharesChanged}
          onRefreshUsers={refreshUsers}
        />
      )}
    </div>
  );
}

export function App() {
  return (
    <AuthProvider>
      <WorkspaceApp />
    </AuthProvider>
  );
}

export default App;
