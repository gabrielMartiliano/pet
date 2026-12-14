import { IsBoolean } from 'class-validator';

export class UpdateUserStatusDto {
  @IsBoolean({ message: 'O campo ativo deve ser verdadeiro ou falso.' })
  ativo!: boolean;
}
