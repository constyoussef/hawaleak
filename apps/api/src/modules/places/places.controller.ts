import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
} from '@nestjs/common';
import { PlacesService } from './places.service';
import { CreatePlaceDto } from './dto/create-place.dto';
import { UpdatePlaceDto } from './dto/update-place.dto';

@Controller('places')
export class PlacesController {
  constructor(private readonly placesService: PlacesService) {}

  @Get()
  findAll(
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
    @Query('type') type?: string,
    @Query('status') status?: string,
    @Query('search') search?: string,
  ) {
    return this.placesService.findAll(
      page ? parseInt(page, 10) : 1,
      pageSize ? parseInt(pageSize, 10) : 20,
      type,
      status,
      search,
    );
  }

  @Get('reels')
  getReels(
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
    @Query('lat') lat?: string,
    @Query('lng') lng?: string,
    @Query('type') type?: string,
  ) {
    return this.placesService.getReelsFeed(
      page ? parseInt(page, 10) : 1,
      pageSize ? parseInt(pageSize, 10) : 10,
      lat ? parseFloat(lat) : undefined,
      lng ? parseFloat(lng) : undefined,
      type,
    );
  }

  @Get('stats')
  getStats() {
    return this.placesService.getStats();
  }

  @Post(':id/like')
  toggleLike(@Param('id') id: string) {
    return this.placesService.toggleLike(id);
  }

  @Post(':id/save')
  toggleSave(@Param('id') id: string) {
    return this.placesService.toggleSave(id);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.placesService.findOne(id);
  }

  @Post()
  create(@Body() createPlaceDto: CreatePlaceDto) {
    return this.placesService.create(createPlaceDto);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() updatePlaceDto: UpdatePlaceDto) {
    return this.placesService.update(id, updatePlaceDto);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.placesService.remove(id);
  }
}
