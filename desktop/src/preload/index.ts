import { contextBridge, ipcRenderer } from 'electron';
import type { RemoteDeskApi } from '../shared/api';

const api: RemoteDeskApi = {
  getConfig: () => ipcRenderer.invoke('config:get'),
  saveConfig: (patch) => ipcRenderer.invoke('config:save', patch),
  authProof: (nonce, password) => ipcRenderer.invoke('auth:proof', nonce, password),
  verifyProof: (nonce, proof) => ipcRenderer.invoke('auth:verify', nonce, proof),
  injectInput: (message) => ipcRenderer.send('input:inject', message),
  window: {
    minimize: () => ipcRenderer.send('window:minimize'),
    maximize: () => ipcRenderer.send('window:maximize'),
    close: () => ipcRenderer.send('window:close'),
  },
};

contextBridge.exposeInMainWorld('remoteDesk', api);
