import { Controller, Get } from '@nestjs/common';
import { AreaService } from './area.service';

@Controller('area')
export class AreaController {
  constructor(private readonly areaService: AreaService) {}

  /** The pilot area the app serves by default, with place counts per type. Public. */
  @Get()
  getArea() {
    return this.areaService.getArea();
  }
}
