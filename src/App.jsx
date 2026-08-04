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
import Painel from '@/pages/Painel';
import Automations from '@/pages/Automations';
import Conversas from '@/pages/Conversas';
import Crm from '@/pages/Crm';
import EmBreve from '@/pages/EmBreve';
import Usuarios from '@/pages/Usuarios';
import CompanyUsersPage from '@/pages/CompanyUsersPage';
import Settings from '@/pages/Settings';
import ClientDetail from '@/pages/ClientDetail';
import ChannelDetail from '@/pages/ChannelDetail';
import AutomationEditor from '@/pages/AutomationEditor';
import Login from '@/pages/Login';
import Register from '@/pages/Register';
import PublicHome from '@/pages/PublicHome';

const AuthenticatedApp = () => {
  const { isLoadingAuth, isLoadingPublicSettings, authError, isAuthenticated } = useAuth();

  if (isLoadingPublicSettings || isLoadingAuth) {
    return (
      <div className="fixed inset-0 flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-slate-200 border-t-slate-800 rounded-full animate-spin"></div>
      </div>
    );
  }

  if (!isAuthenticated) {
    if (authError?.type === 'user_not_registered') return <UserNotRegisteredError />;
    return (
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="*" element={<PublicHome />} />
      </Routes>
    );
  }

  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<Home />} />
        <Route path="/painel" element={<Painel />} />
        <Route path="/clients" element={<Dashboard />} />
        <Route path="/dashboard" element={<Reports />} />
        <Route path="/conversas" element={<Conversas />} />
        <Route path="/crm" element={<Crm />} />
        <Route path="/automations" element={<Automations />} />
        <Route path="/integracoes" element={<EmBreve />} />
        <Route path="/planos" element={<EmBreve />} />
        <Route path="/admin/monitor" element={<EmBreve />} />
        <Route path="/admin/seguranca" element={<EmBreve />} />
        <Route path="/users" element={<Usuarios />} />
        <Route path="/company-users" element={<CompanyUsersPage />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="/client/:id" element={<ClientDetail />} />
        <Route path="/client/:id/channels/:channelId" element={<ChannelDetail />} />
        <Route path="/client/:id/automations/:automationId/editor" element={<AutomationEditor />} />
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