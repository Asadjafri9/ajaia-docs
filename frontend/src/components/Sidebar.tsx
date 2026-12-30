import { useState } from 'react';
import {
  Check,
  FilePlus2,
  FileText,
  Folder,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import type { DocumentSummary } from '../types';
import { Avatar } from './Avatar';
import { formatTimestamp } from '../utils/formatters';

interface SidebarProps {
  owned: DocumentSummary[];
  shared: DocumentSummary[];
  activeDocId: string | null;
  isLoading: boolean;
  isCreating: boolean;
  isRefreshing?: boolean;
  onSelectDocument: (docId: string) => void;
  onCreateDocument: () => void;
  onOpenUpload: () => void;
  onDeleteDocument: (docId: string) => Promise<void>;
  onRefresh?: () => void;
}

export function Sidebar({
  owned,
  shared,
  activeDocId,
  isLoading,
  isCreating,
  isRefreshing = false,
  onSelectDocument,
  onCreateDocument,
  onOpenUpload,
  onDeleteDocument,
  onRefresh,
}: SidebarProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [spinOnce, setSpinOnce] = useState(false);

  const query = searchQuery.trim().toLowerCase();
  const filteredOwned = owned.filter((doc) =>
    doc.title.toLowerCase().includes(query)
  );
  const filteredShared = shared.filter(
    (doc) =>
      doc.title.toLowerCase().includes(query) ||
      doc.owner.name.toLowerCase().includes(query)
  );

  async function handleConfirmDelete(docId: string) {
    setDeletingId(docId);
    try {
      await onDeleteDocument(docId);
      setConfirmDeleteId(null);
    } finally {
      setDeletingId(null);
    }
  }

  function handleRefreshClick() {
    setSpinOnce(true);
    window.setTimeout(() => setSpinOnce(false), 450);
    onRefresh?.();
  }

  return (
    <aside
      aria-label="Document navigation"
      className="no-print flex h-full w-[272px] shrink-0 flex-col border-r border-[#E3DFD6] bg-[#F7F5F0]"
    >
      {/* Primary Action Row & Search */}
      <div className="p-3.5 space-y-2.5 border-b border-[#E3DFD6]">
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={isCreating}
            onClick={onCreateDocument}
            className="flex-1 h-9 px-3 rounded-lg bg-[#1A1918] hover:bg-[#2C2A28] text-[#FCFBF8] text-[13px] font-medium flex items-center justify-center gap-1.5 whitespace-nowrap transition-all duration-150 active:scale-[0.98] disabled:opacity-60 cursor-pointer"
          >
            <FilePlus2 className="h-[15px] w-[15px] shrink-0" />
            <span>New Document</span>
          </button>
          <button
            type="button"
            onClick={onOpenUpload}
            className="h-9 px-3 rounded-lg bg-[#FCFBF8] hover:bg-[#EFECE4] text-[#1A1918] border border-[#D8D2C6] text-[13px] font-medium flex items-center justify-center gap-1.5 whitespace-nowrap transition-all duration-150 active:scale-[0.98] cursor-pointer"
          >
            <Upload className="h-[15px] w-[15px] text-[#57534E] shrink-0" />
            <span>Import</span>
          </button>
        </div>

        {/* Search & Refresh Row */}
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#8A837A]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter documents..."
              aria-label="Filter documents"
              className="h-9 w-full rounded-lg border border-[#E3DFD6] bg-[#FCFBF8] pl-8 pr-7 text-[13px] text-[#1A1918] placeholder:text-[#8A837A] focus:border-[#C45335] focus:outline-none focus:ring-3 focus:ring-[#C45335]/15 transition-all"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-[#8A837A] hover:text-[#1A1918] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          {onRefresh && (
            <button
              type="button"
              disabled={isRefreshing || isLoading}
              onClick={handleRefreshClick}
              aria-label="Refresh documents"
              title="Sync latest changes"
              className="w-9 h-9 shrink-0 rounded-lg bg-[#FCFBF8] hover:bg-[#EFECE4] border border-[#E3DFD6] text-[#57534E] hover:text-[#1A1918] flex items-center justify-center transition-colors disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${
                  isRefreshing
                    ? 'animate-spin'
                    : spinOnce
                      ? 'animate-spin-once'
                      : ''
                }`}
              />
            </button>
          )}
        </div>
      </div>

      {/* Document Lists */}
      <div className="flex-1 overflow-y-auto px-2.5 py-3.5 space-y-6">
        {isLoading ? (
          <div className="space-y-2 px-1">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-12 rounded-xl bg-[#EFECE4] animate-pulse"
              />
            ))}
          </div>
        ) : (
          <>
            {/* My Documents */}
            <section aria-labelledby="my-docs-heading">
              <div className="flex items-center justify-between px-2 mb-2">
                <h2
                  id="my-docs-heading"
                  className="font-mono text-[11px] font-medium uppercase tracking-[0.1em] text-[#8A837A] flex items-center gap-1.5"
                >
                  <Folder className="h-[13px] w-[13px] text-[#8A837A]" />
                  My Documents
                </h2>
                <span className="font-mono text-[11px] text-[#57534E] bg-[#EAE6DC] px-1.5 py-0.5 rounded-md min-w-[22px] text-center">
                  {filteredOwned.length}
                </span>
              </div>

              {filteredOwned.length === 0 ? (
                <p className="px-2 py-2 text-xs text-[#8A837A]">
                  {query
                    ? 'No owned documents match your filter.'
                    : 'No documents yet. Create or import one.'}
                </p>
              ) : (
                <ul className="space-y-1">
                  {filteredOwned.map((doc) => {
                    const isActive = doc.id === activeDocId;
                    const isConfirming = confirmDeleteId === doc.id;
                    const isDeleting = deletingId === doc.id;

                    return (
                      <li key={doc.id} className="group relative">
                        <div
                          className={`relative overflow-hidden flex items-start gap-2 rounded-xl px-3 py-2.5 transition-all duration-150 ${
                            isActive
                              ? 'bg-[#FCFBF8] border border-[#D8D2C6] shadow-[0_1px_2px_rgba(26,25,24,0.04)] pl-3.5'
                              : 'border border-transparent hover:bg-[#EFECE4]/70'
                          }`}
                        >
                          {isActive && (
                            <span
                              aria-hidden="true"
                              className="absolute left-1 top-2.5 bottom-2.5 w-[3px] rounded-full bg-[#C45335]"
                            />
                          )}

                          <button
                            type="button"
                            onClick={() => onSelectDocument(doc.id)}
                            title={doc.title}
                            className="flex min-w-0 flex-1 items-start gap-2 text-left cursor-pointer"
                          >
                            <FileText
                              className={`mt-0.5 h-[15px] w-[15px] shrink-0 ${
                                isActive ? 'text-[#C45335]' : 'text-[#8A837A]'
                              }`}
                            />
                            <div className="min-w-0 flex-1">
                              <div
                                className={`truncate text-[13.5px] leading-snug ${
                                  isActive
                                    ? 'font-semibold text-[#1A1918]'
                                    : 'font-medium text-[#2E2B28]'
                                }`}
                              >
                                {doc.title}
                              </div>
                              <div className="mt-1 flex flex-wrap items-center gap-2 text-[11.5px] text-[#8A837A]">
                                <span>{formatTimestamp(doc.updated_at)}</span>
                                {doc.share_count > 0 && (
                                  <span className="inline-flex items-center gap-1 rounded bg-[#EFECE4] px-1.5 py-0.5 font-mono text-[10.5px] text-[#57534E]">
                                    <Users className="h-2.5 w-2.5" />
                                    {doc.share_count}
                                  </span>
                                )}
                                {doc.source_filename && (
                                  <span className="rounded bg-[#EFECE4] px-1.5 py-0.5 font-mono text-[10.5px] text-[#57534E] truncate max-w-[100px]">
                                    {doc.source_filename}
                                  </span>
                                )}
                              </div>
                            </div>
                          </button>

                          {isConfirming ? (
                            <div className="flex items-center gap-1 shrink-0 pt-0.5">
                              <button
                                type="button"
                                disabled={isDeleting}
                                onClick={() => handleConfirmDelete(doc.id)}
                                aria-label={`Confirm delete ${doc.title}`}
                                className="rounded p-1 text-[#A94328] hover:bg-[#F9EBE6] cursor-pointer"
                                title="Confirm delete"
                              >
                                <Check className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={isDeleting}
                                onClick={() => setConfirmDeleteId(null)}
                                aria-label="Cancel delete"
                                className="rounded p-1 text-[#57534E] hover:bg-[#EFECE4] cursor-pointer"
                                title="Cancel"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(doc.id)}
                              aria-label={`Delete ${doc.title}`}
                              className="opacity-0 group-hover:opacity-100 focus:opacity-100 rounded p-1 text-[#8A837A] hover:text-[#A94328] hover:bg-[#F9EBE6] transition-opacity shrink-0 cursor-pointer"
                              title="Delete document"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            {/* Shared with me */}
            <section aria-labelledby="shared-docs-heading">
              <div className="flex items-center justify-between px-2 mb-2">
                <h2
                  id="shared-docs-heading"
                  className="font-mono text-[11px] font-medium uppercase tracking-[0.1em] text-[#8A837A] flex items-center gap-1.5"
                >
                  <Users className="h-[13px] w-[13px] text-[#8A837A]" />
                  Shared with me
                </h2>
                <span className="font-mono text-[11px] text-[#57534E] bg-[#EAE6DC] px-1.5 py-0.5 rounded-md min-w-[22px] text-center">
                  {filteredShared.length}
                </span>
              </div>

              {filteredShared.length === 0 ? (
                <p className="px-2 py-2 text-xs text-[#8A837A]">
                  {query
                    ? 'No shared documents match your filter.'
                    : 'Nothing shared with you yet.'}
                </p>
              ) : (
                <ul className="space-y-1">
                  {filteredShared.map((doc) => {
                    const isActive = doc.id === activeDocId;
                    const isEditor = doc.access_role === 'editor';

                    return (
                      <li key={doc.id}>
                        <button
                          type="button"
                          onClick={() => onSelectDocument(doc.id)}
                          title={doc.title}
                          className={`relative overflow-hidden w-full flex items-start gap-2.5 rounded-xl px-3 py-2.5 text-left transition-all duration-150 cursor-pointer ${
                            isActive
                              ? 'bg-[#FCFBF8] border border-[#D8D2C6] shadow-[0_1px_2px_rgba(26,25,24,0.04)] pl-3.5'
                              : 'border border-transparent hover:bg-[#EFECE4]/70'
                          }`}
                        >
                          {isActive && (
                            <span
                              aria-hidden="true"
                              className="absolute left-1 top-2.5 bottom-2.5 w-[3px] rounded-full bg-[#C45335]"
                            />
                          )}
                          <div className="mt-0.5">
                            <Avatar
                              name={doc.owner.name}
                              color={doc.owner.avatar_color}
                              size="sidebar"
                            />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div
                              className={`truncate text-[13.5px] leading-snug ${
                                isActive
                                  ? 'font-semibold text-[#1A1918]'
                                  : 'font-medium text-[#2E2B28]'
                              }`}
                            >
                              {doc.title}
                            </div>
                            <div className="mt-1.5 flex items-center justify-between gap-2">
                              <span className="truncate text-[11.5px] text-[#8A837A]">
                                {doc.owner.name}
                              </span>
                              <span
                                className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[10.5px] ${
                                  isEditor
                                    ? 'bg-[#EAF2EE] text-[#2B644D] border border-[#CBE0D6]'
                                    : 'bg-[#EFECE4] text-[#57534E] border border-[#DDD7CB]'
                                }`}
                              >
                                {isEditor ? 'Editor' : 'View only'}
                              </span>
                            </div>
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </>
        )}
      </div>
    </aside>
  );
}
