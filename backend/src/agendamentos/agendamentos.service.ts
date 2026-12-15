import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, StatusAgendamento, UserFunction } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateAgendamentoDto } from './dto/create-agendamento.dto';
import { UpdateAgendamentoDto } from './dto/update-agendamento.dto';
import { UpdateStatusAgendamentoDto } from './dto/update-status-agendamento.dto';

type Actor = { id: number; nome: string };
const STATUS_BLOQUEIAM_HORARIO: StatusAgendamento[] = ['AGENDADO', 'CONFIRMADO'];
const STATUS_TERMINAIS: StatusAgendamento[] = ['CANCELADO', 'REALIZADO', 'FALTA'];

const includeAgendamento = {
  paciente: { select: { id: true, nomeCompleto: true, nomeSocial: true, telefoneCelular: true } },
  encaminhamento: {
    select: {
      id: true, modalidade: true, situacao: true,
      estagiariosIds: true, estagiariosNomesSnapshot: true,
      supervisoresIds: true, supervisoresNomesSnapshot: true,
      estagiarioId: true, estagiarioNomeSnapshot: true,
      supervisorId: true, supervisorNomeSnapshot: true,
      triagem: { select: { filaEspera: { select: { pacienteId: true } } } },
    },
  },
  historico: { orderBy: { createdAt: 'desc' as const } },
};

@Injectable()
export class AgendamentosService {
  constructor(private readonly prisma: PrismaService) {}

  private intervalo(dataInicio: string, dataFim: string) {
    const inicio = new Date(dataInicio);
    const fim = new Date(dataFim);
    if (Number.isNaN(inicio.getTime()) || Number.isNaN(fim.getTime()) || fim <= inicio) {
      throw new BadRequestException('Informe um intervalo de data e horário válido. O término deve ser posterior ao início.');
    }
    if (fim.getTime() - inicio.getTime() > 8 * 60 * 60 * 1000) {
      throw new BadRequestException('A duração do agendamento não pode ultrapassar 8 horas.');
    }
    return { inicio, fim };
  }

  private async validarEquipe(encaminhamentoId: string, pacienteId: string, estagiariosIds?: number[], supervisoresIds?: number[]) {
    const referral = await this.prisma.encaminhamentoCEPSI.findUnique({
      where: { id: encaminhamentoId },
      include: { triagem: { select: { filaEspera: { select: { pacienteId: true } } } } },
    });
    if (!referral) throw new NotFoundException('Encaminhamento do CEPSI não encontrado.');
    if (referral.triagem.filaEspera.pacienteId !== pacienteId) {
      throw new BadRequestException('O encaminhamento selecionado não pertence ao paciente informado.');
    }
    if (['CANCELADO', 'FINALIZADO'].includes(referral.situacao)) {
      throw new BadRequestException('Não é possível agendar um encaminhamento cancelado ou finalizado.');
    }

    const legacyInterns = referral.estagiarioId ? [referral.estagiarioId] : [];
    const legacySupervisors = referral.supervisorId ? [referral.supervisorId] : [];
    const interns = estagiariosIds?.length ? estagiariosIds : (referral.estagiariosIds.length ? referral.estagiariosIds : legacyInterns);
    const supervisors = supervisoresIds?.length ? supervisoresIds : (referral.supervisoresIds.length ? referral.supervisoresIds : legacySupervisors);
    if (!interns.length || !supervisors.length) {
      throw new BadRequestException('Designe ao menos um estagiário e um supervisor no encaminhamento antes de agendar.');
    }

    const allowedInterns = referral.estagiariosIds.length ? referral.estagiariosIds : legacyInterns;
    const allowedSupervisors = referral.supervisoresIds.length ? referral.supervisoresIds : legacySupervisors;
    if (interns.some((id) => !allowedInterns.includes(id)) || supervisors.some((id) => !allowedSupervisors.includes(id))) {
      throw new BadRequestException('A equipe do agendamento deve pertencer à equipe designada no encaminhamento.');
    }

    const ids = [...new Set([...interns, ...supervisors])];
    const users = await this.prisma.user.findMany({
      where: { id: { in: ids }, ativo: true },
      select: { id: true, nome: true, funcoes: true },
    });
    if (users.length !== ids.length) throw new BadRequestException('Um ou mais integrantes estão inativos ou não existem.');
    const byId = new Map(users.map((user) => [user.id, user]));
    for (const id of interns) if (!byId.get(id)?.funcoes.includes(UserFunction.ESTAGIARIO)) {
      throw new BadRequestException('Todos os integrantes selecionados como estagiários precisam ter a função ESTAGIARIO.');
    }
    for (const id of supervisors) if (!byId.get(id)?.funcoes.includes(UserFunction.SUPERVISOR)) {
      throw new BadRequestException('Todos os integrantes selecionados como supervisores precisam ter a função SUPERVISOR.');
    }
    return {
      interns,
      supervisors,
      internNames: interns.map((id) => byId.get(id)!.nome),
      supervisorNames: supervisors.map((id) => byId.get(id)!.nome),
    };
  }

  private partesPalmas(data: Date) {
    const partes = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/Araguaina', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    }).formatToParts(data);
    const get = (type: string) => partes.find((p) => p.type === type)?.value ?? '';
    const dias: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
    return { dia: dias[get('weekday')], hora: `${get('hour')}:${get('minute')}` };
  }

  private async validarDisponibilidade(
    tx: Prisma.TransactionClient, inicio: Date, fim: Date, interns: number[], supervisors: number[],
  ) {
    const ids = [...new Set([...interns, ...supervisors])];
    const ini = this.partesPalmas(inicio);
    const end = this.partesPalmas(fim);
    if (ini.dia !== end.dia || end.hora <= ini.hora) {
      throw new BadRequestException('O atendimento deve começar e terminar no mesmo dia de trabalho local.');
    }
    const schedules = await tx.horarioTrabalhoProfissional.findMany({
      where: { profissionalId: { in: ids }, diaSemana: ini.dia, ativo: true },
    });
    const blocks = await tx.bloqueioAgenda.findMany({
      where: { profissionalId: { in: ids }, dataInicio: { lt: fim }, dataFim: { gt: inicio } },
      include: { profissional: { select: { nome: true } } },
    });
    const errors: string[] = [];
    for (const id of ids) {
      const slots = schedules.filter((s) => s.profissionalId === id);
      const covered = slots.some((s) => s.horaInicio <= ini.hora && s.horaFim >= end.hora);
      if (!covered) {
        const user = await tx.user.findUnique({ where: { id }, select: { nome: true } });
        errors.push(`${user?.nome ?? `Profissional ${id}`} não possui horário de trabalho cadastrado que cubra todo o período (${ini.hora}–${end.hora}).`);
      }
    }
    if (blocks.length) errors.push(...blocks.map((b) => `${b.profissional.nome} possui bloqueio: ${b.motivo}.`));
    if (errors.length) throw new ConflictException(errors);
  }

  async compatibilidadeEquipe(estagiariosIds: number[], supervisoresIds: number[]) {
    const ids = [...new Set([...estagiariosIds, ...supervisoresIds].filter((id) => Number.isInteger(id) && id > 0))];
    if (!estagiariosIds.length || !supervisoresIds.length || ids.length !== estagiariosIds.length + supervisoresIds.length) {
      throw new BadRequestException('Informe ao menos um estagiário e um supervisor, sem repetir integrantes.');
    }
    const [users, schedules] = await Promise.all([
      this.prisma.user.findMany({ where: { id: { in: ids }, ativo: true }, select: { id: true, nome: true, funcoes: true } }),
      this.prisma.horarioTrabalhoProfissional.findMany({ where: { profissionalId: { in: ids }, ativo: true }, orderBy: [{ diaSemana: 'asc' }, { horaInicio: 'asc' }] }),
    ]);
    if (users.length !== ids.length) throw new BadRequestException('Um ou mais integrantes estão inativos ou não existem.');
    for (const id of estagiariosIds) if (!users.find((u) => u.id === id)?.funcoes.includes(UserFunction.ESTAGIARIO)) throw new BadRequestException('Um integrante selecionado não possui a função de estagiário.');
    for (const id of supervisoresIds) if (!users.find((u) => u.id === id)?.funcoes.includes(UserFunction.SUPERVISOR)) throw new BadRequestException('Um integrante selecionado não possui a função de supervisor.');

    const dias = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];
    const minutos = (value: string) => { const [h, m] = value.split(':').map(Number); return h * 60 + m; };
    const hora = (value: number) => `${String(Math.floor(value / 60)).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}`;
    const intersecoes = Array.from({ length: 7 }, (_, diaSemana) => {
      let faixas = [{ inicio: 0, fim: 24 * 60 }];
      for (const id of ids) {
        const doDia = schedules.filter((item) => item.profissionalId === id && item.diaSemana === diaSemana);
        const proximas: Array<{ inicio: number; fim: number }> = [];
        for (const faixa of faixas) for (const item of doDia) {
          const inicio = Math.max(faixa.inicio, minutos(item.horaInicio));
          const fim = Math.min(faixa.fim, minutos(item.horaFim));
          if (fim > inicio) proximas.push({ inicio, fim });
        }
        faixas = proximas;
      }
      return { diaSemana, dia: dias[diaSemana], horarios: faixas.sort((a, b) => a.inicio - b.inicio).map((f) => ({ inicio: hora(f.inicio), fim: hora(f.fim) })) };
    });
    return {
      integrantes: ids.map((id) => ({ id, nome: users.find((u) => u.id === id)!.nome, funcao: estagiariosIds.includes(id) ? 'ESTAGIARIO' : 'SUPERVISOR', horarios: schedules.filter((h) => h.profissionalId === id).map((h) => ({ diaSemana: h.diaSemana, dia: dias[h.diaSemana], inicio: h.horaInicio, fim: h.horaFim })) })),
      horariosComuns: intersecoes.filter((d) => d.horarios.length > 0),
      possuiHorarioComum: intersecoes.some((d) => d.horarios.length > 0),
    };
  }

  async listarProfissionais() {
    return this.prisma.user.findMany({
      where: { ativo: true, funcoes: { hasSome: [UserFunction.ESTAGIARIO, UserFunction.SUPERVISOR] } },
      select: { id: true, nome: true, funcoes: true }, orderBy: { nome: 'asc' },
    });
  }

  async disponibilidade(query: { dataInicio: string; dataFim: string; profissionalIds: number[] }) {
    const { inicio, fim } = this.intervalo(query.dataInicio, query.dataFim);
    const ids = [...new Set(query.profissionalIds)];
    if (!ids.length) throw new BadRequestException('Informe ao menos um profissional.');
    const ini = this.partesPalmas(inicio); const end = this.partesPalmas(fim);
    const [users, schedules, blocks, appointments] = await Promise.all([
      this.prisma.user.findMany({ where: { id: { in: ids }, ativo: true }, select: { id: true, nome: true } }),
      this.prisma.horarioTrabalhoProfissional.findMany({ where: { profissionalId: { in: ids }, diaSemana: ini.dia, ativo: true } }),
      this.prisma.bloqueioAgenda.findMany({ where: { profissionalId: { in: ids }, dataInicio: { lt: fim }, dataFim: { gt: inicio } }, include: { profissional: { select: { id: true, nome: true } } } }),
      this.prisma.agendamento.findMany({ where: { status: { in: STATUS_BLOQUEIAM_HORARIO }, dataInicio: { lt: fim }, dataFim: { gt: inicio }, OR: [{ estagiariosIds: { hasSome: ids } }, { supervisoresIds: { hasSome: ids } }] }, select: { estagiariosIds: true, supervisoresIds: true, paciente: { select: { nomeCompleto: true } } } }),
    ]);
    return users.map((user) => {
      const work = schedules.some((s) => s.profissionalId === user.id && s.horaInicio <= ini.hora && s.horaFim >= end.hora && ini.dia === end.dia);
      const block = blocks.find((b) => b.profissionalId === user.id);
      const occupied = appointments.some((a) => a.estagiariosIds.includes(user.id) || a.supervisoresIds.includes(user.id));
      return { profissionalId: user.id, nome: user.nome, disponivel: work && !block && !occupied, motivo: !work ? 'Fora do horário de trabalho cadastrado' : block ? `Bloqueado: ${block.motivo}` : occupied ? 'Já possui agendamento no período' : null };
    });
  }

  async listarHorarios(profissionalId?: number, profissionalIds: number[] = []) {
    const ids = [...new Set(profissionalIds.filter((id) => Number.isInteger(id) && id > 0))];
    return this.prisma.horarioTrabalhoProfissional.findMany({
      where: profissionalId
        ? { profissionalId }
        : ids.length ? { profissionalId: { in: ids }, ativo: true } : {},
      include: { profissional: { select: { id: true, nome: true, funcoes: true } } },
      orderBy: [{ profissionalId: 'asc' }, { diaSemana: 'asc' }, { horaInicio: 'asc' }],
    });
  }

  async salvarHorarios(profissionalId: number, horarios: Array<{ diaSemana: number; horaInicio: string; horaFim: string; ativo?: boolean }>) {
    const user = await this.prisma.user.findFirst({ where: { id: profissionalId, ativo: true, funcoes: { hasSome: [UserFunction.ESTAGIARIO, UserFunction.SUPERVISOR] } } });
    if (!user) throw new NotFoundException('Profissional ativo não encontrado.');
    for (const h of horarios) {
      if (!Number.isInteger(h.diaSemana) || h.diaSemana < 0 || h.diaSemana > 6 || !/^([01]\d|2[0-3]):[0-5]\d$/.test(h.horaInicio) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(h.horaFim) || h.horaFim <= h.horaInicio) {
        throw new BadRequestException('Confira os dias e horários informados. Use HH:mm e término posterior ao início.');
      }
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.horarioTrabalhoProfissional.deleteMany({ where: { profissionalId } });
      if (horarios.length) await tx.horarioTrabalhoProfissional.createMany({
        data: horarios.map((h) => ({ profissionalId, diaSemana: h.diaSemana, horaInicio: h.horaInicio, horaFim: h.horaFim, ativo: h.ativo ?? true })),
      });
    });
    return this.listarHorarios(profissionalId);
  }

  async listarBloqueios(profissionalId?: number, de?: string, ate?: string) {
    const inicio = de ? new Date(`${de}T00:00:00-03:00`) : undefined;
    const fim = ate ? new Date(`${ate}T23:59:59.999-03:00`) : undefined;
    return this.prisma.bloqueioAgenda.findMany({
      where: { ...(profissionalId ? { profissionalId } : {}), ...(inicio || fim ? { ...(inicio ? { dataFim: { gt: inicio } } : {}), ...(fim ? { dataInicio: { lt: fim } } : {}) } : {}) },
      include: { profissional: { select: { id: true, nome: true, funcoes: true } } }, orderBy: { dataInicio: 'asc' },
    });
  }

  async criarBloqueio(dto: { profissionalId: number; dataInicio: string; dataFim: string; motivo: string }, actor: Actor) {
    const inicio = new Date(dto.dataInicio); const fim = new Date(dto.dataFim);
    if (Number.isNaN(inicio.getTime()) || Number.isNaN(fim.getTime()) || fim <= inicio) throw new BadRequestException('Informe um período válido para o bloqueio.');
    if (!dto.motivo?.trim()) throw new BadRequestException('Informe o motivo do bloqueio.');
    const user = await this.prisma.user.findFirst({ where: { id: dto.profissionalId, ativo: true, funcoes: { hasSome: [UserFunction.ESTAGIARIO, UserFunction.SUPERVISOR] } } });
    if (!user) throw new NotFoundException('Profissional ativo não encontrado.');
    return this.prisma.bloqueioAgenda.create({ data: { profissionalId: user.id, dataInicio: inicio, dataFim: fim, motivo: dto.motivo.trim(), criadoPorId: actor.id, criadoPorNome: actor.nome }, include: { profissional: { select: { id: true, nome: true } } } });
  }

  async removerBloqueio(id: string) {
    const found = await this.prisma.bloqueioAgenda.findUnique({ where: { id } });
    if (!found) throw new NotFoundException('Bloqueio não encontrado.');
    await this.prisma.bloqueioAgenda.delete({ where: { id } });
    return { sucesso: true };
  }

  private async verificarConflito(
    tx: Prisma.TransactionClient,
    inicio: Date,
    fim: Date,
    pacienteId: string,
    interns: number[],
    supervisors: number[],
    ignorarId?: string,
  ) {
    await this.validarDisponibilidade(tx, inicio, fim, interns, supervisors);
    const ids = [...interns, ...supervisors];
    const conflict = await tx.agendamento.findFirst({
      where: {
        ...(ignorarId ? { id: { not: ignorarId } } : {}),
        status: { in: STATUS_BLOQUEIAM_HORARIO },
        dataInicio: { lt: fim },
        dataFim: { gt: inicio },
        OR: [
          { pacienteId },
          { estagiariosIds: { hasSome: ids } },
          { supervisoresIds: { hasSome: ids } },
        ],
      },
      include: { paciente: { select: { nomeCompleto: true } } },
    });
    if (conflict) {
      throw new ConflictException(`Conflito de horário: o paciente ou algum integrante da equipe já possui agendamento neste período (${conflict.paciente.nomeCompleto}).`);
    }
  }

  async listar(query: { de?: string; ate?: string; status?: string; paciente?: string }) {
    const where: Prisma.AgendamentoWhereInput = {};
    if (query.de || query.ate) {
      const inicio = query.de ? new Date(`${query.de}T00:00:00.000-03:00`) : undefined;
      const fim = query.ate ? new Date(`${query.ate}T23:59:59.999-03:00`) : undefined;
      if ((inicio && Number.isNaN(inicio.getTime())) || (fim && Number.isNaN(fim.getTime()))) {
        throw new BadRequestException('Período de consulta inválido.');
      }
      where.dataInicio = { ...(inicio ? { gte: inicio } : {}), ...(fim ? { lte: fim } : {}) };
    }
    if (query.status && Object.values(StatusAgendamento).includes(query.status as StatusAgendamento)) {
      where.status = query.status as StatusAgendamento;
    }
    if (query.paciente?.trim()) {
      where.paciente = { OR: [
        { nomeCompleto: { contains: query.paciente.trim(), mode: 'insensitive' } },
        { nomeSocial: { contains: query.paciente.trim(), mode: 'insensitive' } },
      ] };
    }
    const data = await this.prisma.agendamento.findMany({
      where, include: includeAgendamento, orderBy: { dataInicio: 'asc' }, take: 300,
    });
    return { data, total: data.length };
  }

  async buscar(id: string) {
    const item = await this.prisma.agendamento.findUnique({ where: { id }, include: includeAgendamento });
    if (!item) throw new NotFoundException('Agendamento não encontrado.');
    return item;
  }

  async criar(dto: CreateAgendamentoDto, actor: Actor) {
    const { inicio, fim } = this.intervalo(dto.dataInicio, dto.dataFim);
    const team = await this.validarEquipe(dto.encaminhamentoId, dto.pacienteId, dto.estagiariosIds, dto.supervisoresIds);
    try {
      return await this.prisma.$transaction(async (tx) => {
        await this.verificarConflito(tx, inicio, fim, dto.pacienteId, team.interns, team.supervisors);
        const created = await tx.agendamento.create({
          data: {
            pacienteId: dto.pacienteId,
            encaminhamentoId: dto.encaminhamentoId,
            dataInicio: inicio,
            dataFim: fim,
            observacao: dto.observacao?.trim() || null,
            estagiariosIds: team.interns,
            estagiariosNomesSnapshot: team.internNames,
            supervisoresIds: team.supervisors,
            supervisoresNomesSnapshot: team.supervisorNames,
            criadoPorId: actor.id,
            criadoPorNome: actor.nome,
            historico: { create: {
              autorId: actor.id, autorNome: actor.nome, acao: 'CRIADO',
              valorNovo: `${inicio.toISOString()} — ${fim.toISOString()}`,
            } },
          },
          include: includeAgendamento,
        });
        return created;
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    } catch (error: any) {
      if (error?.code === 'P2034') throw new ConflictException('Outro agendamento foi registrado simultaneamente. Atualize a agenda e tente novamente.');
      throw error;
    }
  }

  async remarcar(id: string, dto: UpdateAgendamentoDto, actor: Actor) {
    const { inicio, fim } = this.intervalo(dto.dataInicio, dto.dataFim);
    const current = await this.buscar(id);
    if (STATUS_TERMINAIS.includes(current.status)) throw new BadRequestException('Agendamentos encerrados não podem ser remarcados.');
    try {
      return await this.prisma.$transaction(async (tx) => {
        await this.verificarConflito(tx, inicio, fim, current.pacienteId, current.estagiariosIds, current.supervisoresIds, id);
        const updated = await tx.agendamento.update({
          where: { id },
          data: {
            dataInicio: inicio, dataFim: fim,
            ...(dto.observacao !== undefined ? { observacao: dto.observacao.trim() || null } : {}),
            historico: { create: {
              autorId: actor.id, autorNome: actor.nome, acao: 'REMARCADO',
              valorAnterior: `${current.dataInicio.toISOString()} — ${current.dataFim.toISOString()}`,
              valorNovo: `${inicio.toISOString()} — ${fim.toISOString()}`,
              justificativa: dto.justificativa?.trim() || null,
            } },
          },
          include: includeAgendamento,
        });
        return updated;
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    } catch (error: any) {
      if (error?.code === 'P2034') throw new ConflictException('Outro agendamento foi registrado simultaneamente. Atualize a agenda e tente novamente.');
      throw error;
    }
  }

  async atualizarStatus(id: string, dto: UpdateStatusAgendamentoDto, actor: Actor) {
    const current = await this.buscar(id);
    if (current.status === 'CANCELADO' || current.status === 'REALIZADO' || current.status === 'FALTA') {
      throw new BadRequestException('Este agendamento já foi encerrado.');
    }
    if (dto.status === 'CANCELADO' && !dto.justificativa?.trim()) {
      throw new BadRequestException('Informe a justificativa para cancelar o agendamento.');
    }
    const updated = await this.prisma.agendamento.update({
      where: { id },
      data: {
        status: dto.status,
        ...(dto.status === 'CANCELADO' ? { motivoCancelamento: dto.justificativa!.trim() } : {}),
        historico: { create: {
          autorId: actor.id, autorNome: actor.nome, acao: 'STATUS_ALTERADO',
          valorAnterior: current.status, valorNovo: dto.status,
          justificativa: dto.justificativa?.trim() || null,
        } },
      },
      include: includeAgendamento,
    });
    return updated;
  }
}
