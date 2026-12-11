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

  async create(dto: CreateFilaEsperaDto) {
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

  async registrarTriagem(id: string, dto: RegistrarTriagemDto) {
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

      const dataTriagem = new Date(dto.dataTriagem);
      if (Number.isNaN(dataTriagem.getTime()) || dataTriagem > new Date()) {
        throw new BadRequestException('A data da triagem deve ser válida e não pode estar no futuro.');
      }
      if (dataTriagem < entry.dataEntrada) {
        throw new BadRequestException('A data da triagem não pode ser anterior à entrada do paciente na fila.');
      }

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

      const encaminhamentosParaCriar: Array<{
        modalidade: ModalidadeCEPSI;
        situacao: SituacaoEncaminhamentoCEPSI;
        estagiarioId?: number;
        estagiarioNomeSnapshot?: string;
        supervisorId?: number;
        supervisorNomeSnapshot?: string;
      }> = [];

      for (const item of encaminhamentosDto) {
        const temEstagiario = item.estagiarioId !== undefined && item.estagiarioId !== null;
        const temSupervisor = item.supervisorId !== undefined && item.supervisorId !== null;
        if (temEstagiario !== temSupervisor) {
          throw new BadRequestException('Para designar a equipe, selecione o estagiário e o supervisor.');
        }

        let estagiario: { id: number; nome: string; funcoes: UserFunction[]; ativo: boolean } | null = null;
        let supervisor: { id: number; nome: string; funcoes: UserFunction[]; ativo: boolean } | null = null;

        if (temEstagiario && item.estagiarioId != null) {
          estagiario = await tx.user.findUnique({
            where: { id: item.estagiarioId },
            select: { id: true, nome: true, funcoes: true, ativo: true },
          });
          if (!estagiario || !estagiario.ativo || !estagiario.funcoes.includes('ESTAGIARIO')) {
            throw new BadRequestException('O estagiário selecionado não existe ou não está ativo.');
          }
        }

        if (temSupervisor && item.supervisorId != null) {
          supervisor = await tx.user.findUnique({
            where: { id: item.supervisorId },
            select: { id: true, nome: true, funcoes: true, ativo: true },
          });
          if (!supervisor || !supervisor.ativo || !supervisor.funcoes.includes('SUPERVISOR')) {
            throw new BadRequestException('O supervisor selecionado não existe ou não está ativo.');
          }
        }

        encaminhamentosParaCriar.push({
          modalidade: item.modalidade,
          situacao: estagiario && supervisor ? 'AGUARDANDO_ATENDIMENTO' : 'AGUARDANDO_VAGA',
          ...(estagiario ? {
            estagiarioId: estagiario.id,
            estagiarioNomeSnapshot: estagiario.nome,
          } : {}),
          ...(supervisor ? {
            supervisorId: supervisor.id,
            supervisorNomeSnapshot: supervisor.nome,
          } : {}),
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
          autorNome: responsavel.nome,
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

  async atualizarEquipeEncaminhamento(
    encaminhamentoId: string,
    dto: UpdateEquipeEncaminhamentoDto,
  ) {
    const atual = await this.prisma.encaminhamentoCEPSI.findUnique({
      where: { id: encaminhamentoId },
      select: {
        id: true,
        situacao: true,
        estagiarioNomeSnapshot: true,
        supervisorNomeSnapshot: true,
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

    const temEstagiario = dto.estagiarioId !== undefined && dto.estagiarioId !== null;
    const temSupervisor = dto.supervisorId !== undefined && dto.supervisorId !== null;
    if (temEstagiario !== temSupervisor) {
      throw new BadRequestException('Para designar a equipe, selecione o estagiário e o supervisor. Para remover a equipe, limpe os dois campos.');
    }

    let estagiario: { id: number; nome: string; funcoes: UserFunction[]; ativo: boolean } | null = null;
    let supervisor: { id: number; nome: string; funcoes: UserFunction[]; ativo: boolean } | null = null;

    if (temEstagiario && dto.estagiarioId != null) {
      estagiario = await this.prisma.user.findUnique({
        where: { id: dto.estagiarioId },
        select: { id: true, nome: true, funcoes: true, ativo: true },
      });
      if (!estagiario || !estagiario.ativo || !estagiario.funcoes.includes('ESTAGIARIO')) {
        throw new BadRequestException('O estagiário selecionado não existe ou não está ativo.');
      }
    }

    if (temSupervisor && dto.supervisorId != null) {
      supervisor = await this.prisma.user.findUnique({
        where: { id: dto.supervisorId },
        select: { id: true, nome: true, funcoes: true, ativo: true },
      });
      if (!supervisor || !supervisor.ativo || !supervisor.funcoes.includes('SUPERVISOR')) {
        throw new BadRequestException('O supervisor selecionado não existe ou não está ativo.');
      }
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.encaminhamentoCEPSI.update({
        where: { id: encaminhamentoId },
        data: {
          estagiarioId: estagiario?.id ?? null,
          estagiarioNomeSnapshot: estagiario?.nome ?? null,
          supervisorId: supervisor?.id ?? null,
          supervisorNomeSnapshot: supervisor?.nome ?? null,
          situacao: estagiario && supervisor ? 'AGUARDANDO_ATENDIMENTO' : 'AGUARDANDO_VAGA',
        },
      });

      // O status da fila/paciente resume as modalidades vinculadas:
      // qualquer modalidade sem equipe mantém AGUARDANDO_VAGA. Quando todas
      // têm equipe, a entrada fica com triagem concluída e aguardando agenda.
      const encaminhamentos = await tx.encaminhamentoCEPSI.findMany({
        where: { triagem: { is: { filaEsperaId: atual.triagem.filaEsperaId } } },
        select: { situacao: true },
      });
      const existeModalidadeSemEquipe = encaminhamentos.some(
        (item) => item.situacao === 'AGUARDANDO_VAGA',
      );
      const novaSituacaoFila: SituacaoFila = existeModalidadeSemEquipe
        ? 'AGUARDANDO_VAGA'
        : 'TRIAGEM_REALIZADA';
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
          valorAnterior: `${atual.estagiarioNomeSnapshot || 'Sem estagiário'} / ${atual.supervisorNomeSnapshot || 'Sem supervisor'}`,
          valorNovo: `${estagiario?.nome || 'Sem estagiário'} / ${supervisor?.nome || 'Sem supervisor'}`,
          motivo: 'Equipe do encaminhamento interno atualizada.',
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

  async updateSituacao(id: string, dto: UpdateSituacaoDto) {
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
        },
      });
    });
    return this.findOne(id);
  }

  async updateAcompanhamento(id: string, dto: UpdateAcompanhamentoDto) {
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
        },
      });
    });
    return this.findOne(id);
  }

  async addTentativa(id: string, dto: CreateTentativaContatoDto) {
    const entry = await this.prisma.filaEspera.findUnique({
      where: { id },
      select: { id: true, pacienteId: true, situacao: true },
    });
    if (!entry) throw new NotFoundException('Registro da fila não encontrado.');
    if (SITUACOES_TERMINAIS.includes(entry.situacao)) {
      throw new BadRequestException('Não é possível registrar contato em uma entrada encerrada.');
    }
    const dataContato = dto.dataContato ? new Date(dto.dataContato) : new Date();
    const proximoContatoEm = dto.proximoContatoEm ? new Date(dto.proximoContatoEm) : null;
    if (Number.isNaN(dataContato.getTime())) {
      throw new BadRequestException('Data do contato inválida.');
    }
    if (dataContato > new Date()) {
      throw new BadRequestException('A data do contato não pode estar no futuro.');
    }
    if (proximoContatoEm && Number.isNaN(proximoContatoEm.getTime())) {
      throw new BadRequestException('Data do próximo contato inválida.');
    }
    if (proximoContatoEm && proximoContatoEm < dataContato) {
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
