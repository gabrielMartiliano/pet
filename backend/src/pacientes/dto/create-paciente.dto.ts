import {
  IsDateString,
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
} from 'class-validator';

export class CreatePacienteDto {
  @IsString()
  @IsNotEmpty()
  nomeCompleto: string;

  @IsOptional()
  @IsString()
  nomeSocial?: string;

  @IsString()
  @IsNotEmpty()
  cpf: string;

  @IsOptional()
  @IsString()
  rg?: string;

  @IsDateString()
  dataNascimento: string;

  @IsOptional()
  @IsString()
  telefoneCelular?: string;

  @IsOptional()
  @IsString()
  telefoneAlternativo?: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsString()
  cep?: string;

  @IsOptional()
  @IsString()
  logradouro?: string;

  @IsOptional()
  @IsString()
  numero?: string;

  @IsOptional()
  @IsString()
  complemento?: string;

  @IsOptional()
  @IsString()
  bairro?: string;

  @IsOptional()
  @IsString()
  cidade?: string;

  @IsOptional()
  @IsString()
  estado?: string;

  @IsOptional()
  @IsString()
  responsavel?: string;

  @IsOptional()
  @IsString()
  redeApoio?: string;

  @IsOptional()
  @IsString()
  demanda?: string;

  @IsOptional()
  @IsString()
  queixa?: string;

  @IsOptional()
  @IsString()
  tipoAtendimento?: string;

  @IsOptional()
  @IsString()
  disponibilidade?: string;

  @IsOptional()
  @IsString()
  acessibilidade?: string;

  @IsOptional()
  @IsString()
  observacao?: string;

  @IsOptional()
  @IsString()
  status?: string;

  @IsOptional()
  @IsDateString()
  dataAdmissao?: string;
}
