import { Body, Controller, Get, Param, Post, Query, Req } from '@nestjs/common';
import { Request } from 'express';
import { TriagensService } from './triagens.service';
import { RegistrarTriagemDto } from './dto/registrar-triagem.dto';

type AuthenticatedRequest = Request & {
  user?: { name?: string; nome?: string; email?: string; username?: string };
};

function actorName(req: AuthenticatedRequest): string {
  return req.user?.name || req.user?.nome || req.user?.email || req.user?.username || 'Usuário não identificado';
}

@Controller('triagens')
export class TriagensController {
  constructor(private readonly service: TriagensService) {}

  @Get('estatisticas')
  stats() {
    return this.service.stats();
  }

  @Get()
  findAll(@Query() query: any) {
    return this.service.findAll(query);
  }

  @Get(':filaEsperaId')
  findOne(@Param('filaEsperaId') filaEsperaId: string) {
    return this.service.findOne(filaEsperaId);
  }

  @Post(':filaEsperaId')
  registrar(
    @Param('filaEsperaId') filaEsperaId: string,
    @Body() dto: RegistrarTriagemDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.service.registrar(filaEsperaId, dto, actorName(req));
  }
}
