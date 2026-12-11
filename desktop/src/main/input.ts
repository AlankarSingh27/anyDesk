import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { screen } from 'electron';
import { keyToVk } from './keymap';
import type { InputMessage } from '../../../shared/protocol';

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));

export class InputBridge {
  private proc: ChildProcessWithoutNullStreams | null = null;

  constructor(private readonly command: string) {}

  inject(message: InputMessage): void {
    const lines = this.toLines(message);
    if (lines.length === 0) {
      return;
    }
    const proc = this.ensure();
    proc?.stdin.write(`${lines.join('\n')}\n`);
  }

  dispose(): void {
    this.proc?.kill();
    this.proc = null;
  }

  private ensure(): ChildProcessWithoutNullStreams | null {
    if (this.proc) {
      return this.proc;
    }
    if (!this.command) {
      return null;
    }

    try {
      const proc = spawn(this.command, [], {
        stdio: ['pipe', 'pipe', 'pipe'],
        windowsHide: true,
      });
      proc.stdout.resume();
      proc.stderr.on('data', (chunk: Buffer) => {
        console.error('[input-helper]', chunk.toString().trim());
      });
      const drop = (): void => {
        if (this.proc === proc) {
          this.proc = null;
        }
      };
      proc.on('exit', drop);
      proc.stdin.on('error', drop);
      this.proc = proc;
      return proc;
    } catch (error) {
      console.error('[input] helper could not be started', error);
      return null;
    }
  }

  private toLines(message: InputMessage): string[] {
    const display = screen.getPrimaryDisplay();
    const width = Math.round(display.size.width * display.scaleFactor);
    const height = Math.round(display.size.height * display.scaleFactor);
    const x = (nx: number): number => Math.round(clamp01(nx) * (width - 1));
    const y = (ny: number): number => Math.round(clamp01(ny) * (height - 1));

    switch (message.t) {
      case 'mm':
        return [`move ${x(message.nx)} ${y(message.ny)}`];
      case 'md':
        return [`move ${x(message.nx)} ${y(message.ny)}`, `mdown ${message.b}`];
      case 'mu':
        return [`move ${x(message.nx)} ${y(message.ny)}`, `mup ${message.b}`];
      case 'wh':
        return [`move ${x(message.nx)} ${y(message.ny)}`, `wheel ${Math.round(message.dy)}`];
      case 'kd':
      case 'ku': {
        const key = keyToVk(message.code);
        if (!key) {
          return [];
        }
        const action = message.t === 'kd' ? 'kdown' : 'kup';
        return [`${action} ${key.vk} ${key.extended ? 1 : 0}`];
      }
    }
  }
}
