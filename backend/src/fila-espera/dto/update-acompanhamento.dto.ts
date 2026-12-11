import { IsDateString, IsOptional, IsString } from 'class-validator';

export class UpdateAcompanhamentoDto {
  @IsOptional()
  @IsString()
  responsavelNome?: string | null;

  @IsOptional()
  @IsDateString()
  proximoContatoEm?: string | null;
}
