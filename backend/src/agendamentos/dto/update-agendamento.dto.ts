import { IsDateString, IsOptional, IsString, MaxLength } from 'class-validator';

export class UpdateAgendamentoDto {
  @IsDateString()
  dataInicio!: string;

  @IsDateString()
  dataFim!: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  justificativa?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  observacao?: string;
}
