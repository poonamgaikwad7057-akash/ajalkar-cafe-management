import React, { Suspense, lazy } from 'react';
import { BrowserRouter } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { SuperAdminAuthProvider } from './context/SuperAdminAuthContext';
import { IndustryProvider } from './context/IndustryContext';
import { ToastProvider } from './context/ToastContext';
import { ErrorBoundary } from './common/ErrorBoundary';

const AppRoutes = lazy(() =>
  import('./routes/AppRoutes').then((m) => ({ default: m.AppRoutes }))
);
const CustomerQrOrderPage = lazy(() =>
  import('./cafe/CustomerQrOrderPage').then((m) => ({ default: m.CustomerQrOrderPage }))
);

const QrFastFallback: React.FC = () => (
  <div
    style={{
      minHeight: '100dvh',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      background: '#FFFBF7',
      color: '#8B4513',
      fontFamily: 'Inter, system-ui, sans-serif',
      fontWeight: 700,
      fontSize: '0.95rem',
    }}
  >
    Loading menu...
  </div>
);

export const App: React.FC = () => {
  const isPublicQrRoute =
    typeof window !== 'undefined' &&
    (window.location.pathname === '/qr-order' ||
      window.location.pathname.startsWith('/qr-order/') ||
      window.location.pathname === '/order' ||
      window.location.pathname.startsWith('/order/'));

  if (isPublicQrRoute) {
    return (
      <ErrorBoundary>
        <BrowserRouter>
          <Suspense fallback={<QrFastFallback />}>
            <CustomerQrOrderPage />
          </Suspense>
        </BrowserRouter>
      </ErrorBoundary>
    );
  }

  return (
    <ErrorBoundary>
      <BrowserRouter>
        <ToastProvider>
          <AuthProvider>
            <SuperAdminAuthProvider>
              <IndustryProvider>
                <Suspense fallback={<QrFastFallback />}>
                  <AppRoutes />
                </Suspense>
              </IndustryProvider>
            </SuperAdminAuthProvider>
          </AuthProvider>
        </ToastProvider>
      </BrowserRouter>
    </ErrorBoundary>
  );
};

export default App;
