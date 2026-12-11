import type { RemoteDeskApi } from '../../shared/api';

declare global {
  interface Window {
    remoteDesk: RemoteDeskApi;
  }
}

export {};
