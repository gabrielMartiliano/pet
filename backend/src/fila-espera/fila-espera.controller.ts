import { Body, Controller, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { FilaEsperaService } from './fila-espera.service';
import { CreateFilaEsperaDto } from './dto/create-fila-espera.dto';
import { UpdateSituacaoDto } from './dto/update-situacao.dto';
import { CreateTentativaContatoDto } from './dto/create-tentativa-contato.dto';
import { RegistrarTriagemDto } from './dto/registrar-triagem.dto';
import { UpdateAcompanhamentoDto } from './dto/update-acompanhamento.dto';
import { UpdateEquipeEncaminhamentoDto } from './dto/update-equipe-encaminhamento.dto';
import { RetificarTriagemDto } from './dto/retificar-triagem.dto';
import { AtualizarModalidadesDto } from './dto/atualizar-modalidades.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Functions } from '../auth/decorators/roles.decorator';

type AuthenticatedRequest = Request & { user: { id: number; nome: string } };

@Controller('fila-espera')
export class FilaEsperaController {
  constructor(private readonly service: FilaEsperaService) {}

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  create(@Body() dto: CreateFilaEsperaDto, @Req() req: AuthenticatedRequest) {
    return this.service.create(dto, req.user);
  }

  @Get()
  findAll(@Query() query: any) {
    return this.service.findAll(query);
  }

  @Get('estatisticas')
  stats() {
    return this.service.stats();
  }

  // Rota estática antes de :id para não ser interpretada como identificador.
  @Get('equipe')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Functions('COORDENADOR', 'SUPERVISOR')
  equipe(@Query('funcao') funcao: string) {
    return this.service.listEquipe(funcao);
  }

  @Patch('encaminhamentos/:encaminhamentoId/equipe')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Functions('COORDENADOR')
  atualizarEquipeEncaminhamento(
    @Param('encaminhamentoId') encaminhamentoId: string,
    @Body() dto: UpdateEquipeEncaminhamentoDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.service.atualizarEquipeEncaminhamento(encaminhamentoId, dto, req.user);
  }

  @Get(':id/historico-completo')
  @UseGuards(JwtAuthGuard, RolesGuard)
  historicoCompleto(@Param('id') id: string, @Query() query: any) {
    return this.service.historicoCompleto(id, query);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.service.findOne(id);
  }

  @Patch(':id/triagem')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Functions('COORDENADOR', 'SUPERVISOR')
  registrarTriagem(@Param('id') id: string, @Body() dto: RegistrarTriagemDto, @Req() req: AuthenticatedRequest) {
    return this.service.registrarTriagem(id, dto, req.user);
  }

  @Patch(':id/triagem/modalidades')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Functions('COORDENADOR')
  atualizarModalidades(@Param('id') id: string, @Body() dto: AtualizarModalidadesDto, @Req() req: AuthenticatedRequest) {
    return this.service.atualizarModalidadesCEPSI(id, dto, req.user);
  }

  @Patch(':id/triagem/retificar')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Functions('COORDENADOR')
  retificarTriagem(@Param('id') id: string, @Body() dto: RetificarTriagemDto, @Req() req: AuthenticatedRequest) {
    return this.service.retificarTriagemExterna(id, dto, req.user);
  }

  @Patch(':id/situacao')
  @UseGuards(JwtAuthGuard, RolesGuard)
  updateSituacao(@Param('id') id: string, @Body() dto: UpdateSituacaoDto, @Req() req: AuthenticatedRequest) {
    return this.service.updateSituacao(id, dto, req.user);
  }

  @Patch(':id/acompanhamento')
  @UseGuards(JwtAuthGuard, RolesGuard)
  updateAcompanhamento(@Param('id') id: string, @Body() dto: UpdateAcompanhamentoDto, @Req() req: AuthenticatedRequest) {
    return this.service.updateAcompanhamento(id, dto, req.user);
  }

  @Post(':id/tentativas-contato')
  @UseGuards(JwtAuthGuard, RolesGuard)
  addTentativa(@Param('id') id: string, @Body() dto: CreateTentativaContatoDto, @Req() req: AuthenticatedRequest) {
    return this.service.addTentativa(id, dto, req.user);
  }
}
