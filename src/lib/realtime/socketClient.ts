import { useRealtimeConnectionStore } from './connectionStore';
import { HIDDEN_DISCONNECT_MS, reconnectDelayMs } from './policy';
import {
  clientRoomId,
  parseServerFrame,
  realtimeUrlFor,
  subscriptionFrame,
  type ClientFrame,
  type RealtimeRoom,
  type ServerFrame,
} from './protocol';

type FrameListener = (frame: ServerFrame) => void;
type ReconnectListener = () => void;

interface RoomHold {
  room: RealtimeRoom;
  holders: number;
}

class RealtimeSocketClient {
  private socket: WebSocket | null = null;
  private readonly holds = new Map<string, RoomHold>();
  private readonly listeners = new Set<FrameListener>();
  private readonly reconnectListeners = new Set<ReconnectListener>();
  private attempts = 0;
  private everOpened = false;
  private reconnectTimer: ReturnType<typeof setTimeout> | undefined;
  private hiddenTimer: ReturnType<typeof setTimeout> | undefined;
  private started = false;

  retain(room: RealtimeRoom): () => void {
    this.start();
    const id = clientRoomId(room);
    const hold = this.holds.get(id);
    if (hold) {
      hold.holders += 1;
    } else {
      this.holds.set(id, { room, holders: 1 });
      this.send(subscriptionFrame('subscribe', room));
    }
    this.connect();
    return () => this.release(id);
  }

  addListener(listener: FrameListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  addReconnectListener(listener: ReconnectListener): () => void {
    this.reconnectListeners.add(listener);
    return () => {
      this.reconnectListeners.delete(listener);
    };
  }

  private release(id: string): void {
    const hold = this.holds.get(id);
    if (!hold) return;
    hold.holders -= 1;
    if (hold.holders > 0) return;
    this.holds.delete(id);
    this.send(subscriptionFrame('unsubscribe', hold.room));
    if (this.holds.size === 0) this.disconnect();
  }

  private connect(): void {
    if (this.socket || this.holds.size === 0 || document.hidden) return;
    clearTimeout(this.reconnectTimer);
    this.reconnectTimer = undefined;
    const socket = new WebSocket(realtimeUrlFor(window.location));
    this.socket = socket;
    socket.onopen = () => this.handleOpen(socket);
    socket.onmessage = (event: MessageEvent) => this.dispatch(event.data);
    socket.onclose = () => this.handleClose(socket);
  }

  private disconnect(): void {
    clearTimeout(this.reconnectTimer);
    this.reconnectTimer = undefined;
    const socket = this.socket;
    this.socket = null;
    useRealtimeConnectionStore.getState().setConnected(false);
    socket?.close();
  }

  private handleOpen(socket: WebSocket): void {
    this.attempts = 0;
    useRealtimeConnectionStore.getState().setConnected(true);
    for (const { room } of this.holds.values()) {
      socket.send(JSON.stringify(subscriptionFrame('subscribe', room)));
    }
    const reconnected = this.everOpened;
    this.everOpened = true;
    if (reconnected) {
      for (const listener of this.reconnectListeners) listener();
    }
  }

  private handleClose(socket: WebSocket): void {
    if (this.socket !== socket) return;
    this.socket = null;
    useRealtimeConnectionStore.getState().setConnected(false);
    this.scheduleReconnect();
  }

  private scheduleReconnect(): void {
    if (this.holds.size === 0 || this.reconnectTimer) return;
    const delay = reconnectDelayMs(this.attempts);
    this.attempts += 1;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = undefined;
      this.connect();
    }, delay);
  }

  private send(frame: ClientFrame): void {
    if (this.socket?.readyState === WebSocket.OPEN) {
      this.socket.send(JSON.stringify(frame));
    }
  }

  private dispatch(raw: unknown): void {
    if (typeof raw !== 'string') return;
    const frame = parseServerFrame(raw);
    if (!frame) return;
    for (const listener of this.listeners) listener(frame);
  }

  private start(): void {
    if (this.started || typeof document === 'undefined') return;
    this.started = true;
    document.addEventListener('visibilitychange', () => this.handleVisibility());
  }

  private handleVisibility(): void {
    if (document.hidden) {
      clearTimeout(this.hiddenTimer);
      this.hiddenTimer = setTimeout(() => this.disconnect(), HIDDEN_DISCONNECT_MS);
      return;
    }
    clearTimeout(this.hiddenTimer);
    this.hiddenTimer = undefined;
    this.connect();
  }
}

export const realtimeSocket = new RealtimeSocketClient();
