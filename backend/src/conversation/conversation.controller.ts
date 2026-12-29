import { Controller, Get, Post, Body } from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiSecurity,
  ApiBody,
} from '@nestjs/swagger';
import { ConversationService } from './conversation.service';
import {
  ConversationListItemDto,
  ConversationResponseDto,
  CreateConversationDto,
} from './dto/conversation.dto';
import { CurrentUser } from '../auth/current-user.decorator';

@ApiTags('conversations')
@ApiSecurity('bearer-auth')
@Controller('conversation')
export class ConversationController {
  constructor(private readonly conversationService: ConversationService) {}

  @Get()
  @ApiOperation({
    summary: 'List my conversations',
    description:
      'Returns all conversations the authenticated user participates in, ' +
      'newest activity first, with a last message preview and an exact personal unread count. ' +
      'Empty conversations use their creation time. Legacy multi-person DMs are returned as groups.',
  })
  @ApiResponse({
    status: 200,
    description: 'Array of conversations returned successfully',
    type: [ConversationListItemDto],
  })
  @ApiResponse({ status: 401, description: 'Missing or invalid Authorization header' })
  getConversations(@CurrentUser() user: any) {
    return this.conversationService.getUserConversations(user.id);
  }

  @Post()
  @ApiOperation({
    summary: 'Create or find a conversation',
    description:
      'Creates a new DM or Group conversation. The caller is automatically added to participants. ' +
      'DMs require exactly one other participant and reuse only an exact two-person conversation.',
  })
  @ApiBody({ type: CreateConversationDto })
  @ApiResponse({
    status: 201,
    description: 'Conversation created or found',
    type: ConversationResponseDto,
  })
  @ApiResponse({ status: 400, description: 'Validation error or invalid participants' })
  @ApiResponse({ status: 401, description: 'Missing or invalid Authorization header' })
  @ApiResponse({ status: 404, description: 'Recipient user not found' })
  createConversation(
    @Body() body: CreateConversationDto,
    @CurrentUser() user: any,
  ) {
    return this.conversationService.createConversation(body, user.id);
  }
}
