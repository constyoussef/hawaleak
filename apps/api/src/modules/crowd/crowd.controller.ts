import { Controller } from '@nestjs/common';
import { CrowdService } from './crowd.service';

@Controller('crowd')
export class CrowdController {
  constructor(private readonly crowdService: CrowdService) {}
}
