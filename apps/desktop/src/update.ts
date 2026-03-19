import { app, BrowserWindow, dialog, shell } from 'electron';
import { autoUpdater } from 'electron-updater';
import { RELEASE_REPO } from './config';
import { fetchLatestGitHubUpdate } from './github';

let checkingManually = false;
let updateConfigured = false;
let lastProgressPercent = -1;

function formatLatestVersion(version: string, publishedAt?: string) {
  if (!publishedAt) {
    return version;
  }
  return `${version} (${new Date(publishedAt).toLocaleString('zh-CN')})`;
}

function formatRepo(repo: { owner: string; repo: string }) {
  return `${repo.owner}/${repo.repo}`;
}

export function configureAutoUpdater(mainWindow: BrowserWindow) {
  if (updateConfigured) {
    return;
  }

  updateConfigured = true;
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.allowDowngrade = false;
  autoUpdater.allowPrerelease = false;
  autoUpdater.setFeedURL({
    provider: 'github',
    owner: RELEASE_REPO.owner,
    repo: RELEASE_REPO.repo,
  });

  autoUpdater.on('checking-for-update', () => {
    if (checkingManually) {
      void dialog.showMessageBox(mainWindow, {
        type: 'info',
        title: '检查更新',
        message: '正在检查 GitHub 上是否有新版本。',
      });
    }
  });

  autoUpdater.on('update-available', (info) => {
    lastProgressPercent = -1;
    void dialog.showMessageBox(mainWindow, {
      type: 'info',
      title: '发现新版本',
      message: `发现新版本 ${info.version}，正在从 ${formatRepo(RELEASE_REPO)} 后台下载更新。`,
    });
  });

  autoUpdater.on('download-progress', (progress) => {
    const rounded = Math.floor(progress.percent);
    if (rounded === lastProgressPercent) {
      return;
    }
    lastProgressPercent = rounded;
    mainWindow.setProgressBar(progress.percent / 100);
  });

  autoUpdater.on('update-not-available', async () => {
    const wasManual = checkingManually;
    checkingManually = false;
    mainWindow.setProgressBar(-1);

    if (!wasManual) {
      return;
    }

    try {
      const latest = await fetchLatestGitHubUpdate(RELEASE_REPO);
      const detail = latest
        ? `更新源: ${formatRepo(RELEASE_REPO)}\nGitHub 最新版本: ${formatLatestVersion(latest.version, latest.publishedAt)}\n当前版本: ${app.getVersion()}`
        : `当前版本 ${app.getVersion()} 已是最新版本。`;
      await dialog
        .showMessageBox(mainWindow, {
          type: 'info',
          title: '检查更新',
          message: '没有可安装的新桌面版本。',
          detail,
          buttons: latest ? ['打开 GitHub', '关闭'] : ['关闭'],
          cancelId: latest ? 1 : 0,
          defaultId: 0,
        })
        .then(({ response }) => {
          if (latest && response === 0) {
            void shell.openExternal(latest.url);
          }
        });
    } catch (error) {
      await dialog.showMessageBox(mainWindow, {
        type: 'error',
        title: '检查更新失败',
        message: 'GitHub 版本信息读取失败。',
        detail: error instanceof Error ? error.message : String(error),
      });
    }
  });

  autoUpdater.on('error', async (error) => {
    const wasManual = checkingManually;
    checkingManually = false;
    mainWindow.setProgressBar(-1);
    const latest = await fetchLatestGitHubUpdate(RELEASE_REPO).catch(() => null);
    const detailLines = [
      error === null || error === undefined ? '未知错误' : error.message,
      latest
        ? `GitHub 最新版本: ${formatLatestVersion(latest.version, latest.publishedAt)}`
        : '未读取到 GitHub 最新版本信息。',
      `更新源: ${formatRepo(RELEASE_REPO)}`,
      `当前桌面版本: ${app.getVersion()}`,
    ];
    await dialog
      .showMessageBox(mainWindow, {
        type: 'error',
        title: '更新失败',
        message: '自动更新检查未成功完成。',
        detail: detailLines.join('\n'),
        buttons: latest ? ['打开 GitHub', '关闭'] : ['关闭'],
        cancelId: latest ? 1 : 0,
        defaultId: 0,
      })
      .then(({ response }) => {
        if (latest && response === 0) {
          void shell.openExternal(latest.url);
        }
      });

    if (!wasManual) {
      return;
    }
  });

  autoUpdater.on('update-downloaded', async (info) => {
    checkingManually = false;
    mainWindow.setProgressBar(-1);
    const { response } = await dialog.showMessageBox(mainWindow, {
      type: 'info',
      title: '更新已下载',
      message: `新版本 ${info.version} 已下载完成。`,
      detail: '选择“立即重启”后会自动完成安装。',
      buttons: ['立即重启', '稍后'],
      cancelId: 1,
      defaultId: 0,
    });

    if (response === 0) {
      setImmediate(() => autoUpdater.quitAndInstall());
    }
  });
}

export async function checkForUpdates(mainWindow: BrowserWindow, manual = false) {
  checkingManually = manual;

  if (!app.isPackaged) {
    try {
      const latest = await fetchLatestGitHubUpdate(RELEASE_REPO);
      await dialog
        .showMessageBox(mainWindow, {
          type: 'info',
          title: '开发模式检查更新',
          message: '当前运行的是开发模式，不执行安装包自动更新。',
          detail: latest
            ? `更新源: ${formatRepo(RELEASE_REPO)}\nGitHub 最新版本: ${formatLatestVersion(latest.version, latest.publishedAt)}\n当前版本: ${app.getVersion()}`
            : `更新源: ${formatRepo(RELEASE_REPO)}\n当前版本: ${app.getVersion()}\n未读取到 GitHub 最新版本信息。`,
          buttons: latest ? ['打开 GitHub', '关闭'] : ['关闭'],
          cancelId: latest ? 1 : 0,
          defaultId: 0,
        })
        .then(({ response }) => {
          if (latest && response === 0) {
            void shell.openExternal(latest.url);
          }
        });
    } finally {
      checkingManually = false;
    }
    return;
  }

  try {
    mainWindow.setProgressBar(0.02);
    configureAutoUpdater(mainWindow);
    await autoUpdater.checkForUpdates();
  } catch (error) {
    mainWindow.setProgressBar(-1);
    checkingManually = false;
    throw error;
  }
}
