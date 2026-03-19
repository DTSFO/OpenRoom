import fs from 'fs';
import path from 'path';
import { app } from 'electron';

export interface GitHubRepoConfig {
  owner: string;
  repo: string;
  branch: string;
}

interface DesktopPackageConfig {
  openroomDesktop?: {
    source?: Partial<GitHubRepoConfig>;
    release?: Partial<GitHubRepoConfig>;
  };
}

function readDesktopPackageConfig(): DesktopPackageConfig['openroomDesktop'] | undefined {
  try {
    const packageJsonPath = app.isPackaged
      ? path.join(app.getAppPath(), 'package.json')
      : path.resolve(__dirname, '..', 'package.json');
    const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf-8')) as DesktopPackageConfig;
    return packageJson.openroomDesktop;
  } catch {
    return undefined;
  }
}

const embeddedConfig = readDesktopPackageConfig();

const sourceOwner =
  process.env.OPENROOM_SOURCE_OWNER || embeddedConfig?.source?.owner || 'MiniMax-AI';
const sourceRepo = process.env.OPENROOM_SOURCE_REPO || embeddedConfig?.source?.repo || 'OpenRoom';
const sourceBranch = process.env.OPENROOM_SOURCE_BRANCH || embeddedConfig?.source?.branch || 'main';

const releaseOwner =
  process.env.OPENROOM_RELEASE_OWNER || embeddedConfig?.release?.owner || sourceOwner;
const releaseRepo =
  process.env.OPENROOM_RELEASE_REPO || embeddedConfig?.release?.repo || sourceRepo;
const releaseBranch =
  process.env.OPENROOM_RELEASE_BRANCH || embeddedConfig?.release?.branch || sourceBranch;

export const SOURCE_REPO: GitHubRepoConfig = {
  owner: sourceOwner,
  repo: sourceRepo,
  branch: sourceBranch,
};

export const RELEASE_REPO: GitHubRepoConfig = {
  owner: releaseOwner,
  repo: releaseRepo,
  branch: releaseBranch,
};
