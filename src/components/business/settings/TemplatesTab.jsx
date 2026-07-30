import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Card } from '@/components/ui/card';

export default function TemplatesTab({ business, update, sentiment }) {
  const field = sentiment === 'positive' ? 'positive_templates' : 'negative_templates';
  const templates = business[field] && business[field].length === 3
    ? business[field]
    : [''] ;

  const ensureThree = (arr) => {
    const padded = [...(arr || [])];
    while (padded.length < 3) padded.push('');
    return padded.slice(0, 3);
  };

  const current = ensureThree(business[field]);

  const note = sentiment === 'positive'
    ? 'Estes templates serão usados em rotação automática para avaliações de 4 e 5 estrelas'
    : 'Estes templates serão usados em rotação para avaliações de 1, 2 e 3 estrelas';

  const handleChange = (index, value) => {
    const updated = [...current];
    updated[index] = value;
    update(field, updated);
  };

  return (
    <div className="space-y-6 py-6 max-w-3xl">
      <div className="bg-primary/5 border border-primary/10 p-4 rounded-lg">
        <p className="text-sm text-muted-foreground">
          <span className="font-medium text-foreground">ℹ️ {note}</span>
        </p>
        <p className="text-xs text-muted-foreground mt-2">
          Variáveis disponíveis: <code className="text-xs bg-muted px-1 py-0.5 rounded">{'{nome_cliente}'}</code>, <code className="text-xs bg-muted px-1 py-0.5 rounded">{'{nome_negocio}'}</code>, <code className="text-xs bg-muted px-1 py-0.5 rounded">{'{avaliacao}'}</code>
        </p>
      </div>

      {[0, 1, 2].map((i) => (
        <div key={i}>
          <Label className="mb-2 block">Template {i + 1}</Label>
          <Textarea
            value={current[i] || ''}
            onChange={(e) => handleChange(i, e.target.value)}
            rows={5}
            placeholder="Olá {nome_cliente}! Obrigado pela avaliação..."
            className="resize-y"
          />
          {current[i] && current[i].trim() && (
            <Card className="mt-2 p-3 bg-muted/40 border-dashed">
              <p className="text-xs text-muted-foreground mb-1 font-medium">Pré-visualização:</p>
              <p className="text-sm whitespace-pre-wrap text-foreground">
                {current[i]
                  .replace(/\{nome_cliente\}/g, 'João Silva')
                  .replace(/\{nome_negocio\}/g, business.name || 'Seu Negócio')
                  .replace(/\{avaliacao\}/g, sentiment === 'positive' ? '5' : '2')}
              </p>
            </Card>
          )}
        </div>
      ))}
    </div>
  );
}