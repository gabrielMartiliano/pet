import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { AdminAuditService } from './admin-audit.service';

@Controller('admin/audit')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
export class AdminAuditController {
  constructor(private readonly auditService: AdminAuditService) {}

  @Get()
  findAll(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('acao') acao?: string,
    @Query('alvoTipo') alvoTipo?: string,
    @Query('search') search?: string,
  ) {
    return this.auditService.findAll({
      page,
      limit,
      acao,
      alvoTipo,
      search,
    });
  }
}
