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
} from '@nestjs/common';
import { CreatePacienteDto } from './dto/create-paciente.dto';
import { QueryPacientesDto } from './dto/query-pacientes.dto';
import { UpdatePacienteDto } from './dto/update-paciente.dto';
import { ArquivarPacienteDto } from './dto/arquivar-paciente.dto';
import { PacientesService } from './pacientes.service';

@Controller('pacientes')
export class PacientesController {
  constructor(private readonly pacientesService: PacientesService) {}

  @Post()
  create(@Body() dto: CreatePacienteDto) {
    return this.pacientesService.create(dto);
  }

  @Get()
  findAll(@Query() query: QueryPacientesDto) {
    return this.pacientesService.findAll(query);
  }

  @Get('arquivados')
  findArchived(@Query() query: QueryPacientesDto) {
    return this.pacientesService.findArchived(query);
  }

  @Get('estatisticas')
  getStats() {
    return this.pacientesService.getStats();
  }

  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.pacientesService.findOne(id);
  }

  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePacienteDto,
  ) {
    return this.pacientesService.update(id, dto);
  }

  @Patch(':id/arquivar')
  archive(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ArquivarPacienteDto,
  ) {
    return this.pacientesService.archive(id, dto.motivo);
  }

  @Patch(':id/restaurar')
  restore(@Param('id', ParseUUIDPipe) id: string) {
    return this.pacientesService.restore(id);
  }

  @Delete(':id')
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.pacientesService.remove(id);
  }
}
