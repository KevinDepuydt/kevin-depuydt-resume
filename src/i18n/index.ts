import i18n from 'i18next';

import enUi from 'i18n/ui/en.json';
import frUi from 'i18n/ui/fr.json';

i18n.init({
  resources: {
    en: { translation: enUi },
    fr: { translation: frUi },
  },
  lng: 'fr',
  supportedLngs: ['en', 'fr'],
  fallbackLng: 'fr',
  initImmediate: false,
  interpolation: {
    escapeValue: false,
  },
});

export default i18n;
