import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { base44 } from '@/api/base44Client';
import { useAuth } from '@/lib/AuthContext';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ArrowLeft, Save, Trash2 } from 'lucide-react';
import { useToast } from '@/components/ui/use-toast';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import GeneralTab from '@/components/business/settings/GeneralTab';
import TemplatesTab from '@/components/business/settings/TemplatesTab';
import NotificationsTab from '@/components/business/settings/NotificationsTab';
import ReviewsTab from '@/components/business/settings/ReviewsTab';

export default function BusinessSettings() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { toast } = useToast();
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const [business, setBusiness] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [activeTab, setActiveTab] = useState('geral');

  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const tab = urlParams.get('tab');
    if (tab) setActiveTab(tab);
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const biz = await base44.entities.BusinessProfile.get(id);
        if (!isAdmin && biz.assigned_user_id !== user?.id) {
          navigate('/');
          return;
        }
        setBusiness(biz);
      } catch (e) {
        console.error(e);
      }
      setLoading(false);
    })();
  }, [id, isAdmin, user, navigate]);

  const update = (field, value) => setBusiness((prev) => ({ ...prev, [field]: value }));

  const handleSave = async () => {
    setSaving(true);
    try {
      const { id: _id, created_date, updated_date, created_by_id, ...data } = business;
      data.notification_numbers = (data.notification_numbers || []).filter(n => n && n.trim());
      await base44.entities.BusinessProfile.update(id, data);
      toast({ title: 'Configurações salvas', description: 'As alterações foram salvas com sucesso.' });
    } catch (e) {
      toast({ title: 'Erro ao salvar', description: e.message, variant: 'destructive' });
    }
    setSaving(false);
  };

  const handleDelete = async () => {
    try {
      await base44.entities.Review.deleteMany({ business_id: id });
      await base44.entities.BusinessProfile.delete(id);
      toast({ title: 'Negócio excluído', description: `${business.name} foi removido.` });
      navigate('/negocios');
    } catch (e) {
      toast({ title: 'Erro ao excluir', description: e.message, variant: 'destructive' });
    }
  };

  if (loading) {
    return <div className="py-12 text-center text-muted-foreground">Carregando configurações...</div>;
  }
  if (!business) {
    return (
      <div className="py-12 text-center">
        <p className="text-muted-foreground mb-4">Negócio não encontrado.</p>
        <Button onClick={() => navigate('/')}>Voltar ao Dashboard</Button>
      </div>
    );
  }

  return (
    <div>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={() => navigate('/')} className="shrink-0">
            <ArrowLeft className="w-4 h-4" />
          </Button>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">{business.name}</h1>
            <p className="text-muted-foreground text-sm">Configurações do negócio</p>
          </div>
        </div>
        <div className="flex gap-2 sm:shrink-0">
          {isAdmin && <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="destructive" size="icon">
                <Trash2 className="w-4 h-4" />
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Excluir negócio?</AlertDialogTitle>
                <AlertDialogDescription>
                  Esta ação não pode ser desfeita. O negócio "{business.name}" e todas as suas avaliações serão removidos permanentemente.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancelar</AlertDialogCancel>
                <AlertDialogAction onClick={handleDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">Excluir</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>}
          <Button onClick={handleSave} disabled={saving}>
            <Save className="w-4 h-4 mr-2" /> {saving ? 'Salvando...' : 'Salvar Configurações'}
          </Button>
        </div>
      </div>

      <Card className="p-6">
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList className="grid w-full grid-cols-2 sm:grid-cols-5 mb-6">
            <TabsTrigger value="geral">Geral</TabsTrigger>
            <TabsTrigger value="positivos">Positivos</TabsTrigger>
            <TabsTrigger value="negativos">Negativos</TabsTrigger>
            <TabsTrigger value="notificacoes">Notificações</TabsTrigger>
            <TabsTrigger value="avaliacoes">Avaliações</TabsTrigger>
          </TabsList>
          <TabsContent value="geral"><GeneralTab business={business} update={update} isAdmin={isAdmin} /></TabsContent>
          <TabsContent value="positivos"><TemplatesTab business={business} update={update} sentiment="positive" /></TabsContent>
          <TabsContent value="negativos"><TemplatesTab business={business} update={update} sentiment="negative" /></TabsContent>
          <TabsContent value="notificacoes"><NotificationsTab business={business} update={update} isAdmin={isAdmin} /></TabsContent>
          <TabsContent value="avaliacoes"><ReviewsTab businessId={id} /></TabsContent>
        </Tabs>
      </Card>
    </div>
  );
}