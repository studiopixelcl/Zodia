import { describe, expect, it } from 'vitest';
import { sanitizePlainText } from '../security';
import { SITE_SLOGAN, TERMS_VERSION } from '../site-config';

describe('security & site-config', () => {
  it('strips control characters and truncates text safely', () => {
    expect(sanitizePlainText('Hola\u0000\u0007 mundo  ', 20)).toBe('Hola mundo');
    expect(sanitizePlainText('abcdefghij', 5)).toBe('abcde');
    expect(sanitizePlainText(null, 10)).toBe('');
  });

  it('defines official slogan and terms version', () => {
    expect(SITE_SLOGAN).toBe('Astrología • Numerología • Conexiones');
    expect(TERMS_VERSION).toMatch(/^\d{4}-\d{2}-\d{2}(-v\d+)?$/);
  });
});
