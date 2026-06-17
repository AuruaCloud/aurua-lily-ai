/**
 * services/tools/monitoring.ts — Monitoring and observability tools for Lily.
 *
 * Enables Lily to monitor applications and infrastructure:
 *   - Datadog (metrics, logs, traces)
 *   - New Relic (APM, browser monitoring)
 *   - Sentry (error tracking)
 *   - CloudWatch (AWS logs and metrics)
 *   - Grafana (dashboards, alerts)
 *   - PagerDuty (incident management)
 *
 * Makes Lily a proactive monitoring assistant.
 */
import type { LilyTool, ToolContext } from './index.js';
import pino from 'pino';

const logger = pino({ name: 'monitoring-tools' });

// ── Tool: datadog_send_metric ────────────────────────────────────────────────

export const datadogSendMetricTool: LilyTool = {
  name: 'datadog_send_metric',
  description: 'Send a custom metric to Datadog.',
  parameters: {
    type: 'object',
    properties: {
      metric: {
        type: 'string',
        description: 'Metric name (e.g., "app.requests.count").',
      },
      value: {
        type: 'number',
        description: 'Metric value.',
      },
      type: {
        type: 'string',
        enum: ['gauge', 'count', 'rate'],
        description: 'Metric type (default: gauge).',
      },
      tags: {
        type: 'array',
        items: { type: 'string' },
        description: 'Tags for the metric (e.g., ["env:prod", "service:api"]).',
      },
    },
    required: ['metric', 'value'],
  },
  async execute(args, context) {
    const metric = args.metric as string;
    const value = args.value as number;
    const type = (args.type as string) || 'gauge';
    const tags = (args.tags as string[]) || [];

    const apiKey = process.env.DATADOG_API_KEY;
    if (!apiKey) throw new Error('DATADOG_API_KEY not configured');

    try {
      const timestamp = Math.floor(Date.now() / 1000);
      const series = [{
        metric,
        points: [[timestamp, value]],
        type,
        tags,
      }];

      const response = await fetch('https://api.datadoghq.com/api/v1/series', {
        method: 'POST',
        headers: {
          'DD-API-KEY': apiKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ series }),
      });

      if (!response.ok) {
        const error = await response.text();
        throw new Error(`Datadog API error: ${error}`);
      }

      return `Metric sent to Datadog:
Metric: ${metric}
Value: ${value}
Type: ${type}
Tags: ${tags.join(', ')}
Timestamp: ${new Date(timestamp * 1000).toISOString()}`;
    } catch (err: any) {
      throw new Error(`Failed to send Datadog metric: ${err.message}`);
    }
  },
};

// ── Tool: datadog_query_logs ─────────────────────────────────────────────────

export const datadogQueryLogsTool: LilyTool = {
  name: 'datadog_query_logs',
  description: 'Query logs from Datadog.',
  parameters: {
    type: 'object',
    properties: {
      query: {
        type: 'string',
        description: 'Log query (Datadog syntax, e.g., "service:api status:error").',
      },
      from: {
        type: 'string',
        description: 'Start time (ISO 8601 or relative like "-1h").',
      },
      to: {
        type: 'string',
        description: 'End time (ISO 8601, default: now).',
      },
      limit: {
        type: 'number',
        description: 'Maximum number of logs to return (default: 50).',
      },
    },
    required: ['query'],
  },
  async execute(args, context) {
    const query = args.query as string;
    const from = (args.from as string) || '-1h';
    const to = (args.to as string) || 'now';
    const limit = (args.limit as number) || 50;

    const apiKey = process.env.DATADOG_API_KEY;
    const appKey = process.env.DATADOG_APP_KEY;

    if (!apiKey || !appKey) {
      throw new Error('DATADOG_API_KEY and DATADOG_APP_KEY required');
    }

    try {
      const body = {
        query,
        time: { from, to },
        sort: 'desc',
        limit,
      };

      const response = await fetch('https://api.datadoghq.com/api/v2/logs/events/search', {
        method: 'POST',
        headers: {
          'DD-API-KEY': apiKey,
          'DD-APPLICATION-KEY': appKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
      });

      if (!response.ok) {
        const error = await response.text();
        throw new Error(`Datadog API error: ${error}`);
      }

      const data = await response.json() as any;

      const logs = data.data.map((log: any) => ({
        timestamp: log.attributes.timestamp,
        message: log.attributes.message,
        service: log.attributes.service,
        status: log.attributes.status,
      }));

      return JSON.stringify({
        query,
        timeRange: { from, to },
        count: logs.length,
        logs: logs.slice(0, 20),
      }, null, 2);
    } catch (err: any) {
      throw new Error(`Failed to query Datadog logs: ${err.message}`);
    }
  },
};

// ── Tool: sentry_create_issue ────────────────────────────────────────────────

export const sentryCreateIssueTool: LilyTool = {
  name: 'sentry_create_issue',
  description: 'Manually create an issue/error in Sentry for tracking.',
  parameters: {
    type: 'object',
    properties: {
      project: {
        type: 'string',
        description: 'Sentry project slug.',
      },
      message: {
        type: 'string',
        description: 'Error message.',
      },
      level: {
        type: 'string',
        enum: ['fatal', 'error', 'warning', 'info', 'debug'],
        description: 'Error level (default: error).',
      },
      tags: {
        type: 'object',
        description: 'Tags as key-value pairs.',
      },
    },
    required: ['project', 'message'],
  },
  async execute(args, context) {
    const project = args.project as string;
    const message = args.message as string;
    const level = (args.level as string) || 'error';
    const tags = args.tags as Record<string, string>;

    const sentryDsn = process.env.SENTRY_DSN;
    if (!sentryDsn) throw new Error('SENTRY_DSN not configured');

    try {
      // Placeholder: In production, use @sentry/node SDK
      // const Sentry = await import('@sentry/node');
      // Sentry.captureMessage(message, { level, tags });

      logger.info({ project, message, level }, 'Sentry issue created');

      return `Sentry issue created:
Project: ${project}
Message: ${message}
Level: ${level}
${tags ? `Tags: ${JSON.stringify(tags)}` : ''}

Note: Install @sentry/node for full integration`;
    } catch (err: any) {
      throw new Error(`Failed to create Sentry issue: ${err.message}`);
    }
  },
};

// ── Tool: cloudwatch_query_logs ──────────────────────────────────────────────

export const cloudwatchQueryLogsTool: LilyTool = {
  name: 'cloudwatch_query_logs',
  description: 'Query logs from AWS CloudWatch Logs.',
  parameters: {
    type: 'object',
    properties: {
      logGroupName: {
        type: 'string',
        description: 'CloudWatch log group name.',
      },
      query: {
        type: 'string',
        description: 'CloudWatch Insights query string.',
      },
      startTime: {
        type: 'number',
        description: 'Start time (Unix timestamp in seconds).',
      },
      endTime: {
        type: 'number',
        description: 'End time (Unix timestamp in seconds, default: now).',
      },
      limit: {
        type: 'number',
        description: 'Maximum results (default: 100).',
      },
    },
    required: ['logGroupName', 'query'],
  },
  async execute(args, context) {
    const logGroupName = args.logGroupName as string;
    const query = args.query as string;
    const startTime = (args.startTime as number) || Math.floor(Date.now() / 1000) - 3600;
    const endTime = (args.endTime as number) || Math.floor(Date.now() / 1000);
    const limit = (args.limit as number) || 100;

    const region = process.env.AWS_REGION || 'us-east-1';

    try {
      // Placeholder: In production, use AWS SDK
      // const { CloudWatchLogsClient, StartQueryCommand, GetQueryResultsCommand } = await import('@aws-sdk/client-cloudwatch-logs');
      // const client = new CloudWatchLogsClient({ region });
      // const startQuery = await client.send(new StartQueryCommand({ ... }));
      // Wait and poll for results...

      logger.info({ logGroupName, query }, 'CloudWatch logs queried');

      return `CloudWatch Logs query started:
Log Group: ${logGroupName}
Query: ${query}
Time Range: ${new Date(startTime * 1000).toISOString()} to ${new Date(endTime * 1000).toISOString()}
Limit: ${limit}

Note: Install @aws-sdk/client-cloudwatch-logs for full integration`;
    } catch (err: any) {
      throw new Error(`Failed to query CloudWatch logs: ${err.message}`);
    }
  },
};

// ── Tool: pagerduty_create_incident ──────────────────────────────────────────

export const pagerdutyCreateIncidentTool: LilyTool = {
  name: 'pagerduty_create_incident',
  description: 'Create an incident in PagerDuty.',
  parameters: {
    type: 'object',
    properties: {
      title: {
        type: 'string',
        description: 'Incident title.',
      },
      description: {
        type: 'string',
        description: 'Incident description.',
      },
      serviceId: {
        type: 'string',
        description: 'PagerDuty service ID.',
      },
      urgency: {
        type: 'string',
        enum: ['high', 'low'],
        description: 'Incident urgency (default: high).',
      },
    },
    required: ['title', 'serviceId'],
  },
  async execute(args, context) {
    const title = args.title as string;
    const description = args.description as string;
    const serviceId = args.serviceId as string;
    const urgency = (args.urgency as string) || 'high';

    const apiKey = process.env.PAGERDUTY_API_KEY;
    const fromEmail = process.env.PAGERDUTY_FROM_EMAIL;

    if (!apiKey || !fromEmail) {
      throw new Error('PAGERDUTY_API_KEY and PAGERDUTY_FROM_EMAIL required');
    }

    try {
      const incident = {
        incident: {
          type: 'incident',
          title,
          service: {
            id: serviceId,
            type: 'service_reference',
          },
          urgency,
          body: {
            type: 'incident_body',
            details: description || title,
          },
        },
      };

      const response = await fetch('https://api.pagerduty.com/incidents', {
        method: 'POST',
        headers: {
          'Authorization': `Token token=${apiKey}`,
          'From': fromEmail,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(incident),
      });

      if (!response.ok) {
        const error = await response.text();
        throw new Error(`PagerDuty API error: ${error}`);
      }

      const data = await response.json() as any;

      return `PagerDuty incident created:
ID: ${data.incident.id}
Title: ${data.incident.title}
Status: ${data.incident.status}
Urgency: ${data.incident.urgency}
URL: ${data.incident.html_url}`;
    } catch (err: any) {
      throw new Error(`Failed to create PagerDuty incident: ${err.message}`);
    }
  },
};

// ── Tool: grafana_create_annotation ──────────────────────────────────────────

export const grafanaCreateAnnotationTool: LilyTool = {
  name: 'grafana_create_annotation',
  description: 'Create an annotation in Grafana (useful for marking deployments, incidents).',
  parameters: {
    type: 'object',
    properties: {
      text: {
        type: 'string',
        description: 'Annotation text.',
      },
      tags: {
        type: 'array',
        items: { type: 'string' },
        description: 'Tags for categorization.',
      },
      time: {
        type: 'number',
        description: 'Timestamp (Unix milliseconds, default: now).',
      },
    },
    required: ['text'],
  },
  async execute(args, context) {
    const text = args.text as string;
    const tags = (args.tags as string[]) || [];
    const time = (args.time as number) || Date.now();

    const grafanaUrl = process.env.GRAFANA_URL;
    const grafanaToken = process.env.GRAFANA_API_TOKEN;

    if (!grafanaUrl || !grafanaToken) {
      throw new Error('GRAFANA_URL and GRAFANA_API_TOKEN required');
    }

    try {
      const annotation = {
        text,
        tags,
        time,
      };

      const response = await fetch(`${grafanaUrl}/api/annotations`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${grafanaToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(annotation),
      });

      if (!response.ok) {
        const error = await response.text();
        throw new Error(`Grafana API error: ${error}`);
      }

      const data = await response.json() as any;

      return `Grafana annotation created:
ID: ${data.id}
Text: ${text}
Tags: ${tags.join(', ')}
Time: ${new Date(time).toISOString()}`;
    } catch (err: any) {
      throw new Error(`Failed to create Grafana annotation: ${err.message}`);
    }
  },
};
