import { IsOptional, IsString, MaxLength } from 'class-validator';

export class ArquivarPacienteDto {
  @IsOptional()
  @IsString()
  @MaxLength(500)
  motivo?: string;
}
