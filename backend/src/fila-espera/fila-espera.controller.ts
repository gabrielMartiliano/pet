import { Body, Controller, Get, Param, Post, Query, Patch, Req } from '@nestjs/common';
import { Request } from 'express';
import { FilaEsperaService } from './fila-espera.service';
import { CreateFilaEsperaDto } from './dto/create-fila-espera.dto';
import { UpdateSituacaoDto } from './dto/update-situacao.dto';
import { CreateTentativaContatoDto } from './dto/create-tentativa-contato.dto';
import { RegistrarTriagemDto } from './dto/registrar-triagem.dto';
import { AtualizarAcompanhamentoDto } from './dto/atualizar-acompanhamento.dto';

type AuthenticatedRequest = Request & { user?: { name?: string; nome?: string; email?: string; username?: string } };

function actorName(req: AuthenticatedRequest): string {
  return req.user?.name || req.user?.nome || req.user?.email || req.user?.username || 'Usuário não identificado';
}

@Controller('fila-espera')
export class FilaEsperaController {
  constructor(private readonly service: FilaEsperaService) {}

  @Post()
  create(@Body() dto: CreateFilaEsperaDto, @Req() req: AuthenticatedRequest) {
    return this.service.create(dto, actorName(req));
  }

  @Get()
  findAll(@Query() query: any) { return this.service.findAll(query); }

  @Get('estatisticas')
  stats() { return this.service.stats(); }

  @Get(':id')
  findOne(@Param('id') id: string) { return this.service.findOne(id); }

  @Patch(':id/situacao')
  updateSituacao(@Param('id') id: string, @Body() dto: UpdateSituacaoDto, @Req() req: AuthenticatedRequest) {
    return this.service.updateSituacao(id, dto, actorName(req));
  }

  @Patch(':id/triagem')
  registrarTriagem(@Param('id') id: string, @Body() dto: RegistrarTriagemDto, @Req() req: AuthenticatedRequest) {
    return this.service.registrarTriagem(id, dto, actorName(req));
  }

  @Patch(':id/acompanhamento')
  atualizarAcompanhamento(@Param('id') id: string, @Body() dto: AtualizarAcompanhamentoDto, @Req() req: AuthenticatedRequest) {
    return this.service.atualizarAcompanhamento(id, dto, actorName(req));
  }

  @Post(':id/tentativas-contato')
  addTentativa(@Param('id') id: string, @Body() dto: CreateTentativaContatoDto, @Req() req: AuthenticatedRequest) {
    return this.service.addTentativa(id, dto, actorName(req));
  }
}
