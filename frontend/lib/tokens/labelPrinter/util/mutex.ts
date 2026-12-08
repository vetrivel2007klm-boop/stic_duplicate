/**
 * Minimal FIFO async mutex. Transports use one instance to serialize
 * connect/print/disconnect on a single connection — e.g. Web Serial throws
 * if a second writer is requested on a stream that's still locked by an
 * in-flight write (a double-clicked Print button).
 */
export class Mutex {
  private tail: Promise<void> = Promise.resolve();

  /** Run `fn` once every previously-queued task has settled; returns its result. */
  runExclusive<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.tail.then(fn);
    // Swallow errors here so one failed task doesn't wedge the queue for
    // everything queued after it — callers still observe rejections via the
    // promise `run` returns to them.
    this.tail = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }
}
