import { Component } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/button';

export default class FlowBuilderErrorBoundary extends Component {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, info) {
    console.error('Falha ao renderizar o editor de fluxo visual:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex h-[720px] flex-col items-center justify-center gap-3 p-8 text-center">
          <AlertTriangle className="h-8 w-8 text-[#C4191F]" />
          <p className="font-heading text-base font-bold text-zinc-950">Não foi possível carregar a visualização de fluxo</p>
          <p className="max-w-md text-sm text-zinc-500">
            Os controles do editor (Publicar e ativar, Salvar rascunho) continuam disponíveis no topo da página. Tente novamente ou use o modo Básico.
          </p>
          <Button variant="outline" onClick={() => this.setState({ hasError: false })}>Tentar novamente</Button>
        </div>
      );
    }

    return this.props.children;
  }
}
