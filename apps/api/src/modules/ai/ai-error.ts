import { HttpException } from '@nestjs/common'

/** An error body clients can switch on: the Nest shape plus `code`. */
export function aiError(status: number, code: string, message: string) {
  return new HttpException({ statusCode: status, message, error: httpName(status), code }, status)
}

function httpName(status: number): string {
  switch (status) {
    case 400:
      return 'Bad Request'
    case 401:
      return 'Unauthorized'
    case 403:
      return 'Forbidden'
    case 404:
      return 'Not Found'
    case 429:
      return 'Too Many Requests'
    case 500:
      return 'Internal Server Error'
    case 501:
      return 'Not Implemented'
    case 503:
      return 'Service Unavailable'
    default:
      return 'Error'
  }
}

export const aiNotImplemented = () =>
  aiError(501, 'AI_NOT_IMPLEMENTED', 'This part of the assistant is not built yet')
