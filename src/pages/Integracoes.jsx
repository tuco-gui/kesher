import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { base44 } from '@/api/base44Client';
import { useAuth } from '@/lib/AuthContext';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Eye, EyeOff, Plug, Save, Zap } from 'lucide-react';
import { useToast } from '@/components/ui/use-toast';

export default function Integracoes() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();
  const isAdmin = user?.role === 'admin';

  const [settingsId, setSettingsId] = useState(null);
  const [zernioToken, setZernioToken] = useState('');
  const [evolutionKey, setEvolutionKey] = useState('');
  const [showZernio, setShowZernio] = useState(false);
  const [showEvolution, setShowEvolution] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testingZernio, setTestingZernio] = useState(false);
  const [testingEvolution, setTestingEvolution] = useState(false);
  const [testPhone, setTestPhone] = useState('');
  const [zernioResult, setZernioResult] = useState(null);
  const [evolutionResult, setEvolutionResult] = useState(null);

  useEffect(() => {
    if (!isAdmin) { navigate('/'); return; }
    (async () => {
      try {
        const settings = await base44.entities.AppSettings.list(null, 10);
        if (settings.length > 0) {
          setSettingsId(settings[0].id);
          setZernioToken(settings[0].zernio_api_token || '');
          setEvolutionKey(settings[0].evolution_api_key || '');
        }
      } catch (e) { console.error(e); }
      setLoading(false);
    })();
  }, [isAdmin, navigate]);

  const handleSave = async () => {
    setSaving(true);
    try {
      const data = { zernio_api_token: zernioToken, evolution_api_key: evolutionKey };
      if (settingsId) {
        await base44.entities.AppSettings.update(settingsId, data);
      } else {
        const created = await base44.entities.AppSettings.create(data);
        setSettingsId(created.id);
      }
      toast({ title: 'Configurações salvas', description: 'Integrações atualizadas com sucesso.' });
    } catch (e) {
      toast({ title: 'Erro ao salvar', description: e.message, variant: 'destructive' });
    }
    setSaving(false);
  };

  const handleTestZernio = async () => {
    setTestingZernio(true);
    setZernioResult(null);
    try {
      const resp = await base44.functions.invoke('testIntegration', { type: 'zernio', zernio_api_token: zernioToken });
      setZernioResult(resp.data);
    } catch (e) {
      setZernioResult({ success: false, message: e.message });
    }
    setTestingZernio(false);
  };

  const handleTestEvolution = async () => {
    setTestingEvolution(true);
    setEvolutionResult(null);
    try {
      const resp = await base44.functions.invoke('testIntegration', { type: 'evolution', evolution_api_key: evolutionKey, phone_number: testPhone });
      setEvolutionResult(resp.data);
    } catch (e) {
      setEvolutionResult({ success: false, message: e.message });
    }
    setTestingEvolution(false);
  };

  if (!isAdmin) return null;
  if (loading) return <div className="py-12 text-center text-muted-foreground">Carregando...</div>;

  return (
    <div>
      <h1 className="text-2xl font-bold tracking-tight mb-1">Integrações</h1>
      <p className="text-muted-foreground mb-6">Configurações globais de API</p>

      <div className="grid gap-6 max-w-2xl">
        <Card className="p-6">
          <div className="flex items-center gap-3 mb-4">
            <div className="p-2.5 bg-primary/10 rounded-xl"><Plug className="w-5 h-5 text-primary" /></div>
            <div><h3 className="font-semibold">Zernio API</h3><p className="text-sm text-muted-foreground">Token da API do Zernio (global)</p></div>
          </div>
          <div>
            <Label className="mb-2 block">Zernio API Token</Label>
            <div className="relative">
              <Input type={showZernio ? 'text' : 'password'} value={zernioToken} onChange={(e) => setZernioToken(e.target.value)} placeholder="Cole o token aqui" className="pr-10" />
              <button type="button" onClick={() => setShowZernio(!showZernio)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground">{showZernio ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}</button>
            </div>
          </div>
          <Button variant="outline" className="mt-3" onClick={handleTestZernio} disabled={testingZernio || !zernioToken}><Zap className="w-4 h-4 mr-2" /> {testingZernio ? 'Testando...' : 'Testar Conexão'}</Button>
          {zernioResult && <div className={`mt-3 p-3 rounded-lg text-sm ${zernioResult.success ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-red-50 text-red-700 border border-red-200'}`}>{zernioResult.success ? '✅ ' : '❌ '}{zernioResult.message || zernioResult.error}</div>}
        </Card>

        <Card className="p-6">
          <div className="flex items-center gap-3 mb-4">
            <div className="p-2.5 bg-primary/10 rounded-xl"><Zap className="w-5 h-5 text-primary" /></div>
            <div><h3 className="font-semibold">Evolution API</h3><p className="text-sm text-muted-foreground">API key da Evolution API (global)</p></div>
          </div>
          <div>
            <Label className="mb-2 block">Evolution API Key</Label>
            <div className="relative">
              <Input type={showEvolution ? 'text' : 'password'} value={evolutionKey} onChange={(e) => setEvolutionKey(e.target.value)} placeholder="Cole a API key aqui" className="pr-10" />
              <button type="button" onClick={() => setShowEvolution(!showEvolution)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground">{showEvolution ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}</button>
            </div>
          </div>
          <div className="mt-3">
            <Label className="mb-2 block">Número para teste (opcional)</Label>
            <Input value={testPhone} onChange={(e) => setTestPhone(e.target.value)} placeholder="5514999999999" />
          </div>
          <Button variant="outline" className="mt-3" onClick={handleTestEvolution} disabled={testingEvolution || !evolutionKey}><Zap className="w-4 h-4 mr-2" /> {testingEvolution ? 'Testando...' : 'Testar Evolution API'}</Button>
          {evolutionResult && <div className={`mt-3 p-3 rounded-lg text-sm ${evolutionResult.success ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-red-50 text-red-700 border border-red-200'}`}>{evolutionResult.success ? '✅ ' : '❌ '}{evolutionResult.message || evolutionResult.error}</div>}
        </Card>

        <Button onClick={handleSave} disabled={saving} className="w-fit"><Save className="w-4 h-4 mr-2" /> {saving ? 'Salvando...' : 'Salvar Configurações'}</Button>
      </div>
    </div>
  );
}