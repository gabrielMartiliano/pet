import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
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
import {
  AnyPermissions,
  Functions,
  Permissions,
} from '../auth/decorators/roles.decorator';

type AuthenticatedRequest = Request & { user: { id: number; nome: string } };

@Controller('fila-espera')
@UseGuards(JwtAuthGuard, RolesGuard)
export class FilaEsperaController {
  constructor(private readonly service: FilaEsperaService) {}

  @Post()
  @Permissions({ modulo: 'FILA_ESPERA', acao: 'CRIAR' })
  create(@Body() dto: CreateFilaEsperaDto, @Req() req: AuthenticatedRequest) {
    return this.service.create(dto, req.user);
  }

  @Get()
  @AnyPermissions(
    { modulo: 'FILA_ESPERA', acao: 'VISUALIZAR' },
    { modulo: 'TRIAGENS', acao: 'VISUALIZAR' },
  )
  findAll(@Query() query: Record<string, string | undefined>) {
    return this.service.findAll(query);
  }

  @Get('estatisticas')
  @Permissions({ modulo: 'FILA_ESPERA', acao: 'VISUALIZAR' })
  stats() {
    return this.service.stats();
  }

  // Rota estática antes de :id para não ser interpretada como identificador.
  @Get('equipe')
  @Functions('COORDENADOR', 'SUPERVISOR')
  equipe(@Query('funcao') funcao: string) {
    return this.service.listEquipe(funcao);
  }

  @Patch('encaminhamentos/:encaminhamentoId/equipe')
  @Functions('COORDENADOR')
  @Permissions({ modulo: 'TRIAGENS', acao: 'EDITAR' })
  atualizarEquipeEncaminhamento(
    @Param('encaminhamentoId') encaminhamentoId: string,
    @Body() dto: UpdateEquipeEncaminhamentoDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.service.atualizarEquipeEncaminhamento(
      encaminhamentoId,
      dto,
      req.user,
    );
  }

  @Get(':id/historico-completo')
  @AnyPermissions(
    { modulo: 'FILA_ESPERA', acao: 'VISUALIZAR' },
    { modulo: 'TRIAGENS', acao: 'VISUALIZAR' },
  )
  historicoCompleto(
    @Param('id') id: string,
    @Query() query: Record<string, string | undefined>,
  ) {
    return this.service.historicoCompleto(id, query);
  }

  @Get(':id')
  @AnyPermissions(
    { modulo: 'FILA_ESPERA', acao: 'VISUALIZAR' },
    { modulo: 'TRIAGENS', acao: 'VISUALIZAR' },
  )
  findOne(@Param('id') id: string) {
    return this.service.findOne(id);
  }

  @Patch(':id/triagem')
  @Functions('COORDENADOR', 'SUPERVISOR')
  @Permissions({ modulo: 'TRIAGENS', acao: 'CRIAR' })
  registrarTriagem(
    @Param('id') id: string,
    @Body() dto: RegistrarTriagemDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.service.registrarTriagem(id, dto, req.user);
  }

  @Patch(':id/triagem/modalidades')
  @Functions('COORDENADOR')
  @Permissions({ modulo: 'TRIAGENS', acao: 'EDITAR' })
  atualizarModalidades(
    @Param('id') id: string,
    @Body() dto: AtualizarModalidadesDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.service.atualizarModalidadesCEPSI(id, dto, req.user);
  }

  @Patch(':id/triagem/retificar')
  @Functions('COORDENADOR')
  @Permissions({ modulo: 'TRIAGENS', acao: 'EDITAR' })
  retificarTriagem(
    @Param('id') id: string,
    @Body() dto: RetificarTriagemDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.service.retificarTriagemExterna(id, dto, req.user);
  }

  @Patch(':id/situacao')
  @Permissions({ modulo: 'FILA_ESPERA', acao: 'EDITAR' })
  updateSituacao(
    @Param('id') id: string,
    @Body() dto: UpdateSituacaoDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.service.updateSituacao(id, dto, req.user);
  }

  @Patch(':id/acompanhamento')
  @Permissions({ modulo: 'FILA_ESPERA', acao: 'EDITAR' })
  updateAcompanhamento(
    @Param('id') id: string,
    @Body() dto: UpdateAcompanhamentoDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.service.updateAcompanhamento(id, dto, req.user);
  }

  @Post(':id/tentativas-contato')
  @Permissions({ modulo: 'FILA_ESPERA', acao: 'EDITAR' })
  addTentativa(
    @Param('id') id: string,
    @Body() dto: CreateTentativaContatoDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.service.addTentativa(id, dto, req.user);
  }
}
