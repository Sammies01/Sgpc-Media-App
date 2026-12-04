import {createRoot} from 'react-dom/client';
import {registerSW} from 'virtual:pwa-register';
import App from './App.tsx';
import {ErrorBoundary} from './components/ErrorBoundary.tsx';
import {MemberAuthProvider} from './hooks/useMemberAuth.tsx';
import './index.css';

registerSW({immediate: true});

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <MemberAuthProvider>
      <App />
    </MemberAuthProvider>
  </ErrorBoundary>,
);
