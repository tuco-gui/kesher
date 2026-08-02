// @ts-nocheck
import { useMemo, useState } from 'react';
import { Facebook, Instagram, MapPin, MessageCircle, MessageSquareReply, Plus, Search, Sparkles, Zap } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';

const channelMeta = {
  instagram: { label: 'Instagram', icon: Instagram },
  facebook_page: { label: 'Facebook', icon: Facebook },
  messenger: { label: 'Messenger', icon: MessageCircle },
  google_business: { label: 'Google Meu Negócio', icon: MapPin },
};

const templates = [
  { id: 'comment-dm', channels: ['instagram'], objective: 'Gerar leads', trigger: 'Comentários', title: 'Enviar informações automaticamente por Direct', description: 'Quando alguém comentar uma palavra-chave, envie uma resposta privada com a informação solicitada.', automationType: 'keyword_trigger', name: 'Comentário para Direct', keywords: 'quero, catálogo, informações', featured: true },
  { id: 'instagram-dm', channels: ['instagram'], objective: 'Atendimento', trigger: 'Direct', title: 'Responder mensagens do Direct', description: 'Receba uma mensagem no Instagram e prepare uma resposta automática ou com IA.', automationType: 'dm_welcome', name: 'Atendimento no Direct' },
  { id: 'instagram-comment', channels: ['instagram'], objective: 'Engajamento', trigger: 'Comentários', title: 'Responder comentários da publicação', description: 'Responda uma única vez a comentários recebidos em publicações ou Reels.', automationType: 'auto_reply_comment', name: 'Resposta de comentários' },
  { id: 'facebook-comment', channels: ['facebook_page'], objective: 'Engajamento', trigger: 'Comentários', title: 'Responder comentários da Página', description: 'Automatize respostas aos comentários recebidos em publicações do Facebook.', automationType: 'auto_reply_comment', name: 'Resposta de comentários do Facebook' },
  { id: 'facebook-keyword', channels: ['facebook_page'], objective: 'Gerar leads', trigger: 'Comentários', title: 'Responder comentário por palavra-chave', description: 'Inicie o fluxo somente quando o comentário contiver as palavras configuradas.', automationType: 'keyword_trigger', name: 'Palavra-chave no Facebook', keywords: 'quero, informações' },
  { id: 'messenger-dm', channels: ['messenger'], objective: 'Atendimento', trigger: 'Messenger', title: 'Responder mensagens no Messenger', description: 'Crie uma recepção automática para novas mensagens da Página.', automationType: 'dm_welcome', name: 'Atendimento no Messenger' },
  { id: 'google-review', channels: ['google_business'], objective: 'Reputação', trigger: 'Avaliações', title: 'Responder avaliações do Google', description: 'Use o fluxo atual do Kesher para preparar respostas às avaliações.', automationType: 'auto_reply_review', name: 'Resposta de avaliações' },
];

export default function AutomationTemplateGallery({ open, onOpenChange, channels = [], onSelect }) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('Todos');
  const [starterOpen, setStarterOpen] = useState(false);
  const connectedTypes = useMemo(() => new Set(channels.map((channel) => channel.channel_type)), [channels]);
  const available = useMemo(() => templates.filter((template) => (
    template.channels.some((type) => connectedTypes.has(type))
    && (filter === 'Todos' || template.objective === filter || template.trigger === filter)
    && (template.title + ' ' + template.description).toLowerCase().includes(query.toLowerCase())
  )), [connectedTypes, filter, query]);
  const filters = ['Todos', 'Gerar leads', 'Atendimento', 'Engajamento', 'Reputação', 'Comentários', 'Direct'];

  const choose = (template) => {
    const channel = channels.find((item) => template.channels.includes(item.channel_type));
    if (!channel) return;
    onSelect({ ...template, channelId: channel.id });
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-6xl overflow-hidden p-0">
        <DialogHeader className="border-b border-zinc-200 px-6 py-4">
          <div className="flex items-center justify-between gap-4 pr-8">
            <DialogTitle className="font-heading text-xl">Modelos de automação</DialogTitle>
            <div className="relative">
              <Button variant="outline" onClick={() => setStarterOpen((value) => !value)}><Plus className="mr-2 h-4 w-4" /> Começar do zero</Button>
              {starterOpen && (
                <div className="absolute right-0 top-12 z-50 w-80 rounded-xl border border-zinc-200 bg-white p-2 shadow-xl">
                  <p className="px-3 py-2 text-xs font-semibold uppercase tracking-wide text-zinc-500">Comece com um gatilho</p>
                  {available.filter((item, index, list) => list.findIndex((candidate) => candidate.automationType === item.automationType && candidate.channels[0] === item.channels[0]) === index).slice(0, 5).map((item) => (
                    <button key={item.id} type="button" onClick={() => choose(item)} className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm hover:bg-zinc-100">
                      <MessageSquareReply className="h-4 w-4 text-[#C4191F]" /> {item.trigger} · {channelMeta[item.channels[0]]?.label}
                    </button>
                  ))}
                  <div className="my-2 border-t border-zinc-200" />
                  <button type="button" onClick={() => choose({ id: 'blank', channels: [...connectedTypes], objective: 'Personalizado', trigger: 'Do zero', title: 'Começar do zero', description: '', automationType: 'dm_welcome', name: 'Nova automação' })} className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-semibold hover:bg-zinc-100">
                    <Zap className="h-4 w-4 text-[#C4191F]" /> Começar literalmente do zero
                  </button>
                </div>
              )}
            </div>
          </div>
        </DialogHeader>
        <div className="border-b border-zinc-200 px-6 py-4">
          <div className="relative"><Search className="absolute left-3 top-3 h-4 w-4 text-zinc-400" /><Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar modelos dos canais conectados..." className="pl-9" /></div>
        </div>
        <div className="grid min-h-[560px] grid-cols-[220px_minmax(0,1fr)]">
          <aside className="border-r border-zinc-200 bg-zinc-50 p-4">
            <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-zinc-500">Explorar</p>
            <div className="space-y-1">{filters.map((item) => <button key={item} type="button" onClick={() => setFilter(item)} className={'w-full rounded-lg px-3 py-2 text-left text-sm ' + (filter === item ? 'bg-zinc-900 font-semibold text-white' : 'text-zinc-700 hover:bg-zinc-200')}>{item}</button>)}</div>
          </aside>
          <main className="max-h-[64vh] overflow-y-auto p-6">
            <div className="mb-5">
              <p className="kesher-eyebrow">Canais disponíveis</p>
              <div className="mt-2 flex flex-wrap gap-2">{[...connectedTypes].map((type) => { const Icon = channelMeta[type]?.icon || Zap; return <span key={type} className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-3 py-1 text-xs font-medium"><Icon className="h-3.5 w-3.5 text-[#C4191F]" />{channelMeta[type]?.label || type}</span>; })}</div>
            </div>
            <h2 className="font-heading text-lg font-bold">Modelos recomendados</h2>
            {available.length ? (
              <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {available.map((template) => { const Icon = channelMeta[template.channels[0]]?.icon || Sparkles; return (
                  <button key={template.id} type="button" onClick={() => choose(template)} className="group flex min-h-52 flex-col rounded-xl border border-zinc-200 bg-white p-5 text-left transition hover:-translate-y-0.5 hover:border-[#C4191F] hover:shadow-md">
                    <div className="flex items-center justify-between"><span className="rounded-lg bg-zinc-100 p-2"><Icon className="h-4 w-4 text-[#C4191F]" /></span>{template.featured && <span className="rounded-full bg-[#C4191F] px-2 py-0.5 text-[10px] font-bold uppercase text-white">Popular</span>}</div>
                    <h3 className="mt-4 font-heading text-base font-bold text-zinc-950">{template.title}</h3>
                    <p className="mt-2 flex-1 text-sm leading-5 text-zinc-500">{template.description}</p>
                    <p className="mt-4 text-xs font-semibold text-zinc-700">{template.trigger} · {channelMeta[template.channels[0]]?.label}</p>
                  </button>
                ); })}
              </div>
            ) : <div className="mt-4 rounded-xl border border-dashed border-zinc-300 p-10 text-center text-sm text-zinc-500">Nenhum modelo corresponde aos canais conectados e ao filtro selecionado.</div>}
          </main>
        </div>
      </DialogContent>
    </Dialog>
  );
}
