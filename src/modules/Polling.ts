export interface Poller {
  start(): void;
  stop(): void;
}

export function createPoller(task: () => Promise<void> | void, intervalMs: number): Poller {
  let handle: number | undefined;
  let run: symbol | undefined;

  const tick = async (current: symbol) => {
    try {
      await task();
    } catch (error) {
      console.error('Polling error:', error);
    }
    if (run === current) {
      handle = window.setTimeout(tick, intervalMs, current);
    }
  };

  return {
    start() {
      if (run) return;
      run = Symbol();
      tick(run);
    },
    stop() {
      run = undefined;
      clearTimeout(handle);
    }
  };
}
