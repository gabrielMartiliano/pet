import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { FilaEsperaController } from './fila-espera.controller';
import { FilaEsperaService } from './fila-espera.service';

@Module({
  imports: [PrismaModule],
  controllers: [FilaEsperaController],
  providers: [FilaEsperaService],
  exports: [FilaEsperaService],
})
export class FilaEsperaModule {}
