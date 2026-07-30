import { Toaster } from "@/components/ui/toaster"
import { QueryClientProvider } from '@tanstack/react-query'
import { queryClientInstance } from '@/lib/query-client'
import { BrowserRouter as Router, Route, Routes } from 'react-router-dom';
import PageNotFound from './lib/PageNotFound';
import { AuthProvider, useAuth } from '@/lib/AuthContext';
import UserNotRegisteredError from '@/components/UserNotRegisteredError';
import ScrollToTop from './components/ScrollToTop';
import Layout from '@/components/Layout';
import Home from '@/pages/Home';
import Dashboard from '@/pages/Dashboard';
import Reports from '@/pages/Reports';
import Integracoes from '@/pages/Integracoes';
import Usuarios from '@/pages/Usuarios';
import Settings from '@/pages/Settings';
import Avaliacoes from '@/pages/Avaliacoes';
import NewReview from '@/pages/NewReview';
import ClientLayout from '@/components/client/ClientLayout';
import ClientOverview from '@/pages/ClientOverview';
import ClientChannels from '@/pages/ClientChannels';
import ChannelDetail from '@/pages/ChannelDetail';
import ClientIntegrations from '@/pages/ClientIntegrations';
import ClientAutomations from '@/pages/ClientAutomations';

const AuthenticatedApp = () => {
  const { isLoadingAuth, isLoadingPublicSettings, authError, navigateToLogin } = useAuth();

  if (isLoadingPublicSettings || isLoadingAuth) {
    return (
      <div className="fixed inset-0 flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-slate-200 border-t-slate-800 rounded-full animate-spin"></div>
      </div>
    );
  }

  if (authError) {
    if (authError.type === 'user_not_registered') {
      return <UserNotRegisteredError />;
    } else if (authError.type === 'auth_required') {
      navigateToLogin();
      return null;
    }
  }

  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<Home />} />
        <Route path="/clients" element={<Dashboard />} />
        <Route path="/dashboard" element={<Reports />} />
        <Route path="/integrations" element={<Integracoes />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="/usuarios" element={<Usuarios />} />
        <Route path="/avaliacoes" element={<Avaliacoes />} />
        <Route path="/client/:id" element={<ClientLayout />}>
          <Route index element={<ClientOverview />} />
          <Route path="channels" element={<ClientChannels />} />
          <Route path="channels/:channelId" element={<ChannelDetail />} />
          <Route path="integrations" element={<ClientIntegrations />} />
          <Route path="automations" element={<ClientAutomations />} />
        </Route>
        <Route path="/client/:id/reviews/new" element={<NewReview />} />
      </Route>
      <Route path="*" element={<PageNotFound />} />
    </Routes>
  );
};


function App() {

  return (
    <AuthProvider>
      <QueryClientProvider client={queryClientInstance}>
        <Router>
          <ScrollToTop />
          <AuthenticatedApp />
        </Router>
        <Toaster />
      </QueryClientProvider>
    </AuthProvider>
  )
}

export default App