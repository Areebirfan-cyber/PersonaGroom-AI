import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { AuthProvider } from './context/AuthContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import './index.css';

// Anti-clickjacking frame-busting guard for unauthorized third-party framing
try {
  if (typeof window !== 'undefined' && window.top && window.top !== window.self) {
    const ancestorOrigin =
      (window.location as any)?.ancestorOrigins?.[0] || document.referrer || '';
    const isTrustedPreviewHost =
      /^https:\/\/([a-z0-9-]+\.)?(google\.com|googleusercontent\.com|aistudio\.google\.com|web\.app|firebaseapp\.com)(:|\/|$)/i.test(
        ancestorOrigin
      ) || window.location.hostname === 'localhost';
    if (!isTrustedPreviewHost) {
      window.top.location.href = window.self.location.href;
    }
  }
} catch {
  // Cross-origin frame access blocked by browser security sandbox
}

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <AuthProvider>
      <App />
    </AuthProvider>
  </ErrorBoundary>
);
