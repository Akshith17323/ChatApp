import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsString,
  IsOptional,
  IsIn,
  IsArray,
} from 'class-validator';

export class CreateConversationDto {
  @ApiPropertyOptional({
    description: 'Conversation type: DM or GROUP. Defaults to DM for single participant, GROUP for multiple.',
    enum: ['DM', 'GROUP'],
    example: 'DM',
  })
  @IsOptional()
  @IsIn(['DM', 'GROUP'])
  type?: 'DM' | 'GROUP';

  @ApiPropertyOptional({
    description: 'Name of the conversation. Optional for DM, recommended for GROUP.',
    example: 'Project Alpha',
  })
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional({
    description: 'Array of participant user ObjectIds (caller is added automatically). A DM requires exactly one other user.',
    example: ['64b8f9e2c4a3b12d4e5f6790'],
    type: [String],
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  participants_ids?: string[];
}


export class ConversationResponseDto {
  @ApiProperty({
    description: 'Unique identifier of the conversation',
    example: '64b8f9e2c4a3b12d4e5f0001',
  })
  id: string;

  @ApiPropertyOptional({
    description: 'Name of the conversation ([DM] {username} for DMs, custom name for Groups)',
    example: '[DM] Alice',
  })
  name?: string;

  @ApiProperty({
    description: 'Type of conversation: DM (direct message) or GROUP',
    example: 'DM',
    enum: ['DM', 'GROUP'],
  })
  type: string;

  @ApiProperty({
    description: 'ISO timestamp when the conversation was created',
    example: '2024-01-15T10:30:00.000Z',
  })
  createdAt: Date;

  @ApiProperty({
    description: 'Unique identifier of the user who created this conversation',
    example: '64b8f9e2c4a3b12d4e5f6789',
  })
  createdBy: string;

  @ApiProperty({
    description: 'List of participant user identifiers (including creator)',
    example: ['64b8f9e2c4a3b12d4e5f6789', '64b8f9e2c4a3b12d4e5f6790'],
    type: [String],
  })
  participants_ids: string[];
}

class LastMessagePreviewDto {
  @ApiProperty()
  createdAt: Date;

  @ApiProperty({ example: 'Photo' })
  preview: string;
}

export class ConversationListItemDto extends ConversationResponseDto {
  @ApiProperty({ type: LastMessagePreviewDto, nullable: true })
  lastMessage: LastMessagePreviewDto | null;

  @ApiProperty({ description: 'Exact number of unread incoming messages for the signed-in user.' })
  unreadCount: number;
}
