import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { TriagensController } from './triagens.controller';
import { TriagensService } from './triagens.service';

@Module({
  imports: [PrismaModule],
  controllers: [TriagensController],
  providers: [TriagensService],
  exports: [TriagensService],
})
export class TriagensModule {}
