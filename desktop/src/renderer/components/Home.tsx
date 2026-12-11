import { useState, type FormEvent } from 'react';
import { remote } from '../services/remote';
import { listRecent, toggleFavorite } from '../services/recent';
import type { RecentDevice } from '../services/types';
import { useAppSelector } from '../store';
import { formatId } from '../utils';

interface HomeProps {
  onOpenSettings: () => void;
}

type Tab = 'overview' | 'recent' | 'favorites';

const TILE_BACKGROUNDS = [
  'linear-gradient(135deg, #4b6cb7, #182848)',
  'linear-gradient(135deg, #c94b4b, #4b134f)',
  'linear-gradient(135deg, #11998e, #0b3d3b)',
  'linear-gradient(135deg, #f7971e, #b23a48)',
  'linear-gradient(135deg, #5b6c9a, #2c3e50)',
  'linear-gradient(135deg, #8e2de2, #4a00e0)'
];

function tileBackground(id: string): string {
  let hash = 0;
  for (const char of id) {
    hash = (hash * 31 + char.charCodeAt(0)) % 9973;
  }
  return TILE_BACKGROUNDS[hash % TILE_BACKGROUNDS.length];
}

const STATUS_TEXT = {
  online: 'Your device is online and ready to accept connections.',
  connecting: 'Connecting to the signalling server…',
  offline: 'Not connected. Check the signalling server address in Settings.'
} as const;

export function Home({ onOpenSettings }: HomeProps) {
  const { deviceId, name, status, error, hasPassword, serverUrl } = useAppSelector((state) => state.device);
  const phase = useAppSelector((state) => state.session.phase);
  const [target, setTarget] = useState('');
  const [copied, setCopied] = useState(false);
  const [tab, setTab] = useState<Tab>('overview');
  const [recent, setRecent] = useState<RecentDevice[]>(() => listRecent());
  const [showAll, setShowAll] = useState(false);

  const digits = target.replace(/\D/g, '').slice(0, 9);
  const canConnect = status === 'online' && digits.length === 9 && phase !== 'requesting';
  const favorites = recent.filter((item) => item.favorite);

  const connectTo = (id: string): void => {
    if (status === 'online' && phase !== 'requesting') {
      remote.requestSession(id);
    }
  };

  const submit = (event: FormEvent): void => {
    event.preventDefault();
    if (canConnect) {
      connectTo(digits);
    }
  };

  const copyId = async (): Promise<void> => {
    if (!deviceId) {
      return;
    }
    await navigator.clipboard.writeText(deviceId);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  const star = (id: string): void => {
    setRecent(toggleFavorite(id));
  };

  const tiles = (items: RecentDevice[]) => (
    <div className="tiles">
      {items.map((item) => (
        <div
          key={item.id}
          className="tile"
          style={{ background: tileBackground(item.id) }}
          role="button"
          tabIndex={0}
          onClick={() => connectTo(item.id)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();
              connectTo(item.id);
            }
          }}
        >
          <span className="tile-shade" aria-hidden="true" />
          <button
            className={`tile-star ${item.favorite ? 'on' : ''}`}
            aria-label={item.favorite ? 'Remove from favorites' : 'Add to favorites'}
            onClick={(event) => {
              event.stopPropagation();
              star(item.id);
            }}
          >
            <svg viewBox="0 0 16 16" aria-hidden="true">
              <path d="M8 2l1.9 4 4.3.5-3.2 3 .9 4.3L8 11.7 4.1 13.8l.9-4.3-3.2-3 4.3-.5z" />
            </svg>
          </button>
          <span className="tile-info">
            <span className="tile-name">{item.name}</span>
            <span className="tile-id">{formatId(item.id)}</span>
          </span>
        </div>
      ))}
    </div>
  );

  const recentSection = (items: RecentDevice[]) => {
    if (items.length === 0) {
      return (
        <div className="empty">
          <strong>No sessions yet</strong>
          Enter a remote address above to start your first session. Devices you connect to appear here.
        </div>
      );
    }
    const visible = showAll ? items : items.slice(0, 6);
    return (
      <>
        {tiles(visible)}
        {items.length > 6 && (
          <button className="link show-all" onClick={() => setShowAll((value) => !value)}>
            {showAll ? 'Show less' : 'Show all'}
          </button>
        )}
      </>
    );
  };

  return (
    <>
      <div className="topbar">
        <span className={`status-chip ${status}`} title={STATUS_TEXT[status]}>
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <path d="M3.5 8.5l3 3 6-6.5" />
          </svg>
        </span>
        <form className="addressbar" onSubmit={submit}>
          <input
            className="address"
            value={target}
            onChange={(event) => setTarget(event.target.value)}
            placeholder="Enter Remote Address"
            inputMode="numeric"
            autoFocus
          />
          <button
            className="icon-btn go"
            type="submit"
            aria-label="Connect"
            disabled={!canConnect}
          >
            <svg viewBox="0 0 16 16" aria-hidden="true">
              <path d="M3 8h10M9 4l4 4-4 4" />
            </svg>
          </button>
        </form>
        <button className="icon-btn" aria-label="Settings" onClick={onOpenSettings}>
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <path d="M2.5 4.5h11M2.5 8h11M2.5 11.5h11" />
          </svg>
        </button>
      </div>

      <div className="hero">
        <span className="hero-label">Your Address</span>
        <strong className="hero-id">{formatId(deviceId)}</strong>
        <button
          className={`hero-icon ${hasPassword ? 'on' : ''}`}
          aria-label="Unattended access"
          title={hasPassword ? 'Unattended access is on' : 'Unattended access is off'}
          onClick={onOpenSettings}
        >
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <rect x="3.5" y="7.5" width="9" height="6.5" rx="1.5" />
            <path d="M5.5 7.5V5.5a2.5 2.5 0 0 1 5 0v2" />
          </svg>
        </button>
        <button className={`invite ${copied ? 'copied' : ''}`} onClick={() => void copyId()} disabled={!deviceId}>
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <path d="M10 2.5l3.5 3.5L10 9.5M13.5 6H7a3.5 3.5 0 0 0 0 7h2.5" />
          </svg>
          {copied ? 'Copied' : 'Invite'}
        </button>
      </div>
      {error && <p className="hero-error">{error}</p>}

      <nav className="tabs">
        <button className={`tab ${tab === 'overview' ? 'active' : ''}`} onClick={() => setTab('overview')}>
          Overview
        </button>
        <button className={`tab ${tab === 'recent' ? 'active' : ''}`} onClick={() => setTab('recent')}>
          Recent Sessions <span className="tab-count">{recent.length}</span>
        </button>
        <button className={`tab ${tab === 'favorites' ? 'active' : ''}`} onClick={() => setTab('favorites')}>
          Favorites <span className="tab-count">{favorites.length}</span>
        </button>
      </nav>

      <main className="content">
        {tab === 'overview' && (
          <>
            <section className="section">
              <div className="section-head">
                <h2 className="section-title">Overview</h2>
              </div>
              <div className="cards">
                <div className="card red">
                  <h3>Give access</h3>
                  <p>
                    Share your address with the person you want to connect to. They can only connect
                    after you accept their request.
                  </p>
                  <button className="card-action" onClick={() => void copyId()} disabled={!deviceId}>
                    {copied ? 'Copied' : 'Copy address →'}
                  </button>
                </div>
                <div className="card">
                  <h3>Status</h3>
                  <p>{STATUS_TEXT[status]}</p>
                  <div className="card-status">
                    <span className={`dot ${status}`} />
                    {name} · {serverUrl}
                  </div>
                </div>
                <div className="card blue">
                  <h3>Unattended access</h3>
                  <p>
                    {hasPassword
                      ? 'A password is set, so you can connect to this device without approval.'
                      : 'Set a password to connect to this device when nobody is there to approve.'}
                  </p>
                  <button className="card-action" onClick={onOpenSettings}>
                    Open settings →
                  </button>
                </div>
              </div>
            </section>
            <section className="section">
              <div className="section-head">
                <h2 className="section-title">Recent Sessions</h2>
                {recent.length > 0 && (
                  <button className="link" onClick={() => setTab('recent')}>
                    Show all
                  </button>
                )}
              </div>
              {recentSection(recent.slice(0, 4))}
            </section>
          </>
        )}

        {tab === 'recent' && (
          <section className="section">
            <div className="section-head">
              <h2 className="section-title">Recent Sessions</h2>
            </div>
            {recentSection(recent)}
          </section>
        )}

        {tab === 'favorites' && (
          <section className="section">
            <div className="section-head">
              <h2 className="section-title">Favorites</h2>
            </div>
            {favorites.length === 0 ? (
              <div className="empty">
                <strong>No favorites</strong>
                Star a device in Recent Sessions to pin it here.
              </div>
            ) : (
              tiles(favorites)
            )}
          </section>
        )}
      </main>
    </>
  );
}
