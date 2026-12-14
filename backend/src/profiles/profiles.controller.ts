import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { CreateProfileDto } from './dto/create-profile.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { ProfilesService } from './profiles.service';

type AuthenticatedRequest = Request & { user: { id: number; nome: string } };

@Controller('profiles')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
export class ProfilesController {
  constructor(private readonly profilesService: ProfilesService) {}

  @Get('catalog')
  getCatalog() {
    return this.profilesService.getCatalog();
  }

  @Get()
  findAll(@Query('ativo') ativo?: string) {
    const includeInactive = ativo === 'true' ? false : true;
    return this.profilesService.findAll(includeInactive);
  }

  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.profilesService.findOne(id);
  }

  @Post()
  create(@Body() dto: CreateProfileDto, @Req() req: AuthenticatedRequest) {
    return this.profilesService.create(dto, req.user);
  }

  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateProfileDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.profilesService.update(id, dto, req.user);
  }
}
