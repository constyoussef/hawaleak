import { ArgumentsHost, Catch, ExceptionFilter, HttpException, Logger } from '@nestjs/common'

interface Res {
  status(code: number): { json(body: unknown): void }
}

/**
 * One error shape for the tool routes: the Nest body plus a tool error `code`
 * (tool-contracts.md §3). Guard and service errors already carry a `code` and
 * pass through; a 400 without one is a bad input; anything unexpected is a
 * 500 `TOOL_UPSTREAM_ERROR` with no stack, SQL or Prisma message in the body.
 */
@Catch()
export class AiToolsExceptionFilter implements ExceptionFilter {
  private readonly log = new Logger('AiTools')

  catch(exception: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Res>()
    if (exception instanceof HttpException) {
      const status = exception.getStatus()
      const body = exception.getResponse()
      if (status === 400 && typeof body === 'object' && !('code' in body)) {
        return res.status(400).json({ ...body, code: 'TOOL_INPUT_INVALID' })
      }
      return res.status(status).json(body)
    }
    this.log.error(`Tool failed: ${exception instanceof Error ? exception.name : 'unknown error'}`)
    return res.status(500).json({
      statusCode: 500,
      message: 'The tool failed',
      error: 'Internal Server Error',
      code: 'TOOL_UPSTREAM_ERROR',
    })
  }
}
