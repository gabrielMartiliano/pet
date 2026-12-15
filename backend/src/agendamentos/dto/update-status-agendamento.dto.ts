import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { StatusAgendamento } from '@prisma/client';

export class UpdateStatusAgendamentoDto {
  @IsEnum(StatusAgendamento)
  status!: StatusAgendamento;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  justificativa?: string;
}
