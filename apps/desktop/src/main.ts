import { app, BrowserWindow, Menu, dialog, shell } from 'electron';
import path from 'path';
import { checkForUpdates, configureAutoUpdater } from './update';
import { startLocalServer } from './server';

let mainWindow: BrowserWindow | null = null;
let localServer: Awaited<ReturnType<typeof startLocalServer>> | null = null;

function isDev() {
  return !app.isPackaged || !!process.env.OPENROOM_DESKTOP_DEV_SERVER_URL;
}

function getWebRoot() {
  if (isDev()) {
    return process.env.OPENROOM_DESKTOP_DEV_SERVER_URL || 'http://127.0.0.1:3000';
  }
  return path.join(process.resourcesPath, 'webui');
}

async function getStartUrl() {
  if (isDev()) {
    return getWebRoot();
  }

  if (!localServer) {
    localServer = await startLocalServer(getWebRoot());
  }
  return localServer.url;
}

async function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 1180,
    minHeight: 760,
    title: 'OpenRoom 桌面版',
    autoHideMenuBar: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  const startUrl = await getStartUrl();
  await mainWindow.loadURL(startUrl);

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    void shell.openExternal(url);
    return { action: 'deny' };
  });

  if (isDev()) {
    mainWindow.webContents.openDevTools({ mode: 'detach' });
  } else {
    configureAutoUpdater(mainWindow);
    setTimeout(() => {
      if (mainWindow) {
        void checkForUpdates(mainWindow, false);
      }
    }, 5000);
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function buildMenu() {
  const template: Electron.MenuItemConstructorOptions[] = [
    {
      label: '文件',
      submenu: [
        {
          label: '重新加载',
          accelerator: 'CmdOrCtrl+R',
          click: () => mainWindow?.webContents.reload(),
        },
        {
          label: '退出',
          accelerator: process.platform === 'darwin' ? 'Cmd+Q' : 'Alt+F4',
          click: () => app.quit(),
        },
      ],
    },
    {
      label: '编辑',
      submenu: [
        { role: 'undo', label: '撤销' },
        { role: 'redo', label: '重做' },
        { type: 'separator' },
        { role: 'cut', label: '剪切' },
        { role: 'copy', label: '复制' },
        { role: 'paste', label: '粘贴' },
        { role: 'selectAll', label: '全选' },
      ],
    },
    {
      label: '视图',
      submenu: [
        { role: 'reload', label: '刷新' },
        { role: 'forceReload', label: '强制刷新' },
        { role: 'togglefullscreen', label: '切换全屏' },
        { role: 'toggleDevTools', label: '开发者工具' },
      ],
    },
    {
      label: '帮助',
      submenu: [
        {
          label: '检查更新',
          click: () => {
            if (mainWindow) {
              void checkForUpdates(mainWindow, true);
            }
          },
        },
        {
          label: '项目主页',
          click: () => shell.openExternal('https://github.com/MiniMax-AI/OpenRoom'),
        },
        {
          label: '关于 OpenRoom 桌面版',
          click: async () => {
            await dialog.showMessageBox(mainWindow!, {
              type: 'info',
              title: '关于',
              message: 'OpenRoom 桌面版',
              detail: `版本: ${app.getVersion()}\n基于 Electron 封装，内置本地服务与 GitHub 更新检查。`,
            });
          },
        },
      ],
    },
  ];

  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

async function bootstrap() {
  app.setName('OpenRoom Desktop');
  if (!app.requestSingleInstanceLock()) {
    app.quit();
    return;
  }

  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) {
        mainWindow.restore();
      }
      mainWindow.focus();
    }
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      void createMainWindow();
    }
  });

  app.on('before-quit', () => {
    if (localServer) {
      void localServer.close();
      localServer = null;
    }
  });

  await app.whenReady();
  buildMenu();
  await createMainWindow();
}

void bootstrap();
