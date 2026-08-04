import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import { secrets } from 'base44:runtime';

function getSecret(name: string): string {
  try { const value = secrets.get(name); return typeof value === 'string' ? value.trim() : ''; }
  catch { return ''; }
}

export default async function(req: Request) {
  try {
    const expected = getSecret('KESHER_N8N_AUTOMATION_KEY');
    const supplied = req.headers.get('x-kesher-automation-key') || '';
    if (!expected || !supplied || expected !== supplied) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const base44 = createClientFromRequest(req);
    const body = await req.json();
    const { channel_id, kind, external_id, reply_text, automation_id, confirm } = body;

    if (!channel_id || !kind || !external_id) {
      return Response.json({ error: 'channel_id, kind e external_id são obrigatórios' }, { status: 400 });
    }
    if (confirm !== true) {
      return Response.json({ error: 'Confirmação explícita necessária (confirm=true)' }, { status: 400 });
    }

    const channel = await base44.asServiceRole.entities.Channel.get(channel_id);
    if (!channel) return Response.json({ error: 'Canal não encontrado' }, { status: 404 });

    const now = new Date().toISOString();

    if (kind === 'comment') {
      const existing = await base44.asServiceRole.entities.MetaComment.filter({
        channel_id,
        external_comment_id: String(external_id),
      });
      if (!existing?.length) return Response.json({ error: 'Comentário não encontrado' }, { status: 404 });

      const comment = existing[0];
      const updated = await base44.asServiceRole.entities.MetaComment.update(comment.id, {
        status: 'replied',
        reply_text: reply_text || comment.reply_text || '',
        replied_at: comment.replied_at || now,
        automation_id: automation_id || comment.automation_id || '',
      });
      return Response.json({ success: true, kind: 'comment', id: comment.id, status: updated.status });
    }

    if (kind === 'message') {
      const existing = await base44.asServiceRole.entities.MetaMessage.filter({
        channel_id,
        external_message_id: String(external_id),
      });
      const inbound = (existing || []).find((item: any) => item.direction === 'inbound');

      // Registra a mensagem de saída enviada pelo N8n
      const outboundId = `n8n:${String(external_id)}`;
      const existingOutbound = await base44.asServiceRole.entities.MetaMessage.filter({
        channel_id,
        external_message_id: outboundId,
      });
      if (!existingOutbound?.length) {
        await base44.asServiceRole.entities.MetaMessage.create({
          client_id: channel.client_id,
          channel_id,
          conversation_id: inbound?.conversation_id || '',
          external_message_id: outboundId,
          direction: 'outbound',
          sender_id: inbound?.recipient_id || '',
          recipient_id: inbound?.sender_id || '',
          text: reply_text || '',
          status: 'sent',
          automation_id: automation_id || '',
          occurred_at: now,
          sent_at: now,
        });
      }

      // Marca a mensagem recebida como respondida
      if (inbound) {
        await base44.asServiceRole.entities.MetaMessage.update(inbound.id, {
          status: 'sent',
          automation_id: automation_id || inbound.automation_id || '',
        });
      }

      return Response.json({ success: true, kind: 'message', inbound_id: inbound?.id || null });
    }

    return Response.json({ error: 'kind deve ser "comment" ou "message"' }, { status: 400 });
  } catch (error) {
    return Response.json({
      error: error instanceof Error ? error.message : String(error || 'Erro desconhecido'),
    }, { status: 500 });
  }
}