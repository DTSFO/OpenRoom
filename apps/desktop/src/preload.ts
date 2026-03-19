import { contextBridge } from 'electron';

contextBridge.exposeInMainWorld('openroomDesktop', {
  appVersion: process.versions.electron,
  chromeVersion: process.versions.chrome,
  nodeVersion: process.versions.node,
});
