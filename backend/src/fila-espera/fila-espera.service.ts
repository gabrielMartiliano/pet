import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  ModalidadeCEPSI,
  ResultadoTriagem,
  SituacaoFila,
  SituacaoEncaminhamentoCEPSI,
  UserFunction,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateFilaEsperaDto } from './dto/create-fila-espera.dto';
import { UpdateSituacaoDto } from './dto/update-situacao.dto';
import { CreateTentativaContatoDto } from './dto/create-tentativa-contato.dto';
import { RegistrarTriagemDto } from './dto/registrar-triagem.dto';
import { UpdateAcompanhamentoDto } from './dto/update-acompanhamento.dto';
import { UpdateEquipeEncaminhamentoDto } from './dto/update-equipe-encaminhamento.dto';
import { RetificarTriagemDto } from './dto/retificar-triagem.dto';
import { AtualizarModalidadesDto } from './dto/atualizar-modalidades.dto';

type AuditActor = { id: number; nome: string };

const FUSO_CEPSI = 'America/Araguaina';

function dateKeyInCepsiTimezone(date: Date): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: FUSO_CEPSI,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}`;
}

function parseTriageCalendarDate(value: string): { key: string; date: Date } | null {
  let key: string;

  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [year, month, day] = value.split('-').map(Number);
    const calendarDate = new Date(Date.UTC(year, month - 1, day));
    if (!year || !month || !day || calendarDate.toISOString().slice(0, 10) !== value) {
      return null;
    }
    key = value;
  } else {
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return null;
    key = dateKeyInCepsiTimezone(parsed);
  }

  // Meio-dia UTC representa a data sem deslocá-la para o dia anterior/seguinte.
  return { key, date: new Date(`${key}T12:00:00.000Z`) };
}

const SITUACOES_TERMINAIS: SituacaoFila[] = [
  'DESISTIU',
  'FINALIZADO',
  'CANCELADO',
  'ENCAMINHADO_OUTRO_SERVICO',
];

const INCLUDE_TRIAGEM_RESUMO = {
  orderBy: { dataTriagem: 'desc' as const },
  take: 1,
  include: {
    responsavel: { select: { id: true, nome: true, funcoes: true } },
    encaminhamentos: {
      include: {
        estagiario: { select: { id: true, nome: true } },
        supervisor: { select: { id: true, nome: true } },
      },
    },
  },
};

@Injectable()
export class FilaEsperaService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateFilaEsperaDto, actor: AuditActor) {
    return this.prisma.$transaction(async (tx) => {
      const paciente = await tx.patient.findUnique({
        where: { id: dto.pacienteId },
        select: { id: true, arquivadoEm: true },
      });
      if (!paciente) throw new NotFoundException('Paciente não encontrado.');
      if (paciente.arquivadoEm) {
        throw new BadRequestException('Este paciente está arquivado. Restaure o cadastro antes de incluí-lo na fila.');
      }

      const ativo = await tx.filaEspera.findFirst({
        where: {
          pacienteId: dto.pacienteId,
          situacao: { notIn: SITUACOES_TERMINAIS },
        },
        select: { id: true },
      });
      if (ativo) {
        throw new BadRequestException('Este paciente já possui uma entrada ativa na fila de espera.');
      }

      // Toda nova entrada começa aguardando triagem. A triagem não pode ser
      // marcada como realizada apenas pela criação da fila.
      const entry = await tx.filaEspera.create({
        data: {
          pacienteId: dto.pacienteId,
          dataEntrada: dto.dataEntrada ? new Date(dto.dataEntrada) : new Date(),
          passouTriagem: false,
          situacao: 'AGUARDANDO_TRIAGEM',
          observacao: dto.observacao?.trim() || null,
        },
      });

      await tx.patient.update({
        where: { id: dto.pacienteId },
        data: { status: 'AGUARDANDO_TRIAGEM' },
      });

      await tx.historicoSituacao.create({
        data: {
          filaEsperaId: entry.id,
          situacao: 'AGUARDANDO_TRIAGEM',
          campo: 'ENTRADA',
          valorNovo: 'AGUARDANDO_TRIAGEM',
          motivo: 'Paciente incluído na fila e aguardando triagem.',
          autorId: actor.id,
          autorNome: actor.nome,
        },
      });

      return tx.filaEspera.findUnique({
        where: { id: entry.id },
        include: {
          paciente: true,
          tentativas: { orderBy: { dataContato: 'desc' } },
          historico: { orderBy: { createdAt: 'desc' } },
          triagens: INCLUDE_TRIAGEM_RESUMO,
        },
      });
    });
  }

  async findAll(query: { search?: string; situacao?: string; page?: string; limit?: string }) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
    const search = query.search?.trim();
    const where: any = {
      ...(query.situacao ? { situacao: query.situacao } : {}),
      ...(search
        ? {
            paciente: {
              OR: [
                { nomeCompleto: { contains: search, mode: 'insensitive' } },
                { nomeSocial: { contains: search, mode: 'insensitive' } },
                { cpf: { contains: search } },
                { telefoneCelular: { contains: search } },
              ],
            },
          }
        : {}),
    };

    const [data, total] = await this.prisma.$transaction([
      this.prisma.filaEspera.findMany({
        where,
        include: {
          paciente: true,
          tentativas: { orderBy: { dataContato: 'desc' }, take: 1 },
          triagens: INCLUDE_TRIAGEM_RESUMO,
        },
        orderBy: [{ dataEntrada: 'asc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.filaEspera.count({ where }),
    ]);

    return {
      data,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async historicoCompleto(id: string, query: { page?: string; limit?: string; tipo?: string; de?: string; ate?: string; usuarioId?: string }) {
    const entry = await this.prisma.filaEspera.findUnique({
      where: { id },
      select: { id: true, paciente: { select: { id: true, nomeCompleto: true, nomeSocial: true } } },
    });
    if (!entry) throw new NotFoundException('Registro da fila não encontrado.');

    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 30));
    const dateFilter: any = {};
    if (query.de) {
      const from = new Date(`${query.de}T00:00:00-03:00`);
      if (Number.isNaN(from.getTime())) throw new BadRequestException('Data inicial inválida.');
      dateFilter.gte = from;
    }
    if (query.ate) {
      const to = new Date(`${query.ate}T23:59:59.999-03:00`);
      if (Number.isNaN(to.getTime())) throw new BadRequestException('Data final inválida.');
      dateFilter.lte = to;
    }
    if (query.de && query.ate && query.de > query.ate) throw new BadRequestException('O início do período não pode ser posterior ao fim.');

    const baseWhere: any = { filaEsperaId: id };
    const historyWhere: any = { ...baseWhere };
    const attemptWhere: any = { ...baseWhere };
    const triageWhere: any = { filaEsperaId: id };
    if (Object.keys(dateFilter).length) {
      historyWhere.createdAt = dateFilter;
      attemptWhere.createdAt = dateFilter;
      triageWhere.createdAt = dateFilter;
    }
    const userId = query.usuarioId && /^\d+$/.test(query.usuarioId) ? Number(query.usuarioId) : undefined;
    if (query.usuarioId && !userId) throw new BadRequestException('Usuário inválido.');

    const [history, attempts, triages] = await this.prisma.$transaction([
      this.prisma.historicoSituacao.findMany({ where: historyWhere, orderBy: { createdAt: 'desc' } }),
      this.prisma.tentativaContato.findMany({ where: attemptWhere, orderBy: { createdAt: 'desc' } }),
      this.prisma.triagem.findMany({
        where: triageWhere,
        include: {
          responsavel: { select: { id: true, nome: true } },
          retificacoes: { where: Object.keys(dateFilter).length ? { createdAt: dateFilter } : {}, orderBy: { createdAt: 'desc' } },
          encaminhamentos: { include: { estagiario: { select: { id: true, nome: true } }, supervisor: { select: { id: true, nome: true } } } },
        },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    type TimelineEvent = {
      id: string;
      tipo: string;
      titulo: string;
      descricao: string | null;
      createdAt: Date;
      autorId: number | null;
      autorNome: string | null;
      anterior?: string | null;
      novo?: string | null;
      justificativa?: string | null;
      legado?: boolean;
    };
    const events: TimelineEvent[] = [];

    // O histórico de auditoria é a fonte de autoria da operação. O responsável
    // selecionado na triagem é um papel clínico/operacional e não deve ser
    // confundido com a pessoa que estava autenticada e realizou o registro.
    const auditForTriage = (createdAt: Date) => {
      const candidates = history.filter((item) =>
        item.campo === 'TRIAGEM' && Math.abs(item.createdAt.getTime() - createdAt.getTime()) < 5 * 60 * 1000,
      );
      return candidates.sort((a, b) =>
        Math.abs(a.createdAt.getTime() - createdAt.getTime()) - Math.abs(b.createdAt.getTime() - createdAt.getTime()),
      )[0] ?? null;
    };

    for (const item of history) {
      const isModalities = item.campo === 'MODALIDADES' || item.campo === 'EQUIPE';
      const authorName = item.autorNome ?? null;
      const authorId = item.autorId ?? null;
      events.push({
        id: `historico-${item.id}`,
        tipo: isModalities ? 'MODALIDADE' : item.campo === 'ENTRADA' ? 'ENTRADA' : item.campo === 'ACOMPANHAMENTO' ? 'ACOMPANHAMENTO' : item.campo === 'TRIAGEM' ? 'TRIAGEM' : 'SITUACAO',
        titulo: item.campo === 'EQUIPE' ? 'Equipe da modalidade atualizada' : isModalities ? 'Modalidades do CEPSI atualizadas' : item.campo === 'ACOMPANHAMENTO' ? 'Acompanhamento atualizado' : item.campo === 'TRIAGEM' ? 'Triagem registrada' : item.campo === 'ENTRADA' ? 'Entrada na fila' : 'Situação atualizada',
        descricao: item.motivo,
        createdAt: item.createdAt,
        autorId: authorId,
        autorNome: authorName,
        anterior: item.valorAnterior,
        novo: item.valorNovo,
        justificativa: item.motivo,
        legado: !authorName && !authorId,
      });
    }

    for (const item of attempts) {
      events.push({
        id: `contato-${item.id}`,
        tipo: 'CONTATO',
        titulo: `Tentativa de contato: ${item.resultado}`,
        descricao: item.observacao,
        createdAt: item.createdAt,
        autorId: null,
        autorNome: item.autorNome ?? null,
        novo: `Contato realizado em ${item.dataContato.toISOString()}`,
        legado: !item.autorNome,
      });
    }

    for (const triage of triages) {
      const triageAudit = auditForTriage(triage.createdAt);
      const triageAuthorName = triageAudit?.autorNome ?? null;
      const triageAuthorId = triageAudit?.autorId ?? null;
      events.push({
        id: `triagem-${triage.id}`,
        tipo: 'TRIAGEM',
        titulo: triage.resultado === 'PERMANECE_CEPSI' ? 'Triagem: permanência no CEPSI' : 'Triagem: encaminhamento externo',
        descricao: [triage.servicoDestino, triage.observacao].filter(Boolean).join(' · ') || null,
        createdAt: triage.createdAt,
        autorId: triageAuthorId,
        autorNome: triageAuthorName,
        justificativa: triage.motivoEncaminhamento,
        legado: !triageAuthorName && !triageAuthorId,
      });

      for (const ret of triage.retificacoes) {
        events.push({
          id: `retificacao-${ret.id}`,
          tipo: 'RETIFICACAO',
          titulo: 'Encaminhamento externo retificado',
          descricao: ret.motivo,
          createdAt: ret.createdAt,
          autorId: ret.autorId,
          autorNome: ret.autorNome,
          anterior: `${ret.servicoDestinoAntes} — ${ret.motivoAntes}`,
          novo: `${ret.servicoDestinoDepois} — ${ret.motivoDepois}`,
          justificativa: ret.motivo,
          legado: !ret.autorNome && !ret.autorId,
        });
      }

      for (const encaminhamento of triage.encaminhamentos) {
        events.push({
          id: `modalidade-${encaminhamento.id}`,
          tipo: 'MODALIDADE',
          titulo: `Modalidade ${encaminhamento.modalidade.replaceAll('_', ' ').toLowerCase()}`,
          descricao: `Situação: ${encaminhamento.situacao}. Estagiários: ${(encaminhamento.estagiariosNomesSnapshot?.length ? encaminhamento.estagiariosNomesSnapshot : [encaminhamento.estagiario?.nome ?? encaminhamento.estagiarioNomeSnapshot].filter(Boolean)).join(', ') || 'Não designado'}. Supervisores: ${(encaminhamento.supervisoresNomesSnapshot?.length ? encaminhamento.supervisoresNomesSnapshot : [encaminhamento.supervisor?.nome ?? encaminhamento.supervisorNomeSnapshot].filter(Boolean)).join(', ') || 'Não designado'}.`,
          createdAt: encaminhamento.createdAt,
          autorId: triageAuthorId,
          autorNome: triageAuthorName,
          legado: !triageAuthorName && !triageAuthorId,
        });
      }
    }

    const filtered = events
      .filter((event) => (!query.tipo || event.tipo === query.tipo) && (!userId || event.autorId === userId))
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    const total = filtered.length;
    return {
      paciente: entry.paciente,
      data: filtered.slice((page - 1) * limit, page * limit),
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit), hasNextPage: page * limit < total },
    };
  }

  async findOne(id: string) {
    const item = await this.prisma.filaEspera.findUnique({
      where: { id },
      include: {
        paciente: true,
        tentativas: { orderBy: { dataContato: 'desc' } },
        historico: { orderBy: { createdAt: 'desc' } },
        triagens: {
          orderBy: { dataTriagem: 'desc' },
          include: {
            responsavel: { select: { id: true, nome: true, funcoes: true } },
            encaminhamentos: {
              include: {
                estagiario: { select: { id: true, nome: true } },
                supervisor: { select: { id: true, nome: true } },
              },
            },
          },
        },
      },
    });
    if (!item) throw new NotFoundException('Registro da fila não encontrado.');
    return item;
  }

  async listEquipe(funcao: string) {
    const allowedFunctions: UserFunction[] = [
      'ESTAGIARIO',
      'SUPERVISOR',
      'COORDENADOR',
    ];
    if (!allowedFunctions.includes(funcao as UserFunction)) {
      throw new BadRequestException('Função de equipe inválida.');
    }

    return this.prisma.user.findMany({
      where: { funcoes: { has: funcao as UserFunction }, ativo: true },
      select: { id: true, nome: true, accessRole: true, funcoes: true },
      orderBy: { nome: 'asc' },
    });
  }

  async registrarTriagem(id: string, dto: RegistrarTriagemDto, actor: AuditActor) {
    return this.prisma.$transaction(async (tx) => {
      const entry = await tx.filaEspera.findUnique({
        where: { id },
        select: {
          id: true,
          pacienteId: true,
          situacao: true,
          dataEntrada: true,
        },
      });
      if (!entry) throw new NotFoundException('Registro da fila não encontrado.');
      if (entry.situacao !== 'AGUARDANDO_TRIAGEM') {
        throw new BadRequestException('Somente pacientes aguardando triagem podem receber uma nova triagem.');
      }

      const triageDate = parseTriageCalendarDate(dto.dataTriagem);
      if (!triageDate) {
        throw new BadRequestException('A data da triagem deve ser válida e não pode estar no futuro.');
      }
      const todayKey = dateKeyInCepsiTimezone(new Date());
      if (triageDate.key > todayKey) {
        throw new BadRequestException('A data da triagem deve ser válida e não pode estar no futuro.');
      }
      if (triageDate.key < dateKeyInCepsiTimezone(entry.dataEntrada)) {
        throw new BadRequestException('A data da triagem não pode ser anterior à entrada do paciente na fila.');
      }
      const dataTriagem = triageDate.date;

      const responsavel = await tx.user.findUnique({
        where: { id: dto.responsavelId },
        select: { id: true, nome: true, funcoes: true, ativo: true },
      });
      if (
        !responsavel ||
        !responsavel.ativo ||
        !responsavel.funcoes.some((funcao) =>
          funcao === 'SUPERVISOR' || funcao === 'COORDENADOR',
        )
      ) {
        throw new BadRequestException('Selecione um usuário ativo com função de supervisor ou coordenador como responsável pela triagem.');
      }

      const encaminhamentosDto = dto.encaminhamentos ?? [];
      const resultExternal = dto.resultado === ResultadoTriagem.ENCAMINHAMENTO_EXTERNO;

      if (resultExternal) {
        if (!dto.servicoDestino?.trim()) {
          throw new BadRequestException('Informe o serviço para o qual o paciente será encaminhado.');
        }
        if (!dto.motivoEncaminhamento?.trim()) {
          throw new BadRequestException('Informe o motivo do encaminhamento externo.');
        }
        if (encaminhamentosDto.length > 0) {
          throw new BadRequestException('Um encaminhamento externo não deve conter modalidades internas do CEPSI.');
        }
      } else {
        if (encaminhamentosDto.length === 0) {
          throw new BadRequestException('Selecione pelo menos uma modalidade de atendimento do CEPSI.');
        }
        if (dto.servicoDestino?.trim()) {
          throw new BadRequestException('Serviço de destino externo só deve ser informado em encaminhamentos externos.');
        }
      }

      const modalidades = encaminhamentosDto.map((item) => item.modalidade);
      if (new Set(modalidades).size !== modalidades.length) {
        throw new BadRequestException('Não repita a mesma modalidade na triagem.');
      }

      const encaminhamentosParaCriar: Array<any> = [];
      for (const item of encaminhamentosDto) {
        const estagiariosIds = [...new Set([...(item.estagiariosIds ?? []), ...(item.estagiarioId != null ? [item.estagiarioId] : [])])];
        const supervisoresIds = [...new Set([...(item.supervisoresIds ?? []), ...(item.supervisorId != null ? [item.supervisorId] : [])])];
        const estagiarios = estagiariosIds.length ? await tx.user.findMany({ where: { id: { in: estagiariosIds }, ativo: true, funcoes: { has: 'ESTAGIARIO' } }, select: { id: true, nome: true } }) : [];
        const supervisores = supervisoresIds.length ? await tx.user.findMany({ where: { id: { in: supervisoresIds }, ativo: true, funcoes: { has: 'SUPERVISOR' } }, select: { id: true, nome: true } }) : [];
        if (estagiarios.length !== estagiariosIds.length) throw new BadRequestException('Um ou mais estagiários selecionados são inválidos ou estão inativos.');
        if (supervisores.length !== supervisoresIds.length) throw new BadRequestException('Um ou mais supervisores selecionados são inválidos ou estão inativos.');
        if (Boolean(estagiarios.length) !== Boolean(supervisores.length)) throw new BadRequestException('Selecione pelo menos um estagiário e um supervisor, ou deixe ambos os grupos vazios.');
        encaminhamentosParaCriar.push({
          modalidade: item.modalidade,
          situacao: estagiarios.length && supervisores.length ? 'AGUARDANDO_ATENDIMENTO' : 'AGUARDANDO_VAGA',
          estagiarioId: estagiarios[0]?.id ?? null, estagiarioNomeSnapshot: estagiarios[0]?.nome ?? null,
          supervisorId: supervisores[0]?.id ?? null, supervisorNomeSnapshot: supervisores[0]?.nome ?? null,
          estagiariosIds, estagiariosNomesSnapshot: estagiarios.map(x => x.nome),
          supervisoresIds, supervisoresNomesSnapshot: supervisores.map(x => x.nome),
        });
      }

      const hasWaitingReferral = encaminhamentosParaCriar.some(
        (item) => item.situacao === 'AGUARDANDO_VAGA',
      );
      const novaSituacao: SituacaoFila = resultExternal
        ? 'ENCAMINHADO_OUTRO_SERVICO'
        : hasWaitingReferral
          ? 'AGUARDANDO_VAGA'
          : 'TRIAGEM_REALIZADA';
      const statusPaciente = resultExternal
        ? 'ENCAMINHADO_OUTRO_SERVICO'
        : hasWaitingReferral
          ? 'AGUARDANDO_VAGA'
          : 'AGUARDANDO_ATENDIMENTO';

      // Atualização condicional: se outra requisição já concluiu a triagem,
      // a segunda não poderá gravar uma triagem duplicada para a mesma entrada.
      const transicao = await tx.filaEspera.updateMany({
        where: { id, situacao: 'AGUARDANDO_TRIAGEM' },
        data: {
          situacao: novaSituacao,
          passouTriagem: true,
          triagemEm: dataTriagem,
          triagemResponsavel: responsavel.nome,
          triagemObservacao: dto.observacao?.trim() || null,
          ...(resultExternal
            ? { dataSaida: new Date(), motivoSaida: dto.motivoEncaminhamento?.trim() || null }
            : { dataSaida: null, motivoSaida: null }),
        },
      });
      if (transicao.count !== 1) {
        throw new BadRequestException('Esta entrada já foi movimentada. Atualize a tela antes de tentar novamente.');
      }

      const motivoHistorico = resultExternal
        ? `Encaminhado para ${dto.servicoDestino!.trim()}. ${dto.motivoEncaminhamento?.trim() || ''}`.trim()
        : `Triagem concluída. Modalidades: ${modalidades.join(', ')}.`;

      const triagem = await tx.triagem.create({
        data: {
          filaEsperaId: id,
          dataTriagem,
          responsavelId: responsavel.id,
          responsavelNome: responsavel.nome,
          resultado: dto.resultado,
          servicoDestino: resultExternal ? dto.servicoDestino!.trim() : null,
          motivoEncaminhamento: resultExternal ? dto.motivoEncaminhamento?.trim() || null : null,
          observacao: dto.observacao?.trim() || null,
          encaminhamentos: {
            create: encaminhamentosParaCriar,
          },
        },
        include: {
          responsavel: { select: { id: true, nome: true, funcoes: true } },
          encaminhamentos: {
            include: {
              estagiario: { select: { id: true, nome: true } },
              supervisor: { select: { id: true, nome: true } },
            },
          },
        },
      });

      await tx.patient.update({
        where: { id: entry.pacienteId },
        data: { status: statusPaciente },
      });

      await tx.historicoSituacao.create({
        data: {
          filaEsperaId: id,
          situacao: novaSituacao,
          campo: 'TRIAGEM',
          valorAnterior: 'AGUARDANDO_TRIAGEM',
          valorNovo: resultExternal ? 'ENCAMINHAMENTO_EXTERNO' : 'PERMANECE_CEPSI',
          motivo: motivoHistorico,
          autorNome: actor.nome,
          autorId: actor.id,
        },
      });

      const filaAtualizada = await tx.filaEspera.findUnique({
        where: { id },
        include: {
          paciente: true,
          tentativas: { orderBy: { dataContato: 'desc' } },
          historico: { orderBy: { createdAt: 'desc' } },
          triagens: {
            orderBy: { dataTriagem: 'desc' },
            include: {
              responsavel: { select: { id: true, nome: true, funcoes: true } },
              encaminhamentos: {
                include: {
                  estagiario: { select: { id: true, nome: true } },
                  supervisor: { select: { id: true, nome: true } },
                },
              },
            },
          },
        },
      });
      return { triagem, filaEspera: filaAtualizada };
    });
  }

  async atualizarModalidadesCEPSI(
    filaEsperaId: string,
    dto: AtualizarModalidadesDto,
    actor: AuditActor,
  ) {
    const modalidades = dto.encaminhamentos ?? [];
    const codigos = modalidades.map((item) => item.modalidade);
    if (!modalidades.length || new Set(codigos).size !== codigos.length) {
      throw new BadRequestException('Selecione ao menos uma modalidade, sem repetir opções.');
    }

    return this.prisma.$transaction(async (tx) => {
      const triagem = await tx.triagem.findFirst({
        where: { filaEsperaId, resultado: 'PERMANECE_CEPSI' },
        orderBy: { dataTriagem: 'desc' },
        include: { encaminhamentos: true, filaEspera: { select: { situacao: true, pacienteId: true } } },
      });
      if (!triagem) throw new NotFoundException('Triagem de permanência no CEPSI não encontrada.');
      if (SITUACOES_TERMINAIS.includes(triagem.filaEspera.situacao)) {
        throw new BadRequestException('Não é possível alterar modalidades de uma entrada encerrada.');
      }

      const equipeValidada: Array<any> = [];
      for (const item of modalidades) {
        const estagiariosIds = [...new Set([...(item.estagiariosIds ?? []), ...(item.estagiarioId != null ? [item.estagiarioId] : [])])];
        const supervisoresIds = [...new Set([...(item.supervisoresIds ?? []), ...(item.supervisorId != null ? [item.supervisorId] : [])])];
        const estagiarios = estagiariosIds.length ? await tx.user.findMany({ where: { id: { in: estagiariosIds }, ativo: true, funcoes: { has: 'ESTAGIARIO' } }, select: { id: true, nome: true } }) : [];
        const supervisores = supervisoresIds.length ? await tx.user.findMany({ where: { id: { in: supervisoresIds }, ativo: true, funcoes: { has: 'SUPERVISOR' } }, select: { id: true, nome: true } }) : [];
        if (estagiarios.length !== estagiariosIds.length) throw new BadRequestException('Um ou mais estagiários selecionados são inválidos ou estão inativos.');
        if (supervisores.length !== supervisoresIds.length) throw new BadRequestException('Um ou mais supervisores selecionados são inválidos ou estão inativos.');
        if (Boolean(estagiarios.length) !== Boolean(supervisores.length)) throw new BadRequestException('Selecione pelo menos um estagiário e um supervisor, ou deixe ambos os grupos vazios.');
        equipeValidada.push({ modalidade: item.modalidade, estagiarioId: estagiarios[0]?.id ?? null, estagiarioNomeSnapshot: estagiarios[0]?.nome ?? null, supervisorId: supervisores[0]?.id ?? null, supervisorNomeSnapshot: supervisores[0]?.nome ?? null, estagiariosIds, estagiariosNomesSnapshot: estagiarios.map(x => x.nome), supervisoresIds, supervisoresNomesSnapshot: supervisores.map(x => x.nome) });
      }

      const current = triagem.encaminhamentos;
      const currentActive = current.filter((item) => item.situacao !== 'CANCELADO');
      const currentLabels = currentActive.map((item) => item.modalidade).sort().join(', ');
      const newLabels = equipeValidada.map((item) => item.modalidade).sort().join(', ');

      for (const item of equipeValidada) {
        const existing = current.find((ref) => ref.modalidade === item.modalidade);
        if (existing && !['AGUARDANDO_VAGA', 'AGUARDANDO_ATENDIMENTO', 'CANCELADO'].includes(existing.situacao)) {
          throw new BadRequestException('Uma modalidade que já iniciou atendimento ou foi finalizada não pode ser alterada.');
        }
        const situation = item.estagiarioId && item.supervisorId ? 'AGUARDANDO_ATENDIMENTO' : 'AGUARDANDO_VAGA';
        if (existing) {
          await tx.encaminhamentoCEPSI.update({
            where: { id: existing.id },
            data: {
              situacao: situation,
              estagiarioId: item.estagiarioId,
              estagiarioNomeSnapshot: item.estagiarioNomeSnapshot,
              supervisorId: item.supervisorId,
              supervisorNomeSnapshot: item.supervisorNomeSnapshot,
              estagiariosIds: item.estagiariosIds, estagiariosNomesSnapshot: item.estagiariosNomesSnapshot,
              supervisoresIds: item.supervisoresIds, supervisoresNomesSnapshot: item.supervisoresNomesSnapshot,
            },
          });
        } else {
          await tx.encaminhamentoCEPSI.create({
            data: { triagemId: triagem.id, ...item, situacao: situation },
          });
        }
      }

      const requested = new Set(codigos);
      for (const existing of current) {
        if (!requested.has(existing.modalidade) && !['AGUARDANDO_VAGA', 'AGUARDANDO_ATENDIMENTO', 'CANCELADO'].includes(existing.situacao)) {
          throw new BadRequestException('Não é possível remover uma modalidade que já iniciou atendimento ou foi finalizada.');
        }
        if (!requested.has(existing.modalidade) && ['AGUARDANDO_VAGA', 'AGUARDANDO_ATENDIMENTO'].includes(existing.situacao)) {
          await tx.encaminhamentoCEPSI.update({
            where: { id: existing.id },
            data: { situacao: 'CANCELADO' },
          });
        }
      }

      const active = await tx.encaminhamentoCEPSI.findMany({
        where: { triagemId: triagem.id, situacao: { not: 'CANCELADO' } },
        select: { situacao: true },
      });
      const waiting = active.some((item) => item.situacao === 'AGUARDANDO_VAGA');
      const filaSituacao: SituacaoFila = waiting ? 'AGUARDANDO_VAGA' : 'TRIAGEM_REALIZADA';
      await tx.filaEspera.update({ where: { id: filaEsperaId }, data: { situacao: filaSituacao } });
      await tx.patient.update({
        where: { id: triagem.filaEspera.pacienteId },
        data: { status: waiting ? 'AGUARDANDO_VAGA' : 'AGUARDANDO_ATENDIMENTO' },
      });
      await tx.historicoSituacao.create({
        data: {
          filaEsperaId,
          situacao: filaSituacao,
          campo: 'MODALIDADES',
          valorAnterior: currentLabels || '—',
          valorNovo: newLabels,
          motivo: 'Modalidades de permanência no CEPSI atualizadas.',
          autorId: actor.id,
          autorNome: actor.nome,
        },
      });

      return tx.triagem.findUnique({
        where: { id: triagem.id },
        include: { encaminhamentos: { include: {
          estagiario: { select: { id: true, nome: true } },
          supervisor: { select: { id: true, nome: true } },
        } } },
      });
    });
  }

  async retificarTriagemExterna(
    filaEsperaId: string,
    dto: RetificarTriagemDto,
    actor: AuditActor,
  ) {
    const destinoNovo = dto.servicoDestino.trim();
    const motivoNovo = dto.motivoEncaminhamento.trim();
    const motivoRetificacao = dto.motivoRetificacao.trim();
    if (!destinoNovo || !motivoNovo || !motivoRetificacao) {
      throw new BadRequestException('Informe o serviço, o motivo do encaminhamento e a justificativa da retificação.');
    }

    return this.prisma.$transaction(async (tx) => {
      const fila = await tx.filaEspera.findUnique({
        where: { id: filaEsperaId },
        select: { id: true, situacao: true },
      });
      if (!fila) throw new NotFoundException('Registro da fila não encontrado.');
      if (fila.situacao !== 'ENCAMINHADO_OUTRO_SERVICO') {
        throw new BadRequestException('A retificação de encaminhamento externo só pode ser feita em uma entrada encaminhada.');
      }

      const triagem = await tx.triagem.findFirst({
        where: { filaEsperaId, resultado: 'ENCAMINHAMENTO_EXTERNO' },
        orderBy: { dataTriagem: 'desc' },
      });
      if (!triagem) throw new NotFoundException('Triagem externa não encontrada.');

      await tx.retificacaoTriagem.create({
        data: {
          triagemId: triagem.id,
          autorId: actor.id,
          autorNome: actor.nome,
          motivo: motivoRetificacao,
          servicoDestinoAntes: triagem.servicoDestino || '',
          motivoAntes: triagem.motivoEncaminhamento || '',
          servicoDestinoDepois: destinoNovo,
          motivoDepois: motivoNovo,
        },
      });

      const updated = await tx.triagem.update({
        where: { id: triagem.id },
        data: {
          servicoDestino: destinoNovo,
          motivoEncaminhamento: motivoNovo,
        },
        include: {
          responsavel: { select: { id: true, nome: true } },
          retificacoes: { orderBy: { createdAt: 'desc' } },
        },
      });

      await tx.historicoSituacao.create({
        data: {
          filaEsperaId,
          situacao: fila.situacao,
          campo: 'RETIFICACAO_TRIAGEM',
          valorAnterior: `${triagem.servicoDestino || '—'} — ${triagem.motivoEncaminhamento || '—'}`,
          valorNovo: `${destinoNovo} — ${motivoNovo}`,
          motivo: motivoRetificacao,
          autorId: actor.id,
          autorNome: actor.nome,
        },
      });
      return updated;
    });
  }

  async atualizarEquipeEncaminhamento(
    encaminhamentoId: string,
    dto: UpdateEquipeEncaminhamentoDto,
    actor: AuditActor,
  ) {
    const atual = await this.prisma.encaminhamentoCEPSI.findUnique({
      where: { id: encaminhamentoId },
      select: {
        id: true,
        situacao: true,
        estagiarioId: true,
        estagiarioNomeSnapshot: true,
        supervisorId: true,
        supervisorNomeSnapshot: true,
        estagiariosIds: true,
        estagiariosNomesSnapshot: true,
        supervisoresIds: true,
        supervisoresNomesSnapshot: true,
        triagem: { select: { filaEsperaId: true, filaEspera: { select: { situacao: true, pacienteId: true } } } },
      },
    });
    if (!atual) throw new NotFoundException('Encaminhamento interno não encontrado.');
    if (
      !(['AGUARDANDO_VAGA', 'AGUARDANDO_ATENDIMENTO'] as SituacaoEncaminhamentoCEPSI[]).includes(atual.situacao) ||
      SITUACOES_TERMINAIS.includes(atual.triagem.filaEspera.situacao)
    ) {
      throw new BadRequestException('A equipe só pode ser alterada enquanto o encaminhamento estiver aguardando vaga ou atendimento.');
    }

    // Arrays são o formato atual. Os campos singulares continuam aceitos para clientes antigos.
    const estagiariosIds = [...new Set(
      dto.estagiariosIds !== undefined
        ? dto.estagiariosIds
        : dto.estagiarioId != null ? [dto.estagiarioId] : [],
    )];
    const supervisoresIds = [...new Set(
      dto.supervisoresIds !== undefined
        ? dto.supervisoresIds
        : dto.supervisorId != null ? [dto.supervisorId] : [],
    )];
    if (Boolean(estagiariosIds.length) !== Boolean(supervisoresIds.length)) {
      throw new BadRequestException('Selecione ao menos um estagiário e um supervisor. Para remover a equipe, limpe os dois grupos.');
    }

    const [estagiarios, supervisores] = await Promise.all([
      estagiariosIds.length
        ? this.prisma.user.findMany({
            where: { id: { in: estagiariosIds }, ativo: true, funcoes: { has: 'ESTAGIARIO' } },
            select: { id: true, nome: true },
          })
        : Promise.resolve([]),
      supervisoresIds.length
        ? this.prisma.user.findMany({
            where: { id: { in: supervisoresIds }, ativo: true, funcoes: { has: 'SUPERVISOR' } },
            select: { id: true, nome: true },
          })
        : Promise.resolve([]),
    ]);
    if (estagiarios.length !== estagiariosIds.length) {
      throw new BadRequestException('Um ou mais estagiários selecionados são inválidos ou estão inativos.');
    }
    if (supervisores.length !== supervisoresIds.length) {
      throw new BadRequestException('Um ou mais supervisores selecionados são inválidos ou estão inativos.');
    }

    const estagiariosNomes = estagiarios.map((person) => person.nome);
    const supervisoresNomes = supervisores.map((person) => person.nome);
    const novosEstagiarios = estagiariosNomes.length ? estagiariosNomes.join(', ') : 'Sem estagiário';
    const novosSupervisores = supervisoresNomes.length ? supervisoresNomes.join(', ') : 'Sem supervisor';
    const antigosEstagiarios = atual.estagiariosNomesSnapshot?.length
      ? atual.estagiariosNomesSnapshot.join(', ')
      : atual.estagiarioNomeSnapshot || 'Sem estagiário';
    const antigosSupervisores = atual.supervisoresNomesSnapshot?.length
      ? atual.supervisoresNomesSnapshot.join(', ')
      : atual.supervisorNomeSnapshot || 'Sem supervisor';

    await this.prisma.$transaction(async (tx) => {
      await tx.encaminhamentoCEPSI.update({
        where: { id: encaminhamentoId },
        data: {
          estagiarioId: estagiarios[0]?.id ?? null,
          estagiarioNomeSnapshot: estagiarios[0]?.nome ?? null,
          supervisorId: supervisores[0]?.id ?? null,
          supervisorNomeSnapshot: supervisores[0]?.nome ?? null,
          estagiariosIds,
          estagiariosNomesSnapshot: estagiariosNomes,
          supervisoresIds,
          supervisoresNomesSnapshot: supervisoresNomes,
          situacao: estagiarios.length && supervisores.length ? 'AGUARDANDO_ATENDIMENTO' : 'AGUARDANDO_VAGA',
        },
      });

      const encaminhamentos = await tx.encaminhamentoCEPSI.findMany({
        where: { triagem: { is: { filaEsperaId: atual.triagem.filaEsperaId } } },
        select: { situacao: true },
      });
      const existeModalidadeSemEquipe = encaminhamentos.some((item) => item.situacao === 'AGUARDANDO_VAGA');
      const novaSituacaoFila: SituacaoFila = existeModalidadeSemEquipe ? 'AGUARDANDO_VAGA' : 'TRIAGEM_REALIZADA';
      await tx.filaEspera.update({
        where: { id: atual.triagem.filaEsperaId },
        data: { situacao: novaSituacaoFila },
      });
      await tx.patient.update({
        where: { id: atual.triagem.filaEspera.pacienteId },
        data: { status: existeModalidadeSemEquipe ? 'AGUARDANDO_VAGA' : 'AGUARDANDO_ATENDIMENTO' },
      });

      await tx.historicoSituacao.create({
        data: {
          filaEsperaId: atual.triagem.filaEsperaId,
          situacao: novaSituacaoFila,
          campo: 'EQUIPE',
          valorAnterior: `${antigosEstagiarios} / ${antigosSupervisores}`,
          valorNovo: `${novosEstagiarios} / ${novosSupervisores}`,
          motivo: 'Equipe do encaminhamento interno atualizada.',
          autorId: actor.id,
          autorNome: actor.nome,
        },
      });
      if (atual.triagem.filaEspera.situacao !== novaSituacaoFila) {
        await tx.historicoSituacao.create({
          data: {
            filaEsperaId: atual.triagem.filaEsperaId,
            situacao: novaSituacaoFila,
            campo: 'SITUACAO',
            valorAnterior: atual.triagem.filaEspera.situacao,
            valorNovo: novaSituacaoFila,
            motivo: 'Situação resumida atualizada após a designação da equipe.',
            autorId: actor.id,
            autorNome: actor.nome,
          },
        });
      }
    });

    return this.prisma.encaminhamentoCEPSI.findUnique({
      where: { id: encaminhamentoId },
      include: {
        estagiario: { select: { id: true, nome: true } },
        supervisor: { select: { id: true, nome: true } },
      },
    });
  }

  async updateSituacao(id: string, dto: UpdateSituacaoDto, actor: AuditActor) {
    // Mudanças clínicas/de fluxo não são feitas por um seletor genérico.
    // Triagem, agenda e encerramento devem ter ações próprias e rastreáveis.
    const novaSituacao = dto.situacao as SituacaoFila;
    if (!(['DESISTIU', 'CANCELADO'] as SituacaoFila[]).includes(novaSituacao)) {
      throw new BadRequestException('Use a ação específica de triagem ou agenda para alterar esta situação. Pela fila, só é possível registrar desistência ou cancelamento.');
    }

    const entry = await this.prisma.filaEspera.findUnique({
      where: { id },
      select: { id: true, pacienteId: true, situacao: true },
    });
    if (!entry) throw new NotFoundException('Registro da fila não encontrado.');
    if (SITUACOES_TERMINAIS.includes(entry.situacao)) {
      throw new BadRequestException('Esta entrada já está encerrada.');
    }
    if (!dto.motivoSaida?.trim() && !dto.observacao?.trim()) {
      throw new BadRequestException('Informe o motivo do encerramento.');
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.filaEspera.update({
        where: { id },
        data: {
          situacao: novaSituacao,
          dataSaida: new Date(),
          motivoSaida: dto.motivoSaida?.trim() || dto.observacao?.trim() || null,
          ...(dto.observacao !== undefined ? { observacao: dto.observacao.trim() || null } : {}),
        },
      });
      await tx.encaminhamentoCEPSI.updateMany({
        where: {
          triagem: { is: { filaEsperaId: id } },
          situacao: { in: ['AGUARDANDO_VAGA', 'AGUARDANDO_ATENDIMENTO'] },
        },
        data: { situacao: 'CANCELADO' },
      });
      await tx.patient.update({
        where: { id: entry.pacienteId },
        data: { status: novaSituacao },
      });
      await tx.historicoSituacao.create({
        data: {
          filaEsperaId: id,
          situacao: novaSituacao,
          campo: 'SITUACAO',
          valorAnterior: entry.situacao,
          valorNovo: novaSituacao,
          motivo: dto.motivoSaida?.trim() || dto.observacao?.trim() || null,
          autorId: actor.id,
          autorNome: actor.nome,
        },
      });
    });
    return this.findOne(id);
  }

  async updateAcompanhamento(id: string, dto: UpdateAcompanhamentoDto, actor: AuditActor) {
    const entry = await this.prisma.filaEspera.findUnique({
      where: { id },
      select: { id: true, situacao: true, responsavelNome: true, proximoContatoEm: true },
    });
    if (!entry) throw new NotFoundException('Registro da fila não encontrado.');
    if (SITUACOES_TERMINAIS.includes(entry.situacao)) {
      throw new BadRequestException('Não é possível acompanhar uma entrada encerrada.');
    }

    const proximoContatoEm = dto.proximoContatoEm ? new Date(dto.proximoContatoEm) : null;
    if (proximoContatoEm && Number.isNaN(proximoContatoEm.getTime())) {
      throw new BadRequestException('Data do próximo contato inválida.');
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.filaEspera.update({
        where: { id },
        data: {
          responsavelNome: dto.responsavelNome?.trim() || null,
          proximoContatoEm,
        },
      });
      await tx.historicoSituacao.create({
        data: {
          filaEsperaId: id,
          situacao: entry.situacao,
          campo: 'ACOMPANHAMENTO',
          valorAnterior: `${entry.responsavelNome || 'Sem responsável'}; retorno:${entry.proximoContatoEm?.toISOString() || 'não agendado'}`,
          valorNovo: `${dto.responsavelNome?.trim() || 'Sem responsável'}; retorno:${proximoContatoEm?.toISOString() || 'não agendado'}`,
          motivo: 'Acompanhamento atualizado.',
          autorId: actor.id,
          autorNome: actor.nome,
        },
      });
    });
    return this.findOne(id);
  }

  async addTentativa(id: string, dto: CreateTentativaContatoDto, actor: AuditActor) {
    const entry = await this.prisma.filaEspera.findUnique({
      where: { id },
      select: { id: true, pacienteId: true, situacao: true },
    });
    if (!entry) throw new NotFoundException('Registro da fila não encontrado.');
    if (SITUACOES_TERMINAIS.includes(entry.situacao)) {
      throw new BadRequestException('Não é possível registrar contato em uma entrada encerrada.');
    }
    // Datas de input type=date representam dias do calendário, não instantes UTC.
    // Compare pelo fuso do CEPSI para evitar diferenças entre o servidor (UTC)
    // e Palmas/Araguaína.
    const dataContatoKey = dto.dataContato
      ? (/^\d{4}-\d{2}-\d{2}$/.test(dto.dataContato)
          ? dto.dataContato
          : dateKeyInCepsiTimezone(new Date(dto.dataContato)))
      : dateKeyInCepsiTimezone(new Date());
    const dataContato = dto.dataContato
      ? new Date(`${dataContatoKey}T12:00:00-03:00`)
      : new Date();
    const proximoContatoKey = dto.proximoContatoEm
      ? (/^\d{4}-\d{2}-\d{2}$/.test(dto.proximoContatoEm)
          ? dto.proximoContatoEm
          : dateKeyInCepsiTimezone(new Date(dto.proximoContatoEm)))
      : null;
    const proximoContatoEm = proximoContatoKey
      ? new Date(`${proximoContatoKey}T12:00:00-03:00`)
      : null;

    if (Number.isNaN(dataContato.getTime()) || !/^\d{4}-\d{2}-\d{2}$/.test(dataContatoKey)) {
      throw new BadRequestException('Data do contato inválida.');
    }
    const hojeCepsi = dateKeyInCepsiTimezone(new Date());
    if (dataContatoKey > hojeCepsi) {
      throw new BadRequestException('A data do contato não pode estar no futuro.');
    }
    if (proximoContatoEm && (Number.isNaN(proximoContatoEm.getTime()) || !proximoContatoKey)) {
      throw new BadRequestException('Data do próximo contato inválida.');
    }
    if (proximoContatoKey && proximoContatoKey < dataContatoKey) {
      throw new BadRequestException('O próximo contato não pode ser anterior à data do contato registrado.');
    }

    return this.prisma.$transaction(async (tx) => {
      const tentativa = await tx.tentativaContato.create({
        data: {
          filaEsperaId: id,
          resultado: dto.resultado as any,
          dataContato,
          proximoContatoEm,
          observacao: dto.observacao?.trim() || null,
          autorNome: actor.nome,
        },
      });

      if (dto.resultado === 'DESISTIU') {
        const motivo = 'Desistência informada em tentativa de contato.';
        await tx.filaEspera.update({
          where: { id },
          data: { situacao: 'DESISTIU', dataSaida: new Date(), motivoSaida: motivo },
        });
        await tx.encaminhamentoCEPSI.updateMany({
          where: {
            triagem: { is: { filaEsperaId: id } },
            situacao: { in: ['AGUARDANDO_VAGA', 'AGUARDANDO_ATENDIMENTO'] },
          },
          data: { situacao: 'CANCELADO' },
        });
        await tx.patient.update({
          where: { id: entry.pacienteId },
          data: { status: 'DESISTIU' },
        });
        await tx.historicoSituacao.create({
          data: {
            filaEsperaId: id,
            situacao: 'DESISTIU',
            campo: 'SITUACAO',
            valorAnterior: entry.situacao,
            valorNovo: 'DESISTIU',
            motivo,
            autorId: actor.id,
            autorNome: actor.nome,
          },
        });
      } else {
        // Remove um prazo anterior quando o novo contato não agenda retorno.
        await tx.filaEspera.update({
          where: { id },
          data: { proximoContatoEm },
        });
      }

      return tentativa;
    });
  }

  async stats() {
    const now = new Date();
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    const activeWhere = { situacao: { notIn: SITUACOES_TERMINAIS } };

    const [total, waitingTriage, waitingSlot, overdueContact, longWait] = await this.prisma.$transaction([
      this.prisma.filaEspera.count({ where: activeWhere }),
      this.prisma.filaEspera.count({ where: { situacao: 'AGUARDANDO_TRIAGEM' } }),
      this.prisma.filaEspera.count({ where: { situacao: 'AGUARDANDO_VAGA' } }),
      this.prisma.filaEspera.count({ where: { ...activeWhere, proximoContatoEm: { lte: now } } }),
      this.prisma.filaEspera.count({ where: { ...activeWhere, dataEntrada: { lte: thirtyDaysAgo } } }),
    ]);

    return { total, waitingTriage, waitingSlot, overdueContact, longWait };
  }
}
