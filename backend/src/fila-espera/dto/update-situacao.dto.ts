import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

const SITUACOES = ['AGUARDANDO_TRIAGEM', 'TRIAGEM_REALIZADA', 'AGUARDANDO_VAGA', 'EM_ATENDIMENTO', 'ENCAMINHADO_OUTRO_SERVICO', 'DESISTIU', 'FINALIZADO', 'CANCELADO'];

export class UpdateSituacaoDto {
  @IsIn(SITUACOES)
  situacao: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  motivoSaida?: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  observacao?: string;
}
