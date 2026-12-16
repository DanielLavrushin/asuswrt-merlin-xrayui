import { createPoller } from './Polling';

describe('createPoller', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  const slowTask = () => jest.fn(() => new Promise<void>((resolve) => setTimeout(resolve, 2000)));

  it('waits for the task before it counts the interval, and stops', async () => {
    const task = slowTask();
    const poller = createPoller(task, 10000);
    poller.start();
    await jest.advanceTimersByTimeAsync(24500);
    expect(task).toHaveBeenCalledTimes(3);

    poller.stop();
    await jest.advanceTimersByTimeAsync(60000);
    expect(task).toHaveBeenCalledTimes(3);
  });

  it('keeps one chain when it is restarted while a task is still running', async () => {
    const task = slowTask();
    const poller = createPoller(task, 10000);
    poller.start();
    poller.stop();
    poller.start();
    await jest.advanceTimersByTimeAsync(59000);
    expect(task).toHaveBeenCalledTimes(2 + 4);
    poller.stop();
  });

  it('goes on after a task that fails', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const task = jest.fn().mockRejectedValue(new Error('offline'));
    const poller = createPoller(task, 1000);
    poller.start();
    await jest.advanceTimersByTimeAsync(2500);
    expect(task).toHaveBeenCalledTimes(3);
    poller.stop();
  });
});
