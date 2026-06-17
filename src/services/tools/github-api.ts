/**
 * services/tools/github-api.ts — GitHub API integration tools for Lily.
 *
 * Enables Lily to interact with GitHub:
 *   - Create/update/close issues
 *   - Create/merge pull requests
 *   - Search repositories
 *   - View workflows and actions
 *   - Comment on PRs/issues
 *   - Manage branches
 *
 * Uses the Octokit SDK for clean GitHub API interactions.
 */
import { Octokit } from '@octokit/rest';
import type { LilyTool, ToolContext } from './index.js';
import pino from 'pino';

const logger = pino({ name: 'github-tools' });

// Initialize Octokit (requires GITHUB_TOKEN env var)
function getOctokit(): Octokit {
  const token = process.env.GITHUB_TOKEN;
  if (!token) {
    throw new Error('GITHUB_TOKEN environment variable not set');
  }
  return new Octokit({ auth: token });
}

// ── Tool: github_create_issue ─────────────────────────────────────────────────

export const githubCreateIssueTool: LilyTool = {
  name: 'github_create_issue',
  description: 'Create a new GitHub issue in a repository.',
  parameters: {
    type: 'object',
    properties: {
      owner: {
        type: 'string',
        description: 'Repository owner (username or org).',
      },
      repo: {
        type: 'string',
        description: 'Repository name.',
      },
      title: {
        type: 'string',
        description: 'Issue title.',
      },
      body: {
        type: 'string',
        description: 'Issue description (supports Markdown).',
      },
      labels: {
        type: 'array',
        items: { type: 'string' },
        description: 'Optional labels to apply.',
      },
      assignees: {
        type: 'array',
        items: { type: 'string' },
        description: 'Optional GitHub usernames to assign.',
      },
    },
    required: ['owner', 'repo', 'title'],
  },
  async execute(args, context) {
    const owner = args.owner as string;
    const repo = args.repo as string;
    const title = args.title as string;
    const body = (args.body as string) || '';
    const labels = (args.labels as string[]) || [];
    const assignees = (args.assignees as string[]) || [];

    try {
      const octokit = getOctokit();
      const response = await octokit.issues.create({
        owner,
        repo,
        title,
        body,
        labels,
        assignees,
      });

      return `Created issue #${response.data.number}: ${response.data.html_url}`;
    } catch (err: any) {
      throw new Error(`Failed to create issue: ${err.message}`);
    }
  },
};

// ── Tool: github_create_pr ───────────────────────────────────────────────────

export const githubCreatePRTool: LilyTool = {
  name: 'github_create_pr',
  description: 'Create a new pull request on GitHub.',
  parameters: {
    type: 'object',
    properties: {
      owner: {
        type: 'string',
        description: 'Repository owner.',
      },
      repo: {
        type: 'string',
        description: 'Repository name.',
      },
      title: {
        type: 'string',
        description: 'PR title.',
      },
      body: {
        type: 'string',
        description: 'PR description.',
      },
      head: {
        type: 'string',
        description: 'Branch name containing changes.',
      },
      base: {
        type: 'string',
        description: 'Base branch to merge into (default: main).',
      },
      draft: {
        type: 'boolean',
        description: 'Create as draft PR.',
      },
    },
    required: ['owner', 'repo', 'title', 'head'],
  },
  async execute(args, context) {
    const owner = args.owner as string;
    const repo = args.repo as string;
    const title = args.title as string;
    const body = (args.body as string) || '';
    const head = args.head as string;
    const base = (args.base as string) || 'main';
    const draft = args.draft as boolean;

    try {
      const octokit = getOctokit();
      const response = await octokit.pulls.create({
        owner,
        repo,
        title,
        body,
        head,
        base,
        draft,
      });

      return `Created PR #${response.data.number}: ${response.data.html_url}`;
    } catch (err: any) {
      throw new Error(`Failed to create PR: ${err.message}`);
    }
  },
};

// ── Tool: github_search_repos ─────────────────────────────────────────────────

export const githubSearchReposTool: LilyTool = {
  name: 'github_search_repos',
  description: 'Search GitHub repositories by keywords, language, stars, etc.',
  parameters: {
    type: 'object',
    properties: {
      query: {
        type: 'string',
        description: 'Search query (supports GitHub search syntax, e.g., "language:typescript stars:>1000").',
      },
      sort: {
        type: 'string',
        enum: ['stars', 'forks', 'updated'],
        description: 'Sort results by stars, forks, or recently updated.',
      },
      maxResults: {
        type: 'number',
        description: 'Maximum number of results (default: 10).',
      },
    },
    required: ['query'],
  },
  async execute(args, context) {
    const query = args.query as string;
    const sort = (args.sort as 'stars' | 'forks' | 'updated') || 'stars';
    const maxResults = (args.maxResults as number) || 10;

    try {
      const octokit = getOctokit();
      const response = await octokit.search.repos({
        q: query,
        sort,
        per_page: maxResults,
      });

      if (response.data.items.length === 0) {
        return `No repositories found matching: ${query}`;
      }

      const results = response.data.items.map((repo) => ({
        name: repo.full_name,
        description: repo.description,
        stars: repo.stargazers_count,
        language: repo.language,
        url: repo.html_url,
      }));

      return JSON.stringify(results, null, 2);
    } catch (err: any) {
      throw new Error(`GitHub search failed: ${err.message}`);
    }
  },
};

// ── Tool: github_comment ──────────────────────────────────────────────────────

export const githubCommentTool: LilyTool = {
  name: 'github_comment',
  description: 'Add a comment to a GitHub issue or pull request.',
  parameters: {
    type: 'object',
    properties: {
      owner: {
        type: 'string',
        description: 'Repository owner.',
      },
      repo: {
        type: 'string',
        description: 'Repository name.',
      },
      issueNumber: {
        type: 'number',
        description: 'Issue or PR number.',
      },
      body: {
        type: 'string',
        description: 'Comment text (Markdown supported).',
      },
    },
    required: ['owner', 'repo', 'issueNumber', 'body'],
  },
  async execute(args, context) {
    const owner = args.owner as string;
    const repo = args.repo as string;
    const issueNumber = args.issueNumber as number;
    const body = args.body as string;

    try {
      const octokit = getOctokit();
      const response = await octokit.issues.createComment({
        owner,
        repo,
        issue_number: issueNumber,
        body,
      });

      return `Added comment to #${issueNumber}: ${response.data.html_url}`;
    } catch (err: any) {
      throw new Error(`Failed to add comment: ${err.message}`);
    }
  },
};

// ── Tool: github_get_issue ────────────────────────────────────────────────────

export const githubGetIssueTool: LilyTool = {
  name: 'github_get_issue',
  description: 'Get details about a specific GitHub issue or pull request.',
  parameters: {
    type: 'object',
    properties: {
      owner: {
        type: 'string',
        description: 'Repository owner.',
      },
      repo: {
        type: 'string',
        description: 'Repository name.',
      },
      issueNumber: {
        type: 'number',
        description: 'Issue or PR number.',
      },
    },
    required: ['owner', 'repo', 'issueNumber'],
  },
  async execute(args, context) {
    const owner = args.owner as string;
    const repo = args.repo as string;
    const issueNumber = args.issueNumber as number;

    try {
      const octokit = getOctokit();
      const response = await octokit.issues.get({
        owner,
        repo,
        issue_number: issueNumber,
      });

      const issue = response.data;
      return JSON.stringify({
        number: issue.number,
        title: issue.title,
        state: issue.state,
        author: issue.user?.login,
        body: issue.body,
        labels: issue.labels.map((l: any) => l.name),
        created_at: issue.created_at,
        updated_at: issue.updated_at,
        url: issue.html_url,
      }, null, 2);
    } catch (err: any) {
      throw new Error(`Failed to get issue: ${err.message}`);
    }
  },
};
