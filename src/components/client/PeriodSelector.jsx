import { Button } from '@/components/ui/button';

const periods = [
  { value: 'today', label: 'Hoje' },
  { value: '7d', label: '7 dias' },
  { value: '15d', label: '15 dias' },
  { value: '30d', label: '30 dias' },
  { value: 'total', label: 'Total' },
];

export default function PeriodSelector({ value, onChange }) {
  return (
    <div className="inline-flex gap-1 bg-muted p-1 rounded-lg flex-wrap">
      {periods.map(p => (
        <Button
          key={p.value}
          variant={value === p.value ? 'default' : 'ghost'}
          size="sm"
          onClick={() => onChange(p.value)}
        >
          {p.label}
        </Button>
      ))}
    </div>
  );
}