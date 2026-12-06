import { RunController } from '../runner.js';
import type { RunContext, RunnerAdapter } from '../runner.js';

export interface TextOperationInput { operation: string; text: string }
export type TextOperationResult =
  | { status: 'ok'; output: string }
  | { status: 'invalid' | 'limit' | 'timeout' | 'load-error' | 'error' | 'canceled' };

class TextOperationAdapter implements RunnerAdapter<TextOperationInput, TextOperationResult> {
  private worker?: Worker;
  private ready = false;

  constructor(private readonly url: URL) {}

  private receive<T>(worker: Worker, signal: AbortSignal, ms: number,
    accept: (data: unknown) => T | undefined, timeout: () => T | undefined,
    send?: () => void): Promise<T> {
    return new Promise((resolve, reject) => {
      const clean = () => {
        clearTimeout(timer);
        worker.removeEventListener('message', onMessage);
        worker.removeEventListener('error', fail);
        worker.removeEventListener('messageerror', fail);
        signal.removeEventListener('abort', fail);
      };
      const fail = () => {
        clean();
        this.dispose();
        reject(new Error('The operation worker stopped.'));
      };
      const onMessage = ({ data }: MessageEvent) => {
        if (worker !== this.worker) return;
        try {
          const value = accept(data);
          if (value !== undefined) {
            clean();
            resolve(value);
          }
        } catch { fail(); }
      };
      const timer = setTimeout(() => {
        const value = timeout();
        if (value === undefined) { fail(); return; }
        clean();
        this.dispose();
        resolve(value);
      }, ms);
      worker.addEventListener('message', onMessage);
      worker.addEventListener('error', fail);
      worker.addEventListener('messageerror', fail);
      signal.addEventListener('abort', fail, { once: true });
      if (signal.aborted) { fail(); return; }
      try { send?.(); } catch { fail(); }
    });
  }

  async load({ signal }: RunContext): Promise<void> {
    signal.throwIfAborted();
    if (this.worker && this.ready) return;
    const worker = this.worker = new Worker(this.url, { type: 'module' });
    await this.receive(worker, signal, 30_000, data => {
      if (!data || typeof data !== 'object' || !('status' in data)) return;
      if (data.status === 'load-error') throw new Error('Could not initialize the operation.');
      if (data.status === 'ready') return true;
    }, () => undefined);
    this.ready = true;
  }

  async run(input: TextOperationInput, { id, signal }: RunContext): Promise<TextOperationResult> {
    const worker = this.worker;
    if (!worker || !this.ready) throw new Error('The operation worker is unavailable.');
    return this.receive<TextOperationResult>(worker, signal, 2_000, data => {
      if (!data || typeof data !== 'object' || !('id' in data) || data.id !== id) return;
      if (!('result' in data) || !data.result || typeof data.result !== 'object' || !('status' in data.result)) {
        throw new Error('Invalid operation result.');
      }
      const result = data.result;
      if (result.status === 'ok' && 'output' in result && typeof result.output === 'string' && result.output.length <= 196608)
        return { status: 'ok', output: result.output };
      if (result.status === 'invalid' || result.status === 'limit' || result.status === 'error')
        return { status: result.status };
      throw new Error('Invalid operation result.');
    }, () => ({ status: 'timeout' }), () => worker.postMessage({ id, ...input }));
  }

  dispose(): void {
    this.worker?.terminate();
    this.worker = undefined;
    this.ready = false;
  }
}

/** Run fixed text operations in a module worker without evaluating user source. */
export function createTextOperationRunner(url: URL) {
  let pending: { complete: (result: TextOperationResult) => void; started: boolean } | undefined;
  const controller = new RunController(new TextOperationAdapter(url), state => {
    if (!pending || state.status === 'idle' || state.status === 'loading') return;
    if (state.status === 'running') { pending.started = true; return; }
    const current = pending;
    pending = undefined;
    current.complete(state.status === 'succeeded' ? state.result : {
      status: state.status === 'cancelled' ? 'canceled' : current.started ? 'error' : 'load-error',
    });
  });
  return (operation: string, text: string, signal?: AbortSignal): Promise<TextOperationResult> => {
    if (signal?.aborted) return Promise.resolve({ status: 'canceled' });
    controller.cancel();
    return new Promise(resolve => {
      const cancel = () => controller.cancel();
      pending = {
        started: false,
        complete(result) {
          signal?.removeEventListener('abort', cancel);
          resolve(result);
        },
      };
      signal?.addEventListener('abort', cancel, { once: true });
      void controller.start(() => ({ operation, text }));
    });
  };
}
