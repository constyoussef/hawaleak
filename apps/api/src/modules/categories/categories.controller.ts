import { Body, Controller, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionGuard } from '../auth/permission.guard';
import { Permission } from '../auth/permission.decorator';
import { CategoriesService } from './categories.service';
import { CreateAttributeDto, CreateCategoryDto, UpdateAttributeDto, UpdateCategoryDto } from './dto/category.dto';

@Controller('categories')
export class CategoriesController {
  constructor(private readonly categories: CategoriesService) {}

  /** Public: active categories with their active attribute definitions. */
  @Get()
  listPublic() {
    return this.categories.listPublic();
  }

  /** Admin: every category and definition, inactive included, with place counts. */
  @Get('all')
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @Permission('categories.manage')
  listAll() {
    return this.categories.listAll();
  }

  @Post()
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @Permission('categories.manage')
  create(@Body() dto: CreateCategoryDto) {
    return this.categories.create(dto);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @Permission('categories.manage')
  update(@Param('id') id: string, @Body() dto: UpdateCategoryDto) {
    return this.categories.update(id, dto);
  }

  @Post(':id/attributes')
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @Permission('categories.manage')
  addAttribute(@Param('id') id: string, @Body() dto: CreateAttributeDto) {
    return this.categories.addAttribute(id, dto);
  }

  @Patch(':id/attributes/:attrId')
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @Permission('categories.manage')
  updateAttribute(@Param('id') id: string, @Param('attrId') attrId: string, @Body() dto: UpdateAttributeDto) {
    return this.categories.updateAttribute(id, attrId, dto);
  }
}
