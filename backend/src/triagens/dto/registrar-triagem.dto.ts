import { IsDateString, IsIn, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

export const RESULTADOS_TRIAGEM = [
  'ENCAMINHAMENTO_EXTERNO',
  'LISTA_ESPERA',
  'PERMANENCIA_CEPSI',
] as const;

export const MODALIDADES_TRIAGEM = [
  'AVALIACAO_PSICOLOGICA',
  'PSICOTERAPIA_INDIVIDUAL_PSICANALISE',
  'PSICOTERAPIA_GRUPO',
] as const;

export class RegistrarTriagemDto {
  @IsDateString()
  dataTriagem: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  responsavel: string;

  @IsIn(RESULTADOS_TRIAGEM)
  resultado: (typeof RESULTADOS_TRIAGEM)[number];

  @IsOptional()
  @IsString()
  @MaxLength(200)
  destino?: string;

  @IsOptional()
  @IsIn(MODALIDADES_TRIAGEM)
  modalidade?: (typeof MODALIDADES_TRIAGEM)[number];

  @IsOptional()
  @IsString()
  @MaxLength(160)
  estagiario?: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  supervisor?: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  observacao?: string;
}
