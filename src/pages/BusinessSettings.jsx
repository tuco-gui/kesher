import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { base44 } from '@/api/base44Client';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ArrowLeft, Save } from 'lucide-react';
import { useToast } from '@/components/ui/use-toast';
import GeneralTab from '@/components/business/settings/GeneralTab';
import TemplatesTab from '@/components/business/settings/TemplatesTab';
import NotificationsTab from '@/components/business/settings/NotificationsTab';
import ReviewsTab from '@/components/business/settings/ReviewsTab';

export default function BusinessSettings() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { toast } = useToast();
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
        setBusiness(biz);
      } catch (e) {
        console.error(e);
      }
      setLoading(false);
    })();
  }, [id]);

  const update = (field, value) => setBusiness((prev) => ({ ...prev, [field]: value }));

  const handleSave = async () => {
    setSaving(true);
    try {
      const { id: _id, created_date, updated_date, created_by_id, ...data } = business;
      await base44.entities.BusinessProfile.update(id, data);
      toast({ title: 'Configurações salvas', description: 'As alterações foram salvas com sucesso.' });
    } catch (e) {
      toast({ title: 'Erro ao salvar', description: e.message, variant: 'destructive' });
    }
    setSaving(false);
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
        <Button onClick={handleSave} disabled={saving} className="sm:shrink-0">
          <Save className="w-4 h-4 mr-2" /> {saving ? 'Salvando...' : 'Salvar Configurações'}
        </Button>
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
          <TabsContent value="geral"><GeneralTab business={business} update={update} /></TabsContent>
          <TabsContent value="positivos"><TemplatesTab business={business} update={update} sentiment="positive" /></TabsContent>
          <TabsContent value="negativos"><TemplatesTab business={business} update={update} sentiment="negative" /></TabsContent>
          <TabsContent value="notificacoes"><NotificationsTab business={business} update={update} /></TabsContent>
          <TabsContent value="avaliacoes"><ReviewsTab businessId={id} /></TabsContent>
        </Tabs>
      </Card>
    </div>
  );
}