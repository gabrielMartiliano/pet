import { Transform } from 'class-transformer';
import { IsInt, IsOptional } from 'class-validator';

export class UpdateEquipeEncaminhamentoDto {
  @IsOptional()
  @Transform(({ value }) => value === null || value === undefined ? value : Number(value))
  @IsInt()
  estagiarioId?: number | null;

  @IsOptional()
  @Transform(({ value }) => value === null || value === undefined ? value : Number(value))
  @IsInt()
  supervisorId?: number | null;
}
