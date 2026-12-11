import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { SituacaoFila } from '@prisma/client';

export class UpdateSituacaoDto {
  @IsEnum(SituacaoFila)
  situacao!: SituacaoFila;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  motivoSaida?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  observacao?: string;
}
