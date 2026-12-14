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
  Matches,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { AccessRole, UserFunction } from '@prisma/client';
import {
  PASSWORD_MIN_LENGTH,
  PASSWORD_POLICY_MESSAGE,
  PASSWORD_REGEX,
} from '../../auth/password-policy';

export class CreateUserDto {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @IsNotEmpty({ message: 'O nome é obrigatório.' })
  @MaxLength(150, { message: 'O nome deve ter no máximo 150 caracteres.' })
  nome!: string;

  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail({}, { message: 'Informe um e-mail válido.' })
  @IsNotEmpty({ message: 'O e-mail é obrigatório.' })
  email!: string;

  @IsNotEmpty({ message: 'A senha é obrigatória.' })
  @MinLength(PASSWORD_MIN_LENGTH, {
    message: 'A senha deve conter pelo menos 6 caracteres.',
  })
  @Matches(PASSWORD_REGEX, {
    message: PASSWORD_POLICY_MESSAGE,
  })
  password!: string;

  @IsEnum(AccessRole, { message: 'Perfil de acesso inválido.' })
  accessRole!: AccessRole;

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
