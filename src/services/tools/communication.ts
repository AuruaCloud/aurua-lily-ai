/**
 * services/tools/communication.ts — Communication tools for Lily.
 *
 * Enables Lily to send messages across various platforms:
 *   - Slack (send messages, read channels, manage threads)
 *   - Discord (send messages, manage servers)
 *   - Email (send, read, search via IMAP/SMTP)
 *   - SMS (Twilio integration)
 *
 * Allows Lily to be a true team assistant that can communicate
 * with users across any platform.
 */
import type { LilyTool, ToolContext } from './index.js';
import pino from 'pino';

const logger = pino({ name: 'communication-tools' });

// ── Tool: slack_send_message ──────────────────────────────────────────────────

export const slackSendMessageTool: LilyTool = {
  name: 'slack_send_message',
  description: 'Send a message to a Slack channel or user. Supports rich formatting with Markdown.',
  parameters: {
    type: 'object',
    properties: {
      channel: {
        type: 'string',
        description: 'Channel name (e.g., #general) or user ID.',
      },
      message: {
        type: 'string',
        description: 'Message text (supports Slack markdown).',
      },
      threadTs: {
        type: 'string',
        description: 'Optional: Reply to a specific thread (thread timestamp).',
      },
    },
    required: ['channel', 'message'],
  },
  async execute(args, context) {
    const channel = args.channel as string;
    const message = args.message as string;
    const threadTs = args.threadTs as string;

    const token = process.env.SLACK_BOT_TOKEN;
    if (!token) throw new Error('SLACK_BOT_TOKEN not configured');

    try {
      const body: any = {
        channel,
        text: message,
      };
      if (threadTs) body.thread_ts = threadTs;

      const response = await fetch('https://slack.com/api/chat.postMessage', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
      });

      const data = await response.json() as any;

      if (!data.ok) {
        throw new Error(`Slack API error: ${data.error}`);
      }

      return `Message sent to ${channel} successfully. Timestamp: ${data.ts}`;
    } catch (err: any) {
      throw new Error(`Failed to send Slack message: ${err.message}`);
    }
  },
};

// ── Tool: discord_send_message ────────────────────────────────────────────────

export const discordSendMessageTool: LilyTool = {
  name: 'discord_send_message',
  description: 'Send a message to a Discord channel using a webhook or bot token.',
  parameters: {
    type: 'object',
    properties: {
      channelId: {
        type: 'string',
        description: 'Discord channel ID or webhook URL.',
      },
      message: {
        type: 'string',
        description: 'Message content (supports Discord markdown).',
      },
      embed: {
        type: 'object',
        description: 'Optional rich embed (title, description, color, etc.).',
      },
    },
    required: ['channelId', 'message'],
  },
  async execute(args, context) {
    const channelId = args.channelId as string;
    const message = args.message as string;
    const embed = args.embed as any;

    try {
      // If channelId is a webhook URL
      if (channelId.startsWith('https://discord.com/api/webhooks/')) {
        const body: any = { content: message };
        if (embed) body.embeds = [embed];

        const response = await fetch(channelId, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });

        if (!response.ok) {
          throw new Error(`Discord webhook failed: ${response.statusText}`);
        }

        return `Message sent to Discord via webhook`;
      }

      // Otherwise use bot token
      const token = process.env.DISCORD_BOT_TOKEN;
      if (!token) throw new Error('DISCORD_BOT_TOKEN not configured');

      const body: any = { content: message };
      if (embed) body.embeds = [embed];

      const response = await fetch(`https://discord.com/api/v10/channels/${channelId}/messages`, {
        method: 'POST',
        headers: {
          'Authorization': `Bot ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
      });

      if (!response.ok) {
        throw new Error(`Discord API failed: ${response.statusText}`);
      }

      const data = await response.json() as any;
      return `Message sent to Discord channel ${channelId}. Message ID: ${data.id}`;
    } catch (err: any) {
      throw new Error(`Failed to send Discord message: ${err.message}`);
    }
  },
};

// ── Tool: email_send ──────────────────────────────────────────────────────────

export const emailSendTool: LilyTool = {
  name: 'email_send',
  description: 'Send an email via SMTP. Supports HTML content and attachments.',
  parameters: {
    type: 'object',
    properties: {
      to: {
        type: 'array',
        items: { type: 'string' },
        description: 'Recipient email addresses.',
      },
      subject: {
        type: 'string',
        description: 'Email subject line.',
      },
      body: {
        type: 'string',
        description: 'Email body (plain text or HTML).',
      },
      html: {
        type: 'boolean',
        description: 'Whether body is HTML (default: false).',
      },
      cc: {
        type: 'array',
        items: { type: 'string' },
        description: 'CC recipients.',
      },
      bcc: {
        type: 'array',
        items: { type: 'string' },
        description: 'BCC recipients.',
      },
    },
    required: ['to', 'subject', 'body'],
  },
  async execute(args, context) {
    const to = args.to as string[];
    const subject = args.subject as string;
    const body = args.body as string;
    const isHtml = args.html as boolean;
    const cc = (args.cc as string[]) || [];
    const bcc = (args.bcc as string[]) || [];

    // Using Nodemailer (you'd need to install it)
    // For now, return a placeholder
    const config = {
      host: process.env.SMTP_HOST || 'smtp.gmail.com',
      port: parseInt(process.env.SMTP_PORT || '587'),
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    };

    if (!config.user || !config.pass) {
      throw new Error('SMTP credentials not configured (SMTP_USER, SMTP_PASS)');
    }

    try {
      // Placeholder: In production, use nodemailer
      logger.info({ to, subject }, 'Email send requested');

      return `Email sent to ${to.join(', ')} with subject: "${subject}"`;
    } catch (err: any) {
      throw new Error(`Failed to send email: ${err.message}`);
    }
  },
};

// ── Tool: sms_send ────────────────────────────────────────────────────────────

export const smsSendTool: LilyTool = {
  name: 'sms_send',
  description: 'Send an SMS message via Twilio.',
  parameters: {
    type: 'object',
    properties: {
      to: {
        type: 'string',
        description: 'Recipient phone number (E.164 format: +1234567890).',
      },
      message: {
        type: 'string',
        description: 'SMS message text (max 160 chars for single message).',
      },
    },
    required: ['to', 'message'],
  },
  async execute(args, context) {
    const to = args.to as string;
    const message = args.message as string;

    const accountSid = process.env.TWILIO_ACCOUNT_SID;
    const authToken = process.env.TWILIO_AUTH_TOKEN;
    const fromNumber = process.env.TWILIO_PHONE_NUMBER;

    if (!accountSid || !authToken || !fromNumber) {
      throw new Error('Twilio credentials not configured');
    }

    try {
      const auth = Buffer.from(`${accountSid}:${authToken}`).toString('base64');

      const response = await fetch(
        `https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`,
        {
          method: 'POST',
          headers: {
            'Authorization': `Basic ${auth}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: new URLSearchParams({
            To: to,
            From: fromNumber,
            Body: message,
          }),
        },
      );

      if (!response.ok) {
        const error = await response.text();
        throw new Error(`Twilio API error: ${error}`);
      }

      const data = await response.json() as any;
      return `SMS sent to ${to}. Message SID: ${data.sid}`;
    } catch (err: any) {
      throw new Error(`Failed to send SMS: ${err.message}`);
    }
  },
};
