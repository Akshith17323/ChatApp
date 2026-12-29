import { io, Socket } from 'socket.io-client';

let socketInstance: Socket | null = null;
let currentBaseUrl: string | null = null;
let currentToken: string | null = null;

export interface SocketAuth {
  token?: string;
}

/**
 * Initializes and connects the singleton Socket.io client.
 */
export function connectSocket(baseUrl: string, auth: SocketAuth): Socket {
  const cleanUrl = baseUrl.replace(/\/+$/, '');

  // Avoid connection flapping if already connected with identical host & token
  if (
    socketInstance &&
    socketInstance.connected &&
    currentBaseUrl === cleanUrl &&
    currentToken === (auth.token || null)
  ) {
    return socketInstance;
  }

  if (socketInstance) {
    socketInstance.disconnect();
    socketInstance = null;
  }

  currentBaseUrl = cleanUrl;
  currentToken = auth.token || null;

  socketInstance = io(cleanUrl, {
    auth: {
      token: auth.token,
    },
    transports: ['websocket', 'polling'],
    autoConnect: true,
    reconnection: true,
    reconnectionAttempts: 10,
    reconnectionDelay: 1000,
  });

  return socketInstance;
}

/**
 * Retrieves the current Socket.io instance if connected.
 */
export function getSocket(): Socket | null {
  return socketInstance;
}

/**
 * Disconnects and destroys the active Socket.io instance.
 */
export function disconnectSocket(): void {
  if (socketInstance) {
    socketInstance.disconnect();
    socketInstance = null;
  }
  currentBaseUrl = null;
  currentToken = null;
}
