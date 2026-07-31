import { useEffect, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useAuth } from '@/lib/AuthContext';
import CompanyUsersTab from '@/components/client/CompanyUsersTab';

export default function CompanyUsersPage() {
  const { user } = useAuth();
  const [clientId, setClientId] = useState(null);
  const [name, setName] = useState('');
  useEffect(() => { (async () => { const id = user?.company_ids?.[0]; if (!id) return; setClientId(id); const c = await base44.entities.Client.get(id); setName(c?.name || 'Empresa'); })(); }, [user?.company_ids?.join(',')]);
  if (!clientId) return <div className="py-12 text-center text-muted-foreground">Nenhuma empresa vinculada a este usuário.</div>;
  return <div><h1 className="text-2xl font-bold mb-1">Usuários</h1><p className="text-muted-foreground mb-6">Membros de {name}</p><CompanyUsersTab clientId={clientId} /></div>;
}