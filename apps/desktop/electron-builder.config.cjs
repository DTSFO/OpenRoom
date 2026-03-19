const desktopPackage = require('./package.json');

const sourceOwner =
  process.env.OPENROOM_SOURCE_OWNER || desktopPackage.openroomDesktop?.source?.owner || 'MiniMax-AI';
const sourceRepo =
  process.env.OPENROOM_SOURCE_REPO || desktopPackage.openroomDesktop?.source?.repo || 'OpenRoom';
const sourceBranch =
  process.env.OPENROOM_SOURCE_BRANCH || desktopPackage.openroomDesktop?.source?.branch || 'main';

const releaseOwner =
  process.env.OPENROOM_RELEASE_OWNER ||
  desktopPackage.openroomDesktop?.release?.owner ||
  sourceOwner;
const releaseRepo =
  process.env.OPENROOM_RELEASE_REPO ||
  desktopPackage.openroomDesktop?.release?.repo ||
  sourceRepo;
const releaseBranch =
  process.env.OPENROOM_RELEASE_BRANCH ||
  desktopPackage.openroomDesktop?.release?.branch ||
  sourceBranch;

module.exports = {
  appId: 'ai.openroom.desktop',
  productName: 'OpenRoom Desktop',
  asar: true,
  files: ['dist/**/*', 'package.json'],
  extraResources: [{ from: '../webuiapps/dist', to: 'webui' }],
  directories: {
    output: '../../release/desktop',
  },
  extraMetadata: {
    openroomDesktop: {
      source: {
        owner: sourceOwner,
        repo: sourceRepo,
        branch: sourceBranch,
      },
      release: {
        owner: releaseOwner,
        repo: releaseRepo,
        branch: releaseBranch,
      },
    },
  },
  publish: [
    {
      provider: 'github',
      owner: releaseOwner,
      repo: releaseRepo,
      releaseType: 'release',
      vPrefixedTagName: true,
      publishAutoUpdate: true,
    },
  ],
  artifactName: '${productName}-${version}-${arch}.${ext}',
  generateUpdatesFilesForAllChannels: true,
  win: {
    target: [{ target: 'nsis', arch: ['x64'] }],
  },
  nsis: {
    oneClick: false,
    allowToChangeInstallationDirectory: true,
    createDesktopShortcut: true,
    createStartMenuShortcut: true,
  },
};
