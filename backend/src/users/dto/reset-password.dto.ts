import { IsNotEmpty, Matches, MinLength } from 'class-validator';
import {
  PASSWORD_MIN_LENGTH,
  PASSWORD_POLICY_MESSAGE,
  PASSWORD_REGEX,
} from '../../auth/password-policy';

export class ResetPasswordDto {
  @IsNotEmpty({ message: 'A nova senha é obrigatória.' })
  @MinLength(PASSWORD_MIN_LENGTH, {
    message: 'A senha deve conter pelo menos 6 caracteres.',
  })
  @Matches(PASSWORD_REGEX, {
    message: PASSWORD_POLICY_MESSAGE,
  })
  password!: string;
}
