import { Transform } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { AccessRole, UserFunction } from '@prisma/client';

export class UpdateUserDto {
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @IsNotEmpty({ message: 'O nome não pode ficar vazio.' })
  @MaxLength(150, { message: 'O nome deve ter no máximo 150 caracteres.' })
  nome?: string;

  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail({}, { message: 'Informe um e-mail válido.' })
  email?: string;

  @IsOptional()
  @IsEnum(AccessRole, { message: 'Perfil de acesso inválido.' })
  accessRole?: AccessRole;

  @IsOptional()
  @IsArray({ message: 'As funções devem ser enviadas em lista.' })
  @IsEnum(UserFunction, {
    each: true,
    message: 'Uma ou mais funções operacionais do CEPSI são inválidas.',
  })
  funcoes?: UserFunction[];

  @IsOptional()
  @ValidateIf((_, value) => value !== null && value !== '')
  @IsUUID('4', { message: 'O identificador do perfil é inválido.' })
  perfilId?: string | null;

  @IsOptional()
  @IsBoolean({ message: 'O status ativo deve ser booleano.' })
  ativo?: boolean;
}
