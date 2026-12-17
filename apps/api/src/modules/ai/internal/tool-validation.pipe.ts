import {
  ArgumentMetadata,
  ValidationError,
  ValidationPipe,
} from '@nestjs/common'
import { aiError } from '../ai-error'

const firstMessage = (errors: ValidationError[]): string => {
  for (const e of errors) {
    if (e.constraints) return Object.values(e.constraints)[0]
    if (e.children?.length) return firstMessage(e.children)
  }
  return 'Invalid tool input'
}

/**
 * Validates a tool body: whitelist, forbid unknown fields, transform to the
 * DTO class. A failure is 400 `TOOL_INPUT_INVALID` with the first message, so
 * the model can fix its arguments. `null` values (a Python client may send
 * them for unset fields) are dropped first: absent and null mean the same.
 */
export class ToolValidationPipe extends ValidationPipe {
  /**
   * `dto` is passed explicitly and the controller types the parameter as
   * `Input<Dto>` (metadata `Object`), so the app's global `ValidationPipe`
   * (whitelist only, array messages, null not tolerated) skips the body and
   * this pipe is the only validator.
   */
  constructor(private readonly dto: new () => object) {
    super({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      exceptionFactory: (errors) =>
        aiError(400, 'TOOL_INPUT_INVALID', firstMessage(errors)),
    })
  }

  override async transform(value: unknown, metadata: ArgumentMetadata) {
    if (metadata.type === 'body') {
      if (value === null || typeof value !== 'object' || Array.isArray(value)) {
        throw aiError(400, 'TOOL_INPUT_INVALID', 'Body must be a JSON object')
      }
      value = Object.fromEntries(
        Object.entries(value).filter(([, v]) => v !== null),
      )
    }
    return super.transform(value, { ...metadata, metatype: this.dto })
  }
}
