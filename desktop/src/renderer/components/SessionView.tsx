import { useEffect, useRef, useState } from 'react';
import { remote } from '../services/remote';
import { useAppSelector } from '../store';
import { formatId } from '../utils';
import type { InputMessage } from '../../../../shared/protocol';

export function SessionView() {
  const { role, phase, peerName, peerId } = useAppSelector((state) => state.session);
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [frameReady, setFrameReady] = useState(false);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) {
      return;
    }

    // onRemoteStream fires as soon as the track arrives, which is still a black canvas.
    // Wait for the first decoded frame so the placeholder does not vanish too early.
    const reveal = () => setFrameReady(true);
    const onLoadedData = () => reveal();
    video.addEventListener('loadeddata', onLoadedData);

    remote.onRemoteStream((stream) => {
      video.srcObject = stream;
      void video.play().catch(() => undefined);
      if (video.readyState >= 2) {
        reveal();
      }
    });

    return () => {
      video.removeEventListener('loadeddata', onLoadedData);
      remote.onRemoteStream(null);
    };
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    if (role !== 'client' || !video) {
      return;
    }

    const pressed = new Set<string>();
    let pending: { nx: number; ny: number } | null = null;
    let frame = 0;

    const normalise = (event: { clientX: number; clientY: number }): { nx: number; ny: number } => {
      const box = video.getBoundingClientRect();
      const videoRatio = video.videoWidth / video.videoHeight || box.width / box.height;
      const boxRatio = box.width / box.height;
      let width = box.width;
      let height = box.height;
      let left = box.left;
      let top = box.top;
      if (boxRatio > videoRatio) {
        width = box.height * videoRatio;
        left += (box.width - width) / 2;
      } else {
        height = box.width / videoRatio;
        top += (box.height - height) / 2;
      }
      return { nx: (event.clientX - left) / width, ny: (event.clientY - top) / height };
    };

    const send = (message: InputMessage): void => {
      remote.sendInput(message);
    };

    const flush = (): void => {
      frame = 0;
      if (pending) {
        send({ t: 'mm', ...pending });
        pending = null;
      }
    };

    const releaseKeys = (): void => {
      for (const code of pressed) {
        send({ t: 'ku', code });
      }
      pressed.clear();
    };

    const onPointerMove = (event: PointerEvent): void => {
      pending = normalise(event);
      if (!frame) {
        frame = requestAnimationFrame(flush);
      }
    };

    const onPointerDown = (event: PointerEvent): void => {
      event.preventDefault();
      video.setPointerCapture(event.pointerId);
      const at = normalise(event);
      send({ t: 'mm', ...at });
      send({ t: 'md', b: event.button, ...at });
    };

    const onPointerUp = (event: PointerEvent): void => {
      send({ t: 'mu', b: event.button, ...normalise(event) });
    };

    const onWheel = (event: WheelEvent): void => {
      event.preventDefault();
      send({ t: 'wh', ...normalise(event), dy: event.deltaY });
    };

    const onKeyDown = (event: KeyboardEvent): void => {
      event.preventDefault();
      if (event.repeat || pressed.has(event.code)) {
        return;
      }
      pressed.add(event.code);
      send({ t: 'kd', code: event.code });
    };

    const onKeyUp = (event: KeyboardEvent): void => {
      event.preventDefault();
      if (pressed.delete(event.code)) {
        send({ t: 'ku', code: event.code });
      }
    };

    const onContextMenu = (event: Event): void => {
      event.preventDefault();
    };

    video.addEventListener('pointermove', onPointerMove);
    video.addEventListener('pointerdown', onPointerDown);
    video.addEventListener('pointerup', onPointerUp);
    video.addEventListener('wheel', onWheel, { passive: false });
    video.addEventListener('contextmenu', onContextMenu);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', releaseKeys);

    return () => {
      if (frame) {
        cancelAnimationFrame(frame);
      }
      video.removeEventListener('pointermove', onPointerMove);
      video.removeEventListener('pointerdown', onPointerDown);
      video.removeEventListener('pointerup', onPointerUp);
      video.removeEventListener('wheel', onWheel);
      video.removeEventListener('contextmenu', onContextMenu);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', releaseKeys);
      releaseKeys();
    };
  }, [role]);

  const toggleFullscreen = (): void => {
    if (document.fullscreenElement) {
      void document.exitFullscreen();
      return;
    }
    void containerRef.current?.requestFullscreen();
  };

  if (role === 'host') {
    return (
      <main className="host">
        <div className="host-card">
          <span className="ring" aria-hidden="true">
            <svg viewBox="0 0 24 24">
              <rect x="2.5" y="4" width="19" height="13" rx="2.5" />
              <path d="M8 20.5h8M12 17v3.5" />
            </svg>
          </span>
          <h2>{phase === 'active' ? `${peerName} is in control` : 'Starting session…'}</h2>
          <p className="muted">This screen is being shared and the device accepts remote input.</p>
          <button className="danger" onClick={() => remote.end()}>
            End session
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="session" ref={containerRef}>
      <video ref={videoRef} className="screen" playsInline muted />
      <div className={`session-wait${frameReady ? ' hidden' : ''}`}>
        <span className="spinner" aria-hidden="true" />
        Waiting for the remote screen…
      </div>
      <div className="session-bar">
        <span className="live">
          <span className="live-dot" aria-hidden="true" />
          Live
        </span>
        <span className="peer">
          {peerName ?? 'Remote device'}
          {peerId ? ` · ${formatId(peerId)}` : ''}
        </span>
        <div className="session-actions">
          <button className="ghost" onClick={toggleFullscreen}>
            Fullscreen
          </button>
          <button className="danger" onClick={() => remote.end()}>
            Disconnect
          </button>
        </div>
      </div>
    </main>
  );
}
