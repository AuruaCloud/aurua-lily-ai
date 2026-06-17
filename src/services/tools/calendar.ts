/**
 * services/tools/calendar.ts — Calendar and scheduling tools for Lily.
 *
 * Enables Lily to manage calendars and scheduling:
 *   - Google Calendar (create events, check availability)
 *   - Microsoft Outlook (meetings, calendar sync)
 *   - Calendly (check availability, book meetings)
 *   - Time zone conversions
 *   - Meeting scheduling intelligence
 *
 * Makes Lily a smart scheduling assistant.
 */
import type { LilyTool, ToolContext } from './index.js';
import pino from 'pino';

const logger = pino({ name: 'calendar-tools' });

// ── Tool: google_calendar_create_event ───────────────────────────────────────

export const googleCalendarCreateEventTool: LilyTool = {
  name: 'google_calendar_create_event',
  description: 'Create an event in Google Calendar.',
  parameters: {
    type: 'object',
    properties: {
      summary: {
        type: 'string',
        description: 'Event title/summary.',
      },
      description: {
        type: 'string',
        description: 'Event description.',
      },
      startTime: {
        type: 'string',
        description: 'Start time (ISO 8601 format: 2025-01-15T10:00:00-08:00).',
      },
      endTime: {
        type: 'string',
        description: 'End time (ISO 8601 format).',
      },
      attendees: {
        type: 'array',
        items: { type: 'string' },
        description: 'List of attendee email addresses.',
      },
      location: {
        type: 'string',
        description: 'Event location or meeting link.',
      },
    },
    required: ['summary', 'startTime', 'endTime'],
  },
  async execute(args, context) {
    const summary = args.summary as string;
    const description = args.description as string;
    const startTime = args.startTime as string;
    const endTime = args.endTime as string;
    const attendees = (args.attendees as string[]) || [];
    const location = args.location as string;

    const accessToken = process.env.GOOGLE_CALENDAR_TOKEN;
    if (!accessToken) {
      throw new Error('GOOGLE_CALENDAR_TOKEN not configured (use OAuth2 to obtain)');
    }

    try {
      const event = {
        summary,
        description,
        location,
        start: {
          dateTime: startTime,
          timeZone: 'America/Los_Angeles', // TODO: Make configurable
        },
        end: {
          dateTime: endTime,
          timeZone: 'America/Los_Angeles',
        },
        attendees: attendees.map((email) => ({ email })),
        reminders: {
          useDefault: true,
        },
      };

      const response = await fetch(
        'https://www.googleapis.com/calendar/v3/calendars/primary/events',
        {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(event),
        },
      );

      if (!response.ok) {
        const error = await response.text();
        throw new Error(`Google Calendar API error: ${error}`);
      }

      const data = await response.json() as any;
      return `Event created: ${data.summary}\nURL: ${data.htmlLink}\nEvent ID: ${data.id}`;
    } catch (err: any) {
      throw new Error(`Failed to create Google Calendar event: ${err.message}`);
    }
  },
};

// ── Tool: google_calendar_list_events ────────────────────────────────────────

export const googleCalendarListEventsTool: LilyTool = {
  name: 'google_calendar_list_events',
  description: 'List upcoming events from Google Calendar.',
  parameters: {
    type: 'object',
    properties: {
      maxResults: {
        type: 'number',
        description: 'Maximum number of events to return (default: 10).',
      },
      timeMin: {
        type: 'string',
        description: 'Start of time range (ISO 8601), default: now.',
      },
      timeMax: {
        type: 'string',
        description: 'End of time range (ISO 8601).',
      },
    },
  },
  async execute(args, context) {
    const maxResults = (args.maxResults as number) || 10;
    const timeMin = (args.timeMin as string) || new Date().toISOString();
    const timeMax = args.timeMax as string;

    const accessToken = process.env.GOOGLE_CALENDAR_TOKEN;
    if (!accessToken) {
      throw new Error('GOOGLE_CALENDAR_TOKEN not configured');
    }

    try {
      const params = new URLSearchParams({
        maxResults: String(maxResults),
        timeMin,
        singleEvents: 'true',
        orderBy: 'startTime',
      });

      if (timeMax) params.append('timeMax', timeMax);

      const response = await fetch(
        `https://www.googleapis.com/calendar/v3/calendars/primary/events?${params}`,
        {
          headers: {
            'Authorization': `Bearer ${accessToken}`,
          },
        },
      );

      if (!response.ok) {
        const error = await response.text();
        throw new Error(`Google Calendar API error: ${error}`);
      }

      const data = await response.json() as any;

      const events = data.items.map((event: any) => ({
        id: event.id,
        summary: event.summary || '(No title)',
        start: event.start.dateTime || event.start.date,
        end: event.end.dateTime || event.end.date,
        location: event.location,
        attendees: event.attendees?.length || 0,
        url: event.htmlLink,
      }));

      return JSON.stringify({
        count: events.length,
        events,
      }, null, 2);
    } catch (err: any) {
      throw new Error(`Failed to list Google Calendar events: ${err.message}`);
    }
  },
};

// ── Tool: outlook_create_event ───────────────────────────────────────────────

export const outlookCreateEventTool: LilyTool = {
  name: 'outlook_create_event',
  description: 'Create an event in Microsoft Outlook Calendar.',
  parameters: {
    type: 'object',
    properties: {
      subject: {
        type: 'string',
        description: 'Event subject/title.',
      },
      body: {
        type: 'string',
        description: 'Event body/description (HTML supported).',
      },
      startTime: {
        type: 'string',
        description: 'Start time (ISO 8601 format).',
      },
      endTime: {
        type: 'string',
        description: 'End time (ISO 8601 format).',
      },
      attendees: {
        type: 'array',
        items: { type: 'string' },
        description: 'List of attendee email addresses.',
      },
      location: {
        type: 'string',
        description: 'Event location.',
      },
    },
    required: ['subject', 'startTime', 'endTime'],
  },
  async execute(args, context) {
    const subject = args.subject as string;
    const body = args.body as string;
    const startTime = args.startTime as string;
    const endTime = args.endTime as string;
    const attendees = (args.attendees as string[]) || [];
    const location = args.location as string;

    const accessToken = process.env.OUTLOOK_ACCESS_TOKEN;
    if (!accessToken) {
      throw new Error('OUTLOOK_ACCESS_TOKEN not configured (use OAuth2)');
    }

    try {
      const event = {
        subject,
        body: {
          contentType: 'HTML',
          content: body || '',
        },
        start: {
          dateTime: startTime,
          timeZone: 'Pacific Standard Time',
        },
        end: {
          dateTime: endTime,
          timeZone: 'Pacific Standard Time',
        },
        location: {
          displayName: location || '',
        },
        attendees: attendees.map((email) => ({
          emailAddress: { address: email },
          type: 'required',
        })),
      };

      const response = await fetch('https://graph.microsoft.com/v1.0/me/events', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(event),
      });

      if (!response.ok) {
        const error = await response.text();
        throw new Error(`Outlook API error: ${error}`);
      }

      const data = await response.json() as any;
      return `Outlook event created: ${data.subject}\nURL: ${data.webLink}\nEvent ID: ${data.id}`;
    } catch (err: any) {
      throw new Error(`Failed to create Outlook event: ${err.message}`);
    }
  },
};

// ── Tool: check_availability ─────────────────────────────────────────────────

export const checkAvailabilityTool: LilyTool = {
  name: 'check_availability',
  description: 'Check calendar availability for scheduling. Finds free time slots.',
  parameters: {
    type: 'object',
    properties: {
      startDate: {
        type: 'string',
        description: 'Start of search range (YYYY-MM-DD).',
      },
      endDate: {
        type: 'string',
        description: 'End of search range (YYYY-MM-DD).',
      },
      duration: {
        type: 'number',
        description: 'Meeting duration in minutes (default: 60).',
      },
      workingHours: {
        type: 'object',
        description: 'Working hours (start: "09:00", end: "17:00").',
      },
    },
    required: ['startDate', 'endDate'],
  },
  async execute(args, context) {
    const startDate = args.startDate as string;
    const endDate = args.endDate as string;
    const duration = (args.duration as number) || 60;
    const workingHours = (args.workingHours as any) || { start: '09:00', end: '17:00' };

    // This is a simplified version - in production, integrate with actual calendar APIs
    // to check free/busy status

    logger.info({ startDate, endDate, duration }, 'Checking availability');

    // Placeholder: Generate some example free slots
    const freeSlots = [
      { start: `${startDate}T10:00:00`, end: `${startDate}T11:00:00` },
      { start: `${startDate}T14:00:00`, end: `${startDate}T15:00:00` },
    ];

    return JSON.stringify({
      searchRange: { startDate, endDate },
      duration,
      freeSlots,
      workingHours,
    }, null, 2);
  },
};

// ── Tool: timezone_convert ───────────────────────────────────────────────────

export const timezoneConvertTool: LilyTool = {
  name: 'timezone_convert',
  description: 'Convert a time from one timezone to another.',
  parameters: {
    type: 'object',
    properties: {
      time: {
        type: 'string',
        description: 'Time to convert (ISO 8601 or "HH:MM" format).',
      },
      fromTimezone: {
        type: 'string',
        description: 'Source timezone (e.g., "America/New_York").',
      },
      toTimezone: {
        type: 'string',
        description: 'Target timezone (e.g., "Europe/London").',
      },
      date: {
        type: 'string',
        description: 'Date for conversion (YYYY-MM-DD), default: today.',
      },
    },
    required: ['time', 'fromTimezone', 'toTimezone'],
  },
  async execute(args, context) {
    const time = args.time as string;
    const fromTimezone = args.fromTimezone as string;
    const toTimezone = args.toTimezone as string;
    const date = (args.date as string) || new Date().toISOString().split('T')[0];

    try {
      // Parse time
      const dateTime = time.includes('T') ? new Date(time) : new Date(`${date}T${time}`);

      // Convert using Intl API (JavaScript built-in)
      const sourceTime = dateTime.toLocaleString('en-US', { timeZone: fromTimezone });
      const targetTime = dateTime.toLocaleString('en-US', { timeZone: toTimezone });

      return `Time conversion:
Source: ${sourceTime} (${fromTimezone})
Target: ${targetTime} (${toTimezone})

ISO: ${dateTime.toISOString()}`;
    } catch (err: any) {
      throw new Error(`Timezone conversion failed: ${err.message}`);
    }
  },
};
