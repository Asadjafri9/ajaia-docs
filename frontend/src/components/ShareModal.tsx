import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { apiClient } from '../api/client';
import type { DocumentDetail, ShareItem, SharePermission, User } from '../types';
import { Avatar } from './Avatar';

interface ShareModalProps {
  isOpen: boolean;
  document: DocumentDetail;
  workspaceUsers: User[];
  onClose: () => void;
  onSharesChanged: (shares: ShareItem[]) => void;
  onRefreshUsers?: () => Promise<void>;
}

export function ShareModal({
  isOpen,
  document,
  workspaceUsers,
  onClose,
  onSharesChanged,
  onRefreshUsers,
}: ShareModalProps) {
  const [email, setEmail] = useState('');
  const [permission, setPermission] = useState<SharePermission>('editor');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [updatingShareId, setUpdatingShareId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  useEffect(() => {
    setFeedback(null);
    setEmail('');
    setPermission('editor');
  }, [isOpen, document.id]);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;

    async function syncLatestShares() {
      try {
        await onRefreshUsers?.();
        const latestShares = await apiClient.listShares(document.id);
        if (active && Array.isArray(latestShares)) {
          onSharesChanged(latestShares);
        }
      } catch {
        // Non-fatal: keep existing share state if background refresh fails
      }
    }

    void syncLatestShares();
    return () => {
      active = false;
    };
  }, [isOpen, document.id, onRefreshUsers, onSharesChanged]);

  useEffect(() => {
    if (!isOpen) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape' && !isSubmitting && !updatingShareId) {
        onClose();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isSubmitting, updatingShareId, onClose]);

  if (!isOpen) return null;

  const isOwner = document.access_role === 'owner';
  const sharedUserIds = new Set(document.shares.map((s) => s.user.id));
  const quickSuggestions = workspaceUsers.filter(
    (u) => u.id !== document.owner.id && !sharedUserIds.has(u.id)
  );

  async function handleAddShare(e: FormEvent) {
    e.preventDefault();
    const targetEmail = email.trim();
    if (!targetEmail) {
      setFeedback({
        type: 'error',
        message: 'Please enter or select a teammate email.',
      });
      return;
    }

    setFeedback(null);
    setIsSubmitting(true);
    try {
      const created = await apiClient.upsertShare(
        document.id,
        targetEmail,
        permission
      );
      const existingIdx = document.shares.findIndex(
        (s) => s.user.id === created.user.id
      );
      const nextShares =
        existingIdx >= 0
          ? document.shares.map((s, idx) => (idx === existingIdx ? created : s))
          : [...document.shares, created];
      onSharesChanged(nextShares);
      setEmail('');
      setFeedback({
        type: 'success',
        message: `Shared with ${created.user.name} (${
          created.permission === 'editor' ? 'Can edit' : 'Can view'
        }).`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof Error ? err.message : 'Unable to update sharing.',
      });
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handlePermissionChange(
    share: ShareItem,
    nextPerm: SharePermission
  ) {
    if (share.permission === nextPerm) return;
    setFeedback(null);
    setUpdatingShareId(share.id);
    try {
      const updated = await apiClient.upsertShare(
        document.id,
        share.user.email,
        nextPerm
      );
      const nextShares = document.shares.map((s) =>
        s.id === share.id ? updated : s
      );
      onSharesChanged(nextShares);
      setFeedback({
        type: 'success',
        message: `Updated ${share.user.name} to ${
          nextPerm === 'editor' ? 'Can edit' : 'Can view'
        }.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof Error ? err.message : 'Failed to update permission.',
      });
    } finally {
      setUpdatingShareId(null);
    }
  }

  async function handleRevoke(share: ShareItem) {
    setFeedback(null);
    setUpdatingShareId(share.id);
    try {
      await apiClient.revokeShare(document.id, share.id);
      const nextShares = document.shares.filter((s) => s.id !== share.id);
      onSharesChanged(nextShares);
      setFeedback({
        type: 'success',
        message: `Removed access for ${share.user.name}.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to remove access.',
      });
    } finally {
      setUpdatingShareId(null);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A1918]/35 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSubmitting && !updatingShareId) {
          onClose();
        }
      }}
    >
      <div className="modal-enter w-full max-w-lg rounded-2xl bg-[#FCFBF8] shadow-[0_20px_50px_-12px_rgba(26,25,24,0.22)] border border-[#E3DFD6] overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E3DFD6]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-8 w-8 rounded-lg bg-[#F9EBE6] text-[#C45335] flex items-center justify-center shrink-0">
              <Users className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h2
                id="share-modal-title"
                className="font-display text-base font-semibold text-[#1A1918] truncate"
              >
                Share &ldquo;{document.title}&rdquo;
              </h2>
              <p className="text-xs text-[#57534E]">
                Manage who can view or edit this document
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share modal"
            className="rounded-lg p-1.5 text-[#8A837A] hover:bg-[#EFECE4] hover:text-[#1A1918] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {feedback && (
            <div
              role="status"
              className={`flex items-start gap-2 rounded-lg border px-3.5 py-2.5 text-xs ${
                feedback.type === 'success'
                  ? 'border-[#CBE0D6] bg-[#EAF2EE] text-[#2B644D]'
                  : 'border-[#C45335]/30 bg-[#F9EBE6] text-[#A94328]'
              }`}
            >
              {feedback.type === 'success' ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              )}
              <span>{feedback.message}</span>
            </div>
          )}

          {isOwner ? (
            <form onSubmit={handleAddShare} className="space-y-3">
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Enter teammate email (e.g. bob@ajaia.io)"
                  aria-label="Collaborator email"
                  className="flex-1 rounded-lg border border-[#D0C9BC] bg-[#F7F5F0]/60 px-3 py-2 text-sm text-[#1A1918] placeholder:text-[#8A837A] focus:border-[#C45335] focus:bg-[#FCFBF8] focus:outline-none focus:ring-3 focus:ring-[#C45335]/15"
                />
                <select
                  value={permission}
                  onChange={(e) =>
                    setPermission(e.target.value as SharePermission)
                  }
                  aria-label="Collaborator permission"
                  className="rounded-lg border border-[#D0C9BC] bg-[#FCFBF8] px-3 py-2 text-sm text-[#1A1918] focus:border-[#C45335] focus:outline-none"
                >
                  <option value="editor">Can edit</option>
                  <option value="viewer">Can view</option>
                </select>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#C45335] px-4 py-2 text-sm font-semibold text-[#FCFBF8] hover:bg-[#A94328] disabled:opacity-60 cursor-pointer shrink-0"
                >
                  {isSubmitting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <UserPlus className="h-4 w-4" />
                  )}
                  Share
                </button>
              </div>

              {quickSuggestions.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-[#8A837A] mr-1">
                    Quick add:
                  </span>
                  {quickSuggestions.map((u) => (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => setEmail(u.email)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[#E3DFD6] bg-[#F7F5F0] px-2.5 py-1 text-xs text-[#1A1918] hover:border-[#C45335] hover:bg-[#F9EBE6] cursor-pointer"
                    >
                      <Avatar
                        name={u.name}
                        color={u.avatar_color}
                        size="xs"
                      />
                      {u.name}
                    </button>
                  ))}
                </div>
              )}
            </form>
          ) : (
            <div className="rounded-lg border border-[#E3DFD6] bg-[#F7F5F0] px-3.5 py-2.5 text-xs text-[#57534E]">
              Only the document owner ({document.owner.name}) can add or modify
              collaborator permissions.
            </div>
          )}

          {/* People with access */}
          <div className="space-y-2">
            <h3 className="font-mono text-[11px] font-medium uppercase tracking-[0.08em] text-[#8A837A]">
              People with access
            </h3>
            <ul className="divide-y divide-[#E3DFD6] rounded-xl border border-[#E3DFD6] bg-[#FCFBF8]">
              {/* Owner row */}
              <li className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Avatar
                    name={document.owner.name}
                    color={document.owner.avatar_color}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#1A1918] truncate">
                      {document.owner.name}
                    </div>
                    <div className="font-mono text-[11px] text-[#8A837A] truncate">
                      {document.owner.email}
                    </div>
                  </div>
                </div>
                <span className="rounded-full border border-[#E3DFD6] bg-[#EFECE4] px-2.5 py-0.5 font-mono text-[10.5px] font-medium text-[#57534E]">
                  Owner
                </span>
              </li>

              {/* Shared collaborators */}
              {document.shares.map((share) => {
                const isBusy = updatingShareId === share.id;
                return (
                  <li
                    key={share.id}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Avatar
                        name={share.user.name}
                        color={share.user.avatar_color}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[#1A1918] truncate">
                          {share.user.name}
                        </div>
                        <div className="font-mono text-[11px] text-[#8A837A] truncate">
                          {share.user.email}
                        </div>
                      </div>
                    </div>

                    {isOwner ? (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <select
                          aria-label={`Permission for ${share.user.name}`}
                          disabled={isBusy}
                          value={share.permission}
                          onChange={(e) =>
                            handlePermissionChange(
                              share,
                              e.target.value as SharePermission
                            )
                          }
                          className="rounded-md border border-[#D0C9BC] bg-[#FCFBF8] px-2 py-1 text-xs text-[#1A1918] focus:border-[#C45335] focus:outline-none disabled:opacity-50"
                        >
                          <option value="editor">Can edit</option>
                          <option value="viewer">Can view</option>
                        </select>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleRevoke(share)}
                          aria-label={`Remove ${share.user.name}`}
                          className="rounded-md p-1.5 text-[#8A837A] hover:bg-[#F9EBE6] hover:text-[#A94328] disabled:opacity-50 cursor-pointer"
                          title="Remove access"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : (
                      <span
                        className={`rounded-full px-2.5 py-0.5 font-mono text-[10.5px] font-medium ${
                          share.permission === 'editor'
                            ? 'bg-[#EAF2EE] text-[#2B644D] border border-[#CBE0D6]'
                            : 'bg-[#EFECE4] text-[#57534E] border border-[#E3DFD6]'
                        }`}
                      >
                        {share.permission === 'editor' ? 'Can edit' : 'Can view'}
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
