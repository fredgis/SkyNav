import { bootstrap } from '@ms-fabric/workload-client';

declare const __BUILD_TIMESTAMP__: string;
console.log(`[SkyNav] Build: ${__BUILD_TIMESTAMP__}`);

// Handle authentication redirect
const redirectUriPath = '/close';
const url = new URL(window.location.href);
if (url.pathname?.startsWith(redirectUriPath)) {
  if (url?.hash?.includes('error')) {
    console.error('Authentication error:', url.hash);
  }
  window.close();
}

console.log('🚀 Starting SkyNav Agent bootstrap...');

try {
  bootstrap({
    initializeWorker: (params) => {
      console.log('👷 Initializing worker with params:', params);
      return import('./index.worker').then(({ initialize }) => {
        return initialize(params);
      }).catch((err) => {
        console.error('❌ Worker init failed:', err);
      });
    },
    initializeUI: (params) => {
      console.log('🎨 Initializing UI with params:', params);
      return import('./index.ui').then(({ initialize }) => {
        return initialize(params);
      }).catch((err) => {
        console.error('❌ UI init failed:', err);
        const root = document.getElementById('root');
        if (root) {
          root.innerHTML = `<div style="padding:20px;color:red;font-family:monospace"><h2>❌ UI Init Error</h2><pre>${err.message}\n${err.stack}</pre></div>`;
        }
      });
    },
  });
} catch (err: any) {
  console.error('❌ Bootstrap failed:', err);
  document.body.innerHTML = `<div style="padding:20px;color:red"><h2>❌ Bootstrap Error</h2><pre>${err.message}</pre></div>`;
}
