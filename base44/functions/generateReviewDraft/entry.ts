import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';

async function getAccessibleClients(base44, authUser) {
  const email = String(authUser?.email || '').trim().toLowerCase();
  const [userRows, clients] = await Promise.all([
    base44.asServiceRole.entities.User.filter({ email }, '-created_date', 50),
    base44.asServiceRole.entities.Client.list('-created_date', 500),
  ]);
  const rows = (userRows || []).filter((r) => r.active !== false);
  const companyIds = [...new Set(rows.flatMap((r) => (Array.isArray(r.company_ids) ? r.company_ids : [])))];
  const appUser = rows.find((r) => Array.isArray(r.company_ids) && r.company_ids.length > 0) || rows[0] || null;
  const agencyAdmin = authUser?.role === 'admin' && (!appUser?.account_role || appUser.account_role === 'agency_owner');
  return agencyAdmin
    ? (clients || [])
    : (clients || []).filter((c) =>
        companyIds.includes(c.id) ||
        c.assigned_user_id === appUser?.id ||
        String(c.owner_email || '').trim().toLowerCase() === email
      );
}

function buildDraft(rating: number, reviewerName: string, clientName: string) {
  const name = reviewerName?.trim() ? reviewerName.trim() : '';
  const greeting = name ? 'Olá, ' + name + '!' : 'Olá!';
  if (rating <= 2) {
    return greeting + ' Sentimos muito que sua experiência não tenha sido positiva. Levamos seu comentário a sério e vamos verificar o que aconteceu para buscar uma solução. A ' + clientName + ' permanece à disposição.';
  }
  if (rating === 3) {
    return greeting + ' Agradecemos por compartilhar sua avaliação. Vamos considerar seu comentário para continuar aprimorando nosso atendimento. A ' + clientName + ' permanece à disposição.';
  }
  return greeting + ' Muito obrigado pela avaliação e pelo carinho. Ficamos felizes que tenha gostado do nosso atendimento. A ' + clientName + ' agradece a confiança e permanece à disposição.';
}

export default async function(req: Request) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json();
    const { client_id, channel_id, google_review_id, rating, reviewer_name = '', comment = '' } = body;
    if (!client_id || rating === undefined) {
      return Response.json({ error: 'client_id e rating são obrigatórios' }, { status: 400 });
    }

    const accessibleClients = await getAccessibleClients(base44, user);
    const client = accessibleClients.find((c) => c.id === client_id);
    if (!client) return Response.json({ error: 'Cliente não encontrado ou sem acesso' }, { status: 404 });

    const intRating = Number(rating);
    if (!Number.isInteger(intRating) || intRating < 1 || intRating > 5) {
      return Response.json({ error: 'A nota deve estar entre 1 e 5' }, { status: 400 });
    }

    const responseText = buildDraft(intRating, reviewer_name, client.name || 'nossa empresa');
    const existing = google_review_id
      ? await base44.asServiceRole.entities.Review.filter({ channel_id, google_review_id })
      : [];
    const payload = {
      client_id,
      channel_id: channel_id || '',
      client_name: client.name,
      google_review_id: google_review_id || 'manual-' + Date.now(),
      rating: intRating,
      reviewer_name: reviewer_name || '',
      comment: comment || '',
      generated_response: responseText,
      response_status: 'generated',
      auto_responded: false,
      needs_manual_review: true,
      user_notified: false,
    };
    const review = existing.length
      ? await base44.asServiceRole.entities.Review.update(existing[0].id, payload)
      : await base44.asServiceRole.entities.Review.create(payload);

    return Response.json({
      success: true,
      response: responseText,
      review_id: review.id,
      sentiment: intRating >= 4 ? 'positive' : intRating === 3 ? 'neutral' : 'negative',
      mode: 'draft',
    });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : String(error || 'Erro desconhecido') }, { status: 500 });
  }
}