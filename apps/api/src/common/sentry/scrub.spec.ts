import { FILTERED, PHONE, scrubEvent, scrubString } from '@hawaleak/utils';

describe('scrubEvent (Sentry beforeSend)', () => {
  it('filters sensitive keys anywhere in the event', () => {
    const event = scrubEvent({
      request: {
        data: { email: 'a@b.test', password: 'hunter2', code: 'ABCD-2345' },
        headers: { Authorization: 'Bearer x.y.z', cookie: 'sid=1', 'user-agent': 'ua' },
      },
      extra: { body: { refreshToken: 'r', phone: '01012345678', whatsapp: '01099998888' } },
      breadcrumbs: [{ data: { accessToken: 't', apiKey: 'k' } }],
    });
    expect(event.request.data).toEqual({ email: 'a@b.test', password: FILTERED, code: FILTERED });
    expect(event.request.headers).toEqual({ Authorization: FILTERED, cookie: FILTERED, 'user-agent': 'ua' });
    expect(event.extra.body).toEqual({ refreshToken: FILTERED, phone: FILTERED, whatsapp: FILTERED });
    expect(event.breadcrumbs[0].data).toEqual({ accessToken: FILTERED, apiKey: FILTERED });
  });

  it('filters usage analytics data: install IDs and search words (ADR-049)', () => {
    const event = scrubEvent({
      extra: {
        installId: '3b0c9f6e-1d2a-4c55-9a77-0b6f2f1d9e11',
        install_id: 'x',
        query: 'ابوكاليبس',
        words: 'panadol',
        body: { installId: 'y', events: [] },
      },
    })
    expect(event.extra).toEqual({
      installId: FILTERED,
      install_id: FILTERED,
      query: FILTERED,
      words: FILTERED,
      body: { installId: FILTERED, events: [] },
    })
  })

  it('keeps unrelated keys that only look similar', () => {
    const event = scrubEvent({ extra: { bypass: 'x', footprint: 1, errorCode: 'P2002', statusCode: 500 } });
    expect(event.extra).toEqual({ bypass: 'x', footprint: 1, errorCode: 'P2002', statusCode: 500 });
  });

  it('replaces phone numbers inside strings', () => {
    expect(scrubString('owner 01012345678 failed')).toBe(`owner ${PHONE} failed`);
    expect(scrubString('+201012345678')).toBe(PHONE);
    expect(scrubString('call 0020 1012345678?')).toContain('call');
    expect(scrubString('010 1234 5678')).toBe(PHONE);
    expect(scrubString('رقمي ٠١٠١٢٣٤٥٦٧٨')).toBe(`رقمي ${PHONE}`);
    expect(scrubString('/places/cmxgn756q000cw7jr53hzq7m0?page=2')).toBe('/places/cmxgn756q000cw7jr53hzq7m0?page=2');
    expect(scrubString('took 1733822400000ms')).toBe('took 1733822400000ms');
  });

  it('filters key=value secrets inside strings', () => {
    expect(scrubString('login password=hunter2 failed')).toBe('login password=[Filtered] failed');
    expect(scrubString('/auth/owner/claim?code=ABCD-2345&x=1')).toBe('/auth/owner/claim?code=[Filtered]&x=1');
    expect(scrubString('{"password":"hunter2","email":"a@b.test"}')).toBe('{"password":"[Filtered]","email":"a@b.test"}');
    expect(scrubString('refreshToken: abc.def')).toBe('refreshToken: [Filtered]');
    expect(scrubString('statusCode=500 errorCode=P2002')).toBe('statusCode=500 errorCode=P2002');
  });

  it('scrubs messages, exception values and URLs', () => {
    const event = scrubEvent({
      message: 'login failed for 01012345678',
      exception: { values: [{ value: 'No owner with phone +201099998888' }] },
      request: { url: 'https://api.test/auth?phone=01055556666' },
    });
    expect(event.message).toBe(`login failed for ${PHONE}`);
    expect(event.exception.values[0].value).toBe(`No owner with phone ${PHONE}`);
    expect(event.request.url).toBe(`https://api.test/auth?phone=${PHONE}`);
  });

  it('keeps only the user id', () => {
    expect(scrubEvent({ user: { id: 'u1', email: 'a@b.test', ip_address: '1.2.3.4' } }).user).toEqual({ id: 'u1' });
    expect(scrubEvent({ user: { email: 'a@b.test' } }).user).toBeUndefined();
  });

  it('survives cycles and non-objects', () => {
    const a: Record<string, unknown> = { password: 'x' };
    a.self = a;
    expect(() => scrubEvent({ extra: a })).not.toThrow();
    expect(a.password).toBe(FILTERED);
    expect(scrubEvent(null)).toBeNull();
  });
});
