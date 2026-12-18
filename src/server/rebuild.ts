/**
 * A fine-grained GitHub token for this repository with only Actions: Read and write (it can start the deploy
 * workflow, not change code), and the repository as owner/name.
 */
export type GitHubAccess = { GITHUB_TOKEN: string; GITHUB_REPO: string };

/** Starts the deploy workflow (.github/workflows/deploy-cloudflare.yml) on main: rebuild and redeploy. */
export async function requestRebuild(access: GitHubAccess, reason: string, fetcher: typeof fetch = fetch): Promise<void> {
  const workflow = `https://api.github.com/repos/${access.GITHUB_REPO}/actions/workflows/deploy-cloudflare.yml/dispatches`;
  const response = await fetcher(workflow, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${access.GITHUB_TOKEN}`,
      Accept: 'application/vnd.github+json',
      'Content-Type': 'application/json',
      'User-Agent': 'owen-shop',
    },
    body: JSON.stringify({ ref: 'main', inputs: { reason } }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error(`GitHub said ${response.status} to a rebuild request`);
}
