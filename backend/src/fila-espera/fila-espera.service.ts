import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateFilaEsperaDto } from './dto/create-fila-espera.dto';
import { UpdateSituacaoDto } from './dto/update-situacao.dto';
import { CreateTentativaContatoDto } from './dto/create-tentativa-contato.dto';
import { RegistrarTriagemDto } from './dto/registrar-triagem.dto';
import { AtualizarAcompanhamentoDto } from './dto/atualizar-acompanhamento.dto';

const SITUACOES_TERMINAIS = ['DESISTIU', 'FINALIZADO', 'CANCELADO', 'ENCAMINHADO_OUTRO_SERVICO'];
const ORDEM_TENTATIVAS = [{ dataContato: 'desc' as const }, { createdAt: 'desc' as const }];
const ORDEM_HISTORICO = [{ createdAt: 'desc' as const }];

@Injectable()
export class FilaEsperaService {
  constructor(private readonly prisma: PrismaService) {}

  private historico(tx: any, data: {
    filaEsperaId: string; situacao: string; motivo?: string | null; autorNome?: string | null;
    campo?: string | null; valorAnterior?: string | null; valorNovo?: string | null;
  }) {
    return tx.historicoSituacao.create({ data });
  }

  async create(dto: CreateFilaEsperaDto, autorNome?: string) {
    const paciente = await this.prisma.patient.findUnique({ where: { id: dto.pacienteId }, select: { id: true } });
    if (!paciente) throw new NotFoundException('Paciente não encontrado.');
    const ativo = await this.prisma.filaEspera.findFirst({
      where: { pacienteId: dto.pacienteId, situacao: { notIn: SITUACOES_TERMINAIS as any } },
    });
    if (ativo) throw new BadRequestException('Este paciente já possui uma entrada ativa na fila de espera.');
    return this.prisma.$transaction(async tx => {
      const situacao = 'AGUARDANDO_TRIAGEM';
      const entry = await tx.filaEspera.create({
        data: { pacienteId: dto.pacienteId, dataEntrada: dto.dataEntrada ? new Date(dto.dataEntrada) : new Date(), passouTriagem: false, situacao: situacao as any, observacao: dto.observacao?.trim() || null },
      });
      await this.historico(tx, { filaEsperaId: entry.id, situacao, motivo: 'Paciente adicionado à fila.', autorNome: autorNome || 'Usuário não identificado', campo: 'ENTRADA', valorNovo: situacao });
      return this.findOneWith(tx, entry.id);
    });
  }

  private findOneWith(tx: any, id: string) {
    return tx.filaEspera.findUnique({
      where: { id },
      include: {
        paciente: true,
        tentativas: { orderBy: ORDEM_TENTATIVAS },
        historico: { orderBy: ORDEM_HISTORICO },
      },
    });
  }

  async findAll(query: { search?: string; situacao?: string; triagem?: string; contatoPendente?: string; page?: string; limit?: string }) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
    const search = query.search?.trim();
    const where: any = {
      ...(query.situacao ? { situacao: query.situacao } : {}),
      ...(query.triagem === 'REALIZADA' ? { passouTriagem: true } : query.triagem === 'PENDENTE' ? { passouTriagem: false } : {}),
      ...(query.contatoPendente === 'true' ? { proximoContatoEm: { lte: new Date() }, situacao: { notIn: SITUACOES_TERMINAIS as any } } : {}),
      ...(search ? { paciente: { OR: [
        { nomeCompleto: { contains: search, mode: 'insensitive' } },
        { nomeSocial: { contains: search, mode: 'insensitive' } },
        { cpf: { contains: search } },
      ] } } : {}),
    };
    const [data, total] = await this.prisma.$transaction([
      this.prisma.filaEspera.findMany({ where, include: { paciente: true, tentativas: { orderBy: ORDEM_TENTATIVAS, take: 1 } }, orderBy: [{ dataEntrada: 'asc' }], skip: (page - 1) * limit, take: limit }),
      this.prisma.filaEspera.count({ where }),
    ]);
    return { data, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  async findOne(id: string) {
    const item = await this.findOneWith(this.prisma, id);
    if (!item) throw new NotFoundException('Registro da fila não encontrado.');
    return item;
  }

  async updateSituacao(id: string, dto: UpdateSituacaoDto, autorNome?: string) {
    const atual = await this.findOne(id);
    if (SITUACOES_TERMINAIS.includes(dto.situacao) && !dto.motivoSaida?.trim()) {
      throw new BadRequestException('Informe o motivo para encerrar ou encaminhar este registro.');
    }
    const terminal = SITUACOES_TERMINAIS.includes(dto.situacao);
    return this.prisma.$transaction(async tx => {
      await tx.filaEspera.update({ where: { id }, data: {
        situacao: dto.situacao as any,
        ...(terminal ? { dataSaida: new Date(), motivoSaida: dto.motivoSaida!.trim() } : { dataSaida: null, motivoSaida: null }),
        ...(dto.situacao === 'AGUARDANDO_TRIAGEM' ? { passouTriagem: false } : {}),
      } });
      await this.historico(tx, {
        filaEsperaId: id, situacao: dto.situacao, motivo: dto.motivoSaida?.trim() || null,
        autorNome: autorNome || 'Usuário não identificado', campo: 'SITUACAO',
        valorAnterior: atual.situacao, valorNovo: dto.situacao,
      });
      return this.findOneWith(tx, id);
    });
  }

  async registrarTriagem(id: string, dto: RegistrarTriagemDto, autorNome?: string) {
    const atual = await this.findOne(id);
    return this.prisma.$transaction(async tx => {
      await tx.filaEspera.update({ where: { id }, data: {
        passouTriagem: true, triagemEm: new Date(dto.dataTriagem),
        triagemResponsavel: dto.responsavel.trim(), triagemObservacao: dto.observacao?.trim() || null,
      } });
      await this.historico(tx, {
        filaEsperaId: id, situacao: atual.situacao, campo: 'TRIAGEM',
        valorAnterior: atual.passouTriagem ? 'Triagem já realizada' : 'Pendente',
        valorNovo: `Realizada em ${new Date(dto.dataTriagem).toLocaleDateString('pt-BR')} por ${dto.responsavel.trim()}`,
        motivo: dto.observacao?.trim() || null, autorNome: autorNome || 'Usuário não identificado',
      });
      return this.findOneWith(tx, id);
    });
  }

  async atualizarAcompanhamento(id: string, dto: AtualizarAcompanhamentoDto, autorNome?: string) {
    const atual = await this.findOne(id);
    return this.prisma.$transaction(async tx => {
      await tx.filaEspera.update({ where: { id }, data: {
        responsavelNome: dto.responsavelNome?.trim() || null,
        proximoContatoEm: dto.proximoContatoEm ? new Date(dto.proximoContatoEm) : null,
      } });
      await this.historico(tx, {
        filaEsperaId: id, situacao: atual.situacao, campo: 'ACOMPANHAMENTO',
        valorAnterior: `${atual.responsavelNome || 'Sem responsável'}; retorno: ${atual.proximoContatoEm?.toISOString() || 'não agendado'}`,
        valorNovo: `${dto.responsavelNome?.trim() || 'Sem responsável'}; retorno: ${dto.proximoContatoEm || 'não agendado'}`,
        autorNome: autorNome || 'Usuário não identificado',
      });
      return this.findOneWith(tx, id);
    });
  }

  async addTentativa(id: string, dto: CreateTentativaContatoDto, autorNome?: string) {
    await this.findOne(id);
    return this.prisma.$transaction(async tx => {
      const tentativa = await tx.tentativaContato.create({ data: {
        filaEsperaId: id, resultado: dto.resultado as any,
        dataContato: dto.dataContato ? new Date(dto.dataContato) : new Date(),
        observacao: dto.observacao?.trim() || null,
        proximoContatoEm: dto.proximoContatoEm ? new Date(dto.proximoContatoEm) : null,
        autorNome: autorNome || 'Usuário não identificado',
      } });
      if (dto.proximoContatoEm) {
        await tx.filaEspera.update({ where: { id }, data: { proximoContatoEm: new Date(dto.proximoContatoEm) } });
      }
      if (dto.resultado === 'DESISTIU') {
        await tx.filaEspera.update({ where: { id }, data: { situacao: 'DESISTIU' as any, dataSaida: new Date(), motivoSaida: 'Desistência informada em tentativa de contato.' } });
        await this.historico(tx, { filaEsperaId: id, situacao: 'DESISTIU', campo: 'SITUACAO', valorNovo: 'DESISTIU', motivo: 'Desistência informada em tentativa de contato.', autorNome: autorNome || 'Usuário não identificado' });
      }
      return this.findOneWith(tx, id);
    });
  }

  async stats() {
    const groups = await this.prisma.filaEspera.groupBy({ by: ['situacao'], _count: { _all: true } });
    const counts: Record<string, number> = {};
    for (const group of groups) counts[group.situacao] = group._count._all;
    const [total, waitingTriage, waitingSlot, overdueContact, longWait] = await this.prisma.$transaction([
      this.prisma.filaEspera.count({ where: { situacao: { notIn: SITUACOES_TERMINAIS as any } } }),
      this.prisma.filaEspera.count({ where: { passouTriagem: false, situacao: { notIn: SITUACOES_TERMINAIS as any } } }),
      this.prisma.filaEspera.count({ where: { situacao: 'AGUARDANDO_VAGA' as any } }),
      this.prisma.filaEspera.count({ where: { proximoContatoEm: { lte: new Date() }, situacao: { notIn: SITUACOES_TERMINAIS as any } } }),
      this.prisma.filaEspera.count({ where: { dataEntrada: { lte: new Date(Date.now() - 30 * 86400000) }, situacao: { notIn: SITUACOES_TERMINAIS as any } } }),
    ]);
    return { total, waitingTriage, waitingSlot, overdueContact, longWait, counts };
  }
}
