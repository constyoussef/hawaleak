/** A ChangesService stand-in for other modules' tests: `record` is a spy. */
export function fakeChangesService() {
  return {
    record: jest.fn(async (..._args: unknown[]) => undefined),
  }
}
