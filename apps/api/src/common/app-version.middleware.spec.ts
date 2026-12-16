import { AppVersionMiddleware, appOf, minJsBuild, minJsBuildFor, needsUpdate, parseJsBuild } from './app-version.middleware';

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

describe('appOf', () => {
  it.each([
    ['business', 'business'],
    [' Delivery ', 'delivery'],
    [['BUSINESS'], 'business'],
    [undefined, 'consumer'],
    ['admin', 'consumer'],
    ['businesses', 'consumer'],
  ])('%p -> %s', (value, expected) => {
    expect(appOf(value as string | string[] | undefined)).toBe(expected);
  });
});

describe('minJsBuildFor', () => {
  it('reads each app from its own variable', () => {
    const env = {
      MIN_APP_JS_BUILD_CONSUMER: '9',
      MIN_APP_JS_BUILD_BUSINESS: '5',
      MIN_APP_JS_BUILD_DELIVERY: '2',
    };
    expect(minJsBuildFor('consumer', env)).toBe(9);
    expect(minJsBuildFor('business', env)).toBe(5);
    expect(minJsBuildFor('delivery', env)).toBe(2);
  });

  it('falls back to the old variable for the consumer only', () => {
    const env = { MIN_APP_JS_BUILD: '7' };
    expect(minJsBuildFor('consumer', env)).toBe(7);
    expect(minJsBuildFor('business', env)).toBe(0);
    expect(minJsBuildFor('delivery', env)).toBe(0);
  });

  it('prefers _CONSUMER over the old variable', () => {
    expect(minJsBuildFor('consumer', { MIN_APP_JS_BUILD: '7', MIN_APP_JS_BUILD_CONSUMER: '3' })).toBe(3);
  });

  it('treats an empty _CONSUMER as unset', () => {
    expect(minJsBuildFor('consumer', { MIN_APP_JS_BUILD: '7', MIN_APP_JS_BUILD_CONSUMER: '' })).toBe(7);
  });

  it('is off when nothing is set', () => {
    expect(minJsBuildFor('consumer', {})).toBe(0);
  });
});

describe('AppVersionMiddleware', () => {
  const KEYS = [
    'MIN_APP_JS_BUILD',
    'MIN_APP_JS_BUILD_CONSUMER',
    'MIN_APP_JS_BUILD_BUSINESS',
    'MIN_APP_JS_BUILD_DELIVERY',
  ] as const;
  const OLD_ENV: Record<string, string | undefined> = {};
  beforeEach(() => {
    for (const k of KEYS) {
      OLD_ENV[k] = process.env[k];
      delete process.env[k];
    }
  });
  afterEach(() => {
    for (const k of KEYS) {
      if (OLD_ENV[k] === undefined) delete process.env[k];
      else process.env[k] = OLD_ENV[k];
    }
  });

  function run(path: string, header?: string, app?: string) {
    const json = jest.fn();
    const res = { status: jest.fn(() => ({ json })) };
    const next = jest.fn();
    const headers: Record<string, string> = {};
    if (header !== undefined) headers['x-app-version'] = header;
    if (app !== undefined) headers['x-client-app'] = app;
    // Nest strips the mount point from req.path, so only originalUrl is real.
    const req = { path: '/', originalUrl: path, headers };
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
    expect(run('/places/browse', '1.0.0+0').next).toHaveBeenCalled();
  });

  it('the old MIN_APP_JS_BUILD gates the consumer but not Business or Delivery', () => {
    process.env.MIN_APP_JS_BUILD = '10';
    expect(run('/places/browse', '1.0.0+4').res.status).toHaveBeenCalledWith(426);
    expect(run('/places/browse', '1.0.0+4', 'business').next).toHaveBeenCalled();
    expect(run('/places/browse', '1.0.0+1', 'delivery').next).toHaveBeenCalled();
  });

  it('gates each app by its own minimum', () => {
    process.env.MIN_APP_JS_BUILD_CONSUMER = '10';
    process.env.MIN_APP_JS_BUILD_BUSINESS = '5';
    process.env.MIN_APP_JS_BUILD_DELIVERY = '2';
    expect(run('/x', '1.0.0+9').res.status).toHaveBeenCalledWith(426);
    expect(run('/x', '1.0.0+10').next).toHaveBeenCalled();
    expect(run('/x', '1.0.0+4', 'business').res.status).toHaveBeenCalledWith(426);
    expect(run('/x', '1.0.0+5', 'business').next).toHaveBeenCalled();
    expect(run('/x', '1.0.0+1', 'delivery').res.status).toHaveBeenCalledWith(426);
    expect(run('/x', '1.0.0+2', 'delivery').next).toHaveBeenCalled();
  });

  it('treats an unknown X-Client-App as the consumer', () => {
    process.env.MIN_APP_JS_BUILD_CONSUMER = '10';
    expect(run('/x', '1.0.0+9', 'whatever').res.status).toHaveBeenCalledWith(426);
  });
});
