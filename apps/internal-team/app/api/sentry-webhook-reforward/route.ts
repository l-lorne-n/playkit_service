import { type NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import * as Sentry from "@sentry/nextjs";
import { captureApiError, withApiSpan } from "@playkit/common/sentry";

// Sentry webhook resource types
type SentryResource =
  | "installation"
  | "event_alert"
  | "issue"
  | "metric_alert"
  | "error"
  | "comment"
  | "seer";

interface SentryWebhookPayload {
  action: string;
  installation: { uuid: string };
  data: Record<string, any>;
  actor: {
    type: string;
    id: string;
    name: string;
  };
}

/**
 * Verify Sentry webhook signature
 */
function verifySentrySignature(
  body: string,
  signature: string,
  secret: string
): boolean {
  const hmac = crypto.createHmac("sha256", secret);
  hmac.update(body, "utf8");
  const digest = hmac.digest("hex");
  return digest === signature;
}

/**
 * Format Sentry event to Feishu card message
 */
function formatFeishuMessage(
  resource: SentryResource,
  payload: SentryWebhookPayload
): Record<string, any> {
  const { action, data, actor } = payload;

  // Determine header color and title based on resource type
  let headerTemplate = "red";
  let title = "Sentry Alert";
  let content: string[] = [];

  switch (resource) {
    case "event_alert": {
      headerTemplate = "red";
      title = `Issue Alert: ${data.triggered_rule || "Unknown Rule"}`;
      const event = data.event || {};
      content = [
        `**Action:** ${action}`,
        `**Title:** ${event.title || "N/A"}`,
        `**Level:** ${event.level || "N/A"}`,
        `**Platform:** ${event.platform || "N/A"}`,
        `**Location:** ${event.location || event.culprit || "N/A"}`,
        event.web_url ? `**Link:** [View in Sentry](${event.web_url})` : "",
      ];
      break;
    }

    case "issue": {
      headerTemplate = action === "resolved" ? "green" : "orange";
      const issue = data.issue || {};
      title = `Issue ${action.charAt(0).toUpperCase() + action.slice(1)}: ${issue.title || "Unknown"}`;
      content = [
        `**Action:** ${action}`,
        `**Status:** ${issue.status || "N/A"}`,
        `**Level:** ${issue.level || "N/A"}`,
        `**Platform:** ${issue.platform || "N/A"}`,
        `**Project:** ${issue.project?.name || "N/A"}`,
        `**First Seen:** ${issue.firstSeen || "N/A"}`,
        `**Count:** ${issue.count || "N/A"}`,
        issue.web_url ? `**Link:** [View in Sentry](${issue.web_url})` : "",
      ];
      break;
    }

    case "error": {
      headerTemplate = "red";
      const error = data.error || {};
      title = `Error: ${error.title || "Unknown Error"}`;
      content = [
        `**Action:** ${action}`,
        `**Type:** ${error.metadata?.type || "N/A"}`,
        `**Value:** ${error.metadata?.value || "N/A"}`,
        `**Level:** ${error.level || "N/A"}`,
        `**Platform:** ${error.platform || "N/A"}`,
        `**Location:** ${error.location || error.culprit || "N/A"}`,
        error.web_url ? `**Link:** [View in Sentry](${error.web_url})` : "",
      ];
      break;
    }

    case "metric_alert": {
      headerTemplate = action === "resolved" ? "green" : "red";
      title = `Metric Alert: ${data.metric_alert?.alert_rule?.name || "Unknown"}`;
      content = [
        `**Action:** ${action}`,
        `**Description:** ${data.description_text || "N/A"}`,
        data.web_url ? `**Link:** [View in Sentry](${data.web_url})` : "",
      ];
      break;
    }

    case "comment": {
      headerTemplate = "blue";
      const comment = data.comment || {};
      title = `New Comment on Issue`;
      content = [
        `**Action:** ${action}`,
        `**Comment:** ${comment.text || "N/A"}`,
        `**Issue:** ${data.issue_id || "N/A"}`,
        data.web_url ? `**Link:** [View in Sentry](${data.web_url})` : "",
      ];
      break;
    }

    case "installation": {
      headerTemplate = "blue";
      title = `Installation ${action}`;
      content = [
        `**Action:** ${action}`,
        `**Installation UUID:** ${payload.installation?.uuid || "N/A"}`,
      ];
      break;
    }

    case "seer": {
      headerTemplate = "purple";
      title = `Seer Analysis`;
      content = [
        `**Action:** ${action}`,
        `**Data:** ${JSON.stringify(data).slice(0, 500)}...`,
      ];
      break;
    }

    default: {
      title = `Sentry Webhook: ${resource}`;
      content = [
        `**Action:** ${action}`,
        `**Resource:** ${resource}`,
        `**Data:** ${JSON.stringify(data).slice(0, 500)}...`,
      ];
    }
  }

  // Add actor info
  if (actor) {
    content.push(`**Triggered by:** ${actor.name} (${actor.type})`);
  }

  // Filter empty content and add timestamp
  const filteredContent = content.filter((line) => line && line.trim() !== "");
  filteredContent.push(`\n---\n*Received at ${new Date().toISOString()}*`);

  // Build Feishu card message (schema 2.0)
  return {
    msg_type: "interactive",
    card: {
      schema: "2.0",
      config: {
        update_multi: true,
      },
      header: {
        title: {
          tag: "plain_text",
          content: title,
        },
        template: headerTemplate,
      },
      body: {
        direction: "vertical",
        padding: "12px 12px 12px 12px",
        elements: [
          {
            tag: "markdown",
            content: filteredContent.join("\n"),
            text_align: "left",
          },
        ],
      },
    },
  };
}

/**
 * Send message to Feishu webhook
 */
async function sendToFeishu(
  webhookUrl: string,
  message: Record<string, any>
): Promise<{ success: boolean; error?: string }> {
  try {
    const response = await fetch(webhookUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(message),
    });

    const result = await response.json();

    if (result.code === 0 || result.StatusCode === 0) {
      return { success: true };
    }

    return {
      success: false,
      error: result.msg || result.StatusMessage || "Unknown error",
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to send to Feishu",
    };
  }
}

/**
 * POST /api/sentry-webhook-reforward
 * Receives Sentry webhooks and forwards them to Feishu
 *
 * Required env vars:
 * - FEISHU_WEBHOOK_URL: The Feishu bot webhook URL
 *
 * Optional env vars:
 * - SENTRY_WEBHOOK_SECRET: Client secret for signature verification
 */
export async function POST(request: NextRequest) {
  return withApiSpan(
    "POST /api/sentry-webhook-reforward",
    "http.server",
    async () => {
      try {
        const feishuWebhookUrl = "https://open.feishu.cn/open-apis/bot/v2/hook/80ba4d93-7d50-40b3-9543-44763003b6b8";

        if (!feishuWebhookUrl) {
          console.error("[sentry-webhook-reforward] FEISHU_WEBHOOK_URL is not configured");
          return NextResponse.json(
            { error: "Feishu webhook URL not configured" },
            { status: 500 }
          );
        }

        // Get raw body for signature verification
        const body = await request.text();
        let payload: SentryWebhookPayload;

        try {
          payload = JSON.parse(body);
        } catch {
          return NextResponse.json(
            { error: "Invalid JSON payload" },
            { status: 400 }
          );
        }

        // Extract Sentry headers
        const sentrySignature = request.headers.get("sentry-hook-signature");
        const sentryResource = request.headers.get("sentry-hook-resource") as SentryResource;
        const sentryTimestamp = request.headers.get("sentry-hook-timestamp");
        const requestId = request.headers.get("request-id");

        console.log(`[sentry-webhook-reforward] Received ${sentryResource} webhook`, {
          requestId,
          timestamp: sentryTimestamp,
          action: payload.action,
        });

        // Verify signature if secret is configured
        const webhookSecret = "2041fb0e12343ea22bf5ced89dca4896eed5d84b0d8dc5eeeef029c2c9ce3fd3";
        if (webhookSecret && sentrySignature) {
          const isValid = verifySentrySignature(body, sentrySignature, webhookSecret);
          if (!isValid) {
            console.warn("[sentry-webhook-reforward] Invalid Sentry signature");
            return NextResponse.json(
              { error: "Invalid signature" },
              { status: 401 }
            );
          }
        }

        // Format message for Feishu
        const feishuMessage = formatFeishuMessage(sentryResource, payload);

        // Send to Feishu
        const result = await sendToFeishu(feishuWebhookUrl, feishuMessage);

        if (!result.success) {
          console.error("[sentry-webhook-reforward] Failed to send to Feishu:", result.error);
          return NextResponse.json(
            { error: "Failed to forward to Feishu", details: result.error },
            { status: 502 }
          );
        }

        console.log(`[sentry-webhook-reforward] Successfully forwarded ${sentryResource} to Feishu`);
        return NextResponse.json({ received: true, forwarded: true });
      } catch (error) {
        console.error("[sentry-webhook-reforward] Error:", error);
        await captureApiError(error, "/api/sentry-webhook-reforward", "POST");
        return NextResponse.json(
          { error: "Internal server error" },
          { status: 500 }
        );
      }
    }
  );
}
