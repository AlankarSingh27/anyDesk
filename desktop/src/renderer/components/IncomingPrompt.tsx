import { remote } from '../services/remote';
import { useAppSelector } from '../store';
import { formatId } from '../utils';

export function IncomingPrompt() {
  const { peerName, peerId } = useAppSelector((state) => state.session);

  return (
    <div className="overlay">
      <div className="dialog" role="dialog" aria-label="Incoming session">
        <span className="dialog-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24">
            <rect x="2.5" y="4" width="19" height="13" rx="2.5" />
            <path d="M8 20.5h8M12 17v3.5" />
          </svg>
        </span>
        <span className="label">Incoming session</span>
        <h2>{peerName}</h2>
        <p className="muted">
          <span className="mono">{formatId(peerId)}</span> wants to view this screen and control this
          device.
        </p>
        <div className="actions">
          <button className="ghost" onClick={() => remote.decline()}>
            Decline
          </button>
          <button className="primary" onClick={() => remote.accept()}>
            Accept
          </button>
        </div>
      </div>
    </div>
  );
}
