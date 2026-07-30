import { useAuth } from '@/lib/AuthContext';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { base44 } from '@/api/base44Client';
import { User, Shield, LogOut } from 'lucide-react';

export default function Settings() {
  const { user } = useAuth();
  return (
    <div>
      <h1 className="text-2xl font-bold tracking-tight mb-1">Configurações</h1>
      <p className="text-muted-foreground mb-6">Preferências da conta</p>
      <Card className="p-6 max-w-md">
        <div className="flex items-center gap-3 mb-4">
          <div className="p-2.5 bg-primary/10 rounded-xl"><User className="w-5 h-5 text-primary" /></div>
          <div><p className="font-semibold">{user?.full_name || user?.email}</p><p className="text-sm text-muted-foreground">{user?.email}</p></div>
        </div>
        <div className="flex items-center gap-2 text-sm text-muted-foreground mb-4"><Shield className="w-4 h-4" /> Perfil: {user?.role === 'admin' ? 'Administrador' : 'Usuário'}</div>
        <Button variant="outline" onClick={() => base44.auth.logout()}><LogOut className="w-4 h-4 mr-2" /> Sair</Button>
      </Card>
    </div>
  );
}