import type { RunContext, RunnerAdapter } from "../../../src/runner.js";

export interface TypeCheckResult {
  diagnostics: { line: number; column: number; message: string }[];
  truncated: boolean;
}

export interface WasmTransfer {
  encodedBytes: number | null;
  decodedBytes: number | null;
  transferBytes: number | null;
}

interface Session {
  id: number;
  worker: Worker;
  signal: AbortSignal;
  abort(): void;
  ready: boolean;
  timer?: ReturnType<typeof setTimeout>;
  loaded?: () => void;
  resolve?: (result: TypeCheckResult) => void;
  reject?: (reason: Error) => void;
}

export class GoTypeCheckAdapter implements RunnerAdapter<string, TypeCheckResult> {
  private active?: Session;
  wasmTransfer: WasmTransfer = { encodedBytes: null, decodedBytes: null, transferBytes: null };

  constructor(
    private readonly workerUrl = new URL("../../../../prototype/browser-go/typecheck/worker.mjs", import.meta.url),
    private readonly createWorker = (url: URL) => new Worker(url, { type: "module" }),
    private readonly deadlines = { loadMs: 15_000, checkMs: 10_000 },
  ) {}

  private finish(session: Session, error?: Error, result?: TypeCheckResult): void {
    if (this.active !== session) return;
    this.active = undefined;
    clearTimeout(session.timer);
    session.signal.removeEventListener("abort", session.abort);
    session.worker.onmessage = null;
    session.worker.onerror = null;
    session.worker.onmessageerror = null;
    session.worker.terminate();
    if (error) session.reject?.(error);
    else if (result) session.resolve?.(result);
  }

  load(context: RunContext): Promise<void> {
    context.signal.throwIfAborted();
    this.dispose();
    this.wasmTransfer = { encodedBytes: null, decodedBytes: null, transferBytes: null };
    return new Promise((resolve, reject) => {
      const worker = this.createWorker(this.workerUrl);
      const session: Session = {
        id: context.id, worker, signal: context.signal, ready: false,
        loaded: resolve, reject,
        abort: () => this.finish(session, new Error("Type checking cancelled.")),
      };
      this.active = session;
      context.signal.addEventListener("abort", session.abort, { once: true });
      session.timer = setTimeout(() => this.finish(session, new Error("The Go type checker took too long to load. Try again.")), this.deadlines.loadMs);
      worker.onerror = () => this.finish(session, new Error("The Go type checker could not start. Try again."));
      worker.onmessageerror = () => this.finish(session, new Error("The Go type checker returned an unreadable message."));
      worker.onmessage = ({ data }) => {
        if (this.active !== session) return;
        if (typeof data?.failure === "string") { this.finish(session, new Error(data.failure)); return; }
        if (data?.ready === true && !session.ready) {
          const bytes = (value: unknown) => typeof value === "number" && Number.isFinite(value) && value > 0 && value <= 1_000_000_000 ? value : null;
          this.wasmTransfer = {
            encodedBytes: bytes(data.wasmTransfer?.encodedBytes),
            decodedBytes: bytes(data.wasmTransfer?.decodedBytes),
            transferBytes: bytes(data.wasmTransfer?.transferBytes),
          };
          session.ready = true;
          clearTimeout(session.timer);
          session.reject = undefined;
          session.loaded?.();
          session.loaded = undefined;
          return;
        }
        if (session.resolve && typeof data?.result?.failure === "string") {
          this.finish(session, new Error(data.result.failure)); return;
        }
        const result = data?.result;
        if (session.resolve && result && typeof result.truncated === "boolean" &&
            Array.isArray(result.diagnostics) && result.diagnostics.length <= 20 &&
            result.diagnostics.every((d: TypeCheckResult["diagnostics"][number]) =>
              Number.isInteger(d?.line) && d.line > 0 && d.line <= 8193 &&
              Number.isInteger(d?.column) && d.column > 0 && d.column <= 8193 &&
              typeof d?.message === "string" && Array.from(d.message).length <= 512)) {
          this.finish(session, undefined, result);
        } else this.finish(session, new Error("The Go type checker returned an invalid result."));
      };
    });
  }

  run(input: string, context: RunContext): Promise<TypeCheckResult> {
    context.signal.throwIfAborted();
    if (new TextEncoder().encode(input).length > 8192) {
      this.dispose();
      return Promise.reject(new Error("Use at most 8 KiB of Go source."));
    }
    const session = this.active;
    if (!session?.ready || session.id !== context.id || session.signal !== context.signal) {
      return Promise.reject(new Error("Load the Go type checker before checking source."));
    }
    return new Promise((resolve, reject) => {
      session.resolve = resolve;
      session.reject = reject;
      session.timer = setTimeout(() => this.finish(session, new Error("Go type checking exceeded 10 seconds. Simplify the source and retry.")), this.deadlines.checkMs);
      try { session.worker.postMessage({ source: input }); }
      catch { this.finish(session, new Error("Could not send source to the Go type checker.")); }
    });
  }

  dispose(): void {
    if (this.active) this.finish(this.active, new Error("The Go type checker was disposed."));
  }
}
