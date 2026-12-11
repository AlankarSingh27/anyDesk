import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { AppConfigView } from '../../shared/api';

export type ConnectionStatus = 'connecting' | 'online' | 'offline';

interface DeviceState {
  deviceId: string | null;
  name: string;
  serverUrl: string;
  hasPassword: boolean;
  status: ConnectionStatus;
  error: string | null;
}

const initialState: DeviceState = {
  deviceId: null,
  name: '',
  serverUrl: '',
  hasPassword: false,
  status: 'connecting',
  error: null,
};

const deviceSlice = createSlice({
  name: 'device',
  initialState,
  reducers: {
    configLoaded(state, action: PayloadAction<AppConfigView>) {
      state.deviceId = action.payload.deviceId;
      state.name = action.payload.name;
      state.serverUrl = action.payload.serverUrl;
      state.hasPassword = action.payload.hasPassword;
      state.status = 'connecting';
      state.error = null;
    },
    settingsSaved(state, action: PayloadAction<AppConfigView>) {
      state.name = action.payload.name;
      state.serverUrl = action.payload.serverUrl;
      state.hasPassword = action.payload.hasPassword;
    },
    connecting(state) {
      state.status = 'connecting';
      state.error = null;
    },
    registered(state, action: PayloadAction<{ deviceId: string; name: string }>) {
      state.deviceId = action.payload.deviceId;
      state.name = action.payload.name;
      state.status = 'online';
      state.error = null;
    },
    disconnected(state) {
      state.status = 'offline';
    },
    failed(state, action: PayloadAction<string>) {
      state.status = 'offline';
      state.error = action.payload;
    },
  },
});

export const deviceActions = deviceSlice.actions;
export default deviceSlice.reducer;
