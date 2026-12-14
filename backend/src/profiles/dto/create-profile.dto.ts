import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { AcaoPermissao, ModuloSistema } from '@prisma/client';

export class PermissionItemDto {
  @IsEnum(ModuloSistema, { message: 'Módulo de permissão inválido.' })
  modulo!: ModuloSistema;

  @IsEnum(AcaoPermissao, { message: 'Ação de permissão inválida.' })
  acao!: AcaoPermissao;
}

export class CreateProfileDto {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @IsNotEmpty({ message: 'O nome do perfil é obrigatório.' })
  @MaxLength(100, {
    message: 'O nome do perfil deve ter no máximo 100 caracteres.',
  })
  nome!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500, { message: 'A descrição deve ter no máximo 500 caracteres.' })
  descricao?: string;

  @IsOptional()
  @IsBoolean()
  ativo?: boolean;

  @IsArray({ message: 'As permissões devem ser informadas como lista.' })
  @ValidateNested({ each: true })
  @Type(() => PermissionItemDto)
  permissoes!: PermissionItemDto[];
}
