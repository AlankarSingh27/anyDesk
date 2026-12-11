import { createSlice, type PayloadAction } from '@reduxjs/toolkit';

export type SessionPhase =
  | 'idle'
  | 'requesting'
  | 'password'
  | 'incoming'
  | 'negotiating'
  | 'active'
  | 'error';

export type SessionRole = 'host' | 'client';

interface SessionState {
  phase: SessionPhase;
  role: SessionRole | null;
  sessionId: string | null;
  peerId: string | null;
  peerName: string | null;
  message: string | null;
}

const initialState: SessionState = {
  phase: 'idle',
  role: null,
  sessionId: null,
  peerId: null,
  peerName: null,
  message: null,
};

const sessionSlice = createSlice({
  name: 'session',
  initialState,
  reducers: {
    requesting(state) {
      state.phase = 'requesting';
      state.role = 'client';
      state.message = null;
    },
    incoming(state, action: PayloadAction<{ sessionId: string; peerId: string; peerName: string }>) {
      state.phase = 'incoming';
      state.role = 'host';
      state.sessionId = action.payload.sessionId;
      state.peerId = action.payload.peerId;
      state.peerName = action.payload.peerName;
      state.message = null;
    },
    needPassword(state, action: PayloadAction<string>) {
      state.phase = 'password';
      state.role = 'client';
      state.sessionId = action.payload;
      state.message = null;
    },
    authFailed(state) {
      state.phase = 'password';
      state.message = 'Incorrect password, try again';
    },
    peerAccepted(state, action: PayloadAction<{ sessionId: string; peerId: string; peerName: string }>) {
      state.phase = 'negotiating';
      state.role = 'client';
      state.sessionId = action.payload.sessionId;
      state.peerId = action.payload.peerId;
      state.peerName = action.payload.peerName;
      state.message = null;
    },
    negotiating(state) {
      state.phase = 'negotiating';
      state.message = null;
    },
    active(state) {
      state.phase = 'active';
      state.message = null;
    },
    ended() {
      return initialState;
    },
    failed(state, action: PayloadAction<string>) {
      state.phase = 'error';
      state.message = action.payload;
    },
  },
});

export const sessionActions = sessionSlice.actions;
export default sessionSlice.reducer;
