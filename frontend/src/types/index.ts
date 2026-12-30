export type AccessRole = 'owner' | 'editor' | 'viewer';
export type SharePermission = 'editor' | 'viewer';

export interface User {
  id: string;
  email: string;
  name: string;
  avatar_color: string;
  auth_provider?: string;
}

export interface AuthProvidersResponse {
  google_enabled: boolean;
  supabase_url: string | null;
  google_client_id: string | null;
}

export interface ShareItem {
  id: string;
  document_id: string;
  user: User;
  permission: SharePermission;
  created_at: string;
}

export interface DocumentSummary {
  id: string;
  title: string;
  owner: User;
  access_role: AccessRole;
  source_filename: string | null;
  share_count: number;
  created_at: string;
  updated_at: string;
}

export interface DocumentDetail {
  id: string;
  title: string;
  content_html: string;
  owner: User;
  access_role: AccessRole;
  source_filename: string | null;
  shares: ShareItem[];
  created_at: string;
  updated_at: string;
}

export interface DocumentListResponse {
  owned: DocumentSummary[];
  shared: DocumentSummary[];
}

export interface LoginResponse {
  access_token: string;
  token_type: string;
  user: User;
}
