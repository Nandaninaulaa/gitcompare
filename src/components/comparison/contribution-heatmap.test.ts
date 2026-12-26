import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { makeContributions, makeProfile } from '@/test/factories';
import { ContributionHeatmap } from './contribution-heatmap';

it('summarizes only visible weeks and skips the legend for missing calendars', () => {
  const userA = makeProfile({ user: { login: 'alice' } });
  userA.contributions = makeContributions({
    contributionCalendar: {
      totalContributions: 17,
      colors: ['#abcdef'],
      weeks: Array.from({ length: 17 }, (_, index) => ({
        contributionDays: [{
          date: new Date(Date.UTC(2026, 0, 1 + index * 7)).toISOString().slice(0, 10),
          weekday: 4,
          contributionCount: 1,
          color: '#abcdef',
        }],
      })),
    },
  });

  const html = renderToStaticMarkup(
    createElement(ContributionHeatmap, { userA, userB: makeProfile() }),
  );

  expect(html).toContain('>Last 16 weeks · 16 contributions</p>');
  expect(html).toContain('aria-label="@alice: Last 16 weeks · 16 contributions"');
  expect(html.match(/role="img"/g)).toHaveLength(1);
  expect(html).not.toContain('2026-01-01');
  expect(html.match(/Less/g)).toHaveLength(1);
  expect(html).toMatch(/Less.*#abcdef.*More/);
});
