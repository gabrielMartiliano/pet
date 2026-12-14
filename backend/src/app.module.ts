import { Module } from '@nestjs/common';
import { AuthModule } from './auth/auth.module';
import { PrismaModule } from './prisma/prisma.module';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { APP_GUARD } from '@nestjs/core';
import { PacientesModule } from './pacientes/pacientes.module';
import { FilaEsperaModule } from './fila-espera/fila-espera.module';
import { UsersModule } from './users/users.module';
import { ProfilesModule } from './profiles/profiles.module';
import { AdminAuditModule } from './admin-audit/admin-audit.module';

@Module({
  imports: [
    ThrottlerModule.forRoot([
      {
        ttl: 60000, // 60 segundos
        limit: 20, // Máximo 20 requisições por IP na janela de tempo
      },
    ]),
    AuthModule,
    PrismaModule,
    PacientesModule,
    FilaEsperaModule,
    UsersModule,
    ProfilesModule,
    AdminAuditModule,
  ],
  controllers: [],
  providers: [
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
  ],
})
export class AppModule {}
