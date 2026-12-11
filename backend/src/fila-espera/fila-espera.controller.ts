import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { FilaEsperaService } from './fila-espera.service';
import { CreateFilaEsperaDto } from './dto/create-fila-espera.dto';
import { UpdateSituacaoDto } from './dto/update-situacao.dto';
import { CreateTentativaContatoDto } from './dto/create-tentativa-contato.dto';
import { RegistrarTriagemDto } from './dto/registrar-triagem.dto';
import { UpdateAcompanhamentoDto } from './dto/update-acompanhamento.dto';
import { UpdateEquipeEncaminhamentoDto } from './dto/update-equipe-encaminhamento.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Functions } from '../auth/decorators/roles.decorator';

@Controller('fila-espera')
export class FilaEsperaController {
  constructor(private readonly service: FilaEsperaService) {}

  @Post()
  create(@Body() dto: CreateFilaEsperaDto) {
    return this.service.create(dto);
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
  ) {
    return this.service.atualizarEquipeEncaminhamento(encaminhamentoId, dto);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.service.findOne(id);
  }

  @Patch(':id/triagem')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Functions('COORDENADOR', 'SUPERVISOR')
  registrarTriagem(@Param('id') id: string, @Body() dto: RegistrarTriagemDto) {
    return this.service.registrarTriagem(id, dto);
  }

  @Patch(':id/situacao')
  updateSituacao(@Param('id') id: string, @Body() dto: UpdateSituacaoDto) {
    return this.service.updateSituacao(id, dto);
  }

  @Patch(':id/acompanhamento')
  updateAcompanhamento(@Param('id') id: string, @Body() dto: UpdateAcompanhamentoDto) {
    return this.service.updateAcompanhamento(id, dto);
  }

  @Post(':id/tentativas-contato')
  addTentativa(@Param('id') id: string, @Body() dto: CreateTentativaContatoDto) {
    return this.service.addTentativa(id, dto);
  }
}
