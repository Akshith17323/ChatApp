import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Logger,
  Optional,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateMessageDto } from './dto/message.dto';
import { colorizeName } from '../common/color.util';
import { FILE_META_SELECT, toFileResponse } from '../file/file.service';
import { ChatGateway } from './chat.gateway';
import { FcmService } from './fcm.service';
import { FACTS } from '../bot/facts.data';
import { markMessagesRead } from './message-read';

const PAGE_SIZE = 20;

@Injectable()
export class MessageService {
  private readonly logger = new Logger('Chat');

  constructor(
    private readonly prisma: PrismaService,
    @Optional()
    @Inject(forwardRef(() => ChatGateway))
    private readonly chatGateway?: ChatGateway,
    @Optional()
    private readonly fcmService?: FcmService,
  ) {}

  /**
   * Fetch messages for a conversation using cursor-based pagination.
   * - No cursor  → 20 most-recent messages.
   * - With cursor → 20 messages older than the cursor message.
   * Returned oldest-first within the page (natural chat order).
   */
  async getMessages(conversationId: string, userId: string, fromMessageCursor?: string) {
    await this.requireParticipant(conversationId, userId);
    const query: any = {
      where: { conversationId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: PAGE_SIZE,
      select: {
        id: true,
        content: true,
        imageInfo: true,
        createdAt: true,
        senderId: true,
        conversationId: true,
        status: true,
        fileId: true,
      },
    };

    if (fromMessageCursor) {
      const cursorMessage = await this.prisma.message.findUnique({
        where: { id: fromMessageCursor },
        select: { conversationId: true },
      });
      if (!cursorMessage || cursorMessage.conversationId !== conversationId) {
        throw new NotFoundException('Cursor message not found in this conversation');
      }
      query.cursor = { id: fromMessageCursor };
      query.skip = 1;
    }

    const messages = await this.prisma.message.findMany(query);
    const sorted = await this.withAttachments([...messages].reverse());

    return {
      data: sorted,
      nextCursor: messages.length === PAGE_SIZE ? messages[messages.length - 1].id : null,
      count: sorted.length,
    };
  }

  /**
   * Search message content across conversations the caller participates in.
   * Returns the 50 most recent matches, newest first.
   */
  async searchMessages(query: string, userId: string) {
    const trimmed = query.trim();
    if (!trimmed) {
      throw new BadRequestException('Search query is required');
    }

    return this.prisma.message.findMany({
      where: {
        content: { contains: trimmed, mode: 'insensitive' },
        conversation: { participants_ids: { has: userId } },
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
      select: {
        id: true,
        content: true,
        conversationId: true,
        createdAt: true,
        senderId: true,
      },
    });
  }

  /**
   * Create a new message.
   * senderId comes from the authenticated user, not the request body.
   * Builds default status JSON: sender = delivered+read, others = false.
   * Logs interactive message detail with deterministic ANSI user colors.
   */
  async createMessage(dto: CreateMessageDto, senderId: string) {
    // Must have at least content, imageInfo, or file_id
    if (!dto.content && !dto.imageInfo && !dto.file_id) {
      throw new BadRequestException('Message must contain content, imageInfo, or file_id');
    }

    const conversation = await this.requireParticipant(dto.conversation_id, senderId);

    // Idempotent retry: a repeated client_id returns the stored message instead of a duplicate.
    if (dto.client_id) {
      const existing = await this.prisma.message.findUnique({ where: { id: dto.client_id } });
      if (existing) return this.replayedMessage(existing, senderId, conversation);
    }

    // An attachment must exist and belong to the sender
    if (dto.file_id) {
      const file = await this.prisma.file.findUnique({
        where: { id: dto.file_id },
        select: { uploadedBy: true },
      });
      if (!file) {
        throw new NotFoundException(`File '${dto.file_id}' not found`);
      }
      if (file.uploadedBy !== senderId) {
        throw new ForbiddenException('You can only send files you uploaded');
      }
    }

    // Auto-prefix raw Base64 strings missing the data URI scheme
    let normalizedImageInfo: string | null = null;
    if (dto.imageInfo) {
      normalizedImageInfo = dto.imageInfo.startsWith('data:')
        ? dto.imageInfo
        : `data:image/jpeg;base64,${dto.imageInfo}`;
    }

    // Fetch participant names explicitly for message rendering
    const participants = await this.prisma.user.findMany({
      where: { id: { in: conversation.participants_ids } },
      select: { id: true, name: true, pushToken: true },
    });

    const defaultStatus: Record<string, { delivered: boolean; read: boolean }> = {};
    for (const participantId of conversation.participants_ids) {
      defaultStatus[participantId] =
        participantId === senderId
          ? { delivered: true, read: true }
          : { delivered: false, read: false };
    }

    let message: any;
    try {
      message = await this.prisma.message.create({
        data: {
          ...(dto.client_id ? { id: dto.client_id } : {}),
          content: dto.content ?? null,
          imageInfo: normalizedImageInfo,
          senderId,
          conversationId: dto.conversation_id,
          status: defaultStatus,
          fileId: dto.file_id ?? null,
        },
      });
    } catch (error: any) {
      // A concurrent retry may have created the same client_id first.
      if (dto.client_id && error?.code === 'P2002') {
        const existing = await this.prisma.message.findUnique({ where: { id: dto.client_id } });
        if (existing) return this.replayedMessage(existing, senderId, conversation);
      }
      throw error;
    }
    const [response] = await this.withAttachments([message]);

    // ─── Interactive Console Logging ──────────────────────────────────────────
    const isDm = conversation.type === 'DM';

    // Fetch sender separately — sender may not appear in participants lookup if IDs mismatch
    const senderUser = participants.find((u) => u.id === senderId)
      ?? await this.prisma.user.findUnique({ where: { id: senderId }, select: { id: true, name: true } });

    const senderName = senderUser?.name ?? `id:${senderId}`;
    const resolvedSenderId = senderUser?.id ?? senderId;
    const receiverUsers = participants.filter((u) => u.id !== resolvedSenderId);

    const convLabel = isDm
      ? `DM [${participants.map((u) => colorizeName(u.name)).join(', ')}]`
      : conversation.name
        ? `Group "${conversation.name}"`
        : `Group [${participants.map((u) => colorizeName(u.name)).join(', ')}]`;

    const coloredSender = colorizeName(senderName);
    const coloredReceivers =
      receiverUsers.length > 0
        ? receiverUsers.map((u) => colorizeName(u.name)).join(', ')
        : 'None';

    // Guard: log [IMG] tag instead of raw Base64 to protect terminal
    const file = (response as any).file as ReturnType<typeof toFileResponse> | null;
    const attachmentLabel = file ? `[${file.kind} ${file.name}] ` : '';
    const imgLabel = normalizedImageInfo ? '[IMG] ' : '';
    const contentLabel = (response as any).content ? `\x1b[37m${(response as any).content}\x1b[0m` : '';

    this.logger.log(
      `\x1b[36m[MSG]\x1b[0m \x1b[1m${convLabel}\x1b[0m │ ${coloredSender} \x1b[33m➔\x1b[0m ${coloredReceivers} │ ${attachmentLabel}${imgLabel}"${contentLabel}"`,
    );

    (response as any).senderName = senderName;
    (response as any).conversationName = isDm ? null : (conversation.name ?? null);

    // Auto-read receipt and interactive response simulation for FactBot recipient
    const botUser = participants.find((p) => p.name === 'FactBot');
    if (botUser && senderId !== botUser.id) {
      setTimeout(async () => {
        try {
          // 1. Mark message as delivered and read (blue double checkmarks)
          if (!(await markMessagesRead(this.prisma, dto.conversation_id, message.id, botUser.id))) return;
          this.chatGateway?.broadcastMessageRead(dto.conversation_id, message.id, botUser.id);

          // 2. Start visible typing indicator
          setTimeout(async () => {
            this.chatGateway?.broadcastTyping(dto.conversation_id, botUser.id, 'FactBot', true);

            // 3. Keep typing indicator active for 1.4s, then deliver interactive fact
            setTimeout(async () => {
              try {
                this.chatGateway?.broadcastTyping(dto.conversation_id, botUser.id, 'FactBot', false);
                const randomFact = FACTS[Math.floor(Math.random() * FACTS.length)];
                await this.createMessage(
                  { conversation_id: dto.conversation_id, content: randomFact },
                  botUser.id,
                );
              } catch (botErr: any) {
                this.logger.debug(`Bot auto-reply error: ${botErr?.message}`);
              }
            }, 1400);
          }, 350);
        } catch (err: any) {
          this.logger.debug(`Bot auto-read error: ${err?.message}`);
        }
      }, 500);
    }

    // Broadcast in real-time to active WebSocket rooms
    try {
      this.chatGateway?.broadcastNewMessage(
        dto.conversation_id,
        response,
        conversation.participants_ids,
        {
          senderName,
          conversationName: isDm ? senderName : (conversation.name || 'Group Chat'),
        },
      );
    } catch (err: any) {
      this.logger.warn(`WS broadcast error: ${err?.message}`);
    }

    // Dispatch FCM push notifications to offline / background participants
    if (this.fcmService) {
      const convTitle = isDm ? senderName : (conversation.name || 'Group Chat');
      const bodyPreview = (response as any).content || (file ? `Sent file: ${file.name}` : 'Sent a photo');

      for (const recipient of participants) {
        const pushToken = (recipient as any).pushToken?.trim();
        if (recipient.id !== senderId && pushToken) {
          void this.fcmService.sendPushNotification({
            token: pushToken,
            title: senderName,
            body: bodyPreview,
            data: {
              conversationId: dto.conversation_id,
              conversationTitle: convTitle,
              messageId: message.id,
            },
          });
        }
      }
    }

    return response;
  }

  /**
   * Delete a message. Only the sender can delete their own message.
   */
  async deleteMessage(messageId: string, userId: string) {
    const message = await this.prisma.message.findUnique({
      where: { id: messageId },
      select: {
        id: true, senderId: true, conversationId: true, fileId: true,
        conversation: { select: { participants_ids: true } },
      },
    });
    if (!message) {
      throw new NotFoundException(`Message '${messageId}' not found`);
    }
    if (message.senderId !== userId) {
      throw new ForbiddenException('You can only delete your own messages');
    }

    await this.prisma.message.delete({ where: { id: messageId } });

    if (message.fileId) {
      const remainingRefs = await this.prisma.message.count({ where: { fileId: message.fileId } });
      if (remainingRefs === 0) {
        await this.prisma.file.delete({ where: { id: message.fileId } }).catch(() => {});
      }
    }

    try {
      this.chatGateway?.broadcastDeletedMessage(message.conversationId, messageId, message.conversation.participants_ids);
    } catch (err: any) {
      this.logger.warn(`WS delete broadcast error: ${err?.message}`);
    }

    return { success: true, id: messageId };
  }

  private async replayedMessage(message: any, senderId: string, conversation: any) {
    if (message.senderId !== senderId) {
      throw new ConflictException('Message ID is already in use');
    }
    const [response] = await this.withAttachments([message]);
    const sender = await this.prisma.user.findUnique({
      where: { id: senderId },
      select: { id: true, name: true },
    });
    (response as any).senderName = sender?.name ?? `id:${senderId}`;
    (response as any).conversationName =
      conversation.type === 'DM' ? null : (conversation.name ?? null);
    return response;
  }

  private async requireParticipant(conversationId: string, userId: string) {
    const conversation = await this.prisma.conversation.findUnique({ where: { id: conversationId } });
    if (!conversation) throw new NotFoundException(`Conversation '${conversationId}' not found`);
    if (!conversation.participants_ids.includes(userId)) {
      throw new ForbiddenException('You are not a participant of this conversation');
    }
    return conversation;
  }

  /**
   * Adds `type` (TEXT / IMAGE / FILE) and the attachment's metadata to each message.
   * File contents are not included; clients fetch them with GET /file/{id}.
   */
  private async withAttachments<T extends { fileId?: string | null }>(messages: T[]) {
    const fileIds = [...new Set(messages.map((m) => m.fileId).filter(Boolean))] as string[];

    const files = fileIds.length
      ? await this.prisma.file.findMany({ where: { id: { in: fileIds } }, select: FILE_META_SELECT })
      : [];
    const filesById = new Map<string, ReturnType<typeof toFileResponse>>(
      files.map((file) => [file.id, toFileResponse(file as any)]),
    );

    return messages.map((message) => {
      const file = message.fileId ? filesById.get(message.fileId) ?? null : null;
      return {
        ...message,
        fileId: message.fileId ?? null,
        type: (file ? file.kind : ((message as any).imageInfo ? 'IMAGE' : 'TEXT')) as 'TEXT' | 'IMAGE' | 'FILE',
        file,
      };
    });
  }
}
