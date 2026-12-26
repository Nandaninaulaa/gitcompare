import { GraphQLUser, ContributionsCollection } from '@/types/github';
import { fetchGitHubWithTimeout, getRateLimitError } from './github-request';

const GITHUB_GRAPHQL_URL = 'https://api.github.com/graphql';

interface GraphQLResponse<T> {
  data: T;
  errors?: { message: string }[];
}

async function queryGraphQL<T>(query: string, variables: Record<string, unknown>): Promise<T> {
  const token = process.env.GITHUB_TOKEN;
  
  if (!token) {
    throw new Error('GitHub token is required for GraphQL API access');
  }
  
  const res = await fetchGitHubWithTimeout(GITHUB_GRAPHQL_URL, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ query, variables }),
    next: { revalidate: 300 },
  });

  if (!res.ok) {
    const rateLimitError = getRateLimitError(res.status, res.headers);
    if (rateLimitError) {
      throw rateLimitError;
    }
    throw new Error(`GraphQL API error: ${res.status} ${res.statusText}`);
  }
  
  const json: GraphQLResponse<T> = await res.json();
  
  if (json.errors) {
    throw new Error(`GraphQL error: ${json.errors.map(e => e.message).join(', ')}`);
  }
  
  return json.data;
}

const USER_CONTRIBUTIONS_QUERY = `
query($userName: String!) {
  user(login: $userName) {
    login
    name
    avatarUrl
    bio
    followers { totalCount }
    following { totalCount }
    contributionsCollection {
      totalCommitContributions
      totalPullRequestContributions
      totalIssueContributions
      totalRepositoryContributions
      contributionCalendar {
        colors
        totalContributions
        weeks {
          contributionDays {
            contributionCount
            date
            weekday
            color
          }
        }
      }
    }
  }
}
`;

export async function getUserContributions(username: string): Promise<GraphQLUser> {
  const data = await queryGraphQL<{ user: GraphQLUser | null }>(USER_CONTRIBUTIONS_QUERY, {
    userName: username,
  });
  if (!data?.user) {
    throw new Error(`Not found: GitHub user "${username}"`);
  }
  return data.user;
}

function contributionDaysChronological(contributions: ContributionsCollection) {
  return contributions.contributionCalendar.weeks
    .flatMap((week) => week.contributionDays)
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date));
}

/** Current active streak, counting back from the latest day. A trailing zero (today still empty) does not break the streak. */
export function calculateContributionStreak(contributions: ContributionsCollection): number {
  const allDays = contributionDaysChronological(contributions).reverse();

  let streak = 0;
  let foundFirstContribution = false;

  for (const day of allDays) {
    if (day.contributionCount > 0) {
      streak++;
      foundFirstContribution = true;
    } else if (foundFirstContribution) {
      break;
    }
  }

  return streak;
}

/** Longest consecutive run of days with at least one contribution in the calendar. */
export function calculateLongestStreak(contributions: ContributionsCollection): number {
  const allDays = contributionDaysChronological(contributions);

  let longest = 0;
  let current = 0;

  for (const day of allDays) {
    if (day.contributionCount > 0) {
      current++;
      if (current > longest) {
        longest = current;
      }
    } else {
      current = 0;
    }
  }

  return longest;
}
