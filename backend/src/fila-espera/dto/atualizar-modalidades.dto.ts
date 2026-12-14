import { ArrayMinSize, IsArray, IsEnum, IsInt, IsOptional, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { ModalidadeCEPSI } from '@prisma/client';

class ModalidadeEquipeDto {
  @IsEnum(ModalidadeCEPSI)
  modalidade!: ModalidadeCEPSI;

  @IsOptional() @IsArray() @Type(() => Number) @IsInt({ each: true })
  estagiariosIds?: number[];

  @IsOptional() @IsArray() @Type(() => Number) @IsInt({ each: true })
  supervisoresIds?: number[];

  // Compatibilidade com clientes antigos.
  @IsOptional() @Type(() => Number) @IsInt() estagiarioId?: number | null;
  @IsOptional() @Type(() => Number) @IsInt() supervisorId?: number | null;
}

export class AtualizarModalidadesDto {
  @IsArray() @ArrayMinSize(1) @ValidateNested({ each: true }) @Type(() => ModalidadeEquipeDto)
  encaminhamentos!: ModalidadeEquipeDto[];
}
