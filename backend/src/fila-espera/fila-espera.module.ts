import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { AuthModule } from '../auth/auth.module';
import { FilaEsperaController } from './fila-espera.controller';
import { FilaEsperaService } from './fila-espera.service';

@Module({
  imports: [PrismaModule, AuthModule],
  controllers: [FilaEsperaController],
  providers: [FilaEsperaService],
  exports: [FilaEsperaService],
})
export class FilaEsperaModule {}
