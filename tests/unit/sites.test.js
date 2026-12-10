import { describe, expect, it } from 'vitest';
import { matchesSite, normalizeSite, sanitizeSiteList, siteKey } from '../../src/shared/sites.js';

describe('normalizeSite', () => {
  it.each([
    ['youtube.com', 'youtube.com'],
    ['  YouTube.COM ', 'youtube.com'],
    ['https://www.reddit.com/r/all?x=1', 'reddit.com'],
    ['m.facebook.com/', 'm.facebook.com'],
    ['news.ycombinator.com', 'news.ycombinator.com'],
    ['bücher.de', 'xn--bcher-kva.de'],
  ])('%s → %s', (input, expected) => {
    expect(normalizeSite(input)).toBe(expected);
  });

  it.each([
    '',
    'localhost',
    'not a site',
    'javascript:alert(1)',
    'http://',
    '127.0.0.1x',
    'a'.repeat(300),
  ])('rejects %s', (input) => {
    expect(normalizeSite(input)).toBeNull();
  });
});

describe('matchesSite', () => {
  const list = ['youtube.com', 'x.com'];
  it('matches the site and its subdomains', () => {
    expect(matchesSite('www.youtube.com', list)).toBe(true);
    expect(matchesSite('m.youtube.com', list)).toBe(true);
    expect(matchesSite('x.com', list)).toBe(true);
  });
  it('does not match lookalikes', () => {
    expect(matchesSite('notyoutube.com', list)).toBe(false);
    expect(matchesSite('box.com', list)).toBe(false);
    expect(matchesSite('youtube.com.evil.example', list)).toBe(false);
  });
});

describe('siteKey / sanitizeSiteList', () => {
  it('strips www and lower-cases', () => {
    expect(siteKey('WWW.Example.com')).toBe('example.com');
  });
  it('normalizes, de-duplicates and drops junk', () => {
    expect(sanitizeSiteList(['YouTube.com', 'youtube.com', 42, 'nope'])).toEqual(['youtube.com']);
    expect(sanitizeSiteList('youtube.com')).toEqual([]);
  });
});
