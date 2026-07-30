import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts';

const colors = { 1: '#ef4444', 2: '#f97316', 3: '#eab308', 4: '#84cc16', 5: '#22c55e' };

export default function RatingChart({ distribution }) {
  const data = (distribution || []).map(d => ({ star: `${d.star}★`, count: d.count, rating: d.star }));
  if (!data.length) data.push(
    { star: '1★', count: 0, rating: 1 },
    { star: '2★', count: 0, rating: 2 },
    { star: '3★', count: 0, rating: 3 },
    { star: '4★', count: 0, rating: 4 },
    { star: '5★', count: 0, rating: 5 },
  );

  return (
    <ResponsiveContainer width="100%" height={250}>
      <BarChart data={data}>
        <XAxis dataKey="star" tickLine={false} axisLine={false} />
        <YAxis allowDecimals={false} tickLine={false} axisLine={false} />
        <Tooltip cursor={{ fill: 'hsl(var(--muted))' }} />
        <Bar dataKey="count" radius={[4, 4, 0, 0]}>
          {data.map((entry, idx) => <Cell key={idx} fill={colors[entry.rating] || '#94a3b8'} />)}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}