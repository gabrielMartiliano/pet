export const PASSWORD_MIN_LENGTH = 6;

export const PASSWORD_REGEX =
  /((?=.*\d)|(?=.*\W+))(?![.\n])(?=.*[A-Z])(?=.*[a-z]).*$/;

export const PASSWORD_POLICY_MESSAGE =
  'A senha deve conter pelo menos uma letra maiúscula, uma minúscula, um número e um caractere especial.';
