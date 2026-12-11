import type { InputMessage } from '../../../shared/protocol';

export interface AppConfigView {
  deviceId: string | null;
  token: string | null;
  name: string;
  serverUrl: string;
  hasPassword: boolean;
}

export interface ConfigPatch {
  deviceId?: string | null;
  token?: string | null;
  name?: string;
  serverUrl?: string;
  password?: string | null;
}

export interface RemoteDeskApi {
  getConfig(): Promise<AppConfigView>;
  saveConfig(patch: ConfigPatch): Promise<AppConfigView>;
  authProof(nonce: string, password: string): Promise<string>;
  verifyProof(nonce: string, proof: string): Promise<boolean>;
  injectInput(message: InputMessage): void;
  window: {
    minimize(): void;
    maximize(): void;
    close(): void;
  };
}
