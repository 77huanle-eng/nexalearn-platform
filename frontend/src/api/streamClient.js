import { API_BASE_URL } from './axiosClient';

const KNOWN_REALTIME_EVENTS = [
  'CONNECTED',
  'HEARTBEAT',
  'PONG',
  'SUBSCRIBED',
  'UNSUBSCRIBED',
  'NOTIFICATION',
  'NOTIFICATION_READ',
  'NOTIFICATIONS_READ_ALL',
  'NOTIFICATIONS_CLEARED',
  'WALLET_UPDATED',
  'ORDER_PAID',
  'ENROLLMENT_UPDATED',
  'CERTIFICATE_ISSUED',
  'CATALOG_UPDATED',
  'LEADERBOARD_UPDATED',
  'PROFILE_UPDATED',
  'STREAK_UPDATED',
  'FORUM_UPDATED',
  'FORUM_THREAD_UPDATED',
  'ROOM_CREATED',
  'ROOM_STATE',
  'ROOM_PRESENCE',
  'ROOM_CHAT',
  'ROOM_PLAYBACK',
  'TASK_UPDATED',
  'DEGREE_INQUIRY_CREATED',
  'WEBINAR_REGISTERED',
  'ADMIN_ORDER_UPDATE',
  'ADMIN_STATS_UPDATED',
  'ADMIN_TELEMETRY_UPDATED',
  'ADMIN_SECURITY_ALERT',
  'ADMIN_AUDIT_LOG',
  'ADMIN_EVENT',
  'ADMIN_SERVICE_STATUS_UPDATED',
  'SANDBOX_SUBMITTED',
  'PARTNER_PROPOSAL_UPDATED',
  'LESSON_PROGRESS_UPDATED',
  'LESSON_COMPLETED',
  'NOTE_CREATED',
  'QUIZ_SUBMITTED',
  'QUOTA_UPDATED',
  'ACCOUNT_STATUS_CHANGED',
];

function resolveOrigins() {
  const raw = (API_BASE_URL || '/api/v1').trim();
  if (/^https?:\/\//i.test(raw)) {
    try {
      const url = new URL(raw);
      const apiPrefix = url.pathname.replace(/\/+$/, '') || '/api/v1';
      const wsProto = url.protocol === 'https:' ? 'wss:' : 'ws:';
      return {
        httpOrigin: url.origin,
        apiPrefix,
        wsOrigin: `${wsProto}//${url.host}`,
      };
    } catch {
      // Fallback below
    }
  }

  const hasWindow = typeof window !== 'undefined';
  const httpOrigin = hasWindow ? window.location.origin : 'http://127.0.0.1:5173';
  const wsProto = hasWindow && window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const host = hasWindow ? window.location.host : '127.0.0.1:5173';
  const apiPrefix = raw.startsWith('/') ? raw.replace(/\/+$/, '') || '/api/v1' : '/api/v1';

  return {
    httpOrigin,
    apiPrefix,
    wsOrigin: `${wsProto}//${host}`,
  };
}

function buildSseEventsUrl(token, topics = []) {
  const { httpOrigin, apiPrefix } = resolveOrigins();
  const basePrefix = apiPrefix.endsWith('/api/v1') ? apiPrefix : `${apiPrefix.replace(/\/+$/, '')}/api/v1`;
  const normalizedPath = apiPrefix.includes('/api/') ? `${apiPrefix}/events/stream` : `${basePrefix}/events/stream`;
  const params = new URLSearchParams();
  if (token) params.set('token', token);
  if (Array.isArray(topics) && topics.length > 0) {
    params.set('topics', topics.join(','));
  }
  return `${httpOrigin}${normalizedPath}?${params.toString()}`;
}

function buildWsUrl(path, token, topics = []) {
  const { wsOrigin } = resolveOrigins();
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  const url = new URL(`${wsOrigin}${cleanPath}`);
  if (token && !url.searchParams.has('token')) {
    url.searchParams.set('token', token);
  }
  if (Array.isArray(topics) && topics.length > 0 && !url.searchParams.has('topics')) {
    url.searchParams.set('topics', topics.join(','));
  }
  return url.toString();
}

/**
 * Authenticated Server-Sent Events (SSE) Streaming Client via fetch + ReadableStream
 * Supports AbortController cancellation and dynamic Generative UI parsing.
 */
export async function streamAgentChat({
  endpoint = `${API_BASE_URL}/agents/chat/stream`,
  payload,
  onTextChunk,
  onGenUI,
  onError,
  onDone,
  signal,
}) {
  const token = localStorage.getItem('access_token');

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(payload),
      signal,
    });

    if (!response.ok) {
      throw new Error(`Streaming failed: HTTP ${response.status}`);
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) continue;

        if (trimmed.startsWith('data: ')) {
          const content = trimmed.slice(6);
          if (content === '[DONE]') {
            if (onDone) onDone();
            return;
          }

          // Parse Generative UI payload if present
          try {
            const parsed = JSON.parse(content);
            if (parsed.type === 'generative_ui' || parsed.generative_ui || parsed.comparison_table || parsed.metric_card) {
              if (onGenUI) onGenUI(parsed.generative_ui || parsed);
            } else if (parsed.text) {
              if (onTextChunk) onTextChunk(parsed.text);
            } else if (typeof parsed === 'string') {
              if (onTextChunk) onTextChunk(parsed);
            }
          } catch {
            if (onTextChunk) onTextChunk(content);
          }
        }
      }
    }

    if (onDone) onDone();
  } catch (err) {
    if (err.name === 'AbortError') {
      console.log('Stream request aborted by user.');
    } else {
      if (onError) onError(err);
      else console.error('Streaming error:', err);
    }
  }
}

export const streamChat = streamAgentChat;

/**
 * Unified Realtime Event Hub Client (WebSocket + automatic SSE fallback)
 * Connects to `/ws/v1/events?token=<access_token>` and falls back to
 * `EventSource` `/api/v1/events/stream?token=<access_token>` if WS fails.
 */
class RealtimeClient {
  constructor() {
    this.ws = null;
    this.sse = null;
    this.token = null;
    this.topics = new Set(['global', 'catalog']);
    this.listeners = new Map();
    this.sseBoundEvents = new Set();
    this.heartbeatTimer = null;
    this.reconnectTimer = null;
    this.reconnectAttempts = 0;
    this.wsFailures = 0;
    this.manualClose = false;
    this.connected = false;
    this.transport = 'disconnected';
  }

  _emit(eventType, envelope) {
    const normType = String(eventType || '').trim().toUpperCase();
    const exact = this.listeners.get(normType);
    if (exact) {
      exact.forEach((handler) => {
        try {
          handler(envelope);
        } catch (err) {
          console.error(`[RealtimeClient] Handler error for ${normType}:`, err);
        }
      });
    }
    if (normType !== '*') {
      const wildcard = this.listeners.get('*');
      if (wildcard) {
        wildcard.forEach((handler) => {
          try {
            handler(envelope);
          } catch (err) {
            console.error('[RealtimeClient] Wildcard handler error:', err);
          }
        });
      }
    }
  }

  _setConnectionState(connected, transport) {
    const changed = this.connected !== connected || this.transport !== transport;
    this.connected = connected;
    this.transport = transport;
    if (changed) {
      this._emit('CONNECTION_CHANGE', {
        type: 'CONNECTION_CHANGE',
        event: 'CONNECTION_CHANGE',
        data: { connected, transport },
        ts: new Date().toISOString(),
      });
    }
  }

  _clearTimers() {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  _closeSocketsOnly() {
    this._clearTimers();
    if (this.ws) {
      try {
        this.ws.onopen = null;
        this.ws.onmessage = null;
        this.ws.onclose = null;
        this.ws.onerror = null;
        if (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING) {
          this.ws.close();
        }
      } catch { }
      this.ws = null;
    }
    if (this.sse) {
      try {
        this.sse.close();
      } catch { }
      this.sse = null;
    }
    this.sseBoundEvents.clear();
  }

  _handleIncomingPayload(rawData) {
    let msg = rawData;
    if (typeof rawData === 'string') {
      try {
        msg = JSON.parse(rawData);
      } catch {
        return;
      }
    }
    if (!msg || typeof msg !== 'object') return;
    const evtType = String(msg.type || msg.event || 'MESSAGE').trim().toUpperCase();
    if (evtType === 'PONG' || evtType === 'HEARTBEAT') {
      return;
    }
    const payloadData =
      msg.data && typeof msg.data === 'object' && !Array.isArray(msg.data)
        ? msg.data
        : msg.payload && typeof msg.payload === 'object' && !Array.isArray(msg.payload)
          ? msg.payload
          : {};

    const normalized = {
      ...payloadData,
      ...msg,
      data: msg.data ?? msg.payload ?? payloadData,
      type: evtType,
      event: msg.event || evtType,
      ts: msg.ts || new Date().toISOString(),
    };
    this._emit(evtType, normalized);
  }

  _scheduleReconnect(preferSse = false) {
    if (this.manualClose || !this.token) return;
    if (this.reconnectTimer) return;

    const delay = Math.min(30000, 1000 * Math.pow(2, this.reconnectAttempts));
    const jitter = Math.floor(Math.random() * 400);
    this.reconnectAttempts += 1;

    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (this.manualClose || !this.token) return;
      if (preferSse) {
        this._connectSse();
      } else {
        this._connectWs();
      }
    }, delay + jitter);
  }

  _connectWs() {
    if (typeof WebSocket === 'undefined') {
      this._connectSse();
      return;
    }
    this._closeSocketsOnly();

    let opened = false;
    const wsUrl = buildWsUrl('/ws/v1/events', this.token, Array.from(this.topics));

    try {
      const ws = new WebSocket(wsUrl);
      this.ws = ws;

      ws.onopen = () => {
        opened = true;
        this.reconnectAttempts = 0;
        this.wsFailures = 0;
        this._setConnectionState(true, 'ws');

        // Sync any topics added after initial URL build
        this.topics.forEach((topic) => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'SUBSCRIBE', topic }));
          }
        });

        this.heartbeatTimer = setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'PING', timestamp: Date.now() }));
          }
        }, 25000);
      };

      ws.onmessage = (event) => {
        this._handleIncomingPayload(event.data);
      };

      ws.onerror = () => {
        if (!opened) {
          this.wsFailures += 1;
        }
      };

      ws.onclose = () => {
        this._clearTimers();
        this.ws = null;
        this._setConnectionState(false, 'disconnected');

        if (this.manualClose || !this.token) return;

        // Automatically fall back to SSE if WebSocket failed to establish
        if (!opened || this.wsFailures >= 1) {
          this.wsFailures += 1;
          this._connectSse();
          return;
        }

        this._scheduleReconnect(false);
      };
    } catch {
      this.wsFailures += 1;
      this._connectSse();
    }
  }

  _bindSseEventType(eventType) {
    if (!this.sse || !eventType || eventType === '*' || this.sseBoundEvents.has(eventType)) {
      return;
    }
    this.sseBoundEvents.add(eventType);
    this.sse.addEventListener(eventType, (evt) => {
      this._handleIncomingPayload(evt.data);
    });
  }

  _connectSse() {
    if (typeof EventSource === 'undefined' || !this.token || this.manualClose) {
      this._scheduleReconnect(false);
      return;
    }
    this._closeSocketsOnly();

    const sseUrl = buildSseEventsUrl(this.token, Array.from(this.topics));
    try {
      const es = new EventSource(sseUrl);
      this.sse = es;

      es.onopen = () => {
        this.reconnectAttempts = 0;
        this._setConnectionState(true, 'sse');
      };

      es.onmessage = (evt) => {
        this._handleIncomingPayload(evt.data);
      };

      KNOWN_REALTIME_EVENTS.forEach((evtName) => this._bindSseEventType(evtName));
      this.listeners.forEach((_, evtName) => this._bindSseEventType(evtName));

      es.onerror = () => {
        if (this.manualClose) return;
        this._setConnectionState(false, 'disconnected');
        try {
          es.close();
        } catch { }
        if (this.sse === es) {
          this.sse = null;
        }
        this.sseBoundEvents.clear();
        // Periodically try WS again after several SSE attempts, else retry SSE with backoff
        const tryWsAgain = this.reconnectAttempts > 0 && this.reconnectAttempts % 3 === 0;
        this._scheduleReconnect(!tryWsAgain);
      };
    } catch {
      this._setConnectionState(false, 'disconnected');
      this._scheduleReconnect(false);
    }
  }

  connect(token = null, topics = []) {
    const resolvedToken = token || (typeof localStorage !== 'undefined' ? localStorage.getItem('access_token') : null);
    if (!resolvedToken) {
      this.disconnect();
      return;
    }

    if (Array.isArray(topics)) {
      topics.forEach((t) => {
        if (t && String(t).trim()) this.topics.add(String(t).trim());
      });
    }

    const tokenChanged = this.token !== resolvedToken;
    this.token = resolvedToken;
    this.manualClose = false;

    if (!tokenChanged && (this.ws?.readyState === WebSocket.OPEN || this.ws?.readyState === WebSocket.CONNECTING || this.sse?.readyState === EventSource.OPEN)) {
      return;
    }

    this.reconnectAttempts = 0;
    this.wsFailures = 0;
    this._connectWs();
  }

  disconnect() {
    this.manualClose = true;
    this.token = null;
    this.reconnectAttempts = 0;
    this.wsFailures = 0;
    this._closeSocketsOnly();
    this._setConnectionState(false, 'disconnected');
  }

  subscribeTopic(topic) {
    const clean = String(topic || '').trim();
    if (!clean) return false;
    const isNew = !this.topics.has(clean);
    this.topics.add(clean);

    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'SUBSCRIBE', topic: clean }));
      return true;
    }
    if (isNew && this.sse && this.token && !this.manualClose) {
      this._connectSse();
    }
    return true;
  }

  unsubscribeTopic(topic) {
    const clean = String(topic || '').trim();
    if (!clean) return false;
    this.topics.delete(clean);
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'UNSUBSCRIBE', topic: clean }));
    }
    return true;
  }

  on(eventType, handler) {
    if (!eventType || typeof handler !== 'function') return () => { };
    const normType = String(eventType).trim().toUpperCase();
    if (!this.listeners.has(normType)) {
      this.listeners.set(normType, new Set());
    }
    this.listeners.get(normType).add(handler);
    if (this.sse && normType !== '*') {
      this._bindSseEventType(normType);
    }
    return () => this.off(normType, handler);
  }

  off(eventType, handler) {
    const normType = String(eventType || '').trim().toUpperCase();
    const set = this.listeners.get(normType);
    if (set) {
      set.delete(handler);
      if (set.size === 0) {
        this.listeners.delete(normType);
      }
    }
  }

  isConnected() {
    return this.connected;
  }

  getTransport() {
    return this.transport;
  }

  getTopics() {
    return Array.from(this.topics);
  }
}

export const realtimeClient = new RealtimeClient();

/**
 * Room-scoped WebSocket client for Study Rooms & Watch Parties (`/ws/v1/rooms/{room_id}?token=...`)
 */
export function createRoomWebSocket(roomId, { onMessage, onOpen, onClose, onError, token } = {}) {
  let ws = null;
  let heartbeatTimer = null;
  let reconnectTimer = null;
  let isClosedManually = false;
  let attempts = 0;

  function connect() {
    const authToken = token || (typeof localStorage !== 'undefined' ? localStorage.getItem('access_token') : null);
    if (!roomId || !authToken) return;

    const wsUrl = buildWsUrl(`/ws/v1/rooms/${encodeURIComponent(String(roomId))}`, authToken);
    try {
      ws = new WebSocket(wsUrl);

      ws.onopen = (event) => {
        attempts = 0;
        if (onOpen) onOpen(event);
        heartbeatTimer = setInterval(() => {
          if (ws?.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'PING', timestamp: Date.now() }));
          }
        }, 25000);
      };

      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          if (data?.type === 'PONG' || data?.type === 'pong') return;
          if (onMessage) onMessage(data);
        } catch {
          if (onMessage) onMessage(event.data);
        }
      };

      ws.onclose = (event) => {
        clearInterval(heartbeatTimer);
        if (onClose) onClose(event);
        if (!isClosedManually) {
          const delay = Math.min(30000, 1000 * Math.pow(2, attempts));
          attempts += 1;
          reconnectTimer = setTimeout(connect, delay);
        }
      };

      ws.onerror = (error) => {
        if (onError) onError(error);
      };
    } catch (err) {
      if (onError) onError(err);
      if (!isClosedManually) {
        const delay = Math.min(30000, 1000 * Math.pow(2, attempts));
        attempts += 1;
        reconnectTimer = setTimeout(connect, delay);
      }
    }
  }

  connect();

  return {
    sendJson: (payload) => {
      if (ws?.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify(payload));
        return true;
      }
      return false;
    },
    send: (data) => {
      if (ws?.readyState === WebSocket.OPEN) {
        ws.send(typeof data === 'string' ? data : JSON.stringify(data));
        return true;
      }
      return false;
    },
    close: () => {
      isClosedManually = true;
      clearInterval(heartbeatTimer);
      clearTimeout(reconnectTimer);
      ws?.close();
    },
    getReadyState: () => ws?.readyState ?? WebSocket.CLOSED,
  };
}

/**
 * Resilient Auto-Reconnecting WebSocket Client with Heartbeat (legacy compatible)
 */
export function createWebSocketClient({
  path = '/ws/v1/swarms',
  onMessage,
  onOpen,
  onClose,
  onError,
}) {
  let ws = null;
  let heartbeatTimer = null;
  let reconnectTimer = null;
  let isClosedManually = false;

  function connect() {
    const token = typeof localStorage !== 'undefined' ? localStorage.getItem('access_token') : null;
    const wsUrl = buildWsUrl(path, token);

    try {
      ws = new WebSocket(wsUrl);

      ws.onopen = (event) => {
        console.log(`[WebSocket] Connected to ${path}`);
        if (onOpen) onOpen(event);

        // Heartbeat Ping every 25 seconds
        heartbeatTimer = setInterval(() => {
          if (ws?.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'ping', timestamp: Date.now() }));
          }
        }, 25000);
      };

      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          if (data.type === 'pong' || data.type === 'PONG') return;
          if (onMessage) onMessage(data);
        } catch {
          if (onMessage) onMessage(event.data);
        }
      };

      ws.onclose = (event) => {
        clearInterval(heartbeatTimer);
        if (onClose) onClose(event);
        if (!isClosedManually) {
          reconnectTimer = setTimeout(connect, 4000);
        }
      };

      ws.onerror = (error) => {
        if (onError) onError(error);
        ws?.close();
      };
    } catch (err) {
      console.warn('[WebSocket] Connection failed, retrying in 4s...', err);
      if (!isClosedManually) {
        reconnectTimer = setTimeout(connect, 4000);
      }
    }
  }

  connect();

  return {
    send: (data) => {
      if (ws?.readyState === WebSocket.OPEN) {
        ws.send(typeof data === 'string' ? data : JSON.stringify(data));
      }
    },
    close: () => {
      isClosedManually = true;
      clearInterval(heartbeatTimer);
      clearTimeout(reconnectTimer);
      ws?.close();
    },
  };
}
