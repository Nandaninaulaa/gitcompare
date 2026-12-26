import { describe, expect, it } from 'vitest';
import { contributionNotice } from './contribution-availability';

describe('contribution availability notice', () => {
  it('explains missing token configuration', () => {
    expect(contributionNotice({ contributions: null, contributionsAvailable: false, contributionUnavailableReason: 'missing-token' })).toContain('GITHUB_TOKEN in .env.local');
  });
  it('distinguishes GraphQL failure from missing configuration', () => {
    expect(contributionNotice({ contributions: null, contributionsAvailable: false, contributionUnavailableReason: 'fetch-failed' })).not.toContain('GITHUB_TOKEN');
  });
  it('does not warn for available data', () => {
    expect(contributionNotice({ contributions: null, contributionsAvailable: true })).toBeNull();
  });
  it('handles legacy cached profiles', () => {
    expect(contributionNotice({ contributions: null })).toContain('unavailable');
  });
});
