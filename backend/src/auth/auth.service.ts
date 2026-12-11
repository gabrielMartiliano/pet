import {
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';

const INVALID_CREDENTIALS = 'E-mail ou senha incorretos';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
  ) {}

  async login(email: string, password: string) {
    const normalizedEmail = email.trim().toLowerCase();

    const user = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    // Resposta genérica para não revelar se uma conta existe.
    if (!user) {
      throw new UnauthorizedException(INVALID_CREDENTIALS);
    }

    if (!user.ativo) {
      throw new UnauthorizedException(INVALID_CREDENTIALS);
    }

    if (user.lockedUntil && user.lockedUntil > new Date()) {
      throw new UnauthorizedException(
        'Muitas tentativas. Tente novamente mais tarde.',
      );
    }

    const passwordMatches = await bcrypt.compare(password, user.password);

    if (!passwordMatches) {
      const nextAttempts = user.loginAttempts + 1;
      const lockedUntil =
        nextAttempts >= 5
          ? new Date(Date.now() + 10 * 60 * 1000)
          : null;

      await this.prisma.user.update({
        where: { id: user.id },
        data: {
          loginAttempts: { increment: 1 },
          lockedUntil,
        },
      });

      throw new UnauthorizedException(INVALID_CREDENTIALS);
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        loginAttempts: 0,
        lockedUntil: null,
      },
    });

    // Perfil e funções não vão no token: são lidos novamente do banco
    // pela JwtStrategy em cada requisição autenticada.
    const accessToken = await this.jwtService.signAsync({
      sub: user.id,
      email: user.email,
    });

    return {
      access_token: accessToken,
      user: {
        id: user.id,
        nome: user.nome,
        email: user.email,
        accessRole: user.accessRole,
        funcoes: user.funcoes,
      },
    };
  }
}
