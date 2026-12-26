import { contributionNotice } from '@/utils/contribution-availability';
import { UserProfile } from '@/types/comparison';

interface ContributionHeatmapProps {
  userA: UserProfile;
  userB: UserProfile;
}

export function ContributionHeatmap({ userA, userB }: ContributionHeatmapProps) {
  const renderCalendar = (profile: UserProfile) => {
    const calendar = profile.contributions?.contributionCalendar;

    if (!calendar) {
      return (
        <div className="flex items-center justify-center h-28 border border-border/60 dark:border-white/5 rounded-xl bg-muted/60 dark:bg-white/5 text-muted-foreground text-xs p-4 text-center">
          {contributionNotice(profile) ?? 'Contribution calendar unavailable.'}
        </div>
      );
    }

    const windowWeeks = 16;
    const weeks = calendar.weeks.slice(-windowWeeks);
    const total = weeks
      .flatMap((week) => week.contributionDays)
      .reduce((sum, day) => sum + day.contributionCount, 0);
    const summary = `Last ${windowWeeks} weeks · ${total} contribution${total === 1 ? '' : 's'}`;
    const cellClass = 'size-3 rounded-[2px] bg-muted ring-1 ring-inset ring-border/50';
    const colors = calendar.colors ?? ['#9be9a8', '#40c463', '#30a14e', '#216e39'];

    return (
      <div className="flex flex-col gap-3 text-xs text-muted-foreground">
        <p>{summary}</p>
        <div
          role="img"
          aria-label={`@${profile.user.login}: ${summary}`}
          className="flex gap-1 overflow-x-auto"
        >
          {weeks.map((week, index) => (
            <div key={index} aria-hidden="true" className="flex flex-col gap-1">
              {week.contributionDays.map((day) => (
                <div
                  key={day.date}
                  className={cellClass}
                  style={day.contributionCount ? { backgroundColor: day.color } : undefined}
                  title={`${day.contributionCount} contributions on ${day.date}`}
                />
              ))}
            </div>
          ))}
        </div>
        <div className="flex items-center justify-end gap-1" aria-hidden="true">
          Less
          <span className={cellClass} />
          {colors.map((color) => (
            <span key={color} className={cellClass} style={{ backgroundColor: color }} />
          ))}
          More
        </div>
      </div>
    );
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
      <div className="rounded-2xl border border-border dark:border-white/10 bg-card/30 backdrop-blur-md p-6">
        <h4 className="text-sm font-semibold mb-4 text-muted-foreground">
          @{userA.user.login}&apos;s Activity Heatmap
        </h4>
        {renderCalendar(userA)}
      </div>

      <div className="rounded-2xl border border-border dark:border-white/10 bg-card/30 backdrop-blur-md p-6">
        <h4 className="text-sm font-semibold mb-4 text-muted-foreground">
          @{userB.user.login}&apos;s Activity Heatmap
        </h4>
        {renderCalendar(userB)}
      </div>
    </div>
  );
}
