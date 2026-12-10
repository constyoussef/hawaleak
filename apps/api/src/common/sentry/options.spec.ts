import { sentryOptions } from '@hawaleak/utils';

describe('sentryOptions', () => {
  it('is disabled without a DSN', () => {
    expect(sentryOptions({}).enabled).toBe(false);
    expect(sentryOptions({}).dsn).toBeUndefined();
    expect(sentryOptions({ dsn: '  ' }).enabled).toBe(false);
  });

  it('uses the DSN, environment and release given', () => {
    const o = sentryOptions({ dsn: 'https://k@o1.ingest.sentry.io/1', environment: 'production', release: 'abc123' });
    expect(o).toMatchObject({ enabled: true, environment: 'production', release: 'abc123' });
    expect(sentryOptions({}).environment).toBe('development');
    expect(sentryOptions({ release: '' }).release).toBeUndefined();
  });

  it('collects the minimum, no traces, and scrubs events and breadcrumbs', () => {
    const o = sentryOptions({});
    expect(o.tracesSampleRate).toBe(0);
    expect(o.dataCollection).toMatchObject({ userInfo: false, cookies: false, httpBodies: [], stackFrameVariables: false });
    expect(o.beforeSend({ message: 'owner 01012345678' })).toEqual({ message: 'owner [phone]' });
    expect(o.beforeBreadcrumb({ data: { password: 'x' } })).toEqual({ data: { password: '[Filtered]' } });
  });
});
