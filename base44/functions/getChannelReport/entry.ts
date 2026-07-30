import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';

export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json();
    const { client_id, period } = body;
    if (!client_id) return Response.json({ error: 'client_id is required' }, { status: 400 });

    const reviews = await base44.asServiceRole.entities.Review.filter({ client_id }, '-created_date', 500);

    const now = new Date();
    let filtered = reviews;
    if (period === 'today') {
      const todayStr = now.toDateString();
      filtered = reviews.filter(r => r.created_date && new Date(r.created_date).toDateString() === todayStr);
    } else if (period === '7d') {
      const cutoff = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      filtered = reviews.filter(r => r.created_date && new Date(r.created_date) >= cutoff);
    } else if (period === '15d') {
      const cutoff = new Date(now.getTime() - 15 * 24 * 60 * 60 * 1000);
      filtered = reviews.filter(r => r.created_date && new Date(r.created_date) >= cutoff);
    } else if (period === '30d') {
      const cutoff = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
      filtered = reviews.filter(r => r.created_date && new Date(r.created_date) >= cutoff);
    }

    const total = filtered.length;
    const responded = filtered.filter(r => r.response_status === 'posted' || r.response_status === 'generated').length;
    const unresponded = total - responded;
    const avgRating = total > 0 ? (filtered.reduce((sum, r) => sum + (r.rating || 0), 0) / total) : 0;
    const distribution = [1, 2, 3, 4, 5].map(star => ({ star, count: filtered.filter(r => r.rating === star).length }));

    let insights = { top_compliments: [], top_complaints: [] };
    if (filtered.length >= 3) {
      const comments = filtered.map(r => `${r.rating}★: ${r.comment || '(sem comentário)'}`).join('\n');
      try {
        const llmResult = await base44.integrations.Core.InvokeLLM({
          prompt: `Analise as seguintes avaliações de um negócio e identifique os principais elogios e reclamações. Seja conciso (máx 3 itens cada). Responda em português.\n\nAvaliações:\n${comments}`,
          response_json_schema: {
            type: "object",
            properties: {
              top_compliments: { type: "array", items: { type: "string" } },
              top_complaints: { type: "array", items: { type: "string" } }
            }
          }
        });
        insights = llmResult;
      } catch (e) {
        console.error('LLM error:', e);
      }
    }

    return Response.json({
      total,
      responded,
      unresponded,
      avg_rating: Math.round(avgRating * 10) / 10,
      distribution,
      insights,
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}