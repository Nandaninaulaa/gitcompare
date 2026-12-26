import { afterEach, describe, expect, it, vi } from 'vitest';
import type { LeaderboardEntry } from '@/types/analytics';
import {
  downloadTextFile,
  escapeCsvField,
  leaderboardExportFilename,
  leaderboardToCsv,
  leaderboardToJson,
  toLeaderboardExportRows,
} from './leaderboard-export';

function makeEntry(overrides: Partial<LeaderboardEntry> = {}): LeaderboardEntry {
  return {
    username: 'octocat',
    avatarUrl: 'https://github.com/octocat.png',
    score: 88,
    stars: 420,
    followers: 95,
    repos: 18,
    contributions: 610,
    addedAt: '2026-12-20T10:00:00.000Z',
    ...overrides,
  };
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('escapeCsvField', () => {
  it('returns plain strings and numbers unchanged', () => {
    expect(escapeCsvField('octocat')).toBe('octocat');
    expect(escapeCsvField(42)).toBe('42');
    expect(escapeCsvField(0)).toBe('0');
  });

  it('quotes fields with commas, quotes, or line breaks according to RFC 4180', () => {
    expect(escapeCsvField('alice, bob')).toBe('"alice, bob"');
    expect(escapeCsvField('say "hi"')).toBe('"say ""hi"""');
    expect(escapeCsvField('line1\nline2')).toBe('"line1\nline2"');
    expect(escapeCsvField('line1\r\nline2')).toBe('"line1\r\nline2"');
  });

  it('neutralizes leading formula prefixes on string values', () => {
    expect(escapeCsvField('=1+1')).toBe("'=1+1");
    expect(escapeCsvField('+cmd')).toBe("'+cmd");
    expect(escapeCsvField('-cmd')).toBe("'-cmd");
    expect(escapeCsvField('@SUM(A1)')).toBe("'@SUM(A1)");
    expect(escapeCsvField('\tcmd')).toBe("'\tcmd");
    expect(escapeCsvField('\rcmd')).toBe('"\'\rcmd"');
    expect(escapeCsvField('=SUM(1,2)')).toBe('"\'=SUM(1,2)"');
  });

  it('leaves negative numeric values unmangled', () => {
    expect(escapeCsvField(-1)).toBe('-1');
    expect(escapeCsvField(-99.5)).toBe('-99.5');
  });
});

describe('toLeaderboardExportRows', () => {
  it('adds 1-based rank without mutating input entries', () => {
    const first = makeEntry({ username: 'alice', score: 95 });
    const second = makeEntry({ username: 'bob', score: 80 });
    const entries = [first, second];

    const rows = toLeaderboardExportRows(entries);

    expect(rows).toEqual([
      { ...first, rank: 1 },
      { ...second, rank: 2 },
    ]);
    expect('rank' in first).toBe(false);
    expect(toLeaderboardExportRows([])).toEqual([]);
  });
});

describe('leaderboardToCsv', () => {
  it('formats header and rows with CRLF line endings and safe fields', () => {
    const entries = [
      makeEntry({
        username: '=HYPERLINK("https://evil.test","click")',
        score: 91,
        stars: 500,
        followers: 120,
        repos: 25,
        contributions: 800,
        addedAt: '2026-12-21T00:00:00.000Z',
      }),
      makeEntry({
        username: 'dev, one',
        score: 75,
        stars: 100,
        followers: 30,
        repos: 10,
        contributions: 250,
        addedAt: '2026-12-22T00:00:00.000Z',
      }),
    ];

    const csv = leaderboardToCsv(entries);

    expect(csv).toBe(
      [
        'rank,username,score,stars,followers,repos,contributions,addedAt',
        '1,"\'=HYPERLINK(""https://evil.test"",""click"")",91,500,120,25,800,2026-12-21T00:00:00.000Z',
        '2,"dev, one",75,100,30,10,250,2026-12-22T00:00:00.000Z',
      ].join('\r\n'),
    );
  });

  it('returns only the CSV header when the leaderboard is empty', () => {
    expect(leaderboardToCsv([])).toBe(
      'rank,username,score,stars,followers,repos,contributions,addedAt',
    );
  });
});

describe('leaderboardToJson', () => {
  it('serializes ranked entries as formatted JSON', () => {
    const entry = makeEntry({ username: 'alice', score: 92 });
    const json = leaderboardToJson([entry]);

    expect(JSON.parse(json)).toEqual([{ rank: 1, ...entry }]);
    expect(json).toBe(JSON.stringify([{ rank: 1, ...entry }], null, 2));
  });
});

describe('leaderboardExportFilename', () => {
  it('uses the current UTC dateStamp and extension', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-23T18:30:00.000Z'));

    expect(leaderboardExportFilename('csv')).toBe(
      'gitcompare-leaderboard-2026-12-23.csv',
    );
    expect(leaderboardExportFilename('json')).toBe(
      'gitcompare-leaderboard-2026-12-23.json',
    );
  });
});

describe('downloadTextFile', () => {
  function setupDomMocks(clickFn = vi.fn()) {
    const link = {
      href: '',
      download: '',
      click: clickFn,
      remove: vi.fn(),
    };
    const appendChild = vi.fn();
    const createElement = vi.fn(() => link);
    const createObjectURL = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock-url');
    const revokeObjectURL = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});

    vi.stubGlobal('document', {
      createElement,
      body: { appendChild },
    });
    vi.stubGlobal('window', {
      setTimeout: (...args: Parameters<typeof setTimeout>) => setTimeout(...args),
    });

    return { link, appendChild, createElement, createObjectURL, revokeObjectURL };
  }

  it('appends and removes the anchor immediately and revokes the URL after 1000ms', () => {
    vi.useFakeTimers();
    const { link, appendChild, createElement, createObjectURL, revokeObjectURL } =
      setupDomMocks();

    downloadTextFile('board.csv', 'a,b', 'text/csv;charset=utf-8');

    expect(createElement).toHaveBeenCalledWith('a');
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    const blob = createObjectURL.mock.calls[0][0];
    expect(blob).toBeInstanceOf(Blob);
    expect(link.href).toBe('blob:mock-url');
    expect(link.download).toBe('board.csv');
    expect(appendChild).toHaveBeenCalledWith(link);
    expect(link.click).toHaveBeenCalledTimes(1);
    expect(link.remove).toHaveBeenCalledTimes(1);
    expect(revokeObjectURL).not.toHaveBeenCalled();

    vi.advanceTimersByTime(999);
    expect(revokeObjectURL).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:mock-url');
  });

  it('still cleans up the anchor and schedules URL revocation if click throws', () => {
    vi.useFakeTimers();
    const clickError = new Error('click failed');
    const { link, revokeObjectURL } = setupDomMocks(
      vi.fn(() => {
        throw clickError;
      }),
    );

    expect(() =>
      downloadTextFile('board.json', '{}', 'application/json;charset=utf-8'),
    ).toThrow(clickError);

    expect(link.remove).toHaveBeenCalledTimes(1);
    expect(revokeObjectURL).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1000);
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:mock-url');
  });
});
