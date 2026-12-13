import { describe, expect, it } from 'vitest';
import { DICTS, useLang } from '../src/i18n';

describe('언어', () => {
  it('기본은 영어', () => {
    expect(useLang.getState().lang).toBe('en');
  });
  it('영어 문구에 한글이 남아 있지 않다', () => {
    const { otherLanguage: _a, switchLanguage: _b, ...rest } = DICTS.en;
    const text = JSON.stringify(rest, (_k, v) => (typeof v === 'function' ? v('x', 'y') : v));
    expect(text).not.toMatch(/[가-힣]/);
  });
});
