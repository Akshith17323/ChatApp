import { ApiProperty } from '@nestjs/swagger';
import { IsString, MinLength, MaxLength, Matches } from 'class-validator';

export class RegisterDto {
  @ApiProperty({ example: 'Alex', description: 'Unique username for account' })
  @IsString()
  @MinLength(2, { message: 'Username must be at least 2 characters' })
  @MaxLength(64, { message: 'Username cannot exceed 64 characters' })
  @Matches(/^[a-zA-Z0-9_\- ]+$/, { message: 'Username can only contain letters, numbers, spaces, underscores, and hyphens' })
  username: string;

  @ApiProperty({ example: 'SuperSecurePassword123!', description: 'Password (min 8 characters)' })
  @IsString()
  @MinLength(8, { message: 'Password must be at least 8 characters' })
  @MaxLength(1024)
  password: string;
}

export class LoginDto {
  @ApiProperty({ example: 'Alex', description: 'Username' })
  @IsString()
  username: string;

  @ApiProperty({ example: 'SuperSecurePassword123!', description: 'Password' })
  @IsString()
  password: string;
}

export class RefreshTokenDto {
  @ApiProperty({ description: 'The long-lived refresh token' })
  @IsString()
  refreshToken: string;
}
