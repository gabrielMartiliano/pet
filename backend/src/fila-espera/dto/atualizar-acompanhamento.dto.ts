import { IsDateString, IsOptional, IsString, MaxLength } from 'class-validator';

export class AtualizarAcompanhamentoDto {
  @IsOptional()
  @IsString()
  @MaxLength(160)
  responsavelNome?: string | null;

  @IsOptional()
  @IsDateString()
  proximoContatoEm?: string | null;
}
