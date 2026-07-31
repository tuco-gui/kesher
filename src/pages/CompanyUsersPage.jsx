import { useEffect, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useAuth } from '@/lib/AuthContext';
import CompanyUsersTab from '@/components/client/CompanyUsersTab';

export default function CompanyUsersPage() {
  const { user } = useAuth();
  const [companies, setCompanies] = useState([]);
  const [clientId, setClientId] = useState('');
  useEffect(() => { (async () => { try { const response = await base44.functions.invoke('getAccessibleWorkspace'); const rows = response.data?.clients || []; setCompanies(rows); if (!clientId && rows[0]) setClientId(rows[0].id); } catch (error) { console.error(error); } })(); }, [user?.id, user?.account_role, user?.company_ids?.join(',')]);
  const company = companies.find(c => c.id === clientId);
  if (!companies.length) return <div className="py-12 text-center text-muted-foreground">Nenhuma empresa vinculada a este usuário.</div>;
  return <div><div className="flex items-end justify-between gap-4 mb-6"><div><h1 className="text-2xl font-bold mb-1">Usuários</h1><p className="text-muted-foreground">Membros da empresa selecionada.</p></div><select className="h-10 rounded-md border bg-background px-3 text-sm" value={clientId} onChange={e => setClientId(e.target.value)}>{companies.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div><CompanyUsersTab clientId={clientId} /></div>;
}