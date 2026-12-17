import {
  Injectable,
  UnauthorizedException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import {
  hashPassword,
  verifyPassword,
  matchesLegacyPassword,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
  hashToken,
} from './auth.util';
import { RegisterDto, LoginDto, RefreshTokenDto } from './dto/auth.dto';

@Injectable()
export class AuthService {
  constructor(private readonly prisma: PrismaService) {}

  async register(dto: RegisterDto) {
    const username = dto.username.trim();
    if (username.toLowerCase() === 'factbot') {
      throw new BadRequestException('Reserved username');
    }

    const existing = await this.prisma.user.findUnique({
      where: { name: username },
    });
    if (existing) {
      throw new ConflictException('Username is already taken');
    }

    const passwordHash = await hashPassword(dto.password);
    const user = await this.prisma.user.create({
      data: {
        name: username,
        passwordHash,
      },
      select: {
        id: true,
        name: true,
      },
    });

    const accessToken = signAccessToken({ sub: user.id, username: user.name });
    const refreshToken = signRefreshToken({ sub: user.id, username: user.name });

    await this.prisma.refreshToken.create({
      data: {
        tokenHash: hashToken(refreshToken),
        userId: user.id,
        expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      },
    });

    return {
      user,
      accessToken,
      refreshToken,
    };
  }

  async login(dto: LoginDto) {
    const username = dto.username.trim();
    if (username.toLowerCase() === 'factbot') {
      throw new UnauthorizedException('Invalid username or password');
    }

    let user = await this.prisma.user.findUnique({
      where: { name: username },
    });

    if (!user) {
      throw new UnauthorizedException('Invalid username or password');
    }

    let valid = false;
    if (user.passwordHash) {
      valid = await verifyPassword(dto.password, user.passwordHash);
    } else if (user.phone) {
      valid = matchesLegacyPassword(dto.password, user.phone);
      if (valid) {
        // Migrate legacy password
        const passwordHash = await hashPassword(dto.password);
        await this.prisma.user.update({
          where: { id: user.id },
          data: { passwordHash, phone: null },
        });
      }
    }

    if (!valid) {
      throw new UnauthorizedException('Invalid username or password');
    }

    const accessToken = signAccessToken({ sub: user.id, username: user.name });
    const refreshToken = signRefreshToken({ sub: user.id, username: user.name });

    await this.prisma.refreshToken.create({
      data: {
        tokenHash: hashToken(refreshToken),
        userId: user.id,
        expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      },
    });

    return {
      user: {
        id: user.id,
        name: user.name,
      },
      accessToken,
      refreshToken,
    };
  }

  async refresh(dto: RefreshTokenDto) {
    const payload = verifyRefreshToken(dto.refreshToken);
    const tokenHash = hashToken(dto.refreshToken);

    const tokenRecord = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    });

    if (!tokenRecord || tokenRecord.expiresAt < new Date()) {
      if (tokenRecord) {
        await this.prisma.refreshToken.delete({ where: { id: tokenRecord.id } }).catch(() => {});
      }
      throw new UnauthorizedException('Invalid or expired refresh token');
    }

    // Rotate refresh token atomically so concurrent refreshes cannot replay the same token
    const deleted = await this.prisma.refreshToken.deleteMany({ where: { id: tokenRecord.id } });
    if (deleted.count !== 1) {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }

    const newAccessToken = signAccessToken({ sub: tokenRecord.user.id, username: tokenRecord.user.name });
    const newRefreshToken = signRefreshToken({ sub: tokenRecord.user.id, username: tokenRecord.user.name });

    await this.prisma.refreshToken.create({
      data: {
        tokenHash: hashToken(newRefreshToken),
        userId: tokenRecord.user.id,
        expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      },
    });

    return {
      accessToken: newAccessToken,
      refreshToken: newRefreshToken,
    };
  }

  async logout(refreshToken?: string) {
    if (refreshToken) {
      const tokenHash = hashToken(refreshToken);
      await this.prisma.refreshToken.deleteMany({
        where: { tokenHash },
      }).catch(() => {});
    }
    return { success: true };
  }
}
