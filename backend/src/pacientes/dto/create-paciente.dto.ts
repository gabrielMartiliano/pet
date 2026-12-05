import {
  IsDateString,
  IsEmail,
  IsInt,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  Length,
  Max,
  Min,
} from 'class-validator';

const STATUS = [
  'AGUARDANDO_TRIAGEM',
  'EM_ATENDIMENTO',
  'AGUARDANDO_ATENDIMENTO',
  'FINALIZADO',
  'CANCELADO',
] as const;

export class CreatePacienteDto {
  @IsString()
  @IsNotEmpty()
  @Length(2, 150)
  nomeCompleto: string;

  @IsOptional()
  @IsString()
  @Length(2, 150)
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
  @IsInt()
  @Min(0)
  @Max(30)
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

  @IsOptional()
  @IsIn(STATUS)
  status?: (typeof STATUS)[number];
}
