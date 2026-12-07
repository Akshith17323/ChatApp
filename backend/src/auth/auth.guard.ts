import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PrismaService } from '../prisma/prisma.service';
import {
  hashPassword,
  matchesLegacyPassword,
  readBasicCredentials,
  readBearerToken,
  verifyAccessToken,
  verifyPassword,
} from './auth.util';
import { IS_PUBLIC_KEY } from './public.decorator';

/**
 * Authentication Guard:
 * Accepts:
 *   1) Authorization: Bearer <jwt-access-token>
 *   2) (Legacy) Authorization: Basic <base64(UTF-8 username:password)>
 *
 * For Bearer tokens, validates JWT signature and expiration.
 * For Basic tokens, verifies credentials against user.passwordHash or auto-creates if new.
 * Bypasses authentication for endpoints annotated with @Public().
 */
@Injectable()
export class AuthGuard implements CanActivate {
  private readonly attempts = new Map<string, { expiresAt: number; requests: number; failures: number }>();
  private nextCleanup = 0;
  private activeChecks = 0;

  constructor(
    private readonly prisma: PrismaService,
    private readonly reflector?: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (this.reflector) {
      const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
        context.getHandler(),
        context.getClass(),
      ]);
      if (isPublic) {
        return true;
      }
    }

    const request = context.switchToHttp().getRequest();
    const response = context.switchToHttp().getResponse();
    response.setHeader('Cache-Control', 'no-store');
    if (process.env.NODE_ENV === 'production' && !request.secure) {
      throw new ForbiddenException('HTTPS is required');
    }

    const now = Date.now();
    if (now >= this.nextCleanup) {
      for (const [ip, attempt] of this.attempts) {
        if (attempt.expiresAt <= now) this.attempts.delete(ip);
      }
      this.nextCleanup = now + 60_000;
    }
    const ip = request.ip ?? request.socket?.remoteAddress ?? 'unknown';
    let attempt = this.attempts.get(ip);
    if (!attempt || attempt.expiresAt <= now) {
      if (!attempt && this.attempts.size >= 10_000) this.tooManyRequests();
      attempt = { expiresAt: now + 60_000, requests: 0, failures: 0 };
      this.attempts.set(ip, attempt);
    }
    if (++attempt.requests > 120 || attempt.failures >= 10) this.tooManyRequests();

    try {
      const authHeader = request.headers['authorization'];
      if (!authHeader) {
        throw new UnauthorizedException('Missing Authorization header');
      }

      // 1. Bearer Token (JWT)
      if (typeof authHeader === 'string' && /^Bearer /i.test(authHeader.trim())) {
        const token = readBearerToken(authHeader);
        const payload = verifyAccessToken(token);
        request.user = { id: payload.sub, name: payload.username };
        return true;
      }

      // 2. Legacy Basic Auth (bounded concurrency because scrypt is CPU/memory-heavy)
      if (typeof authHeader === 'string' && /^Basic /i.test(authHeader.trim())) {
        if (this.activeChecks >= 4) this.tooManyRequests();
        this.activeChecks++;
        try {
          const { username, password } = readBasicCredentials(authHeader);
          if (username.toLowerCase() === 'factbot') throw new UnauthorizedException('Invalid username or password');
          const user = await this.authenticate(username, password);
          request.user = { id: user.id, name: user.name };
          return true;
        } finally {
          this.activeChecks--;
        }
      }

      throw new UnauthorizedException('Unsupported Authorization scheme');
    } catch (error) {
      if (error instanceof UnauthorizedException) {
        attempt.failures++;
        response.setHeader('WWW-Authenticate', 'Bearer realm="ChatApp", charset="UTF-8"');
      }
      throw error;
    }
  }

  private tooManyRequests(): never {
    throw new HttpException('Too many authentication attempts. Please try again in a minute.', HttpStatus.TOO_MANY_REQUESTS);
  }

  private async authenticate(username: string, password: string) {
    let user = await this.prisma.user.findUnique({
      where: { name: username },
    });

    if (!user) {
      if ([...password].length < 15) {
        throw new UnauthorizedException('New accounts need a password of at least 15 characters');
      }
      const passwordHash = await hashPassword(password);
      try {
        return await this.prisma.user.create({
          data: { name: username, passwordHash },
        });
      } catch (error) {
        if (error.code !== 'P2002') throw error;
        user = await this.prisma.user.findUnique({ where: { name: username } });
      }
    }

    if (!user) throw new UnauthorizedException('Invalid username or password');
    if (user.passwordHash != null) {
      if (!await verifyPassword(password, user.passwordHash)) throw new UnauthorizedException('Invalid username or password');
      return user;
    }
    if (!user.phone || !matchesLegacyPassword(password, user.phone)) {
      throw new UnauthorizedException('Invalid username or password');
    }

    const passwordHash = await hashPassword(password);
    const migrated = await this.prisma.user.updateMany({
      where: {
        id: user.id,
        phone: user.phone,
        passwordHash: null,
      },
      data: { passwordHash, phone: null },
    });
    if (migrated.count !== 1) {
      user = await this.prisma.user.findUnique({ where: { id: user.id } });
      if (!user?.passwordHash || !await verifyPassword(password, user.passwordHash)) {
        throw new UnauthorizedException('Invalid username or password');
      }
    }
    return user;
  }
}
