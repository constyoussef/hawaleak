import { AppVersionMiddleware, minJsBuild, needsUpdate, parseJsBuild } from './app-version.middleware';

describe('parseJsBuild', () => {
  it.each([
    ['1.0.0+7', 7],
    [' 1.2.3+120 ', 120],
    ['1.0.0+0', 0],
  ])('%s -> %s', (value, expected) => {
    expect(parseJsBuild(value)).toBe(expected);
  });

  it.each([undefined, '', '1.0.0', '1.0.0+', '+7', '1.0.0+abc', '1.0.0+7+8', '1.0.0+-1', ['1.0.0+7']])(
    'returns null for %p',
    (value) => {
      expect(parseJsBuild(value as string | string[] | undefined)).toBeNull();
    },
  );
});

describe('minJsBuild', () => {
  it.each([
    [undefined, 0],
    ['', 0],
    ['abc', 0],
    ['-3', 0],
    ['2.5', 0],
    ['0', 0],
    ['12', 12],
  ])('%p -> %s', (raw, expected) => {
    expect(minJsBuild(raw)).toBe(expected);
  });
});

describe('needsUpdate', () => {
  it('blocks a build below the minimum', () => {
    expect(needsUpdate('/places/browse', '1.0.0+4', 5)).toBe(true);
  });

  it('passes a build at or above the minimum', () => {
    expect(needsUpdate('/places/browse', '1.0.0+5', 5)).toBe(false);
    expect(needsUpdate('/places/browse', '1.0.0+9', 5)).toBe(false);
  });

  it('passes requests without the header (old installs, admin, website)', () => {
    expect(needsUpdate('/places/browse', undefined, 5)).toBe(false);
  });

  it('passes malformed headers', () => {
    expect(needsUpdate('/places/browse', 'garbage', 5)).toBe(false);
  });

  it('never gates /health', () => {
    expect(needsUpdate('/health', '1.0.0+1', 5)).toBe(false);
  });

  it('does nothing when no minimum is set', () => {
    expect(needsUpdate('/places/browse', '1.0.0+0', 0)).toBe(false);
  });
});

describe('AppVersionMiddleware', () => {
  const OLD_ENV = process.env.MIN_APP_JS_BUILD;
  afterEach(() => {
    if (OLD_ENV === undefined) delete process.env.MIN_APP_JS_BUILD;
    else process.env.MIN_APP_JS_BUILD = OLD_ENV;
  });

  function run(path: string, header?: string) {
    const json = jest.fn();
    const res = { status: jest.fn(() => ({ json })) };
    const next = jest.fn();
    // Nest strips the mount point from req.path, so only originalUrl is real.
    const req = { path: '/', originalUrl: path, headers: header === undefined ? {} : { 'x-app-version': header } };
    new AppVersionMiddleware().use(req as never, res as never, next);
    return { res, json, next };
  }

  it('responds 426 UPDATE_REQUIRED below the minimum', () => {
    process.env.MIN_APP_JS_BUILD = '3';
    const { res, json, next } = run('/places/browse', '1.0.0+2');
    expect(res.status).toHaveBeenCalledWith(426);
    expect(json).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 426, code: 'UPDATE_REQUIRED' }));
    expect(next).not.toHaveBeenCalled();
  });

  it('calls next otherwise', () => {
    process.env.MIN_APP_JS_BUILD = '3';
    expect(run('/places/browse', '1.0.0+3').next).toHaveBeenCalled();
    expect(run('/health', '1.0.0+1').next).toHaveBeenCalled();
    expect(run('/health?probe=1', '1.0.0+1').next).toHaveBeenCalled();
    expect(run('/places/browse').next).toHaveBeenCalled();
  });

  it('is off by default', () => {
    delete process.env.MIN_APP_JS_BUILD;
    expect(run('/places/browse', '1.0.0+0').next).toHaveBeenCalled();
  });
});
