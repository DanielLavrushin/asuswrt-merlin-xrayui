/* eslint-disable @typescript-eslint/no-unsafe-assignment */

import { createApp } from 'vue';
import { createI18n } from 'vue-i18n';
import 'reflect-metadata';

import App from './App.vue';
import { hideLoading, showLoading, updateLoadingProgress } from './modules/Loading';
import { followRows } from './modules/RowLabels';
import { followSkin } from './modules/Skin';
import { followFrame } from './modules/View';

import en from './translations/en.json';
import de from './translations/de.json';
import ru from './translations/ru.json';
import uk from './translations/uk.json';
import cn from './translations/cn.json';

Object.assign(window, { showLoading, hideLoading, updateLoadingProgress });

document.addEventListener('DOMContentLoaded', () => {
  followSkin();
  followFrame();
  followRows();

  const currentLanguage = (window.xray.router.language || 'en').toLowerCase();

  const i18n = createI18n({
    locale: currentLanguage,
    globalInjection: true,
    fallbackLocale: 'en',
    legacy: false,
    warnHtmlMessage: false,
    messages: {
      en,
      de,
      ru,
      uk,
      cn
    }
  });

  createApp(App).use(i18n).mount('#xrayui-app');
});
