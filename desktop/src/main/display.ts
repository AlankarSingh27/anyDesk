import { desktopCapturer, screen, type Session } from 'electron';

export function registerDisplayMediaHandler(session: Session): void {
  session.setDisplayMediaRequestHandler(
    async (_request, callback) => {
      const sources = await desktopCapturer.getSources({ types: ['screen'] });
      const primaryId = String(screen.getPrimaryDisplay().id);
      const source = sources.find((candidate) => candidate.display_id === primaryId) ?? sources[0];
      if (!source) {
        callback({});
        return;
      }
      callback({ video: source });
    },
    { useSystemPicker: false },
  );
}
