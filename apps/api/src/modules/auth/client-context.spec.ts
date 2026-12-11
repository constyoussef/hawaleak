import { clientContext } from './client-context';

describe('clientContext', () => {
  it('defaults to an app client without refresh support (installed apps)', () => {
    expect(clientContext({})).toEqual({ refresh: false, audience: 'app', userAgent: undefined });
  });

  it('reads refresh support from X-Client-Supports among other features', () => {
    expect(clientContext({ 'x-client-supports': 'categories, refresh' }).refresh).toBe(true);
    expect(clientContext({ 'x-client-supports': 'categories' }).refresh).toBe(false);
  });

  it('recognises the business audience, ignoring case and spaces', () => {
    expect(clientContext({ 'x-client-app': 'business' }).audience).toBe('business');
    expect(clientContext({ 'x-client-app': '  Business ' }).audience).toBe('business');
    expect(clientContext({ 'x-client-app': ['BUSINESS'] }).audience).toBe('business');
    expect(clientContext({ 'x-client-app': 'businesses' }).audience).toBe('app');
  });

  it('only recognises the admin and business audiences; anything else is the app', () => {
    expect(clientContext({ 'x-client-app': 'Admin' }).audience).toBe('admin');
    expect(clientContext({ 'x-client-app': 'superuser' }).audience).toBe('app');
  });

  it('never reads the delivery audience from the header: only rider sign-in sets it', () => {
    expect(clientContext({ 'x-client-app': 'delivery' }).audience).toBe('app');
    expect(clientContext({ 'x-client-app': ' DELIVERY ' }).audience).toBe('app');
  });

  it('keeps the user agent', () => {
    expect(clientContext({ 'user-agent': 'okhttp/4' }).userAgent).toBe('okhttp/4');
  });
});
