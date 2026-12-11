import { IsDateString, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

export class CreateFilaEsperaDto {
  @IsUUID()
  pacienteId!: string;

  @IsOptional()
  @IsDateString()
  dataEntrada?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  observacao?: string;
}
