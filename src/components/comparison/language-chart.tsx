'use client';

import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip, Legend } from 'recharts';
import { UserProfile } from '@/types/comparison';
import {
  buildLanguageChartSlices,
  formatLanguageTooltipLabel,
  LanguageChartSlice,
} from '@/utils/language-chart-data';

interface LanguageChartProps {
  userA: UserProfile;
  userB: UserProfile;
}

export function LanguageChart({ userA, userB }: LanguageChartProps) {
  const cards = [
    {
      login: userA.user.login,
      slices: buildLanguageChartSlices(userA.languages),
    },
    {
      login: userB.user.login,
      slices: buildLanguageChartSlices(userB.languages),
    },
  ];

  const renderCustomTooltip = ({
    active,
    payload,
  }: {
    active?: boolean;
    payload?: ReadonlyArray<{ payload?: LanguageChartSlice }>;
  }) => {
    const data = active ? payload?.[0]?.payload : undefined;
    if (data) {
      return (
        <div className="rounded-lg border border-border dark:border-white/10 bg-background/95 backdrop-blur-md px-3 py-1.5 shadow-md">
          <p className="text-xs font-semibold" style={{ color: data.color }}>
            {formatLanguageTooltipLabel(data)}
          </p>
        </div>
      );
    }
    return null;
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
      {cards.map(({ login, slices }) => (
        <div
          key={login}
          className="rounded-2xl border border-border dark:border-white/10 bg-card/30 backdrop-blur-md p-6 flex flex-col items-center"
        >
          <h4 className="text-lg font-bold mb-4 text-center">@{login}&apos;s Top Languages</h4>
          <div className="h-64 w-full">
            {slices.length === 0 ? (
              <div className="h-full w-full flex items-center justify-center px-4 text-center">
                <p className="text-sm text-muted-foreground">
                  No non-fork repositories with a detected language yet.
                </p>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={slices}
                    cx="50%"
                    cy="50%"
                    innerRadius={60}
                    outerRadius={80}
                    paddingAngle={4}
                    dataKey="value"
                  >
                    {slices.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip content={renderCustomTooltip} />
                  <Legend verticalAlign="bottom" height={36} iconType="circle" />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
