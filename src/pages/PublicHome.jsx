import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { LogIn, UserPlus } from 'lucide-react';

export default function PublicHome() {
  return (
    <main className="min-h-screen bg-background flex items-center justify-center px-6">
      <div className="w-full max-w-xl text-center">
        <img
          src="https://media.base44.com/images/public/6a6ab6f7098ed317e27840f1/81aac9708_LOGO_1-1_BRANCO.png"
          alt="Kesher"
          className="mx-auto mb-8 h-28 w-28 object-contain rounded-2xl bg-slate-950 p-4"
        />
        <h1 className="text-4xl font-bold tracking-tight">Kesher</h1>
        <p className="mt-3 text-lg text-muted-foreground">Hub de automações sociais para responder, organizar e acompanhar seus canais.</p>
        <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
          <Button asChild size="lg"><Link to="/login"><LogIn className="mr-2 h-4 w-4" /> Entrar</Link></Button>
          <Button asChild size="lg" variant="outline"><Link to="/register"><UserPlus className="mr-2 h-4 w-4" /> Criar conta grátis</Link></Button>
        </div>
        <p className="mt-6 text-sm text-muted-foreground">Teste gratuito por 7 dias. Depois, fale conosco para continuar.</p>
        <p className="mt-10 text-xs text-muted-foreground">By Figueira Marketing</p>
      </div>
    </main>
  );
}
