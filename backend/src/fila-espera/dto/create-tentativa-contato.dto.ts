import { IsDateString, IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

const RESULTADOS = ['ATENDEU', 'NAO_ATENDEU', 'RETORNAR_DEPOIS', 'DESISTIU', 'NUMERO_INVALIDO', 'OUTRO'];

export class CreateTentativaContatoDto {
  @IsIn(RESULTADOS)
  resultado: string;

  @IsOptional()
  @IsDateString()
  dataContato?: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  observacao?: string;

  @IsOptional()
  @IsDateString()
  proximoContatoEm?: string;
}
