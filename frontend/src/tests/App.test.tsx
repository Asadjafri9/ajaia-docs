import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Sidebar } from '../components/Sidebar';
import { UploadModal } from '../components/UploadModal';
import { ShareModal } from '../components/ShareModal';
import { DocumentEditor } from '../components/DocumentEditor';
import { App } from '../App';
import { apiClient, TOKEN_STORAGE_KEY } from '../api/client';
import type { DocumentDetail, DocumentSummary, ShareItem, User } from '../types';

const ALICE: User = {
  id: 'u-alice',
  email: 'alice@ajaia.io',
  name: 'Alice Chen',
  avatar_color: '#2563EB',
};

const BOB: User = {
  id: 'u-bob',
  email: 'bob@ajaia.io',
  name: 'Bob Martinez',
  avatar_color: '#059669',
};

const CLAIRE: User = {
  id: 'u-claire',
  email: 'claire@ajaia.io',
  name: 'Claire Patel',
  avatar_color: '#7C3AED',
};

const OWNED_DOCS: DocumentSummary[] = [
  {
    id: 'doc-1',
    title: 'Q3 Product Roadmap',
    owner: ALICE,
    access_role: 'owner',
    source_filename: null,
    share_count: 2,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: 'doc-2',
    title: 'Launch Notes',
    owner: ALICE,
    access_role: 'owner',
    source_filename: 'notes.md',
    share_count: 0,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
];

const SHARED_DOCS: DocumentSummary[] = [
  {
    id: 'doc-3',
    title: 'Engineering Onboarding Checklist',
    owner: BOB,
    access_role: 'viewer',
    source_filename: null,
    share_count: 1,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: 'doc-4',
    title: 'Design System Spec',
    owner: CLAIRE,
    access_role: 'editor',
    source_filename: null,
    share_count: 1,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
];

describe('Sidebar', () => {
  it('separates "My Documents" and "Shared with me" with role badges', () => {
    render(
      <Sidebar
        owned={OWNED_DOCS}
        shared={SHARED_DOCS}
        activeDocId="doc-1"
        isLoading={false}
        isCreating={false}
        onSelectDocument={vi.fn()}
        onCreateDocument={vi.fn()}
        onOpenUpload={vi.fn()}
        onDeleteDocument={vi.fn()}
      />
    );

    const myDocsHeading = screen.getByRole('heading', { name: /my documents/i });
    const sharedHeading = screen.getByRole('heading', { name: /shared with me/i });

    const mySection = myDocsHeading.closest('section')!;
    const sharedSection = sharedHeading.closest('section')!;

    expect(within(mySection).getByText('Q3 Product Roadmap')).toBeInTheDocument();
    expect(within(mySection).getByText('Launch Notes')).toBeInTheDocument();
    expect(within(mySection).getByText('notes.md')).toBeInTheDocument();

    expect(
      within(sharedSection).getByText('Engineering Onboarding Checklist')
    ).toBeInTheDocument();
    expect(within(sharedSection).getByText('View only')).toBeInTheDocument();

    expect(within(sharedSection).getByText('Design System Spec')).toBeInTheDocument();
    expect(within(sharedSection).getByText('Editor')).toBeInTheDocument();
  });

  it('filters documents by title and owner name', async () => {
    const user = userEvent.setup();
    render(
      <Sidebar
        owned={OWNED_DOCS}
        shared={SHARED_DOCS}
        activeDocId={null}
        isLoading={false}
        isCreating={false}
        onSelectDocument={vi.fn()}
        onCreateDocument={vi.fn()}
        onOpenUpload={vi.fn()}
        onDeleteDocument={vi.fn()}
      />
    );

    const filterInput = screen.getByLabelText(/filter documents/i);
    await user.type(filterInput, 'Checklist');

    expect(screen.queryByText('Q3 Product Roadmap')).not.toBeInTheDocument();
    expect(
      screen.getByText('Engineering Onboarding Checklist')
    ).toBeInTheDocument();
  });
});

describe('UploadModal', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('displays supported file types and rejects unsupported extensions like .pdf', () => {
    const uploadSpy = vi.spyOn(apiClient, 'uploadDocument');
    render(
      <UploadModal isOpen={true} onClose={vi.fn()} onUploaded={vi.fn()} />
    );

    expect(screen.getAllByText(/\.txt/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/\.md/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/\.docx/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/max 5 mb/i).length).toBeGreaterThan(0);

    const fileInput = screen.getByLabelText(/choose file to upload/i);
    const pdfFile = new File(['%PDF-1.4'], 'contract.pdf', {
      type: 'application/pdf',
    });

    fireEvent.change(fileInput, { target: { files: [pdfFile] } });

    expect(screen.getByRole('alert')).toHaveTextContent(
      /unsupported file type/i
    );
    expect(uploadSpy).not.toHaveBeenCalled();

    const hugeFile = new File(['x'], 'huge.txt', { type: 'text/plain' });
    Object.defineProperty(hugeFile, 'size', { value: 6 * 1024 * 1024 });
    fireEvent.change(fileInput, { target: { files: [hugeFile] } });

    expect(screen.getByRole('alert')).toHaveTextContent(/maximum allowed size/i);
    expect(uploadSpy).not.toHaveBeenCalled();
  });

  it('uploads a valid .md file and calls onUploaded', async () => {
    const user = userEvent.setup();
    const createdDoc: DocumentDetail = {
      id: 'doc-uploaded',
      title: 'meeting-notes',
      content_html: '<h1>Notes</h1>',
      owner: ALICE,
      access_role: 'owner',
      source_filename: 'meeting-notes.md',
      shares: [],
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    const uploadSpy = vi
      .spyOn(apiClient, 'uploadDocument')
      .mockResolvedValue(createdDoc);
    const onUploaded = vi.fn();
    const onClose = vi.fn();

    render(
      <UploadModal isOpen={true} onClose={onClose} onUploaded={onUploaded} />
    );

    const fileInput = screen.getByLabelText(/choose file to upload/i);
    const mdFile = new File(['# Notes\nHello team'], 'meeting-notes.md', {
      type: 'text/markdown',
    });

    fireEvent.change(fileInput, { target: { files: [mdFile] } });

    const submitBtn = screen.getByRole('button', { name: /import & open/i });
    await user.click(submitBtn);

    await waitFor(() => {
      expect(uploadSpy).toHaveBeenCalledWith(mdFile, 'meeting-notes');
      expect(onUploaded).toHaveBeenCalledWith(createdDoc);
      expect(onClose).toHaveBeenCalled();
    });
  });
});

describe('ShareModal', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('displays existing collaborators and allows owner to add and revoke shares', async () => {
    const user = userEvent.setup();
    const initialShare: ShareItem = {
      id: 'share-1',
      document_id: 'doc-1',
      user: BOB,
      permission: 'editor',
      created_at: new Date().toISOString(),
    };
    const addedShare: ShareItem = {
      id: 'share-2',
      document_id: 'doc-1',
      user: CLAIRE,
      permission: 'viewer',
      created_at: new Date().toISOString(),
    };

    const docDetail: DocumentDetail = {
      id: 'doc-1',
      title: 'Q3 Product Roadmap',
      content_html: '<p>Roadmap</p>',
      owner: ALICE,
      access_role: 'owner',
      source_filename: null,
      shares: [initialShare],
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    const upsertSpy = vi
      .spyOn(apiClient, 'upsertShare')
      .mockResolvedValue(addedShare);
    const revokeSpy = vi
      .spyOn(apiClient, 'revokeShare')
      .mockResolvedValue(undefined);
    const onSharesChanged = vi.fn();

    render(
      <ShareModal
        isOpen={true}
        document={docDetail}
        workspaceUsers={[ALICE, BOB, CLAIRE]}
        onClose={vi.fn()}
        onSharesChanged={onSharesChanged}
      />
    );

    // Existing collaborator Bob Martinez is visible
    expect(screen.getByText('Bob Martinez')).toBeInTheDocument();
    expect(screen.getByText('Alice Chen')).toBeInTheDocument();

    // Owner shares with Claire as viewer
    const emailInput = screen.getByLabelText(/collaborator email/i);
    const roleSelect = screen.getByLabelText(/collaborator permission/i);
    await user.type(emailInput, 'claire@ajaia.io');
    await user.selectOptions(roleSelect, 'viewer');

    await user.click(screen.getByRole('button', { name: /^share$/i }));

    await waitFor(() => {
      expect(upsertSpy).toHaveBeenCalledWith(
        'doc-1',
        'claire@ajaia.io',
        'viewer'
      );
      expect(onSharesChanged).toHaveBeenCalledWith([initialShare, addedShare]);
    });

    // Owner revokes Bob's access
    await user.click(screen.getByRole('button', { name: /remove bob martinez/i }));

    await waitFor(() => {
      expect(revokeSpy).toHaveBeenCalledWith('doc-1', 'share-1');
      expect(onSharesChanged).toHaveBeenCalledWith([]);
    });
  });
});

describe('App integration smoke test', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('logs in via demo account and renders owned/shared docs and viewer banner', async () => {
    const user = userEvent.setup();
    vi.spyOn(apiClient, 'getUsers').mockResolvedValue([ALICE, BOB, CLAIRE]);
    vi.spyOn(apiClient, 'login').mockResolvedValue({
      access_token: 'tok-alice',
      token_type: 'bearer',
      user: ALICE,
    });
    vi.spyOn(apiClient, 'listDocuments').mockResolvedValue({
      owned: OWNED_DOCS,
      shared: SHARED_DOCS,
    });

    const ownedDetail: DocumentDetail = {
      id: 'doc-1',
      title: 'Q3 Product Roadmap',
      content_html: '<h1>Q3 Roadmap</h1><p>Initial plan</p>',
      owner: ALICE,
      access_role: 'owner',
      source_filename: null,
      shares: [],
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    const viewerDetail: DocumentDetail = {
      id: 'doc-3',
      title: 'Engineering Onboarding Checklist',
      content_html: '<p>Read only doc</p>',
      owner: BOB,
      access_role: 'viewer',
      source_filename: null,
      shares: [],
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    vi.spyOn(apiClient, 'getDocument').mockImplementation(async (docId) => {
      return docId === 'doc-3' ? viewerDetail : ownedDetail;
    });

    render(<App />);

    // Demo login button for Alice Chen appears
    const aliceBtn = await screen.findByRole('button', {
      name: /alice chen/i,
    });
    await user.click(aliceBtn);

    await waitFor(() => {
      expect(localStorage.getItem(TOKEN_STORAGE_KEY)).toBe('tok-alice');
      expect(screen.getByDisplayValue('Q3 Product Roadmap')).toBeInTheDocument();
    });

    // Click view-only shared doc in sidebar
    await user.click(
      screen.getByRole('button', { name: /engineering onboarding checklist/i })
    );

    await waitFor(() => {
      expect(screen.getByText(/view-only access/i)).toBeInTheDocument();
    });

    // Clicking the already-active user in Quick Switch Account does not trigger a redundant login call
    const loginSpy = vi.mocked(apiClient.login);
    const loginCallsBefore = loginSpy.mock.calls.length;
    await user.click(screen.getByRole('button', { name: /quick switch account/i }));
    await user.click(screen.getByRole('button', { name: /alice chen/i }));
    expect(loginSpy.mock.calls.length).toBe(loginCallsBefore);
  });
});

describe('Modal UX & DocumentEditor polish', () => {
  it('closes UploadModal on Escape key', () => {
    const onClose = vi.fn();
    render(<UploadModal isOpen={true} onClose={onClose} onUploaded={vi.fn()} />);

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('resets ShareModal state when closed/reopened and closes on Escape', async () => {
    const user = userEvent.setup();
    const docDetail: DocumentDetail = {
      id: 'doc-1',
      title: 'Q3 Product Roadmap',
      content_html: '<p>Roadmap</p>',
      owner: ALICE,
      access_role: 'owner',
      source_filename: null,
      shares: [],
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    const onClose = vi.fn();
    const { rerender } = render(
      <ShareModal
        isOpen={true}
        document={docDetail}
        workspaceUsers={[ALICE, BOB, CLAIRE]}
        onClose={onClose}
        onSharesChanged={vi.fn()}
      />
    );

    const emailInput = screen.getByLabelText(/collaborator email/i);
    await user.type(emailInput, 'bob@ajaia.io');
    expect(emailInput).toHaveValue('bob@ajaia.io');

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);

    rerender(
      <ShareModal
        isOpen={false}
        document={docDetail}
        workspaceUsers={[ALICE, BOB, CLAIRE]}
        onClose={onClose}
        onSharesChanged={vi.fn()}
      />
    );
    rerender(
      <ShareModal
        isOpen={true}
        document={docDetail}
        workspaceUsers={[ALICE, BOB, CLAIRE]}
        onClose={onClose}
        onSharesChanged={vi.fn()}
      />
    );

    expect(screen.getByLabelText(/collaborator email/i)).toHaveValue('');
  });

  it('enforces maxLength=255 on title, supports Underline, and preserves newer edits during in-flight save', async () => {
    const docDetail: DocumentDetail = {
      id: 'doc-edit-1',
      title: 'Editable Doc',
      content_html: '<p>Initial</p>',
      owner: ALICE,
      access_role: 'owner',
      source_filename: null,
      shares: [],
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    let resolveFirstSave!: (doc: DocumentDetail) => void;
    const firstSavePromise = new Promise<DocumentDetail>((resolve) => {
      resolveFirstSave = resolve;
    });

    const onSave = vi.fn().mockImplementationOnce(() => firstSavePromise);

    render(
      <DocumentEditor
        key={docDetail.id}
        document={docDetail}
        onSave={onSave}
        onOpenShare={vi.fn()}
      />
    );

    const titleInput = screen.getByLabelText(/document title/i);
    expect(titleInput).toHaveAttribute('maxlength', '255');
    expect(screen.getByRole('button', { name: /underline/i })).toBeEnabled();

    // Trigger first save with manual Save button
    fireEvent.click(screen.getByRole('button', { name: /^save$/i }));
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(screen.getByText(/saving\.\.\./i)).toBeInTheDocument();

    // Simulate a newer edit arriving while the first save is still in-flight
    const editableArea = document.querySelector('.tiptap');
    expect(editableArea).not.toBeNull();
    if (editableArea) {
      await act(async () => {
        editableArea.innerHTML = '<p>Newer edit in flight</p>';
        fireEvent.input(editableArea);
      });
    }

    // Resolve the first in-flight save; because a newer edit happened, status must stay Unsaved changes (or remain non-Saved)
    await act(async () => {
      resolveFirstSave(docDetail);
      await firstSavePromise;
    });

    expect(screen.queryByText(/^saved$/i)).not.toBeInTheDocument();
  });

  it('applies remote updates in DocumentEditor without a page refresh when no local edits are pending', () => {
    const initialDoc: DocumentDetail = {
      id: 'doc-sync',
      title: 'Initial Title',
      content_html: '<p>Original content</p>',
      owner: ALICE,
      access_role: 'owner',
      source_filename: null,
      shares: [],
      created_at: '2026-12-30T00:00:00Z',
      updated_at: '2026-12-30T00:00:00Z',
    };

    const { rerender } = render(
      <DocumentEditor
        key={initialDoc.id}
        document={initialDoc}
        onSave={vi.fn()}
        onOpenShare={vi.fn()}
      />
    );

    expect(screen.getByText('Original content')).toBeInTheDocument();

    const updatedDoc: DocumentDetail = {
      ...initialDoc,
      title: 'Remote Updated Title',
      content_html: '<p>Remote updated content</p>',
      updated_at: '2026-12-30T00:05:00Z',
    };

    rerender(
      <DocumentEditor
        key={updatedDoc.id}
        document={updatedDoc}
        onSave={vi.fn()}
        onOpenShare={vi.fn()}
      />
    );

    expect(screen.getByLabelText(/document title/i)).toHaveValue(
      'Remote Updated Title'
    );
    expect(screen.getByText('Remote updated content')).toBeInTheDocument();
  });

  it('displays live collaborator presence, typing indicator, and applies WebSocket liveDraft', () => {
    const docDetail: DocumentDetail = {
      id: 'doc-ws',
      title: 'Live Spec',
      content_html: '<p>Initial WS</p>',
      owner: ALICE,
      access_role: 'owner',
      source_filename: null,
      shares: [
        {
          id: 's-bob',
          document_id: 'doc-ws',
          user: BOB,
          permission: 'editor',
          created_at: '2026-12-30T00:00:00Z',
        },
      ],
      created_at: '2026-12-30T00:00:00Z',
      updated_at: '2026-12-30T00:00:00Z',
    };

    render(
      <DocumentEditor
        key={docDetail.id}
        document={docDetail}
        onSave={vi.fn()}
        onOpenShare={vi.fn()}
        wsStatus="connected"
        liveCollaborators={[ALICE, BOB]}
        typingUsers={[BOB]}
        liveDraft={{
          document_id: 'doc-ws',
          content_html: '<p>Streamed via WebSocket</p>',
          seq: 1,
        }}
      />
    );

    expect(screen.getByText(/real-time connected/i)).toBeInTheDocument();
    expect(
      screen.getByTitle(/alice chen · owner \(online\)/i)
    ).toBeInTheDocument();
    expect(
      screen.getByTitle(/bob martinez · editor \(online\)/i)
    ).toBeInTheDocument();
    expect(screen.getByText(/bob typing\.\.\./i)).toBeInTheDocument();
    expect(screen.getByText('Streamed via WebSocket')).toBeInTheDocument();
  });
});

describe('Account Creation, Sign In & Google Auth', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('supports creating an account via Create account tab and signing in with password', async () => {
    const user = userEvent.setup();
    const newUser: User = {
      id: 'u-sam',
      email: 'sam@ajaia.io',
      name: 'Sam Founder',
      avatar_color: '#1A1918',
      auth_provider: 'email',
    };

    vi.spyOn(apiClient, 'getUsers').mockResolvedValue([ALICE, BOB]);
    vi.spyOn(apiClient, 'getAuthProviders').mockResolvedValue({
      google_enabled: false,
      supabase_url: null,
      google_client_id: null,
    });
    vi.spyOn(apiClient, 'listDocuments').mockResolvedValue({
      owned: [],
      shared: [],
    });

    const signUpSpy = vi.spyOn(apiClient, 'signUp').mockResolvedValue({
      access_token: 'tok-sam',
      token_type: 'bearer',
      user: newUser,
    });

    render(<App />);

    // Click Continue with Google -> displays honest status notice when unconfigured
    const googleBtn = await screen.findByRole('button', {
      name: /continue with google/i,
    });
    await user.click(googleBtn);
    expect(screen.getByRole('status')).toHaveTextContent(
      /google oauth is wired to supabase auth/i
    );

    // Switch to Create account tab and register
    await user.click(screen.getByRole('tab', { name: /create account/i }));
    await user.type(screen.getByLabelText(/display name/i), 'Sam Founder');
    await user.type(screen.getByLabelText(/work email/i), 'sam@ajaia.io');
    await user.type(screen.getByLabelText(/^password$/i), 'secret123');
    await user.click(
      screen.getByRole('button', { name: /^create account$/i })
    );

    await waitFor(() => {
      expect(signUpSpy).toHaveBeenCalledWith(
        'sam@ajaia.io',
        'Sam Founder',
        'secret123'
      );
      expect(localStorage.getItem(TOKEN_STORAGE_KEY)).toBe('tok-sam');
    });
  });
});
