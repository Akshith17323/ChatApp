import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  OnGatewayConnection,
  OnGatewayDisconnect,
  ConnectedSocket,
  MessageBody,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { readBasicCredentials, verifyPassword, matchesLegacyPassword, verifyAccessToken } from '../auth/auth.util';
import { markMessagesRead } from './message-read';

const wsCorsOrigins = process.env.CORS_ORIGINS
  ? process.env.CORS_ORIGINS.split(',').map((origin) => origin.trim()).filter(Boolean)
  : process.env.NODE_ENV === 'production'
    ? []
    : true;

@Injectable()
@WebSocketGateway({
  cors: {
    origin: wsCorsOrigins,
    credentials: true,
  },
})
export class ChatGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;

  private readonly logger = new Logger('ChatGateway');
  // Track online users: userId -> Set of socket ids
  private readonly activeUsers = new Map<string, Set<string>>();

  constructor(private readonly prisma: PrismaService) {}

  async handleConnection(client: Socket) {
    try {
      // 1. Try Bearer JWT authentication
      const rawToken = client.handshake.auth?.token ||
        client.handshake.auth?.accessToken ||
        client.handshake.headers?.authorization;

      if (rawToken && typeof rawToken === 'string') {
        const token = rawToken.startsWith('Bearer ') ? rawToken.slice(7).trim() : rawToken.trim();
        try {
          const payload = verifyAccessToken(token);
          client.data.user = { id: payload.sub, name: payload.username };
          this.registerConnectedUser(client, payload.sub, payload.username);
          return;
        } catch {
          // Fall through to legacy credential check
        }
      }

      let username = client.handshake.auth?.username;
      let password = client.handshake.auth?.password;

      if (!username && client.handshake.auth?.token) {
        try {
          const creds = readBasicCredentials(client.handshake.auth.token);
          username = creds.username;
          password = creds.password;
        } catch {}
      }

      if (!username && client.handshake.headers?.authorization) {
        try {
          const creds = readBasicCredentials(client.handshake.headers.authorization);
          username = creds.username;
          password = creds.password;
        } catch {}
      }

      if (!username || !password) {
        this.logger.warn(`Unauthorized WS connection attempt from ${client.id}`);
        client.disconnect(true);
        return;
      }

      const user = await this.prisma.user.findUnique({
        where: { name: username },
        select: { id: true, name: true, passwordHash: true, phone: true },
      });

      if (!user) {
        client.disconnect(true);
        return;
      }

      let valid = false;
      if (user.passwordHash) {
        valid = await verifyPassword(password, user.passwordHash);
      } else if (user.phone) {
        valid = matchesLegacyPassword(password, user.phone);
      }

      if (!valid) {
        client.disconnect(true);
        return;
      }

      client.data.user = { id: user.id, name: user.name };
      this.registerConnectedUser(client, user.id, user.name);
    } catch (err: any) {
      this.logger.error(`Error in WS handleConnection: ${err?.message || err}`);
      client.disconnect(true);
    }
  }

  private registerConnectedUser(client: Socket, userId: string, username: string) {
    // Add to active users
    let sockets = this.activeUsers.get(userId);
    const isFirstConnection = !sockets || sockets.size === 0;
    if (!sockets) {
      sockets = new Set();
      this.activeUsers.set(userId, sockets);
    }
    sockets.add(client.id);

    // Join personal room for notifications
    client.join(`user:${userId}`);

    // Broadcast presence if user just came online
    if (isFirstConnection) {
      this.server.emit('presence:update', {
        userId,
        isOnline: true,
      });
    }

    // Send initial connection state to this client
    client.emit('connected', {
      userId,
      onlineUserIds: Array.from(this.activeUsers.keys()),
    });

    this.logger.log(`User ${username} (${userId}) connected on WS socket ${client.id}`);
  }

  handleDisconnect(client: Socket) {
    const user = client.data?.user;
    if (!user) return;

    const sockets = this.activeUsers.get(user.id);
    if (sockets) {
      sockets.delete(client.id);
      if (sockets.size === 0) {
        this.activeUsers.delete(user.id);
        this.server.emit('presence:update', {
          userId: user.id,
          isOnline: false,
        });
      }
    }
    this.logger.log(`User ${user.name} (${user.id}) disconnected WS socket ${client.id}`);
  }

  @SubscribeMessage('room:join')
  async handleJoinRoom(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { conversationId: string }
  ) {
    const user = client.data?.user;
    if (!user || !data?.conversationId) return { error: 'Invalid request' };

    // Verify user is a member of the conversation
    const conversation = await this.prisma.conversation.findUnique({
      where: { id: data.conversationId },
      select: { participants_ids: true },
    });

    if (!conversation || !conversation.participants_ids.includes(user.id)) {
      return { error: 'Not a member of this conversation' };
    }

    client.join(`conv:${data.conversationId}`);
    return { success: true, conversationId: data.conversationId };
  }

  @SubscribeMessage('room:leave')
  handleLeaveRoom(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { conversationId: string }
  ) {
    if (data?.conversationId) {
      client.leave(`conv:${data.conversationId}`);
    }
    return { success: true };
  }

  @SubscribeMessage('typing:start')
  handleTypingStart(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { conversationId: string }
  ) {
    const user = client.data?.user;
    if (!user || !data?.conversationId) return;

    // Reject broadcasting if client has not joined this conversation room
    if (!client.rooms.has(`conv:${data.conversationId}`)) {
      return;
    }

    client.to(`conv:${data.conversationId}`).emit('typing:update', {
      conversationId: data.conversationId,
      userId: user.id,
      userName: user.name,
      isTyping: true,
    });
  }

  @SubscribeMessage('typing:stop')
  handleTypingStop(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { conversationId: string }
  ) {
    const user = client.data?.user;
    if (!user || !data?.conversationId) return;

    if (!client.rooms.has(`conv:${data.conversationId}`)) {
      return;
    }

    client.to(`conv:${data.conversationId}`).emit('typing:update', {
      conversationId: data.conversationId,
      userId: user.id,
      userName: user.name,
      isTyping: false,
    });
  }

  @SubscribeMessage('message:read')
  async handleMessageRead(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { conversationId: string; messageId: string; through?: boolean }
  ) {
    const user = client.data?.user;
    if (!user || typeof data?.conversationId !== 'string' || typeof data?.messageId !== 'string' ||
        !data.conversationId || !data.messageId) {
      return { success: false };
    }

    const { conversationId, messageId } = data;
    const through = data.through === true;
    // A room can load before its socket join completes; the update checks membership in the database.
    if (!through && !client.rooms.has(`conv:${conversationId}`)) {
      return { success: false };
    }

    try {
      if (await markMessagesRead(this.prisma, conversationId, messageId, user.id, through)) {
        this.broadcastMessageRead(conversationId, messageId, user.id);
        this.server?.to(`user:${user.id}`).emit('conversation:updated', { conversationId });
      }
      return { success: true };
    } catch (err) {
      this.logger.error('Could not save read receipts', err);
      return { success: false };
    }
  }

  /**
   * Broadcast newly created message to room members and participants
   */
  broadcastNewMessage(
    conversationId: string,
    message: any,
    participantIds: string[],
    meta?: { senderName?: string; conversationName?: string },
  ) {
    if (!this.server) return;

    // Emit to active conversation room
    this.server.to(`conv:${conversationId}`).emit('message:new', {
      conversationId,
      message,
    });

    // Also emit to each participant's personal room for conversation list updates and notifications
    for (const participantId of participantIds) {
      this.server.to(`user:${participantId}`).emit('conversation:updated', {
        conversationId,
        conversationName: meta?.conversationName ?? message?.conversationName ?? null,
        senderName: meta?.senderName ?? message?.senderName ?? null,
        lastMessage: message,
      });
    }
  }

  /**
   * Broadcast message deletion
   */
  broadcastDeletedMessage(conversationId: string, messageId: string, participantIds: string[]) {
    if (!this.server) return;
    this.server.to(`conv:${conversationId}`).emit('message:deleted', {
      conversationId,
      messageId,
    });
    if (participantIds.length) {
      this.server.to(participantIds.map((id) => `user:${id}`)).emit('conversation:updated', { conversationId });
    }
  }

  /**
   * Broadcast typing indicator (used by clients and automated bot services)
   */
  broadcastTyping(conversationId: string, userId: string, userName: string, isTyping: boolean) {
    if (!this.server) return;
    this.server.to(`conv:${conversationId}`).emit('typing:update', {
      conversationId,
      userId,
      userName,
      isTyping,
    });
  }

  /**
   * Broadcast message read receipt to room
   */
  broadcastMessageRead(conversationId: string, messageId: string, userId: string) {
    if (!this.server) return;
    this.server.to(`conv:${conversationId}`).emit('message:read', {
      conversationId,
      messageId,
      userId,
    });
  }

  /**
   * Register automated bot as active online participant
   */
  setBotOnline(botUserId: string) {
    if (!this.activeUsers.has(botUserId)) {
      this.activeUsers.set(botUserId, new Set(['bot-system-socket']));
      this.server?.emit('presence:update', {
        userId: botUserId,
        isOnline: true,
      });
    }
  }

  getOnlineUserIds(): string[] {
    return Array.from(this.activeUsers.keys());
  }
}
