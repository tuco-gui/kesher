// @ts-nocheck
import { useState } from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, Link2, MessageSquare, Zap } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';

export default function QuickAutomationWizard({ template, channelLabel, onBack, onFinish }) {
  const [step, setStep] = useState(0);
  const [triggerScope, setTriggerScope] = useState('Todos os conteúdos compatíveis');
  const [response, setResponse] = useState('Olá! Obrigado pelo contato. Vou enviar as informações por aqui.');
  const [link, setLink] = useState('');
  const steps = ['Gatilho', 'Resposta', 'Link e revisão'];

  return <div className="absolute inset-0 z-50 flex flex-col bg-white">
    <header className="flex items-center justify-between border-b px-6 py-4"><div><p className="kesher-eyebrow">Quick Automation · {channelLabel}</p><h2 className="mt-1 font-heading text-xl font-bold">{template.title}</h2></div><button type="button" onClick={onBack} className="text-sm font-semibold text-[#C4191F]">Fechar</button></header>
    <div className="border-b px-8 py-4"><div className="mx-auto flex max-w-3xl items-center">{steps.map((label,index)=><div key={label} className="flex flex-1 items-center"><span className={'flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold '+(index<=step?'bg-[#C4191F] text-white':'bg-zinc-200 text-zinc-600')}>{index+1}</span><span className="ml-2 text-sm font-semibold">{label}</span>{index<steps.length-1&&<div className="mx-4 h-px flex-1 bg-zinc-200"/>}</div>)}</div></div>
    <main className="mx-auto w-full max-w-3xl flex-1 overflow-y-auto p-8">
      {step===0&&<section><Zap className="h-8 w-8 text-[#C4191F]"/><h3 className="mt-4 font-heading text-2xl font-bold">Quando esta automação começa?</h3><p className="mt-2 text-sm text-zinc-500">Escolha o conteúdo ou evento que deve iniciar a comunicação.</p><div className="mt-6 grid gap-3">{['Conteúdo específico','Todos os conteúdos compatíveis','Próximo conteúdo publicado'].map(value=><button key={value} type="button" onClick={()=>setTriggerScope(value)} className={'rounded-xl border p-4 text-left text-sm font-semibold '+(triggerScope===value?'border-[#C4191F] bg-red-50':'border-zinc-200')}>{value}</button>)}</div></section>}
      {step===1&&<section><MessageSquare className="h-8 w-8 text-[#C4191F]"/><h3 className="mt-4 font-heading text-2xl font-bold">Qual resposta será enviada?</h3><p className="mt-2 text-sm text-zinc-500">A resposta permanece em rascunho até a publicação segura.</p><Textarea className="mt-6" rows={8} value={response} onChange={event=>setResponse(event.target.value)} maxLength={1200}/></section>}
      {step===2&&<section><Link2 className="h-8 w-8 text-[#C4191F]"/><h3 className="mt-4 font-heading text-2xl font-bold">Adicionar link e revisar</h3><p className="mt-2 text-sm text-zinc-500">O link é opcional. Revise o gatilho e a mensagem antes de criar o rascunho.</p><Input className="mt-6" value={link} onChange={event=>setLink(event.target.value)} placeholder="https://seusite.com.br"/><div className="mt-6 rounded-xl border bg-zinc-50 p-5 text-sm"><p><strong>Gatilho:</strong> {triggerScope}</p><p className="mt-2"><strong>Resposta:</strong> {response}</p>{link&&<p className="mt-2"><strong>Link:</strong> {link}</p>}</div><div className="mt-4 flex items-center gap-2 text-sm text-emerald-700"><CheckCircle2 className="h-4 w-4"/>Será criado pausado e sem envio.</div></section>}
    </main>
    <footer className="flex items-center justify-between border-t px-8 py-5"><Button variant="outline" onClick={step===0?onBack:()=>setStep(value=>value-1)}><ArrowLeft className="mr-2 h-4 w-4"/>{step===0?'Voltar aos modelos':'Anterior'}</Button>{step<2?<Button onClick={()=>setStep(value=>value+1)}>Próximo<ArrowRight className="ml-2 h-4 w-4"/></Button>:<Button onClick={()=>onFinish({...template,quick_config:{trigger_scope:triggerScope,response,link}})}>Criar rascunho</Button>}</footer>
  </div>;
}
