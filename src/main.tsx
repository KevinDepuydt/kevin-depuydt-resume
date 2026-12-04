import React from 'react';
import ReactDOM from 'react-dom/client';
import 'i18n';
import App from 'App';
import 'index.css';

// Ask the browser not to evict IndexedDB under storage pressure; the answer does not matter.
navigator.storage?.persist?.().catch(() => undefined);

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
