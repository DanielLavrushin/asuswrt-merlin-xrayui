import { EngineLoadingProgress } from './Engine';
import { hideLoading, loading, showLoading, unlockPage, updateLoadingProgress } from './Loading';

describe('loading overlay state', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => {
    hideLoading();
    jest.useRealTimers();
  });

  it('counts down a known delay and hides itself', () => {
    showLoading(2);
    expect(loading).toMatchObject({ visible: true, percent: 0 });
    jest.advanceTimersByTime(1000);
    expect(loading.percent).toBe(50);
    jest.advanceTimersByTime(2000);
    expect(loading).toMatchObject({ visible: false, percent: 100 });
  });

  it('stays until it is hidden when the delay is unknown', () => {
    showLoading();
    jest.advanceTimersByTime(60000);
    expect(loading.visible).toBe(true);
    hideLoading();
    expect(loading.visible).toBe(false);
  });

  it('unlocks a page that a firmware menu locked, but not one that waits for the router', () => {
    showLoading(null, new EngineLoadingProgress());
    unlockPage();
    expect(loading.visible).toBe(true);
    updateLoadingProgress(new EngineLoadingProgress(40, 'Restarting'));
    unlockPage();
    expect(loading.visible).toBe(true);
    hideLoading();
    showLoading();
    unlockPage();
    expect(loading.visible).toBe(false);
  });

  it('follows the progress of the router instead of the countdown', () => {
    showLoading(6);
    updateLoadingProgress(new EngineLoadingProgress(40, 'Restarting'));
    jest.advanceTimersByTime(60000);
    expect(loading).toMatchObject({ visible: true, percent: 40, message: 'Restarting' });
    updateLoadingProgress({ progress: 70 } as EngineLoadingProgress);
    expect(loading).toMatchObject({ percent: 70, message: 'Restarting' });
  });
});
