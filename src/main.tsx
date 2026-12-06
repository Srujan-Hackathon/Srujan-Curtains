import { StrictMode, Suspense, lazy } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';

const Stage = lazy(() => import('./stage/Stage').then((m) => ({ default: m.Stage })));
const Remote = lazy(() => import('./remote/Remote').then((m) => ({ default: m.Remote })));

const isRemote = window.location.pathname.startsWith('/admin');

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Suspense
      fallback={
        <div
          className={
            isRemote
              ? 'min-h-dvh bg-remote-bg text-remote-fg flex items-center justify-center p-6 font-mono text-sm'
              : 'min-h-screen bg-curtain-bg text-curtain-fg flex items-center justify-center p-6 font-mono text-sm'
          }
        >
          Loading...
        </div>
      }
    >
      {isRemote ? <Remote /> : <Stage />}
    </Suspense>
  </StrictMode>,
);
