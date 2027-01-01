import React, { useEffect, useRef, useState } from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './style.css';

function PwaUpdatePrompt() {
  const [waitingWorker, setWaitingWorker] = useState<ServiceWorker | null>(null);
  const [updating, setUpdating] = useState(false);
  const updateRequested = useRef(false);

  useEffect(() => {
    if (!('serviceWorker' in navigator) || !import.meta.env.PROD) return;

    let registration: ServiceWorkerRegistration | undefined;
    let intervalId: number | undefined;

    const handleControllerChange = () => {
      if (updateRequested.current) window.location.reload();
    };

    const checkForUpdate = () => {
      if (document.visibilityState === 'visible') {
        void registration?.update().catch(() => undefined);
      }
    };

    const handleUpdateFound = () => {
      const installing = registration?.installing;
      if (!installing) return;
      installing.addEventListener('statechange', () => {
        if (installing.state === 'installed' && navigator.serviceWorker.controller) {
          setWaitingWorker(installing);
        }
      });
    };

    navigator.serviceWorker.addEventListener('controllerchange', handleControllerChange);

    void navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`, { updateViaCache: 'none' })
      .then((value) => {
        registration = value;
        if (value.waiting && navigator.serviceWorker.controller) setWaitingWorker(value.waiting);
        value.addEventListener('updatefound', handleUpdateFound);
        checkForUpdate();
        window.addEventListener('focus', checkForUpdate);
        document.addEventListener('visibilitychange', checkForUpdate);
        intervalId = window.setInterval(checkForUpdate, 60 * 60 * 1000);
      })
      .catch(() => undefined);

    return () => {
      navigator.serviceWorker.removeEventListener('controllerchange', handleControllerChange);
      registration?.removeEventListener('updatefound', handleUpdateFound);
      window.removeEventListener('focus', checkForUpdate);
      document.removeEventListener('visibilitychange', checkForUpdate);
      if (intervalId !== undefined) window.clearInterval(intervalId);
    };
  }, []);

  if (!waitingWorker) return null;

  return (
    <aside
      role="status"
      aria-live="polite"
      style={{
        position: 'fixed',
        right: 16,
        bottom: 16,
        zIndex: 2147483000,
        width: 'min(390px, calc(100vw - 32px))',
        boxSizing: 'border-box',
        padding: 18,
        color: '#f8fafc',
        background: '#081a32',
        border: '1px solid rgba(34, 211, 238, 0.55)',
        borderRadius: 16,
        boxShadow: '0 18px 48px rgba(0, 0, 0, 0.38)',
        fontFamily: 'system-ui, sans-serif',
      }}
    >
      <div style={{ fontSize: 15, fontWeight: 800, marginBottom: 6 }}>Atualização disponível</div>
      <p style={{ fontSize: 13, lineHeight: 1.5, color: '#cbd5e1', margin: '0 0 14px' }}>
        Uma nova versão do aplicativo foi baixada. Atualize agora para aplicar as melhorias.
      </p>
      <button
        type="button"
        disabled={updating}
        onClick={() => {
          updateRequested.current = true;
          setUpdating(true);
          waitingWorker.postMessage({ type: 'SKIP_WAITING' });
        }}
        style={{
          width: '100%',
          minHeight: 42,
          padding: '10px 14px',
          color: '#05202a',
          background: '#67e8f9',
          border: 0,
          borderRadius: 10,
          fontWeight: 800,
          cursor: updating ? 'wait' : 'pointer',
          opacity: updating ? 0.7 : 1,
        }}
      >
        {updating ? 'Atualizando…' : 'Atualizar agora'}
      </button>
    </aside>
  );
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <>
      <App />
      <PwaUpdatePrompt />
    </>
  </React.StrictMode>,
);
