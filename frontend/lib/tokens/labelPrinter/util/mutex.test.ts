import { describe, expect, it, vi } from "vitest";
import { Mutex } from "./mutex";

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

describe("Mutex", () => {
  it("runs queued tasks one at a time, in order", async () => {
    const mutex = new Mutex();
    const order: number[] = [];

    const t1 = mutex.runExclusive(async () => {
      await delay(20);
      order.push(1);
    });
    const t2 = mutex.runExclusive(async () => {
      order.push(2);
    });
    const t3 = mutex.runExclusive(async () => {
      order.push(3);
    });

    await Promise.all([t1, t2, t3]);
    expect(order).toEqual([1, 2, 3]);
  });

  it("propagates a task's rejection to its own caller", async () => {
    const mutex = new Mutex();
    await expect(
      mutex.runExclusive(async () => {
        throw new Error("boom");
      }),
    ).rejects.toThrow("boom");
  });

  it("does not let one failed task block tasks queued after it", async () => {
    const mutex = new Mutex();
    const failing = mutex.runExclusive(async () => {
      throw new Error("boom");
    });
    const next = mutex.runExclusive(async () => "ok");

    await expect(failing).rejects.toThrow("boom");
    await expect(next).resolves.toBe("ok");
  });

  it("runs tasks queued after a slow task only once it settles", async () => {
    const mutex = new Mutex();
    const fn = vi.fn(async () => "done");

    const slow = mutex.runExclusive(async () => {
      await delay(30);
      return "slow";
    });
    const fast = mutex.runExclusive(fn);

    expect(fn).not.toHaveBeenCalled();
    await slow;
    await fast;
    expect(fn).toHaveBeenCalledTimes(1);
  });
});
