import { reactive } from 'vue';
import { EngineLoadingProgress } from './Engine';

export const loading = reactive({ visible: false, message: '', percent: 0, isProgress: false });

let countdown: ReturnType<typeof setInterval> | undefined;
let countdownEnd: ReturnType<typeof setTimeout> | undefined;

const stopCountdown = () => {
  clearInterval(countdown);
  clearTimeout(countdownEnd);
};

export const hideLoading = () => {
  stopCountdown();
  loading.visible = false;
};

export const unlockPage = () => {
  if (!loading.isProgress) hideLoading();
};

export const updateLoadingProgress = (progress?: EngineLoadingProgress) => {
  stopCountdown();
  loading.visible = true;
  loading.message = progress?.message ?? loading.message;
  loading.percent = progress?.progress ?? 0;
  loading.isProgress = true;
};

export const showLoading = (seconds?: number | null, flag?: string | EngineLoadingProgress) => {
  updateLoadingProgress(flag instanceof EngineLoadingProgress ? flag : new EngineLoadingProgress(0, ''));
  loading.isProgress = flag instanceof EngineLoadingProgress;
  if (loading.isProgress || !seconds) return;

  countdown = setInterval(() => {
    if (++loading.percent < 100) return;
    clearInterval(countdown);
    if (flag !== 'waiting') countdownEnd = setTimeout(hideLoading, 1000);
  }, seconds * 10);
};
