import { IsEnum, IsIn, IsOptional, IsString, IsUUID } from 'class-validator';
import { AccessRole, UserFunction } from '@prisma/client';

export class QueryUsersDto {
  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsEnum(AccessRole)
  accessRole?: AccessRole;

  @IsOptional()
  @IsEnum(UserFunction)
  funcao?: UserFunction;

  @IsOptional()
  @IsUUID('4')
  perfilId?: string;

  @IsOptional()
  @IsIn(['true', 'false'])
  ativo?: 'true' | 'false';

  @IsOptional()
  @IsString()
  page?: string;

  @IsOptional()
  @IsString()
  limit?: string;
}
