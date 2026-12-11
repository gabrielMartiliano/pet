import { IsDateString, IsEnum, IsOptional, IsString } from 'class-validator';
import { ResultadoContato } from '@prisma/client';

export class CreateTentativaContatoDto {
  @IsEnum(ResultadoContato)
  resultado!: ResultadoContato;

  @IsOptional()
  @IsDateString()
  dataContato?: string;

  @IsOptional()
  @IsDateString()
  proximoContatoEm?: string;

  @IsOptional()
  @IsString()
  observacao?: string;
}
