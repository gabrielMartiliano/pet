import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import type { Request } from 'express';
import { PrismaService } from '../../prisma/prisma.service';

function cookieExtractor(request: Request): string | null {
  const cookieHeader = request.headers.cookie;
  if (!cookieHeader) return null;

  const tokenCookie = cookieHeader
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith('token='));

  if (!tokenCookie) return null;

  const value = tokenCookie.slice('token='.length);
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(private readonly prisma: PrismaService) {
    const secret = process.env.JWT_SECRET;
    if (!secret || secret.length < 32) {
      throw new Error('JWT_SECRET ausente ou muito curta.');
    }

    super({
      jwtFromRequest: ExtractJwt.fromExtractors([
        cookieExtractor,
        ExtractJwt.fromAuthHeaderAsBearerToken(),
      ]),
      ignoreExpiration: false,
      secretOrKey: secret,
    });
  }

  async validate(payload: { sub?: number; tokenVersion?: number }) {
    if (!payload?.sub || !Number.isInteger(payload.sub)) {
      throw new UnauthorizedException('Sessão inválida.');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: {
        id: true,
        nome: true,
        email: true,
        accessRole: true,
        funcoes: true,
        ativo: true,
        tokenVersion: true,
        perfil: {
          select: {
            id: true,
            nome: true,
            ativo: true,
            permissoes: {
              select: {
                modulo: true,
                acao: true,
              },
            },
          },
        },
      },
    });

    if (!user || !user.ativo) {
      throw new UnauthorizedException('Usuário não autorizado.');
    }

    if (
      typeof payload.tokenVersion !== 'number' ||
      payload.tokenVersion !== user.tokenVersion
    ) {
      throw new UnauthorizedException('Sessão expirada. Faça login novamente.');
    }

    // Perfil, funções e permissões vêm sempre do banco, nunca do payload do navegador.
    return {
      id: user.id,
      nome: user.nome,
      email: user.email,
      accessRole: user.accessRole,
      funcoes: user.funcoes,
      ativo: user.ativo,
      perfil: user.perfil
        ? {
            id: user.perfil.id,
            nome: user.perfil.nome,
            ativo: user.perfil.ativo,
          }
        : null,
      permissoes: user.perfil?.ativo ? user.perfil.permissoes : [],
    };
  }
}
