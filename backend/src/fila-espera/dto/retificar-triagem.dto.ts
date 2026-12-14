import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class RetificarTriagemDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  servicoDestino!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  motivoEncaminhamento!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  motivoRetificacao!: string;
}
