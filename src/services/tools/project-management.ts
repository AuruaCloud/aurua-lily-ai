/**
 * services/tools/project-management.ts — Project management integration tools.
 *
 * Enables Lily to interact with popular project management platforms:
 *   - Jira (issues, sprints, boards)
 *   - Linear (issues, projects, cycles)
 *   - Asana (tasks, projects, teams)
 *   - Trello (boards, cards, lists)
 *   - Monday.com (boards, items, groups)
 *
 * Makes Lily a powerful project assistant that can create tasks,
 * update status, and track progress across platforms.
 */
import type { LilyTool, ToolContext } from './index.js';
import pino from 'pino';

const logger = pino({ name: 'project-management-tools' });

// ── Tool: jira_create_issue ──────────────────────────────────────────────────

export const jiraCreateIssueTool: LilyTool = {
  name: 'jira_create_issue',
  description: 'Create a Jira issue/ticket in a project.',
  parameters: {
    type: 'object',
    properties: {
      projectKey: {
        type: 'string',
        description: 'Jira project key (e.g., "PROJ").',
      },
      summary: {
        type: 'string',
        description: 'Issue title/summary.',
      },
      description: {
        type: 'string',
        description: 'Detailed issue description (supports Markdown).',
      },
      issueType: {
        type: 'string',
        enum: ['Bug', 'Task', 'Story', 'Epic'],
        description: 'Issue type (default: Task).',
      },
      priority: {
        type: 'string',
        enum: ['Highest', 'High', 'Medium', 'Low', 'Lowest'],
        description: 'Issue priority (default: Medium).',
      },
      assignee: {
        type: 'string',
        description: 'Assignee email or username.',
      },
    },
    required: ['projectKey', 'summary'],
  },
  async execute(args, context) {
    const projectKey = args.projectKey as string;
    const summary = args.summary as string;
    const description = (args.description as string) || '';
    const issueType = (args.issueType as string) || 'Task';
    const priority = (args.priority as string) || 'Medium';
    const assignee = args.assignee as string;

    const jiraUrl = process.env.JIRA_URL; // e.g., https://yourcompany.atlassian.net
    const jiraEmail = process.env.JIRA_EMAIL;
    const jiraApiKey = process.env.JIRA_API_KEY;

    if (!jiraUrl || !jiraEmail || !jiraApiKey) {
      throw new Error('Jira credentials not configured (JIRA_URL, JIRA_EMAIL, JIRA_API_KEY)');
    }

    try {
      const auth = Buffer.from(`${jiraEmail}:${jiraApiKey}`).toString('base64');

      const body: any = {
        fields: {
          project: { key: projectKey },
          summary,
          description: {
            type: 'doc',
            version: 1,
            content: [
              {
                type: 'paragraph',
                content: [{ type: 'text', text: description }],
              },
            ],
          },
          issuetype: { name: issueType },
          priority: { name: priority },
        },
      };

      if (assignee) {
        body.fields.assignee = { name: assignee };
      }

      const response = await fetch(`${jiraUrl}/rest/api/3/issue`, {
        method: 'POST',
        headers: {
          'Authorization': `Basic ${auth}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
      });

      if (!response.ok) {
        const error = await response.text();
        throw new Error(`Jira API error: ${error}`);
      }

      const data = await response.json() as any;
      return `Jira issue created: ${data.key}\nURL: ${jiraUrl}/browse/${data.key}`;
    } catch (err: any) {
      throw new Error(`Failed to create Jira issue: ${err.message}`);
    }
  },
};

// ── Tool: jira_search_issues ─────────────────────────────────────────────────

export const jiraSearchIssuesTool: LilyTool = {
  name: 'jira_search_issues',
  description: 'Search Jira issues using JQL (Jira Query Language).',
  parameters: {
    type: 'object',
    properties: {
      jql: {
        type: 'string',
        description: 'JQL query (e.g., "project = PROJ AND status = Open").',
      },
      maxResults: {
        type: 'number',
        description: 'Maximum number of results (default: 50).',
      },
    },
    required: ['jql'],
  },
  async execute(args, context) {
    const jql = args.jql as string;
    const maxResults = (args.maxResults as number) || 50;

    const jiraUrl = process.env.JIRA_URL;
    const jiraEmail = process.env.JIRA_EMAIL;
    const jiraApiKey = process.env.JIRA_API_KEY;

    if (!jiraUrl || !jiraEmail || !jiraApiKey) {
      throw new Error('Jira credentials not configured');
    }

    try {
      const auth = Buffer.from(`${jiraEmail}:${jiraApiKey}`).toString('base64');

      const response = await fetch(
        `${jiraUrl}/rest/api/3/search?jql=${encodeURIComponent(jql)}&maxResults=${maxResults}`,
        {
          headers: {
            'Authorization': `Basic ${auth}`,
            'Content-Type': 'application/json',
          },
        },
      );

      if (!response.ok) {
        const error = await response.text();
        throw new Error(`Jira API error: ${error}`);
      }

      const data = await response.json() as any;

      const issues = data.issues.map((issue: any) => ({
        key: issue.key,
        summary: issue.fields.summary,
        status: issue.fields.status.name,
        assignee: issue.fields.assignee?.displayName || 'Unassigned',
        priority: issue.fields.priority?.name || 'None',
        url: `${jiraUrl}/browse/${issue.key}`,
      }));

      return JSON.stringify({
        total: data.total,
        count: issues.length,
        issues,
      }, null, 2);
    } catch (err: any) {
      throw new Error(`Jira search failed: ${err.message}`);
    }
  },
};

// ── Tool: linear_create_issue ────────────────────────────────────────────────

export const linearCreateIssueTool: LilyTool = {
  name: 'linear_create_issue',
  description: 'Create an issue in Linear.',
  parameters: {
    type: 'object',
    properties: {
      teamId: {
        type: 'string',
        description: 'Linear team ID.',
      },
      title: {
        type: 'string',
        description: 'Issue title.',
      },
      description: {
        type: 'string',
        description: 'Issue description (supports Markdown).',
      },
      priority: {
        type: 'number',
        description: 'Priority (0=None, 1=Urgent, 2=High, 3=Medium, 4=Low).',
      },
      assigneeId: {
        type: 'string',
        description: 'Assignee user ID.',
      },
    },
    required: ['teamId', 'title'],
  },
  async execute(args, context) {
    const teamId = args.teamId as string;
    const title = args.title as string;
    const description = args.description as string;
    const priority = args.priority as number;
    const assigneeId = args.assigneeId as string;

    const linearApiKey = process.env.LINEAR_API_KEY;
    if (!linearApiKey) {
      throw new Error('LINEAR_API_KEY not configured');
    }

    try {
      const mutation = `
        mutation IssueCreate($input: IssueCreateInput!) {
          issueCreate(input: $input) {
            success
            issue {
              id
              identifier
              url
            }
          }
        }
      `;

      const variables = {
        input: {
          teamId,
          title,
          description,
          priority,
          assigneeId,
        },
      };

      const response = await fetch('https://api.linear.app/graphql', {
        method: 'POST',
        headers: {
          'Authorization': linearApiKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ query: mutation, variables }),
      });

      const data = await response.json() as any;

      if (data.errors) {
        throw new Error(data.errors[0].message);
      }

      const issue = data.data.issueCreate.issue;
      return `Linear issue created: ${issue.identifier}\nURL: ${issue.url}`;
    } catch (err: any) {
      throw new Error(`Linear issue creation failed: ${err.message}`);
    }
  },
};

// ── Tool: asana_create_task ──────────────────────────────────────────────────

export const asanaCreateTaskTool: LilyTool = {
  name: 'asana_create_task',
  description: 'Create a task in Asana.',
  parameters: {
    type: 'object',
    properties: {
      workspace: {
        type: 'string',
        description: 'Asana workspace GID.',
      },
      project: {
        type: 'string',
        description: 'Project GID to add task to.',
      },
      name: {
        type: 'string',
        description: 'Task name.',
      },
      notes: {
        type: 'string',
        description: 'Task notes/description.',
      },
      assignee: {
        type: 'string',
        description: 'Assignee email or GID.',
      },
      dueOn: {
        type: 'string',
        description: 'Due date (YYYY-MM-DD format).',
      },
    },
    required: ['workspace', 'name'],
  },
  async execute(args, context) {
    const workspace = args.workspace as string;
    const project = args.project as string;
    const name = args.name as string;
    const notes = args.notes as string;
    const assignee = args.assignee as string;
    const dueOn = args.dueOn as string;

    const asanaApiKey = process.env.ASANA_API_KEY;
    if (!asanaApiKey) {
      throw new Error('ASANA_API_KEY not configured');
    }

    try {
      const body: any = {
        data: {
          workspace,
          name,
          notes,
          due_on: dueOn,
        },
      };

      if (project) body.data.projects = [project];
      if (assignee) body.data.assignee = assignee;

      const response = await fetch('https://app.asana.com/api/1.0/tasks', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${asanaApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
      });

      if (!response.ok) {
        const error = await response.text();
        throw new Error(`Asana API error: ${error}`);
      }

      const data = await response.json() as any;
      return `Asana task created: ${data.data.name}\nGID: ${data.data.gid}\nURL: ${data.data.permalink_url}`;
    } catch (err: any) {
      throw new Error(`Asana task creation failed: ${err.message}`);
    }
  },
};

// ── Tool: trello_create_card ─────────────────────────────────────────────────

export const trelloCreateCardTool: LilyTool = {
  name: 'trello_create_card',
  description: 'Create a card in a Trello board list.',
  parameters: {
    type: 'object',
    properties: {
      listId: {
        type: 'string',
        description: 'Trello list ID to add the card to.',
      },
      name: {
        type: 'string',
        description: 'Card name/title.',
      },
      desc: {
        type: 'string',
        description: 'Card description (supports Markdown).',
      },
      due: {
        type: 'string',
        description: 'Due date (ISO 8601 format).',
      },
    },
    required: ['listId', 'name'],
  },
  async execute(args, context) {
    const listId = args.listId as string;
    const name = args.name as string;
    const desc = args.desc as string;
    const due = args.due as string;

    const trelloApiKey = process.env.TRELLO_API_KEY;
    const trelloToken = process.env.TRELLO_TOKEN;

    if (!trelloApiKey || !trelloToken) {
      throw new Error('Trello credentials not configured (TRELLO_API_KEY, TRELLO_TOKEN)');
    }

    try {
      const params = new URLSearchParams({
        key: trelloApiKey,
        token: trelloToken,
        idList: listId,
        name,
        ...(desc && { desc }),
        ...(due && { due }),
      });

      const response = await fetch(`https://api.trello.com/1/cards?${params}`, {
        method: 'POST',
      });

      if (!response.ok) {
        const error = await response.text();
        throw new Error(`Trello API error: ${error}`);
      }

      const data = await response.json() as any;
      return `Trello card created: ${data.name}\nID: ${data.id}\nURL: ${data.url}`;
    } catch (err: any) {
      throw new Error(`Trello card creation failed: ${err.message}`);
    }
  },
};
