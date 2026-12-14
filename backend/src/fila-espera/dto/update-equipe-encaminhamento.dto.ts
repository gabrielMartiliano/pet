import { Transform, Type } from 'class-transformer';
import { ArrayUnique, IsArray, IsInt, IsOptional } from 'class-validator';

export class UpdateEquipeEncaminhamentoDto {
  // Formato atual: múltiplos integrantes por modalidade.
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @Type(() => Number)
  @IsInt({ each: true })
  estagiariosIds?: number[];

  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @Type(() => Number)
  @IsInt({ each: true })
  supervisoresIds?: number[];

  // Compatibilidade com clientes antigos que enviam apenas um integrante.
  @IsOptional()
  @Transform(({ value }) => value === null || value === undefined ? value : Number(value))
  @IsInt()
  estagiarioId?: number | null;

  @IsOptional()
  @Transform(({ value }) => value === null || value === undefined ? value : Number(value))
  @IsInt()
  supervisorId?: number | null;
}
