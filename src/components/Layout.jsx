import { useState } from 'react';
import { Outlet, Link, useLocation } from 'react-router-dom';
import { Home, Users, BarChart3, MessageSquare, MessageCircle, Menu, X, Plug, UserCog, Settings } from 'lucide-react';
import { useAuth } from '@/lib/AuthContext';

const baseNavItems = [
  { label: "Início", path: "/", icon: Home },
  { label: "Clientes", path: "/clients", icon: Users },
  { label: "Relatórios", path: "/dashboard", icon: BarChart3 },
  { label: "Avaliações", path: "/avaliacoes", icon: MessageSquare },
];

const adminNavItems = [
  { label: "Integrações", path: "/integrations", icon: Plug },
  { label: "Usuários", path: "/usuarios", icon: UserCog },
  { label: "Configurações", path: "/settings", icon: Settings },
];

export default function Layout() {
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const navItems = isAdmin ? [...baseNavItems, ...adminNavItems] : baseNavItems;

  const isActive = (path) => path === "/" ? location.pathname === "/" : location.pathname.startsWith(path);

  const sidebarContent = (
    <>
      <div className="p-6 border-b border-sidebar-border">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-sidebar-accent rounded-xl">
            <MessageCircle className="w-5 h-5 text-sidebar-foreground" />
          </div>
          <div>
            <h1 className="font-bold text-sm leading-tight text-sidebar-foreground">Review Manager</h1>
            <p className="text-xs text-sidebar-foreground/50">Auto-Reply</p>
          </div>
        </div>
      </div>
      <nav className="flex-1 p-4 space-y-1">
        {navItems.map((item) => (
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
      </nav>
      <div className="p-4 border-t border-sidebar-border">
        <p className="text-xs text-sidebar-foreground/40">Google Business Profile</p>
        <p className="text-xs text-sidebar-foreground/40">Review Auto-Reply Manager</p>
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
          <MessageCircle className="w-5 h-5" />
          <span className="font-bold text-sm">Review Manager</span>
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