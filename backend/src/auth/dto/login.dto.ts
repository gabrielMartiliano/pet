import { IsEmail, IsNotEmpty, Matches, MinLength } from 'class-validator';
import {
  PASSWORD_MIN_LENGTH,
  PASSWORD_POLICY_MESSAGE,
  PASSWORD_REGEX,
} from '../password-policy';

export class LoginDto {
  @IsEmail({}, { message: 'Por favor, forneça um endereço de e-mail válido.' })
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
}
