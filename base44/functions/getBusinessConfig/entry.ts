import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';

function automationAuthorized(req: Request): boolean {
  try {
    const expected = String(
      Deno.env.get('KESHER_N8N_AUTOMATION_KEY') || ''
    ).trim();

    const provided = String(
      req.headers.get('x-kesher-automation-key') || ''
    ).trim();

    return Boolean(
      expected &&
      provided &&
      expected === provided
    );
  } catch {
    return false;
  }
}

export default async function (req: Request) {
  try {
    const base44 = createClientFromRequest(req);

    const caller = await base44.auth.me().catch(() => null);
    const isAutomationAuthorized = automationAuthorized(req);

    if (!caller && !isAutomationAuthorized) {
      return Response.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    if (
      caller &&
      caller.role !== 'admin' &&
      !isAutomationAuthorized
    ) {
      return Response.json(
        {
          error: 'Apenas administradores podem consultar configurações',
        },
        { status: 403 }
      );
    }

    const body = await req.json();
    const { business_id, zernio_account_id } = body || {};

    if (!business_id && !zernio_account_id) {
      return Response.json(
        {
          error: 'business_id or zernio_account_id is required',
        },
        { status: 400 }
      );
    }

    let business;

    if (business_id) {
      business =
        await base44.asServiceRole.entities.BusinessProfile.get(
          business_id
        );
    } else {
      const results =
        await base44.asServiceRole.entities.BusinessProfile.filter({
          zernio_account_id,
        });

      business = results?.[0];
    }

    if (!business) {
      return Response.json(
        { error: 'Business not found' },
        { status: 404 }
      );
    }

    const allChannels =
      await base44.asServiceRole.entities.Channel.list();

    const channels = business.client_id
      ? (allChannels || []).filter(
          (channel) => channel.client_id === business.client_id
        )
      : allChannels || [];

    const currentChannel =
      channels.find(
        (channel) =>
          String(channel?.config?.google_location_id || '') ===
            String(business.google_location_id || '') ||
          String(channel?.config?.zernio_account_id || '') ===
            String(business.zernio_account_id || '')
      ) ||
      channels.find((channel) => channel?.status === 'ativo') ||
      channels[0];

    let automations = [];

    if (business.client_id) {
      automations =
        await base44.asServiceRole.entities.Automation.filter({
          client_id: business.client_id,
        });
    } else if (currentChannel?.id) {
      automations =
        await base44.asServiceRole.entities.Automation.filter({
          channel_id: currentChannel.id,
        });
    }

    const active = (item: any) => item?.status === 'ativa';

    const autoReply =
      (automations || []).find(
        (item) =>
          active(item) &&
          item.automation_type === 'auto_reply_review' &&
          item.channel_id === currentChannel?.id
      ) ||
      (automations || []).find(
        (item) =>
          active(item) &&
          item.automation_type === 'auto_reply_review'
      );

    const notification =
      (automations || []).find(
        (item) =>
          active(item) &&
          item.automation_type === 'review_notification' &&
          item.channel_id === currentChannel?.id
      ) ||
      (automations || []).find(
        (item) =>
          active(item) &&
          item.automation_type === 'review_notification'
      );

    const replyConfig = autoReply?.config || {};
    const notificationConfig = notification?.config || {};

    return Response.json({
      success: true,
      config: {
        id: business.id,
        name: business.name,
        status: business.status,
        google_location_id: business.google_location_id,
        zernio_account_id: business.zernio_account_id,
        evolution_api_url: business.evolution_api_url,
        evolution_instance_name:
          business.evolution_instance_name,

        positive_templates:
          replyConfig.mode === 'manual'
            ? replyConfig.positive_templates || []
            : [],

        negative_templates:
          replyConfig.mode === 'manual'
            ? replyConfig.negative_templates || []
            : [],

        excluded_review_ids: Array.isArray(
          replyConfig.excluded_review_ids
        )
          ? replyConfig.excluded_review_ids
          : [],

        last_used_positive_index:
          replyConfig.last_used_positive_index || 0,

        last_used_negative_index:
          replyConfig.last_used_negative_index || 0,

        response_mode: replyConfig.mode || 'manual',

        notification_numbers:
          notificationConfig.notification_numbers || [],

        notify_on_negative:
          notificationConfig.notify_only_negative ?? false,

        response_tone:
          replyConfig.response_tone || business.response_tone,

        language: business.language,
        owner_email: business.owner_email,
      },
    });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : 'Internal server error';

    return Response.json(
      { error: message },
      { status: 500 }
    );
  }
}