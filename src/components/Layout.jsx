import { useState } from 'react';
import { Outlet, Link, useLocation } from 'react-router-dom';
import { Home, LayoutDashboard, Building2, BarChart3, MessageSquare, Zap, Plug, CreditCard, UserCog, Settings, Menu, X, Activity, ShieldCheck, Users, Contact } from 'lucide-react';
import { useAuth } from '@/lib/AuthContext';

const generalItems = [
  { label: "Início", path: "/", icon: Home },
  { label: "Painel", path: "/painel", icon: LayoutDashboard },
  { label: "Contas", path: "/clients", icon: Building2 },
  { label: "Relatórios", path: "/dashboard", icon: BarChart3 },
];

const engagementItems = [
  { label: "Conversas", path: "/conversas", icon: MessageSquare },
  { label: "CRM", path: "/crm", icon: Contact },
  { label: "Automações", path: "/automations", icon: Zap },
  { label: "Integrações", path: "/integracoes", icon: Plug },
];

const systemItemsAdmin = [
  { label: "Usuários", path: "/users", icon: UserCog },
  { label: "Planos", path: "/planos", icon: CreditCard },
  { label: "Configurações", path: "/settings", icon: Settings },
];

const systemItemsCompany = [
  { label: "Usuários", path: "/company-users", icon: UserCog },
  { label: "Configurações", path: "/settings", icon: Settings },
];

const adminItems = [
  { label: "Monitor", path: "/admin/monitor", icon: Activity },
  { label: "Segurança", path: "/admin/seguranca", icon: ShieldCheck },
];

export default function Layout() {
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user, logout } = useAuth();
  const isAdmin = user?.role === 'admin' && (!user.account_role || user.account_role === 'agency_owner');
  const isCompanyUser = !isAdmin && Array.isArray(user?.company_ids) && user.company_ids.length > 0;

  const general = isCompanyUser ? generalItems.map(item => item.label === 'Contas' ? { ...item, label: 'Negócios' } : item) : generalItems;
  const systemItems = isAdmin ? systemItemsAdmin : systemItemsCompany;
  const groups = [
    { label: 'Geral', items: general },
    { label: 'Engajamento', items: engagementItems },
    { label: 'Sistema', items: systemItems },
    ...(isAdmin ? [{ label: 'Admin', items: adminItems }] : []),
  ];

  const isActive = (path) => path === "/" ? location.pathname === "/" : location.pathname.startsWith(path);

  const sidebarContent = (
    <>
      <div className="p-6 border-b border-sidebar-border">
        <div className="flex items-center gap-3">
          <img
            src="https://media.base44.com/images/public/6a6ab6f7098ed317e27840f1/81aac9708_LOGO_1-1_BRANCO.png"
            alt="KESHER"
            className="w-[103px] h-[103px] object-contain self-center"
          />
          <div className="self-center">
            <p className="text-xs text-sidebar-foreground/50">Hub de automações sociais</p>
          </div>
        </div>
      </div>
      <nav className="flex-1 p-4 space-y-5 overflow-y-auto">
        {groups.map((group) => (
          <div key={group.label}>
            <p className="px-3 mb-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-sidebar-foreground/40">{group.label}</p>
            <div className="space-y-1">
              {group.items.map((item) => (
                <Link
                  key={item.path}
                  to={item.path}
                  onClick={() => setMobileOpen(false)}
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                    isActive(item.path)
                      ? "bg-sidebar-accent text-sidebar-foreground"
                      : "text-sidebar-foreground/60 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground"
                  }`}
                >
                  <item.icon className="w-4 h-4" />
                  {item.label}
                </Link>
              ))}
            </div>
          </div>
        ))}
      </nav>
      <div className="p-4 border-t border-sidebar-border space-y-3">
        <div className="rounded-lg bg-sidebar-accent/50 px-3 py-2">
          <p className="text-xs font-medium text-sidebar-foreground truncate">{user?.full_name || user?.email || 'Usuário'}</p>
          <p className="text-[11px] text-sidebar-foreground/50">{isAdmin ? 'Administrador da agência' : user?.account_role === 'company_admin' ? 'Administrador da empresa' : 'Operador'}</p>
        </div>
        <button onClick={() => logout(true)} className="w-full rounded-lg px-3 py-2 text-left text-xs text-sidebar-foreground/60 hover:bg-red-500/10 hover:text-red-300">Sair da conta</button>
        <p className="text-xs text-sidebar-foreground/40">By Figueira Marketing</p>
      </div>
    </>
  );

  return (
    <div className="min-h-screen bg-background">
      <aside className="hidden md:flex fixed left-0 top-0 bottom-0 w-64 bg-sidebar flex-col z-40">
        {sidebarContent}
      </aside>

      <header className="md:hidden fixed top-0 left-0 right-0 h-14 bg-sidebar text-sidebar-foreground z-50 flex items-center justify-between px-4">
        <div className="flex items-center gap-2">
          <img
            src="https://media.base44.com/images/public/6a6ab6f7098ed317e27840f1/81aac9708_LOGO_1-1_BRANCO.png"
            alt="KESHER"
            className="w-7 h-7 object-contain"
          />
          <span className="font-bold text-sm">Kesher</span>
        </div>
        <button onClick={() => setMobileOpen(!mobileOpen)} className="p-1">
          {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </header>

      {mobileOpen && (
        <div className="md:hidden fixed inset-0 z-40">
          <div className="absolute inset-0 bg-black/50" onClick={() => setMobileOpen(false)} />
          <aside className="absolute left-0 top-0 bottom-0 w-64 bg-sidebar flex-col flex">{sidebarContent}</aside>
        </div>
      )}

      <main className="md:ml-64 pt-14 md:pt-0 min-h-screen">
        <div className="p-4 md:p-8 max-w-7xl mx-auto">
          <Outlet />
        </div>
      </main>
    </div>
  );
}