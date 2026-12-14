import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Permissions } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { CreatePacienteDto } from './dto/create-paciente.dto';
import { QueryPacientesDto } from './dto/query-pacientes.dto';
import { UpdatePacienteDto } from './dto/update-paciente.dto';
import { ArquivarPacienteDto } from './dto/arquivar-paciente.dto';
import { PacientesService } from './pacientes.service';

@Controller('pacientes')
@UseGuards(JwtAuthGuard, RolesGuard)
export class PacientesController {
  constructor(private readonly pacientesService: PacientesService) {}

  @Post()
  @Permissions({ modulo: 'PACIENTES', acao: 'CRIAR' })
  create(@Body() dto: CreatePacienteDto) {
    return this.pacientesService.create(dto);
  }

  @Get()
  @Permissions({ modulo: 'PACIENTES', acao: 'VISUALIZAR' })
  findAll(@Query() query: QueryPacientesDto) {
    return this.pacientesService.findAll(query);
  }

  @Get('arquivados')
  @Permissions({ modulo: 'PACIENTES', acao: 'VISUALIZAR' })
  findArchived(@Query() query: QueryPacientesDto) {
    return this.pacientesService.findArchived(query);
  }

  @Get('estatisticas')
  @Permissions({ modulo: 'PACIENTES', acao: 'VISUALIZAR' })
  getStats() {
    return this.pacientesService.getStats();
  }

  @Get(':id')
  @Permissions({ modulo: 'PACIENTES', acao: 'VISUALIZAR' })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.pacientesService.findOne(id);
  }

  @Patch(':id')
  @Permissions({ modulo: 'PACIENTES', acao: 'EDITAR' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePacienteDto,
  ) {
    return this.pacientesService.update(id, dto);
  }

  @Patch(':id/arquivar')
  @Permissions({ modulo: 'PACIENTES', acao: 'EXCLUIR' })
  archive(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ArquivarPacienteDto,
  ) {
    return this.pacientesService.archive(id, dto.motivo);
  }

  @Patch(':id/restaurar')
  @Permissions({ modulo: 'PACIENTES', acao: 'EDITAR' })
  restore(@Param('id', ParseUUIDPipe) id: string) {
    return this.pacientesService.restore(id);
  }

  @Delete(':id')
  @Permissions({ modulo: 'PACIENTES', acao: 'EXCLUIR' })
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.pacientesService.remove(id);
  }
}
