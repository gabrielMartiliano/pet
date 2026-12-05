import { Module } from '@nestjs/common';
import { FilaEsperaController } from './fila-espera.controller';
import { FilaEsperaService } from './fila-espera.service';
import { PrismaModule } from '../prisma/prisma.module';

@Module({ imports: [PrismaModule], controllers: [FilaEsperaController], providers: [FilaEsperaService], exports: [FilaEsperaService] })
export class FilaEsperaModule {}
