/** A GitHub token allowed only to start this repository's builds, and the repository as owner/name. */
export type GitHubAccess = { GITHUB_TOKEN: string; GITHUB_REPO: string };

/** Asks GitHub Actions to rebuild and redeploy the site (.github/workflows/deploy-cloudflare.yml). */
export async function requestRebuild(access: GitHubAccess, reason: string, fetcher: typeof fetch = fetch): Promise<void> {
  const response = await fetcher(`https://api.github.com/repos/${access.GITHUB_REPO}/dispatches`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${access.GITHUB_TOKEN}`,
      Accept: 'application/vnd.github+json',
      'Content-Type': 'application/json',
      'User-Agent': 'owen-shop',
    },
    body: JSON.stringify({ event_type: 'rebuild', client_payload: { reason } }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error(`GitHub said ${response.status} to a rebuild request`);
}
