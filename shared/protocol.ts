export type ErrorCode =
  | 'auth'
  | 'bad-message'
  | 'busy'
  | 'not-found'
  | 'offline'
  | 'unknown-session';

export interface SdpPayload {
  type: 'offer' | 'answer';
  sdp: string;
}

export interface IceCandidatePayload {
  candidate: string;
  sdpMid: string | null;
  sdpMLineIndex: number | null;
  usernameFragment?: string | null;
}

export type SignalData = { sdp: SdpPayload } | { candidate: IceCandidatePayload };

export type ClientMessage =
  | { t: 'register'; deviceId?: string; token?: string; name: string }
  | { t: 'connect'; targetId: string }
  | { t: 'auth'; sessionId: string; proof: string }
  | { t: 'challenge'; sessionId: string; nonce: string }
  | { t: 'accept'; sessionId: string }
  | { t: 'decline'; sessionId: string; reason?: string }
  | { t: 'signal'; sessionId: string; data: SignalData }
  | { t: 'end'; sessionId: string };

export type ServerMessage =
  | { t: 'registered'; deviceId: string; token: string; name: string }
  | { t: 'error'; code: ErrorCode; message: string }
  | { t: 'incoming'; sessionId: string; fromId: string; fromName: string }
  | { t: 'challenge'; sessionId: string; nonce: string }
  | { t: 'auth'; sessionId: string; proof: string }
  | { t: 'accepted'; sessionId: string; peerId: string; peerName: string }
  | { t: 'declined'; sessionId: string; reason?: string }
  | { t: 'signal'; sessionId: string; data: SignalData }
  | { t: 'ended'; sessionId: string };

/** Pointer coordinates are normalised (0..1) so they survive capture scaling. */
export type InputMessage =
  | { t: 'mm'; nx: number; ny: number }
  | { t: 'md'; b: number; nx: number; ny: number }
  | { t: 'mu'; b: number; nx: number; ny: number }
  | { t: 'wh'; nx: number; ny: number; dy: number }
  | { t: 'kd'; code: string }
  | { t: 'ku'; code: string };
