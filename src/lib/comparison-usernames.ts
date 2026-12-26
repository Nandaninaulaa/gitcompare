type ComparisonUsernames = { userA: string; userB: string } | { error: string };

// GitHub usernames are 1–39 ASCII alphanumeric characters or single hyphens.
// Hyphens cannot occur at the start or end or consecutively.
const GITHUB_USERNAME = /^(?=.{1,39}$)[a-zA-Z0-9]+(?:-[a-zA-Z0-9]+)*$/;

export function validateComparisonUsernames(
  rawUserA: string | null,
  rawUserB: string | null
): ComparisonUsernames {
  const userA = rawUserA?.trim();
  const userB = rawUserB?.trim();

  if (!userA || !userB) {
    return { error: 'Both userA and userB parameters are required' };
  }

  if (!GITHUB_USERNAME.test(userA) || !GITHUB_USERNAME.test(userB)) {
    return { error: 'Both usernames must be valid GitHub usernames' };
  }

  if (userA.toLowerCase() === userB.toLowerCase()) {
    return { error: 'Please provide two different usernames' };
  }

  return { userA, userB };
}
