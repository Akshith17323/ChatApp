import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export function markMessagesRead(
  prisma: PrismaService, conversationId: string, messageId: string, userId: string, through = false,
) {
  const boundary = through
    ? Prisma.sql`(m."createdAt", m.id) <= (anchor."createdAt", anchor.id)`
    : Prisma.sql`m.id = anchor.id`;

  // Merge on the current row so parallel readers cannot overwrite each other's receipts.
  return prisma.$executeRaw`
    UPDATE messages m
    SET status = (CASE WHEN jsonb_typeof(m.status) = 'object' THEN m.status ELSE '{}'::jsonb END)
      || jsonb_build_object(${userId}::text, jsonb_build_object('delivered', true, 'read', true))
    FROM messages anchor
    JOIN conversations c ON c.id = anchor."conversationId"
    WHERE anchor.id = ${messageId} AND c.id = ${conversationId}
      AND c.participants_ids @> ARRAY[${userId}::text]
      AND m."conversationId" = c.id AND m."senderId" <> ${userId}
      AND ${boundary}
      AND (m.status #> ARRAY[${userId}::text, 'read']) IS DISTINCT FROM 'true'::jsonb
  `;
}
