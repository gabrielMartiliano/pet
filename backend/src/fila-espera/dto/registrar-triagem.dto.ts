import { IsDateString, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

export class RegistrarTriagemDto {
  @IsDateString()
  dataTriagem: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  responsavel: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  observacao?: string;
}
