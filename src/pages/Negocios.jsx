import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { base44 } from '@/api/base44Client';
import { useAuth } from '@/lib/AuthContext';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Plus, Settings, Star, Trash2 } from 'lucide-react';
import StatusBadge from '@/components/business/StatusBadge';
import BusinessFormDialog from '@/components/business/BusinessFormDialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { useToast } from '@/components/ui/use-toast';

export default function Negocios() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const [businesses, setBusinesses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const { toast } = useToast();

  const load = async () => {
    setLoading(true);
    try {
      const biz = await base44.entities.BusinessProfile.list('-created_date', 200);
      setBusinesses(isAdmin ? biz : biz.filter(b => b.assigned_user_id === user?.id));
    } catch (e) {
      console.error(e);
    }
    setLoading(false);
  };

  useEffect(() => { if (user) load(); }, [user]);

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await base44.entities.Review.deleteMany({ business_id: deleteTarget.id });
      await base44.entities.BusinessProfile.delete(deleteTarget.id);
      toast({ title: 'Negócio excluído', description: `${deleteTarget.name} foi removido.` });
      setDeleteTarget(null);
      load();
    } catch (e) {
      toast({ title: 'Erro ao excluir', description: e.message, variant: 'destructive' });
    }
    setDeleting(false);
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Negócios</h1>
          <p className="text-muted-foreground mt-1">Gerencie todos os negócios cadastrados</p>
        </div>
        {isAdmin && <Button onClick={() => setDialogOpen(true)}>
          <Plus className="w-4 h-4 mr-2" /> Novo Negócio
        </Button>}
      </div>

      {loading ? (
        <div className="py-12 text-center text-muted-foreground">Carregando...</div>
      ) : businesses.length === 0 ? (
        <Card className="p-12 text-center text-muted-foreground">
          <p>Nenhum negócio {isAdmin ? 'cadastrado' : 'atribuído a você'}.</p>
          {isAdmin && <p className="text-sm mt-1">Clique em "Novo Negócio" para começar.</p>}
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {businesses.map((b) => (
            <Card key={b.id} className="p-5 flex flex-col">
              <div className="flex items-start justify-between mb-3">
                <h3 className="font-semibold pr-2">{b.name}</h3>
                <StatusBadge status={b.status} />
              </div>
              <div className="text-sm text-muted-foreground space-y-1 mb-4 flex-1">
                {b.google_location_id && <p className="truncate">📍 {b.google_location_id}</p>}
                <p>🎨 Tom: {b.response_tone || '—'}</p>
                <p>🌐 {b.language || 'pt-BR'}</p>
              </div>
              <div className="flex gap-2">
                <Button asChild variant="outline" size="sm" className="flex-1">
                  <Link to={`/business/${b.id}/settings`}>
                    <Settings className="w-3.5 h-3.5 mr-1.5" /> Configurar
                  </Link>
                </Button>
                <Button asChild variant="ghost" size="sm">
                  <Link to={`/business/${b.id}/reviews/new`}>
                    <Star className="w-3.5 h-3.5" />
                  </Link>
                </Button>
                {isAdmin && <Button variant="ghost" size="sm" className="text-destructive hover:text-destructive" onClick={() => setDeleteTarget(b)}>
                  <Trash2 className="w-3.5 h-3.5" />
                </Button>}
              </div>
            </Card>
          ))}
        </div>
      )}

      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir negócio?</AlertDialogTitle>
            <AlertDialogDescription>
              Esta ação não pode ser desfeita. {deleteTarget?.name} e todas as suas avaliações serão removidos permanentemente.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} disabled={deleting} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              {deleting ? 'Excluindo...' : 'Excluir'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <BusinessFormDialog open={dialogOpen} onOpenChange={setDialogOpen} onSaved={load} />
    </div>
  );
}