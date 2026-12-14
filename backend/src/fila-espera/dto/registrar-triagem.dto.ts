import { Type } from 'class-transformer';
import { ArrayMinSize, IsArray, IsDateString, IsEnum, IsInt, IsNotEmpty, IsOptional, IsString, ValidateIf, ValidateNested } from 'class-validator';
import { ModalidadeCEPSI, ResultadoTriagem } from '@prisma/client';

export class EncaminhamentoTriagemDto {
  @IsEnum(ModalidadeCEPSI) modalidade!: ModalidadeCEPSI;
  @IsOptional() @IsArray() @Type(() => Number) @IsInt({ each: true }) estagiariosIds?: number[];
  @IsOptional() @IsArray() @Type(() => Number) @IsInt({ each: true }) supervisoresIds?: number[];
  // Compatibilidade com a versão anterior do formulário.
  @IsOptional() @Type(() => Number) @IsInt() estagiarioId?: number | null;
  @IsOptional() @Type(() => Number) @IsInt() supervisorId?: number | null;
}

export class RegistrarTriagemDto {
  @IsDateString() dataTriagem!: string;
  @Type(() => Number) @IsInt() responsavelId!: number;
  @IsEnum(ResultadoTriagem) resultado!: ResultadoTriagem;
  @ValidateIf((dto) => dto.resultado === ResultadoTriagem.ENCAMINHAMENTO_EXTERNO) @IsString() @IsNotEmpty() servicoDestino?: string;
  @ValidateIf((dto) => dto.resultado === ResultadoTriagem.ENCAMINHAMENTO_EXTERNO) @IsString() @IsNotEmpty() motivoEncaminhamento?: string;
  @IsOptional() @IsString() observacao?: string;
  @ValidateIf((dto) => dto.resultado === ResultadoTriagem.PERMANECE_CEPSI) @IsArray() @ArrayMinSize(1) @ValidateNested({ each: true }) @Type(() => EncaminhamentoTriagemDto) encaminhamentos?: EncaminhamentoTriagemDto[];
}
