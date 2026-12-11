import { useEffect, useState } from 'react';
import { Home } from './components/Home';
import { IncomingPrompt } from './components/IncomingPrompt';
import { PasswordPrompt } from './components/PasswordPrompt';
import { SessionView } from './components/SessionView';
import { SettingsModal } from './components/SettingsModal';
import { TitleBar } from './components/TitleBar';
import { rememberDevice } from './services/recent';
import { remote } from './services/remote';
import { useAppDispatch, useAppSelector } from './store';
import { deviceActions } from './store/deviceSlice';
import { sessionActions } from './store/sessionSlice';

export function App() {
  const dispatch = useAppDispatch();
  const phase = useAppSelector((state) => state.session.phase);
  const role = useAppSelector((state) => state.session.role);
  const peerId = useAppSelector((state) => state.session.peerId);
  const peerName = useAppSelector((state) => state.session.peerName);
  const message = useAppSelector((state) => state.session.message);
  const [settingsOpen, setSettingsOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void window.remoteDesk.getConfig().then((config) => {
      if (cancelled) {
        return;
      }
      dispatch(deviceActions.configLoaded(config));
      remote.start(config);
    });
    return () => {
      cancelled = true;
      remote.stop();
    };
  }, [dispatch]);

  useEffect(() => {
    if (phase === 'active' && role === 'client' && peerId) {
      rememberDevice(peerId, peerName ?? 'Remote device');
    }
  }, [phase, role, peerId, peerName]);

  const inSession = phase === 'active' || phase === 'negotiating';

  return (
    <div className="app">
      <TitleBar />
      {inSession ? (
        <SessionView />
      ) : (
        <Home onOpenSettings={() => setSettingsOpen(true)} />
      )}
      {phase === 'incoming' && <IncomingPrompt />}
      {phase === 'password' && <PasswordPrompt />}
      {phase === 'error' && message && (
        <div className="toast" role="alert">
          <span>{message}</span>
          <button className="ghost" onClick={() => dispatch(sessionActions.ended())}>
            Dismiss
          </button>
        </div>
      )}
      {settingsOpen && <SettingsModal onClose={() => setSettingsOpen(false)} />}
    </div>
  );
}
