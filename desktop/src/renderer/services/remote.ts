import { store } from '../store';
import { deviceActions } from '../store/deviceSlice';
import { sessionActions } from '../store/sessionSlice';
import type { AppConfigView } from '../../shared/api';
import type { ClientMessage, InputMessage, ServerMessage, SignalData } from '../../../../shared/protocol';

const ICE_SERVERS: RTCIceServer[] = [{ urls: ['stun:stun.l.google.com:19302'] }];
const MAX_AUTH_ATTEMPTS = 3;
const RECONNECT_DELAY = 3000;

type StreamListener = (stream: MediaStream) => void;

class RemoteService {
  private ws: WebSocket | null = null;
  private config: AppConfigView | null = null;
  private pc: RTCPeerConnection | null = null;
  private channel: RTCDataChannel | null = null;
  private capture: MediaStream | null = null;
  private remoteStream: MediaStream | null = null;
  private sessionId: string | null = null;
  private role: 'host' | 'client' | null = null;
  private nonce = '';
  private password = '';
  private authAttempts = 0;
  private queued: SignalData[] = [];
  private streamListener: StreamListener | null = null;
  private reconnectTimer: number | null = null;
  private stopped = false;

  start(config: AppConfigView): void {
    this.stop();
    this.stopped = false;
    this.config = config;
    this.openSocket();
  }

  stop(): void {
    this.stopped = true;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.ws?.close();
    this.ws = null;
    this.teardownSession();
  }

  onRemoteStream(listener: StreamListener | null): void {
    this.streamListener = listener;
    if (listener && this.remoteStream) {
      listener(this.remoteStream);
    }
  }

  requestSession(targetId: string): void {
    this.role = 'client';
    store.dispatch(sessionActions.requesting());
    this.send({ t: 'connect', targetId });
  }

  submitPassword(password: string): void {
    this.password = password;
    void this.answerChallenge();
  }

  accept(): void {
    if (!this.sessionId || this.role !== 'host') {
      return;
    }
    this.send({ t: 'accept', sessionId: this.sessionId });
    store.dispatch(sessionActions.negotiating());
    void this.startHosting();
  }

  decline(): void {
    this.refuse('declined');
  }

  end(): void {
    if (this.sessionId) {
      this.send({ t: 'end', sessionId: this.sessionId });
    }
    this.teardownSession();
    store.dispatch(sessionActions.ended());
  }

  sendInput(message: InputMessage): void {
    if (this.channel?.readyState === 'open') {
      this.channel.send(JSON.stringify(message));
    }
  }

  private send(message: ClientMessage): void {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(message));
    }
  }

  private openSocket(): void {
    const config = this.config;
    if (!config) {
      return;
    }

    store.dispatch(deviceActions.connecting());
    const ws = new WebSocket(config.serverUrl);
    this.ws = ws;

    ws.onopen = () => {
      this.send({
        t: 'register',
        deviceId: config.deviceId ?? undefined,
        token: config.token ?? undefined,
        name: config.name,
      });
    };

    ws.onmessage = (event) => {
      this.receive(JSON.parse(event.data as string) as ServerMessage);
    };

    ws.onerror = () => {
      store.dispatch(deviceActions.failed('Cannot reach the RemoteDesk service'));
    };

    ws.onclose = () => {
      if (this.ws !== ws) {
        return;
      }
      this.ws = null;
      this.teardownSession();
      store.dispatch(deviceActions.disconnected());
      if (!this.stopped) {
        this.reconnectTimer = window.setTimeout(() => this.openSocket(), RECONNECT_DELAY);
      }
    };
  }

  private receive(message: ServerMessage): void {
    switch (message.t) {
      case 'registered': {
        store.dispatch(deviceActions.registered({ deviceId: message.deviceId, name: message.name }));
        if (this.config) {
          this.config = { ...this.config, deviceId: message.deviceId, token: message.token };
        }
        void window.remoteDesk.saveConfig({
          deviceId: message.deviceId,
          token: message.token,
          name: message.name,
        });
        return;
      }

      case 'error': {
        const { phase } = store.getState().session;
        if (phase === 'requesting' || phase === 'password') {
          store.dispatch(sessionActions.failed(message.message));
        } else {
          store.dispatch(deviceActions.failed(message.message));
        }
        return;
      }

      case 'incoming': {
        this.role = 'host';
        this.sessionId = message.sessionId;
        this.authAttempts = 0;
        store.dispatch(
          sessionActions.incoming({
            sessionId: message.sessionId,
            peerId: message.fromId,
            peerName: message.fromName,
          }),
        );
        if (store.getState().device.hasPassword) {
          this.sendChallenge();
        }
        return;
      }

      case 'challenge': {
        const retrying = store.getState().session.phase === 'password';
        this.role = 'client';
        this.sessionId = message.sessionId;
        this.nonce = message.nonce;
        store.dispatch(
          retrying
            ? sessionActions.authFailed()
            : sessionActions.needPassword(message.sessionId),
        );
        return;
      }

      case 'auth': {
        void this.verifyProof(message.proof);
        return;
      }

      case 'accepted': {
        void this.joinSession(message.sessionId, message.peerId, message.peerName);
        return;
      }

      case 'declined': {
        this.teardownSession();
        store.dispatch(
          sessionActions.failed(
            message.reason === 'auth'
              ? 'Authentication failed'
              : 'The remote device declined the connection',
          ),
        );
        return;
      }

      case 'signal': {
        void this.applySignal(message.sessionId, message.data);
        return;
      }

      case 'ended': {
        this.teardownSession();
        store.dispatch(sessionActions.ended());
        return;
      }
    }
  }

  private sendChallenge(): void {
    if (!this.sessionId) {
      return;
    }
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    this.nonce = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
    this.send({ t: 'challenge', sessionId: this.sessionId, nonce: this.nonce });
  }

  private async answerChallenge(): Promise<void> {
    if (!this.sessionId) {
      return;
    }
    const proof = await window.remoteDesk.authProof(this.nonce, this.password);
    this.send({ t: 'auth', sessionId: this.sessionId, proof });
  }

  private async verifyProof(proof: string): Promise<void> {
    if (!this.sessionId || this.role !== 'host') {
      return;
    }
    if (await window.remoteDesk.verifyProof(this.nonce, proof)) {
      this.accept();
      return;
    }
    this.authAttempts += 1;
    if (this.authAttempts >= MAX_AUTH_ATTEMPTS) {
      this.refuse('auth');
      return;
    }
    this.sendChallenge();
  }

  private refuse(reason: string): void {
    if (this.sessionId && this.role === 'host') {
      this.send({ t: 'decline', sessionId: this.sessionId, reason });
    }
    this.teardownSession();
    store.dispatch(sessionActions.ended());
  }

  private fail(message: string): void {
    if (this.sessionId) {
      this.send({ t: 'end', sessionId: this.sessionId });
    }
    this.teardownSession();
    store.dispatch(sessionActions.failed(message));
  }

  private async startHosting(): Promise<void> {
    try {
      const capture = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: 30 } },
        audio: false,
      });
      this.capture = capture;

      const pc = this.createPeer();
      for (const track of capture.getTracks()) {
        pc.addTrack(track, capture);
      }
      this.bindChannel(pc.createDataChannel('input'));

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      this.sendSignal({ sdp: { type: 'offer', sdp: offer.sdp ?? '' } });
      await this.flushQueue();
    } catch (error) {
      console.error('[rtc] screen capture failed', error);
      this.fail('Screen capture was cancelled or blocked');
    }
  }

  private async joinSession(sessionId: string, peerId: string, peerName: string): Promise<void> {
    this.role = 'client';
    this.sessionId = sessionId;
    store.dispatch(sessionActions.peerAccepted({ sessionId, peerId, peerName }));

    const pc = this.createPeer();
    pc.ontrack = (event) => {
      this.remoteStream = event.streams[0] ?? new MediaStream([event.track]);
      this.streamListener?.(this.remoteStream);
    };
    pc.ondatachannel = (event) => {
      this.bindChannel(event.channel);
    };
    await this.flushQueue();
  }

  private createPeer(): RTCPeerConnection {
    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    pc.onicecandidate = (event) => {
      if (event.candidate) {
        const { candidate, sdpMid, sdpMLineIndex, usernameFragment } = event.candidate;
        this.sendSignal({ candidate: { candidate, sdpMid, sdpMLineIndex, usernameFragment } });
      }
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed') {
        this.fail('The connection to the remote device was lost');
      }
    };
    this.pc = pc;
    return pc;
  }

  private bindChannel(channel: RTCDataChannel): void {
    this.channel = channel;
    channel.onopen = () => {
      store.dispatch(sessionActions.active());
    };
    channel.onmessage = (event) => {
      if (this.role !== 'host') {
        return;
      }
      window.remoteDesk.injectInput(JSON.parse(event.data as string) as InputMessage);
    };
  }

  private sendSignal(data: SignalData): void {
    if (this.sessionId) {
      this.send({ t: 'signal', sessionId: this.sessionId, data });
    }
  }

  private async applySignal(sessionId: string, data: SignalData): Promise<void> {
    if (sessionId !== this.sessionId) {
      return;
    }
    const pc = this.pc;
    if (!pc || (!('sdp' in data) && !pc.remoteDescription)) {
      this.queued.push(data);
      return;
    }
    await this.applyTo(pc, data);
    if ('sdp' in data) {
      await this.flushQueue();
    }
  }

  private async flushQueue(): Promise<void> {
    const pc = this.pc;
    if (!pc) {
      return;
    }
    const queued = this.queued;
    this.queued = [];
    for (const data of queued) {
      if (!('sdp' in data) && !pc.remoteDescription) {
        this.queued.push(data);
        continue;
      }
      await this.applyTo(pc, data);
    }
  }

  private async applyTo(pc: RTCPeerConnection, data: SignalData): Promise<void> {
    try {
      if ('sdp' in data) {
        await pc.setRemoteDescription(data.sdp);
        if (data.sdp.type === 'offer') {
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          this.sendSignal({ sdp: { type: 'answer', sdp: answer.sdp ?? '' } });
        }
        return;
      }
      await pc.addIceCandidate(data.candidate);
    } catch (error) {
      console.error('[rtc] could not apply signal', error);
    }
  }

  private teardownSession(): void {
    this.channel?.close();
    this.channel = null;
    this.pc?.close();
    this.pc = null;
    this.capture?.getTracks().forEach((track) => track.stop());
    this.capture = null;
    this.remoteStream = null;
    this.sessionId = null;
    this.role = null;
    this.nonce = '';
    this.password = '';
    this.authAttempts = 0;
    this.queued = [];
  }
}

export const remote = new RemoteService();
