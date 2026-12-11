import { Type } from 'class-transformer';
import {
  IsDateString,
  IsNotEmpty,
  IsEmail,
  IsInt,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';

export class CreatePacienteDto {
  @IsString()
  @IsNotEmpty()
  nomeCompleto!: string;

  @IsOptional()
  @IsString()
  nomeSocial?: string;

  @IsString()
  @IsNotEmpty()
  cpf!: string;

  @IsOptional()
  @IsString()
  rg?: string;

  @IsDateString()
  dataNascimento!: string;

  @IsOptional()
  @IsString()
  genero?: string;

  @IsOptional()
  @IsString()
  telefoneCelular?: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsString()
  perfilSocial?: string;

  @IsOptional()
  @IsString()
  racaEtnia?: string;

  @IsOptional()
  @IsString()
  estadoCivil?: string;

  @IsOptional()
  @IsString()
  escolaridade?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  numeroFilhos?: number;

  @IsOptional()
  @IsString()
  nomeResponsavel?: string;

  @IsOptional()
  @IsString()
  telefoneResponsavel?: string;

  @IsOptional()
  @IsString()
  contatoRedeApoio?: string;

  @IsOptional()
  @IsString()
  envioDocumentos?: string;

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
  demanda?: string;

  @IsOptional()
  @IsString()
  descricaoQueixa?: string;

  @IsOptional()
  @IsString()
  tipoAtendimento?: string;

  @IsOptional()
  @IsString()
  necessidadesEspecificas?: string;

  @IsOptional()
  @IsDateString()
  dataAdmissao?: string;

  @IsOptional()
  @IsString()
  disponibilidadeHorario?: string;
}
