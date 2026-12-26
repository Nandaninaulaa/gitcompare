import { describe, expect, it } from 'vitest';

import { validateComparisonUsernames } from './comparison-usernames';

describe('validateComparisonUsernames', () => {
  it('rejects missing and whitespace-only inputs', () => {
    for (const [a, b] of [
      [null, 'octocat'],
      ['octocat', null],
      [' ', 'octocat'],
      ['octocat', '\t'],
    ]) {
      expect(validateComparisonUsernames(a, b)).toEqual({
        error: 'Both userA and userB parameters are required',
      });
    }
  });

  it('rejects the same username regardless of case or surrounding whitespace', () => {
    for (const [a, b] of [
      ['torvalds', 'Torvalds'],
      [' octocat ', 'octocat'],
      ['ALICE', 'alice '],
    ]) {
      expect(validateComparisonUsernames(a, b)).toEqual({
        error: 'Please provide two different usernames',
      });
    }
  });

  it('rejects invalid GitHub usernames in either position', () => {
    // 'Acclair' is all-alphanumeric so it matches GITHUB_USERNAME and is valid;
    // only genuinely invalid shapes are listed here.
    for (const username of ['-alice', 'alice-', 'ali--ce', 'ali_ce', 'ali/ce', 'ali ce', 'a'.repeat(40)]) {
      for (const [a, b] of [[username, 'octocat'], ['octocat', username]]) {
        expect(validateComparisonUsernames(a, b)).toEqual({
          error: 'Both usernames must be valid GitHub usernames',
        });
      }
    }
  });

  it('trims distinct valid usernames and preserves their case for comparison results', () => {
    expect(validateComparisonUsernames(' Octo-Cat ', '\tAlice123 ')).toEqual({
      userA: 'Octo-Cat',
      userB: 'Alice123',
    });
    expect(validateComparisonUsernames('a', 'a'.repeat(39))).toEqual({
      userA: 'a',
      userB: 'a'.repeat(39),
    });
  });
});
