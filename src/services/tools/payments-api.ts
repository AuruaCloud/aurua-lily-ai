/**
 * services/tools/payments-api.ts — Payment and API integration tools for Lily.
 *
 * Enables Lily to handle payments and interact with various APIs:
 *   - Stripe (payments, subscriptions, customers)
 *   - PayPal (payments, invoices)
 *   - REST API generic client
 *   - GraphQL queries
 *   - Webhook management
 *
 * Makes Lily capable of handling business operations.
 */
import type { LilyTool, ToolContext } from './index.js';
import pino from 'pino';

const logger = pino({ name: 'payments-api-tools' });

// ── Tool: stripe_create_payment ──────────────────────────────────────────────

export const stripeCreatePaymentTool: LilyTool = {
  name: 'stripe_create_payment',
  description: 'Create a Stripe payment intent for processing payments.',
  parameters: {
    type: 'object',
    properties: {
      amount: {
        type: 'number',
        description: 'Amount in cents (e.g., 1000 = $10.00).',
      },
      currency: {
        type: 'string',
        description: 'Currency code (e.g., "usd", "eur").',
      },
      description: {
        type: 'string',
        description: 'Payment description.',
      },
      customer: {
        type: 'string',
        description: 'Stripe customer ID (optional).',
      },
    },
    required: ['amount', 'currency'],
  },
  async execute(args, context) {
    const amount = args.amount as number;
    const currency = args.currency as string;
    const description = args.description as string;
    const customer = args.customer as string;

    const stripeApiKey = process.env.STRIPE_API_KEY;
    if (!stripeApiKey) {
      throw new Error('STRIPE_API_KEY not configured');
    }

    try {
      const body = new URLSearchParams({
        amount: String(amount),
        currency,
        ...(description && { description }),
        ...(customer && { customer }),
      });

      const response = await fetch('https://api.stripe.com/v1/payment_intents', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${stripeApiKey}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body,
      });

      if (!response.ok) {
        const error = await response.json() as any;
        throw new Error(error.error.message);
      }

      const data = await response.json() as any;
      return `Payment intent created:
ID: ${data.id}
Amount: ${amount / 100} ${currency.toUpperCase()}
Status: ${data.status}
Client Secret: ${data.client_secret}`;
    } catch (err: any) {
      throw new Error(`Stripe payment creation failed: ${err.message}`);
    }
  },
};

// ── Tool: stripe_create_customer ─────────────────────────────────────────────

export const stripeCreateCustomerTool: LilyTool = {
  name: 'stripe_create_customer',
  description: 'Create a customer in Stripe.',
  parameters: {
    type: 'object',
    properties: {
      email: {
        type: 'string',
        description: 'Customer email address.',
      },
      name: {
        type: 'string',
        description: 'Customer name.',
      },
      metadata: {
        type: 'object',
        description: 'Additional metadata (key-value pairs).',
      },
    },
    required: ['email'],
  },
  async execute(args, context) {
    const email = args.email as string;
    const name = args.name as string;
    const metadata = (args.metadata as Record<string, string>) || {};

    const stripeApiKey = process.env.STRIPE_API_KEY;
    if (!stripeApiKey) {
      throw new Error('STRIPE_API_KEY not configured');
    }

    try {
      const body = new URLSearchParams({
        email,
        ...(name && { name }),
      });

      for (const [key, value] of Object.entries(metadata)) {
        body.append(`metadata[${key}]`, value);
      }

      const response = await fetch('https://api.stripe.com/v1/customers', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${stripeApiKey}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body,
      });

      if (!response.ok) {
        const error = await response.json() as any;
        throw new Error(error.error.message);
      }

      const data = await response.json() as any;
      return `Stripe customer created:
ID: ${data.id}
Email: ${data.email}
Name: ${data.name || 'N/A'}
Created: ${new Date(data.created * 1000).toISOString()}`;
    } catch (err: any) {
      throw new Error(`Stripe customer creation failed: ${err.message}`);
    }
  },
};

// ── Tool: rest_api_call ──────────────────────────────────────────────────────

export const restApiCallTool: LilyTool = {
  name: 'rest_api_call',
  description: 'Make a generic REST API call (GET, POST, PUT, DELETE, PATCH).',
  parameters: {
    type: 'object',
    properties: {
      url: {
        type: 'string',
        description: 'Full API endpoint URL.',
      },
      method: {
        type: 'string',
        enum: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'],
        description: 'HTTP method.',
      },
      headers: {
        type: 'object',
        description: 'Request headers as key-value pairs.',
      },
      body: {
        type: 'object',
        description: 'Request body (for POST/PUT/PATCH).',
      },
      auth: {
        type: 'object',
        description: 'Authentication: { type: "bearer|basic|api-key", token: "..." }',
      },
    },
    required: ['url', 'method'],
  },
  async execute(args, context) {
    const url = args.url as string;
    const method = args.method as string;
    const headers = (args.headers as Record<string, string>) || {};
    const body = args.body as any;
    const auth = args.auth as any;

    try {
      // Add authentication
      if (auth) {
        if (auth.type === 'bearer') {
          headers['Authorization'] = `Bearer ${auth.token}`;
        } else if (auth.type === 'basic') {
          const encoded = Buffer.from(`${auth.username}:${auth.password}`).toString('base64');
          headers['Authorization'] = `Basic ${encoded}`;
        } else if (auth.type === 'api-key') {
          headers[auth.headerName || 'X-API-Key'] = auth.token;
        }
      }

      if (body) {
        headers['Content-Type'] = headers['Content-Type'] || 'application/json';
      }

      const response = await fetch(url, {
        method,
        headers,
        ...(body && { body: JSON.stringify(body) }),
      });

      const contentType = response.headers.get('content-type');
      let responseBody: any;

      if (contentType?.includes('application/json')) {
        responseBody = await response.json();
      } else {
        responseBody = await response.text();
      }

      return JSON.stringify({
        status: response.status,
        statusText: response.statusText,
        headers: Object.fromEntries(response.headers.entries()),
        body: responseBody,
      }, null, 2);
    } catch (err: any) {
      throw new Error(`REST API call failed: ${err.message}`);
    }
  },
};

// ── Tool: graphql_query ──────────────────────────────────────────────────────

export const graphqlQueryTool: LilyTool = {
  name: 'graphql_query',
  description: 'Execute a GraphQL query or mutation.',
  parameters: {
    type: 'object',
    properties: {
      endpoint: {
        type: 'string',
        description: 'GraphQL API endpoint URL.',
      },
      query: {
        type: 'string',
        description: 'GraphQL query or mutation string.',
      },
      variables: {
        type: 'object',
        description: 'Query variables as key-value pairs.',
      },
      authToken: {
        type: 'string',
        description: 'Bearer token for authentication.',
      },
    },
    required: ['endpoint', 'query'],
  },
  async execute(args, context) {
    const endpoint = args.endpoint as string;
    const query = args.query as string;
    const variables = args.variables as any;
    const authToken = args.authToken as string;

    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };

      if (authToken) {
        headers['Authorization'] = `Bearer ${authToken}`;
      }

      const response = await fetch(endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify({ query, variables }),
      });

      const data = await response.json() as any;

      if (data.errors) {
        throw new Error(data.errors.map((e: any) => e.message).join(', '));
      }

      return JSON.stringify(data.data, null, 2);
    } catch (err: any) {
      throw new Error(`GraphQL query failed: ${err.message}`);
    }
  },
};

// ── Tool: webhook_send ───────────────────────────────────────────────────────

export const webhookSendTool: LilyTool = {
  name: 'webhook_send',
  description: 'Send a webhook POST request with a JSON payload.',
  parameters: {
    type: 'object',
    properties: {
      url: {
        type: 'string',
        description: 'Webhook URL to send to.',
      },
      payload: {
        type: 'object',
        description: 'JSON payload to send.',
      },
      headers: {
        type: 'object',
        description: 'Additional headers (optional).',
      },
    },
    required: ['url', 'payload'],
  },
  async execute(args, context) {
    const url = args.url as string;
    const payload = args.payload as any;
    const headers = (args.headers as Record<string, string>) || {};

    try {
      headers['Content-Type'] = 'application/json';

      const response = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
      });

      return `Webhook sent to ${url}
Status: ${response.status} ${response.statusText}
Response: ${await response.text()}`;
    } catch (err: any) {
      throw new Error(`Webhook send failed: ${err.message}`);
    }
  },
};
