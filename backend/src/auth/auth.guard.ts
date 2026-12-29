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
import { readBearerToken, verifyAccessToken } from './auth.util';
import { IS_PUBLIC_KEY } from './public.decorator';

/**
 * Authentication Guard:
 * Accepts Authorization: Bearer <jwt-access-token> and validates the JWT signature and expiration.
 * Bypasses authentication for endpoints annotated with @Public().
 */
@Injectable()
export class AuthGuard implements CanActivate {
  private readonly attempts = new Map<string, { expiresAt: number; requests: number; failures: number }>();
  private nextCleanup = 0;

  constructor(private readonly reflector?: Reflector) {}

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

      const token = readBearerToken(authHeader);
      const payload = verifyAccessToken(token);
      request.user = { id: payload.sub, name: payload.username };
      return true;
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
}
