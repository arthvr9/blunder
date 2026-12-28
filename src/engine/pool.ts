import { abortError, Engine, type SearchRequest, type SearchResult } from './uci';

type Job = {
  request: SearchRequest;
  signal: AbortSignal | undefined;
  resolve: (result: SearchResult) => void;
  reject: (error: unknown) => void;
};

/** Fila FIFO sobre até `size` engines, criadas só quando há trabalho. */
export class Pool {
  private idle: Engine[] = [];
  private alive = 0;
  private queue: Job[] = [];

  constructor(private readonly size: number) {}

  /** Rejeita no instante do cancelamento; a engine volta ao pool quando a busca de fato para. */
  async run(request: SearchRequest, signal?: AbortSignal): Promise<SearchResult> {
    if (signal?.aborted) throw abortError();
    let cancel = () => {};
    try {
      return await new Promise<SearchResult>((resolve, reject) => {
        const job: Job = { request, signal, resolve, reject };
        cancel = () => {
          this.queue = this.queue.filter((queued) => queued !== job);
          reject(abortError());
        };
        signal?.addEventListener('abort', cancel);
        this.queue.push(job);
        this.pump();
      });
    } finally {
      signal?.removeEventListener('abort', cancel);
    }
  }

  private pump() {
    while (this.queue.length > 0 && (this.idle.length > 0 || this.alive < this.size)) {
      const job = this.queue.shift();
      if (job) void this.work(job);
    }
  }

  private async work(job: Job) {
    let engine = this.idle.pop();
    if (!engine) this.alive++;
    try {
      engine ??= new Engine();
      job.resolve(await engine.search(job.request, job.signal));
    } catch (error) {
      job.reject(error);
    }
    if (engine && !engine.failure) this.idle.push(engine);
    else this.alive--;
    this.pump();
  }
}
