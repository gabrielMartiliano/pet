import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { AgendamentosService } from './agendamentos.service';
import { CreateAgendamentoDto } from './dto/create-agendamento.dto';
import { UpdateAgendamentoDto } from './dto/update-agendamento.dto';
import { UpdateStatusAgendamentoDto } from './dto/update-status-agendamento.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Functions } from '../auth/decorators/roles.decorator';

type AuthenticatedRequest = Request & { user: { id: number; nome: string } };

@Controller('agendamentos')
@UseGuards(JwtAuthGuard, RolesGuard)
@Functions('COORDENADOR', 'SUPERVISOR', 'RECEPCAO')
export class AgendamentosController {
  constructor(private readonly service: AgendamentosService) {}

  @Get('compatibilidade-equipe')
  compatibilidadeEquipe(@Query('estagiariosIds') estagiarios: string, @Query('supervisoresIds') supervisores: string) {
    const parse = (value: string) => (value || '').split(',').map(Number).filter((id) => Number.isInteger(id) && id > 0);
    return this.service.compatibilidadeEquipe(parse(estagiarios), parse(supervisores));
  }

  @Get('profissionais')
  profissionais() { return this.service.listarProfissionais(); }

  @Get('disponibilidade')
  disponibilidade(@Query('dataInicio') dataInicio: string, @Query('dataFim') dataFim: string, @Query('profissionalIds') ids: string) {
    return this.service.disponibilidade({ dataInicio, dataFim, profissionalIds: (ids || '').split(',').map(Number).filter(Number.isInteger) });
  }

  @Get('horarios-trabalho')
  horarios(@Query('profissionalId') id?: string, @Query('profissionalIds') ids?: string) {
    const profissionalIds = (ids || '').split(',').map(Number).filter((value) => Number.isInteger(value) && value > 0);
    return this.service.listarHorarios(id ? Number(id) : undefined, profissionalIds);
  }

  @Post('horarios-trabalho/:profissionalId')
  @Functions('COORDENADOR')
  salvarHorarios(@Param('profissionalId') id: string, @Body() body: { horarios: Array<{ diaSemana: number; horaInicio: string; horaFim: string; ativo?: boolean }> }) {
    return this.service.salvarHorarios(Number(id), body.horarios || []);
  }

  @Get('bloqueios')
  bloqueios(@Query('profissionalId') id?: string, @Query('de') de?: string, @Query('ate') ate?: string) {
    return this.service.listarBloqueios(id ? Number(id) : undefined, de, ate);
  }

  @Post('bloqueios')
  @Functions('COORDENADOR')
  criarBloqueio(@Body() body: { profissionalId: number; dataInicio: string; dataFim: string; motivo: string }, @Req() req: AuthenticatedRequest) {
    return this.service.criarBloqueio(body, req.user);
  }

  @Delete('bloqueios/:id')
  @Functions('COORDENADOR')
  removerBloqueio(@Param('id') id: string) { return this.service.removerBloqueio(id); }

  @Get()
  listar(@Query() query: { de?: string; ate?: string; status?: string; paciente?: string }) {
    return this.service.listar(query);
  }

  @Get(':id')
  buscar(@Param('id') id: string) {
    return this.service.buscar(id);
  }

  @Post()
  criar(@Body() dto: CreateAgendamentoDto, @Req() req: AuthenticatedRequest) {
    return this.service.criar(dto, req.user);
  }

  @Patch(':id/remarcar')
  remarcar(@Param('id') id: string, @Body() dto: UpdateAgendamentoDto, @Req() req: AuthenticatedRequest) {
    return this.service.remarcar(id, dto, req.user);
  }

  @Patch(':id/status')
  atualizarStatus(@Param('id') id: string, @Body() dto: UpdateStatusAgendamentoDto, @Req() req: AuthenticatedRequest) {
    return this.service.atualizarStatus(id, dto, req.user);
  }
}
