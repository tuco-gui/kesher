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

const channelToSource = (t) => {
  switch (t) {
    case 'instagram': return 'instagram';
    case 'facebook_page': return 'facebook';
    case 'messenger': return 'messenger';
    case 'whatsapp': return 'whatsapp';
    case 'google_business': return 'google_review';
    default: return t || 'manual';
  }
};

export default async function(req: Request) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const accessibleClients = await getAccessibleClients(base44, user);
    const clientIds = accessibleClients.map((c) => c.id);
    const clientName = (id) => accessibleClients.find((c) => c.id === id)?.name || '';
    if (clientIds.length === 0) return Response.json({ success: true, created: 0, updated: 0, total: 0 });

    const [reviews, convs, comments, channels, pipelines] = await Promise.all([
      base44.asServiceRole.entities.Review.list('-created_date', 1000),
      base44.asServiceRole.entities.MetaConversation.list('-last_message_at', 1000),
      base44.asServiceRole.entities.MetaComment.list('-occurred_at', 1000),
      base44.asServiceRole.entities.Channel.list('-created_date', 500),
      base44.asServiceRole.entities.Pipeline.list('-position', 500),
    ]);
    const channelType = Object.fromEntries((channels || []).map((c) => [c.id, c.channel_type]));
    // client -> { leads, pos_venda } pipeline
    const pipelineByClient = {};
    for (const p of (pipelines || [])) {
      if (!clientIds.includes(p.client_id)) continue;
      pipelineByClient[p.client_id] = pipelineByClient[p.client_id] || {};
      pipelineByClient[p.client_id][p.pipeline_type] = { id: p.id, stages: p.stages || [] };
    }
    const defaultPipeline = (clientId, isReview) => {
      const map = pipelineByClient[clientId];
      if (!map) return { pipeline_id: '', stage: '' };
      const def = isReview ? (map.pos_venda || map.leads) : (map.leads || map.pos_venda);
      return def ? { pipeline_id: def.id, stage: def.stages[0]?.key || '' } : { pipeline_id: '', stage: '' };
    };

    const agg = new Map();
    const add = (cand) => {
      if (!cand.external_id || !clientIds.includes(cand.client_id)) return;
      if (!cand.name || !cand.name.trim()) return;
      const key = `${cand.client_id}:${cand.external_id}`;
      const prev = agg.get(key);
      if (prev) {
        prev.interaction_count += 1;
        if (cand.last_interaction_at > prev.last_interaction_at) prev.last_interaction_at = cand.last_interaction_at;
      } else {
        agg.set(key, { ...cand, interaction_count: 1 });
      }
    };

    for (const r of (reviews || [])) {
      const pl = defaultPipeline(r.client_id, true);
      add({
        client_id: r.client_id, client_name: r.client_name || clientName(r.client_id),
        channel_id: r.channel_id || '', name: (r.reviewer_name || '').trim(),
        source: 'google_review', external_id: r.google_review_id || r.id,
        last_interaction_at: r.created_date || '', pipeline_id: pl.pipeline_id, stage: pl.stage,
      });
    }
    for (const c of (convs || [])) {
      const name = (c.participant_name || '').trim();
      if (!name) continue;
      const pl = defaultPipeline(c.client_id, false);
      add({
        client_id: c.client_id, client_name: clientName(c.client_id),
        channel_id: c.channel_id || '', name,
        source: channelToSource(channelType[c.channel_id] || c.provider),
        external_id: c.participant_id || c.external_conversation_id,
        last_interaction_at: c.last_message_at || '', pipeline_id: pl.pipeline_id, stage: pl.stage,
      });
    }
    const commentByAuthor = new Map();
    for (const m of (comments || [])) {
      const name = (m.author_name || '').trim();
      if (!name || !m.author_id || !clientIds.includes(m.client_id)) continue;
      const key = `${m.client_id}:${m.author_id}`;
      const prev = commentByAuthor.get(key);
      if (prev) { prev.count += 1; if ((m.occurred_at || '') > prev.last) prev.last = m.occurred_at || ''; }
      else commentByAuthor.set(key, {
        client_id: m.client_id, name, source: channelToSource(channelType[m.channel_id]),
        channel_id: m.channel_id || '', external_id: m.author_id, last: m.occurred_at || '', count: 1,
      });
    }
    for (const v of commentByAuthor.values()) {
      const pl = defaultPipeline(v.client_id, false);
      add({
        client_id: v.client_id, client_name: clientName(v.client_id), channel_id: v.channel_id,
        name: v.name, source: v.source, external_id: v.external_id, last_interaction_at: v.last,
        pipeline_id: pl.pipeline_id, stage: pl.stage,
      });
      const entry = agg.get(`${v.client_id}:${v.external_id}`);
      if (entry && v.count > entry.interaction_count) entry.interaction_count = v.count;
    }

    const existing = await base44.asServiceRole.entities.Contact.list('-created_date', 2000);
    const byKey = new Map();
    for (const c of (existing || [])) {
      if (clientIds.includes(c.client_id)) byKey.set(`${c.client_id}:${c.external_id}`, c);
    }

    let created = 0, updated = 0;
    for (const cand of agg.values()) {
      const ex = byKey.get(`${cand.client_id}:${cand.external_id}`);
      if (ex) {
        if (ex.last_interaction_at !== cand.last_interaction_at || (ex.interaction_count || 0) < cand.interaction_count) {
          await base44.asServiceRole.entities.Contact.update(ex.id, {
            last_interaction_at: cand.last_interaction_at, interaction_count: cand.interaction_count, name: cand.name || ex.name,
          });
          updated++;
        }
      } else {
        await base44.asServiceRole.entities.Contact.create({ ...cand, status: 'novo', tags: [], notes: '' });
        created++;
      }
    }

    return Response.json({ success: true, created, updated, total: agg.size });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : String(error || 'Erro desconhecido') }, { status: 500 });
  }
}