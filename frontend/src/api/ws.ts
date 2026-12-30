import { API_BASE_URL, getStoredToken } from './client';
import type { User } from '../types';

export type WsConnectionState = 'connecting' | 'connected' | 'disconnected';

export type WsServerMessage =
  | { type: 'connected'; connection_id: string; user: User }
  | { type: 'pong' }
  | {
      type: 'presence_update';
      document_id: string;
      active_users: User[];
    }
  | {
      type: 'typing';
      document_id: string;
      user: User;
      is_typing: boolean;
      sender_connection_id: string;
    }
  | {
      type: 'live_edit';
      document_id: string;
      title?: string;
      content_html?: string;
      user: User;
      sender_connection_id: string;
    }
  | {
      type: 'doc_updated';
      document_id: string;
      title: string;
      content_html: string;
      updated_at: string;
      editor_user_id: string;
      editor_name: string;
    }
  | { type: 'doc_deleted'; document_id: string }
  | { type: 'shares_updated'; document_id: string }
  | { type: 'workspace_changed'; document_id: string };

export function buildWsUrl(token: string): string {
  const wsBase = API_BASE_URL.replace(/^http:/i, 'ws:').replace(
    /^https:/i,
    'wss:'
  );
  return `${wsBase}/api/ws?token=${encodeURIComponent(token)}`;
}

interface WorkspaceSocketCallbacks {
  onStateChange: (state: WsConnectionState) => void;
  onMessage: (message: WsServerMessage) => void;
}

export class WorkspaceSocketClient {
  private ws: WebSocket | null = null;
  private closedManually = false;
  private reconnectAttempts = 0;
  private reconnectTimer: number | null = null;
  private heartbeatTimer: number | null = null;
  private callbacks: WorkspaceSocketCallbacks;
  public connectionId: string | null = null;

  constructor(callbacks: WorkspaceSocketCallbacks) {
    this.callbacks = callbacks;
  }

  connect(): void {
    if (typeof WebSocket === 'undefined') {
      this.callbacks.onStateChange('disconnected');
      return;
    }

    const token = getStoredToken();
    if (!token) {
      this.callbacks.onStateChange('disconnected');
      return;
    }

    this.closedManually = false;
    this.cleanupSocket();
    this.callbacks.onStateChange('connecting');

    try {
      const socket = new WebSocket(buildWsUrl(token));
      this.ws = socket;

      socket.onopen = () => {
        if (this.ws !== socket) return;
        this.reconnectAttempts = 0;
        this.callbacks.onStateChange('connected');
        this.startHeartbeat();
      };

      socket.onmessage = (event) => {
        if (this.ws !== socket) return;
        try {
          const data = JSON.parse(String(event.data)) as WsServerMessage;
          if (data.type === 'connected') {
            this.connectionId = data.connection_id;
          }
          this.callbacks.onMessage(data);
        } catch {
          // Ignore malformed frames
        }
      };

      socket.onclose = () => {
        if (this.ws !== socket) return;
        this.stopHeartbeat();
        this.connectionId = null;
        this.callbacks.onStateChange('disconnected');
        if (!this.closedManually) {
          this.scheduleReconnect();
        }
      };

      socket.onerror = () => {
        // onclose handles reconnect
      };
    } catch {
      this.callbacks.onStateChange('disconnected');
      if (!this.closedManually) {
        this.scheduleReconnect();
      }
    }
  }

  send(payload: Record<string, unknown>): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    }
  }

  disconnect(): void {
    this.closedManually = true;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.cleanupSocket();
    this.connectionId = null;
    this.callbacks.onStateChange('disconnected');
  }

  private cleanupSocket(): void {
    this.stopHeartbeat();
    if (this.ws) {
      const old = this.ws;
      this.ws = null;
      try {
        old.close();
      } catch {
        // ignore
      }
    }
  }

  private startHeartbeat(): void {
    this.stopHeartbeat();
    this.heartbeatTimer = window.setInterval(() => {
      this.send({ type: 'ping' });
    }, 25000);
  }

  private stopHeartbeat(): void {
    if (this.heartbeatTimer !== null) {
      window.clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimer !== null || this.closedManually) return;
    const delay = Math.min(1000 * 2 ** this.reconnectAttempts, 10000);
    this.reconnectAttempts += 1;
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      if (!this.closedManually) {
        this.connect();
      }
    }, delay);
  }
}
