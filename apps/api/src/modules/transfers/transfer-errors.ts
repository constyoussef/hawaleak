import { ConflictException, UnprocessableEntityException } from '@nestjs/common'

/** The `{ code }` body the app and admin map to their own messages. */
export const conflict = (code: string, message: string) =>
  new ConflictException({ statusCode: 409, error: 'Conflict', message, code })

export const unprocessable = (code: string, message: string) =>
  new UnprocessableEntityException({
    statusCode: 422,
    error: 'Unprocessable Entity',
    message,
    code,
  })

export const CHANGED_MESSAGE = 'This transfer was changed by someone else; reload'
