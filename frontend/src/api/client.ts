import type {
  AuthProvidersResponse,
  DocumentDetail,
  DocumentListResponse,
  LoginResponse,
  ShareItem,
  SharePermission,
  User,
} from '../types';

export const TOKEN_STORAGE_KEY = 'ajaia_docs_token';

const RAW_API_URL = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000';
export const API_BASE_URL = RAW_API_URL.replace(/\/+$/, '');

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null): void {
  try {
    if (token) {
      localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage quota or SSR errors
  }
}

async function parseErrorMessage(response: Response): Promise<string> {
  try {
    const data = await response.json();
    if (typeof data?.detail === 'string') {
      return data.detail;
    }
    if (Array.isArray(data?.detail) && data.detail.length > 0) {
      return data.detail
        .map((item: { msg?: string }) => item.msg || 'Validation error')
        .join(', ');
    }
  } catch {
    // Fallback to statusText if response body isn't JSON
  }
  return response.statusText || `Request failed (${response.status})`;
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(options.headers);

  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const isFormData =
    typeof FormData !== 'undefined' && options.body instanceof FormData;
  if (!isFormData && options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
  });

  if (!response.ok) {
    const message = await parseErrorMessage(response);
    throw new ApiError(message, response.status);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}

export const apiClient = {
  getUsers(): Promise<User[]> {
    return request<User[]>('/api/users');
  },

  login(email: string, name?: string): Promise<LoginResponse> {
    return request<LoginResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(name ? { email, name } : { email }),
    });
  },

  signUp(email: string, name: string, password: string): Promise<LoginResponse> {
    return request<LoginResponse>('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify({ email, name, password }),
    });
  },

  signIn(email: string, password: string): Promise<LoginResponse> {
    return request<LoginResponse>('/api/auth/signin', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
  },

  getAuthProviders(): Promise<AuthProvidersResponse> {
    return request<AuthProvidersResponse>('/api/auth/providers');
  },

  googleAuth(payload: {
    supabase_access_token?: string;
    google_credential?: string;
  }): Promise<LoginResponse> {
    return request<LoginResponse>('/api/auth/google', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getMe(): Promise<User> {
    return request<User>('/api/auth/me');
  },

  listDocuments(): Promise<DocumentListResponse> {
    return request<DocumentListResponse>('/api/documents');
  },

  createDocument(payload?: {
    title?: string;
    content_html?: string;
  }): Promise<DocumentDetail> {
    return request<DocumentDetail>('/api/documents', {
      method: 'POST',
      body: JSON.stringify(payload ?? {}),
    });
  },

  getDocument(docId: string): Promise<DocumentDetail> {
    return request<DocumentDetail>(`/api/documents/${encodeURIComponent(docId)}`);
  },

  updateDocument(
    docId: string,
    payload: { title?: string; content_html?: string }
  ): Promise<DocumentDetail> {
    return request<DocumentDetail>(`/api/documents/${encodeURIComponent(docId)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  deleteDocument(docId: string): Promise<void> {
    return request<void>(`/api/documents/${encodeURIComponent(docId)}`, {
      method: 'DELETE',
    });
  },

  uploadDocument(file: File, title?: string): Promise<DocumentDetail> {
    const formData = new FormData();
    formData.append('file', file);
    if (title && title.trim()) {
      formData.append('title', title.trim());
    }
    return request<DocumentDetail>('/api/documents/upload', {
      method: 'POST',
      body: formData,
    });
  },

  listShares(docId: string): Promise<ShareItem[]> {
    return request<ShareItem[]>(
      `/api/documents/${encodeURIComponent(docId)}/shares`
    );
  },

  upsertShare(
    docId: string,
    email: string,
    permission: SharePermission
  ): Promise<ShareItem> {
    return request<ShareItem>(
      `/api/documents/${encodeURIComponent(docId)}/shares`,
      {
        method: 'POST',
        body: JSON.stringify({ email, permission }),
      }
    );
  },

  revokeShare(docId: string, shareId: string): Promise<void> {
    return request<void>(
      `/api/documents/${encodeURIComponent(docId)}/shares/${encodeURIComponent(shareId)}`,
      {
        method: 'DELETE',
      }
    );
  },
};
