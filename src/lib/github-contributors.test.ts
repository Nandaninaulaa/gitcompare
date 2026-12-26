import { describe, expect, it } from 'vitest';
import { parseLastPageFromLinkHeader } from './github-api';

const base = 'https://api.github.com/repositories/1/contributors?per_page=1';

describe('parseLastPageFromLinkHeader', () => {
  it('reads the page number of the last link', () => {
    const header = `<${base}&page=2>; rel="next", <${base}&page=410>; rel="last"`;
    expect(parseLastPageFromLinkHeader(header)).toBe(410);
  });

  it('returns null without a last link', () => {
    expect(parseLastPageFromLinkHeader(null)).toBeNull();
    expect(parseLastPageFromLinkHeader(`<${base}&page=1>; rel="prev"`)).toBeNull();
  });
});
