import { app } from 'electron';
import { GitHubRepoConfig } from './config';

export interface GitHubUpdateInfo {
  kind: 'release' | 'tag' | 'commit';
  version: string;
  url: string;
  publishedAt?: string;
  notes?: string;
}

async function fetchJson<T>(url: string): Promise<T | null> {
  const res = await fetch(url, {
    headers: {
      Accept: 'application/vnd.github+json',
      'User-Agent': `OpenRoomDesktop/${app.getVersion()}`,
    },
  });

  if (res.status === 404) {
    return null;
  }

  if (!res.ok) {
    throw new Error(`GitHub API ${res.status}: ${await res.text()}`);
  }

  return (await res.json()) as T;
}

export async function fetchLatestGitHubUpdate(
  repo: GitHubRepoConfig,
): Promise<GitHubUpdateInfo | null> {
  const release = await fetchJson<{
    tag_name?: string;
    html_url?: string;
    published_at?: string;
    body?: string;
  }>(`https://api.github.com/repos/${repo.owner}/${repo.repo}/releases/latest`);

  if (release?.tag_name && release.html_url) {
    return {
      kind: 'release',
      version: release.tag_name,
      url: release.html_url,
      publishedAt: release.published_at,
      notes: release.body,
    };
  }

  const tags = await fetchJson<Array<{ name?: string; commit?: { sha?: string } }>>(
    `https://api.github.com/repos/${repo.owner}/${repo.repo}/tags?per_page=1`,
  );

  const firstTag = tags?.[0];
  if (firstTag?.name) {
    return {
      kind: 'tag',
      version: firstTag.name,
      url: `https://github.com/${repo.owner}/${repo.repo}/tags`,
    };
  }

  const commit = await fetchJson<{
    sha?: string;
    html_url?: string;
    commit?: {
      author?: { date?: string };
      message?: string;
    };
  }>(`https://api.github.com/repos/${repo.owner}/${repo.repo}/commits/${repo.branch}`);

  if (!commit?.sha || !commit.html_url) {
    return null;
  }

  return {
    kind: 'commit',
    version: commit.sha.slice(0, 7),
    url: commit.html_url,
    publishedAt: commit.commit?.author?.date,
    notes: commit.commit?.message,
  };
}
