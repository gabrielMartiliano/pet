import { IsDateString, IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

export class CreateFilaEsperaDto {
  @IsUUID()
  pacienteId: string;

  @IsOptional()
  @IsDateString()
  dataEntrada?: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  observacao?: string;
}
