import {
  BadRequestException,
  Injectable,
  type PipeTransform,
} from '@nestjs/common'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** A path id must be a uuid of any version (ids are uuidv7). Malformed is 400, not 404. */
@Injectable()
export class AiIdPipe implements PipeTransform<string, string> {
  transform(value: string): string {
    if (!UUID.test(value))
      throw new BadRequestException('Validation failed (uuid is expected)')
    return value.toLowerCase()
  }
}
