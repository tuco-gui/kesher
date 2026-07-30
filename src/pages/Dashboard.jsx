import { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { useAuth } from '@/lib/AuthContext';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Plus } from 'lucide-react';
import ClientCard from '@/components/client/ClientCard';
import ClientFormDialog from '@/components/client/ClientFormDialog';

export default function Dashboard() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const [clients, setClients] = useState([]);
  const [channels, setChannels] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      let cl = await base44.entities.Client.list('-created_date', 200);
      if (!cl || cl.length === 0) {
        try { cl = await base44.entities.Client.filter({}); } catch (e) { cl = []; }
      }
      if (!cl || cl.length === 0) {
        try {
          const response = await fetch('https://solene-41f1f609.base44.app/functions/getActiveClients', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({})
          });
          const data = await response.json();
          cl = data.clients || [];
        } catch (e) { cl = []; }
      }
      const [ch, rev] = await Promise.all([
        base44.entities.Channel.list('-created_date', 200),
        base44.entities.Review.list('-created_date', 200),
      ]);
      const filtered = isAdmin ? cl : cl.filter(c => c.assigned_user_id === user?.id);
      setClients(filtered);
      setChannels(ch);
      setReviews(rev);
    } catch (e) { console.error(e); }
    setLoading(false);
  };

  useEffect(() => { if (user) loadData(); }, [user]);

  const getChannelsForClient = (clientId) => channels.filter(ch => ch.client_id === clientId);
  const getReviewCount = (clientId) => reviews.filter(r => r.client_id === clientId).length;

  return (
    <div>
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Clientes</h1>
          <p className="text-muted-foreground mt-1">Gerencie seus clientes e canais</p>
        </div>
        {isAdmin && <Button onClick={() => setDialogOpen(true)}>
          <Plus className="w-4 h-4 mr-2" /> Novo Cliente
        </Button>}
      </div>

      {loading ? (
        <div className="py-12 text-center text-muted-foreground">Carregando clientes...</div>
      ) : clients.length === 0 ? (
        <Card className="p-12 text-center text-muted-foreground">
          <p>Nenhum cliente {isAdmin ? 'cadastrado' : 'atribuído a você'}.</p>
          {isAdmin && <p className="text-sm mt-1">Clique em "Novo Cliente" para começar.</p>}
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {clients.map(c => (
            <ClientCard key={c.id} client={c} channels={getChannelsForClient(c.id)} reviewCount={getReviewCount(c.id)} />
          ))}
        </div>
      )}

      <ClientFormDialog open={dialogOpen} onOpenChange={setDialogOpen} onSaved={loadData} />
    </div>
  );
}