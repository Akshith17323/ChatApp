import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsString, IsOptional, MinLength, ValidateIf, MaxLength } from 'class-validator';
import { FileResponseDto } from '../../file/dto/file.dto';

// ─── Query DTO ────────────────────────────────────────────────────────────────

export class GetMessagesDto {
  @ApiProperty({
    description: 'Unique identifier of the conversation to fetch messages from',
    example: '64b8f9e2c4a3b12d4e5f0001',
  })
  @IsString()
  conversation_id: string;

  @ApiPropertyOptional({
    description:
      'Cursor for pagination — the identifier of the last fetched message. ' +
      'Omit on the first request; pass the oldest message ID received to load the previous page.',
    example: '64b8f9e2c4a3b12d4e5f1234',
  })
  @IsOptional()
  @IsString()
  from_message_cursor?: string;
}

export class SearchMessagesDto {
  @ApiProperty({
    description: 'Text to match inside message content (case-insensitive)',
    example: 'meeting',
  })
  @IsString()
  @MinLength(1)
  q: string;
}

// ─── Request Body DTO ─────────────────────────────────────────────────────────

export class CreateMessageDto {
  @ApiProperty({
    description: 'Unique identifier of the conversation this message belongs to',
    example: '64b8f9e2c4a3b12d4e5f0001',
  })
  @IsString()
  conversation_id: string;

  @ApiPropertyOptional({
    description:
      'Text content of the message. Required for text messages; optional (a caption) when file_id or imageInfo is given.',
    example: 'Hey, are we meeting tomorrow?',
  })
  @IsOptional()
  @IsString()
  content?: string;

  @ApiPropertyOptional({
    description:
      'Base64 data URI of an image (e.g. data:image/jpeg;base64,...). ' +
      'If raw Base64 is sent without the data: prefix, the backend auto-prepends data:image/jpeg;base64,.',
    example: 'data:image/png;base64,iVBORw0KGgo...',
  })
  @IsOptional()
  @IsString()
  imageInfo?: string;

  @ApiPropertyOptional({
    description:
      'ObjectId of an image or file uploaded with POST /file. It must have been uploaded by the sender.',
    example: '64b8f9e2c4a3b12d4e5f9001',
  })
  @IsOptional()
  @IsString()
  file_id?: string;

  @ApiPropertyOptional({
    description:
      'Client-generated idempotency key. Repeating the same value from the same sender returns the ' +
      'already-stored message instead of creating a duplicate.',
    example: 'local-1734590000000-0',
  })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  client_id?: string;
}

// ─── Response DTOs ────────────────────────────────────────────────────────────

export class MessageResponseDto {
  @ApiProperty({
    description: 'Unique identifier of the message',
    example: '64b8f9e2c4a3b12d4e5f1234',
  })
  id: string;

  @ApiPropertyOptional({
    description: 'Text content of the message (null or empty string for an attachment sent without a caption)',
    example: 'Hey, are we meeting tomorrow?',
  })
  content?: string | null;

  @ApiPropertyOptional({
    description: 'Base64 data URI of the image, directly usable in React Native <Image source={{ uri }} />',
    example: 'data:image/png;base64,iVBORw0KGgo...',
  })
  imageInfo?: string | null;

  @ApiProperty({
    description: 'TEXT, or IMAGE / FILE when the message has an attachment',
    enum: ['TEXT', 'IMAGE', 'FILE'],
    example: 'TEXT',
  })
  type: 'TEXT' | 'IMAGE' | 'FILE';

  @ApiPropertyOptional({
    description: 'ObjectId of the attached file, or null',
    example: null,
    nullable: true,
  })
  fileId: string | null;

  @ApiPropertyOptional({
    description: 'Metadata of the attached file (without its contents), or null. Fetch the contents with GET /file/{id}.',
    type: FileResponseDto,
    nullable: true,
  })
  file: FileResponseDto | null;

  @ApiProperty({
    description: 'ISO timestamp when the message was created',
    example: '2024-01-15T10:35:00.000Z',
  })
  createdAt: Date;

  @ApiProperty({
    description: 'Unique identifier of the message sender (from auth header)',
    example: '64b8f9e2c4a3b12d4e5f6789',
  })
  senderId: string;

  @ApiProperty({
    description: 'Unique identifier of the conversation this message belongs to',
    example: '64b8f9e2c4a3b12d4e5f0001',
  })
  conversationId: string;

  @ApiProperty({
    description:
      'Delivery/read status keyed by participant user IDs. ' +
      'Sender starts as delivered+read=true; all others default to false.',
    example: {
      '64b8f9e2c4a3b12d4e5f6789': { delivered: true, read: true },
      '64b8f9e2c4a3b12d4e5f6790': { delivered: false, read: false },
    },
  })
  status: Record<string, { delivered: boolean; read: boolean }>;
}

export class PaginatedMessagesResponseDto {
  @ApiProperty({
    description: 'Messages for this page (oldest to newest within the page)',
    type: [MessageResponseDto],
  })
  data: MessageResponseDto[];

  @ApiPropertyOptional({
    description:
      'Pass this as from_message_cursor on the next request to load older messages. Null = no more pages.',
    example: '64b8f9e2c4a3b12d4e5f1111',
  })
  nextCursor?: string | null;

  @ApiProperty({ description: 'Items returned in this page', example: 20 })
  count: number;
}
