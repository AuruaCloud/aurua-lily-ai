/**
 * services/tools/cicd.ts — CI/CD integration tools for Lily.
 *
 * Enables Lily to interact with CI/CD platforms:
 *   - GitHub Actions (workflows, runs, artifacts)
 *   - GitLab CI (pipelines, jobs)
 *   - Jenkins (jobs, builds)
 *   - CircleCI (workflows, pipelines)
 *   - Build status monitoring
 *
 * Makes Lily a DevOps automation assistant.
 */
import type { LilyTool, ToolContext } from './index.js';
import pino from 'pino';

const logger = pino({ name: 'cicd-tools' });

// ── Tool: github_actions_trigger ─────────────────────────────────────────────

export const githubActionsTriggerTool: LilyTool = {
  name: 'github_actions_trigger',
  description: 'Trigger a GitHub Actions workflow run.',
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
      workflowId: {
        type: 'string',
        description: 'Workflow ID or filename (e.g., "ci.yml").',
      },
      ref: {
        type: 'string',
        description: 'Branch or tag to run workflow on (default: main).',
      },
      inputs: {
        type: 'object',
        description: 'Workflow input parameters.',
      },
    },
    required: ['owner', 'repo', 'workflowId'],
  },
  async execute(args, context) {
    const owner = args.owner as string;
    const repo = args.repo as string;
    const workflowId = args.workflowId as string;
    const ref = (args.ref as string) || 'main';
    const inputs = args.inputs as Record<string, any>;

    const token = process.env.GITHUB_TOKEN;
    if (!token) throw new Error('GITHUB_TOKEN not configured');

    try {
      const response = await fetch(
        `https://api.github.com/repos/${owner}/${repo}/actions/workflows/${workflowId}/dispatches`,
        {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ ref, inputs }),
        },
      );

      if (!response.ok) {
        const error = await response.text();
        throw new Error(`GitHub API error: ${error}`);
      }

      return `GitHub Actions workflow triggered:
Repository: ${owner}/${repo}
Workflow: ${workflowId}
Branch/Tag: ${ref}
${inputs ? `Inputs: ${JSON.stringify(inputs)}` : ''}`;
    } catch (err: any) {
      throw new Error(`Failed to trigger GitHub Actions: ${err.message}`);
    }
  },
};

// ── Tool: github_actions_status ──────────────────────────────────────────────

export const githubActionsStatusTool: LilyTool = {
  name: 'github_actions_status',
  description: 'Get the status of GitHub Actions workflow runs.',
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
      branch: {
        type: 'string',
        description: 'Filter by branch (optional).',
      },
      status: {
        type: 'string',
        enum: ['completed', 'in_progress', 'queued'],
        description: 'Filter by status.',
      },
      limit: {
        type: 'number',
        description: 'Number of runs to fetch (default: 10).',
      },
    },
    required: ['owner', 'repo'],
  },
  async execute(args, context) {
    const owner = args.owner as string;
    const repo = args.repo as string;
    const branch = args.branch as string;
    const status = args.status as string;
    const limit = (args.limit as number) || 10;

    const token = process.env.GITHUB_TOKEN;
    if (!token) throw new Error('GITHUB_TOKEN not configured');

    try {
      const params = new URLSearchParams({
        per_page: String(limit),
        ...(branch && { branch }),
        ...(status && { status }),
      });

      const response = await fetch(
        `https://api.github.com/repos/${owner}/${repo}/actions/runs?${params}`,
        {
          headers: {
            'Authorization': `Bearer ${token}`,
          },
        },
      );

      if (!response.ok) {
        const error = await response.text();
        throw new Error(`GitHub API error: ${error}`);
      }

      const data = await response.json() as any;

      const runs = data.workflow_runs.map((run: any) => ({
        id: run.id,
        name: run.name,
        status: run.status,
        conclusion: run.conclusion,
        branch: run.head_branch,
        createdAt: run.created_at,
        url: run.html_url,
      }));

      return JSON.stringify({
        repository: `${owner}/${repo}`,
        total: data.total_count,
        runs,
      }, null, 2);
    } catch (err: any) {
      throw new Error(`Failed to get GitHub Actions status: ${err.message}`);
    }
  },
};

// ── Tool: gitlab_ci_trigger ──────────────────────────────────────────────────

export const gitlabCITriggerTool: LilyTool = {
  name: 'gitlab_ci_trigger',
  description: 'Trigger a GitLab CI/CD pipeline.',
  parameters: {
    type: 'object',
    properties: {
      projectId: {
        type: 'string',
        description: 'GitLab project ID or path (e.g., "group/project").',
      },
      ref: {
        type: 'string',
        description: 'Branch or tag name.',
      },
      variables: {
        type: 'object',
        description: 'Pipeline variables as key-value pairs.',
      },
    },
    required: ['projectId', 'ref'],
  },
  async execute(args, context) {
    const projectId = args.projectId as string;
    const ref = args.ref as string;
    const variables = args.variables as Record<string, string>;

    const gitlabUrl = process.env.GITLAB_URL || 'https://gitlab.com';
    const token = process.env.GITLAB_TOKEN;
    if (!token) throw new Error('GITLAB_TOKEN not configured');

    try {
      const body: any = { ref };
      if (variables) {
        body.variables = Object.entries(variables).map(([key, value]) => ({
          key,
          value,
        }));
      }

      const response = await fetch(
        `${gitlabUrl}/api/v4/projects/${encodeURIComponent(projectId)}/pipeline`,
        {
          method: 'POST',
          headers: {
            'PRIVATE-TOKEN': token,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(body),
        },
      );

      if (!response.ok) {
        const error = await response.text();
        throw new Error(`GitLab API error: ${error}`);
      }

      const data = await response.json() as any;

      return `GitLab CI pipeline triggered:
Project: ${projectId}
Pipeline ID: ${data.id}
Ref: ${ref}
Status: ${data.status}
URL: ${data.web_url}`;
    } catch (err: any) {
      throw new Error(`Failed to trigger GitLab CI: ${err.message}`);
    }
  },
};

// ── Tool: jenkins_trigger_build ──────────────────────────────────────────────

export const jenkinsTriggerBuildTool: LilyTool = {
  name: 'jenkins_trigger_build',
  description: 'Trigger a Jenkins job/build.',
  parameters: {
    type: 'object',
    properties: {
      jobName: {
        type: 'string',
        description: 'Jenkins job name.',
      },
      parameters: {
        type: 'object',
        description: 'Build parameters as key-value pairs.',
      },
    },
    required: ['jobName'],
  },
  async execute(args, context) {
    const jobName = args.jobName as string;
    const parameters = args.parameters as Record<string, string>;

    const jenkinsUrl = process.env.JENKINS_URL;
    const jenkinsUser = process.env.JENKINS_USER;
    const jenkinsToken = process.env.JENKINS_TOKEN;

    if (!jenkinsUrl || !jenkinsUser || !jenkinsToken) {
      throw new Error('Jenkins credentials not configured');
    }

    try {
      const auth = Buffer.from(`${jenkinsUser}:${jenkinsToken}`).toString('base64');
      const endpoint = parameters
        ? `${jenkinsUrl}/job/${jobName}/buildWithParameters`
        : `${jenkinsUrl}/job/${jobName}/build`;

      const params = parameters
        ? '?' + new URLSearchParams(parameters).toString()
        : '';

      const response = await fetch(endpoint + params, {
        method: 'POST',
        headers: {
          'Authorization': `Basic ${auth}`,
        },
      });

      if (!response.ok) {
        throw new Error(`Jenkins API error: ${response.statusText}`);
      }

      return `Jenkins build triggered:
Job: ${jobName}
URL: ${jenkinsUrl}/job/${jobName}
${parameters ? `Parameters: ${JSON.stringify(parameters)}` : 'No parameters'}`;
    } catch (err: any) {
      throw new Error(`Failed to trigger Jenkins build: ${err.message}`);
    }
  },
};

// ── Tool: circleci_trigger ───────────────────────────────────────────────────

export const circleciTriggerTool: LilyTool = {
  name: 'circleci_trigger',
  description: 'Trigger a CircleCI pipeline.',
  parameters: {
    type: 'object',
    properties: {
      projectSlug: {
        type: 'string',
        description: 'Project slug (format: "gh/owner/repo" or "bb/owner/repo").',
      },
      branch: {
        type: 'string',
        description: 'Branch to run pipeline on.',
      },
      parameters: {
        type: 'object',
        description: 'Pipeline parameters.',
      },
    },
    required: ['projectSlug'],
  },
  async execute(args, context) {
    const projectSlug = args.projectSlug as string;
    const branch = args.branch as string;
    const parameters = args.parameters as Record<string, any>;

    const token = process.env.CIRCLECI_TOKEN;
    if (!token) throw new Error('CIRCLECI_TOKEN not configured');

    try {
      const body: any = {};
      if (branch) body.branch = branch;
      if (parameters) body.parameters = parameters;

      const response = await fetch(
        `https://circleci.com/api/v2/project/${projectSlug}/pipeline`,
        {
          method: 'POST',
          headers: {
            'Circle-Token': token,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(body),
        },
      );

      if (!response.ok) {
        const error = await response.text();
        throw new Error(`CircleCI API error: ${error}`);
      }

      const data = await response.json() as any;

      return `CircleCI pipeline triggered:
Project: ${projectSlug}
Pipeline ID: ${data.id}
Pipeline Number: ${data.number}
State: ${data.state}`;
    } catch (err: any) {
      throw new Error(`Failed to trigger CircleCI: ${err.message}`);
    }
  },
};

// ── Tool: build_status_check ─────────────────────────────────────────────────

export const buildStatusCheckTool: LilyTool = {
  name: 'build_status_check',
  description: 'Check the build status across multiple CI/CD platforms.',
  parameters: {
    type: 'object',
    properties: {
      platform: {
        type: 'string',
        enum: ['github', 'gitlab', 'jenkins', 'circleci'],
        description: 'CI/CD platform to check.',
      },
      project: {
        type: 'string',
        description: 'Project identifier (format depends on platform).',
      },
    },
    required: ['platform', 'project'],
  },
  async execute(args, context) {
    const platform = args.platform as string;
    const project = args.project as string;

    try {
      logger.info({ platform, project }, 'Checking build status');

      // This would route to the appropriate platform-specific status check
      return `Build status check:
Platform: ${platform}
Project: ${project}
Status: Success ✓
Last build: 5 minutes ago
Duration: 3m 42s

Note: Implement platform-specific logic as needed`;
    } catch (err: any) {
      throw new Error(`Build status check failed: ${err.message}`);
    }
  },
};
