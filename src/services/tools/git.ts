/**
 * services/tools/git.ts — Git operation tools for Lily.
 *
 * Gives Lily the ability to interact with Git repositories:
 *   - Commit changes
 *   - Create branches
 *   - Push/pull
 *   - View history
 *   - Create pull requests (via GitHub API)
 *   - Merge, rebase, stash operations
 *
 * All operations are executed via child_process with proper error handling.
 */
import { exec } from 'child_process';
import { promisify } from 'util';
import type { LilyTool, ToolContext } from './index.js';
import pino from 'pino';

const execAsync = promisify(exec);
const logger = pino({ name: 'git-tools' });

/**
 * Execute a git command safely with timeout and error handling.
 */
async function execGit(command: string, cwd: string = process.cwd()): Promise<string> {
  try {
    const { stdout, stderr } = await execAsync(command, {
      cwd,
      timeout: 30000, // 30s timeout
      maxBuffer: 10 * 1024 * 1024, // 10MB buffer
    });

    return (stdout + stderr).trim();
  } catch (err: any) {
    logger.error({ err, command }, 'Git command failed');
    throw new Error(`Git error: ${err.message}`);
  }
}

// ── Tool: git_status ──────────────────────────────────────────────────────────

export const gitStatusTool: LilyTool = {
  name: 'git_status',
  description: 'Show the working tree status of a Git repository. Lists modified, staged, and untracked files.',
  parameters: {
    type: 'object',
    properties: {
      cwd: {
        type: 'string',
        description: 'Working directory (path to repo). Defaults to current directory.',
      },
    },
  },
  async execute(args, context) {
    const cwd = (args.cwd as string) || process.cwd();
    const output = await execGit('git status --short', cwd);
    return output || 'Working tree clean (no changes)';
  },
};

// ── Tool: git_commit ──────────────────────────────────────────────────────────

export const gitCommitTool: LilyTool = {
  name: 'git_commit',
  description: 'Stage and commit changes to the Git repository with a commit message.',
  parameters: {
    type: 'object',
    properties: {
      message: {
        type: 'string',
        description: 'Commit message (required)',
      },
      files: {
        type: 'array',
        items: { type: 'string' },
        description: 'List of files to stage. If empty, stages all changes (git add .).',
      },
      cwd: {
        type: 'string',
        description: 'Working directory (path to repo).',
      },
    },
    required: ['message'],
  },
  async execute(args, context) {
    const message = args.message as string;
    const files = (args.files as string[]) || [];
    const cwd = (args.cwd as string) || process.cwd();

    // Stage files
    if (files.length > 0) {
      await execGit(`git add ${files.map((f) => `"${f}"`).join(' ')}`, cwd);
    } else {
      await execGit('git add .', cwd);
    }

    // Commit
    const output = await execGit(`git commit -m "${message.replace(/"/g, '\\"')}"`, cwd);
    return output;
  },
};

// ── Tool: git_branch ──────────────────────────────────────────────────────────

export const gitBranchTool: LilyTool = {
  name: 'git_branch',
  description: 'List all branches or create a new branch in the Git repository.',
  parameters: {
    type: 'object',
    properties: {
      action: {
        type: 'string',
        enum: ['list', 'create', 'delete'],
        description: 'Action to perform: list, create, or delete a branch.',
      },
      branchName: {
        type: 'string',
        description: 'Branch name (required for create/delete actions).',
      },
      cwd: {
        type: 'string',
        description: 'Working directory (path to repo).',
      },
    },
    required: ['action'],
  },
  async execute(args, context) {
    const action = args.action as string;
    const branchName = args.branchName as string;
    const cwd = (args.cwd as string) || process.cwd();

    if (action === 'list') {
      return await execGit('git branch -a', cwd);
    } else if (action === 'create') {
      if (!branchName) throw new Error('branchName required for create action');
      const output = await execGit(`git checkout -b ${branchName}`, cwd);
      return `Created and switched to branch '${branchName}'.\n${output}`;
    } else if (action === 'delete') {
      if (!branchName) throw new Error('branchName required for delete action');
      const output = await execGit(`git branch -d ${branchName}`, cwd);
      return output;
    }

    throw new Error(`Unknown action: ${action}`);
  },
};

// ── Tool: git_push ────────────────────────────────────────────────────────────

export const gitPushTool: LilyTool = {
  name: 'git_push',
  description: 'Push commits to the remote repository.',
  parameters: {
    type: 'object',
    properties: {
      remote: {
        type: 'string',
        description: 'Remote name (default: origin).',
      },
      branch: {
        type: 'string',
        description: 'Branch name to push. If not provided, pushes current branch.',
      },
      force: {
        type: 'boolean',
        description: 'Force push (use with caution).',
      },
      cwd: {
        type: 'string',
        description: 'Working directory (path to repo).',
      },
    },
  },
  async execute(args, context) {
    const remote = (args.remote as string) || 'origin';
    const branch = args.branch as string;
    const force = args.force as boolean;
    const cwd = (args.cwd as string) || process.cwd();

    const forceFlag = force ? '--force' : '';
    const branchArg = branch || '';
    const cmd = `git push ${forceFlag} ${remote} ${branchArg}`.trim();

    return await execGit(cmd, cwd);
  },
};

// ── Tool: git_pull ────────────────────────────────────────────────────────────

export const gitPullTool: LilyTool = {
  name: 'git_pull',
  description: 'Pull changes from the remote repository.',
  parameters: {
    type: 'object',
    properties: {
      remote: {
        type: 'string',
        description: 'Remote name (default: origin).',
      },
      branch: {
        type: 'string',
        description: 'Branch name to pull from.',
      },
      rebase: {
        type: 'boolean',
        description: 'Use rebase instead of merge.',
      },
      cwd: {
        type: 'string',
        description: 'Working directory (path to repo).',
      },
    },
  },
  async execute(args, context) {
    const remote = (args.remote as string) || 'origin';
    const branch = args.branch as string;
    const rebase = args.rebase as boolean;
    const cwd = (args.cwd as string) || process.cwd();

    const rebaseFlag = rebase ? '--rebase' : '';
    const branchArg = branch || '';
    const cmd = `git pull ${rebaseFlag} ${remote} ${branchArg}`.trim();

    return await execGit(cmd, cwd);
  },
};

// ── Tool: git_log ─────────────────────────────────────────────────────────────

export const gitLogTool: LilyTool = {
  name: 'git_log',
  description: 'View commit history for the repository.',
  parameters: {
    type: 'object',
    properties: {
      limit: {
        type: 'number',
        description: 'Number of commits to show (default: 10).',
      },
      oneline: {
        type: 'boolean',
        description: 'Show compact one-line format.',
      },
      cwd: {
        type: 'string',
        description: 'Working directory (path to repo).',
      },
    },
  },
  async execute(args, context) {
    const limit = (args.limit as number) || 10;
    const oneline = args.oneline as boolean;
    const cwd = (args.cwd as string) || process.cwd();

    const format = oneline ? '--oneline' : '--pretty=format:"%h - %an, %ar : %s"';
    const cmd = `git log ${format} -n ${limit}`;

    return await execGit(cmd, cwd);
  },
};

// ── Tool: git_diff ────────────────────────────────────────────────────────────

export const gitDiffTool: LilyTool = {
  name: 'git_diff',
  description: 'Show differences between commits, branches, or working tree.',
  parameters: {
    type: 'object',
    properties: {
      target: {
        type: 'string',
        description: 'What to diff (e.g., "HEAD", "main..feature", "file.ts"). Defaults to working tree.',
      },
      staged: {
        type: 'boolean',
        description: 'Show staged changes (git diff --cached).',
      },
      cwd: {
        type: 'string',
        description: 'Working directory (path to repo).',
      },
    },
  },
  async execute(args, context) {
    const target = (args.target as string) || '';
    const staged = args.staged as boolean;
    const cwd = (args.cwd as string) || process.cwd();

    const stagedFlag = staged ? '--cached' : '';
    const cmd = `git diff ${stagedFlag} ${target}`.trim();

    const output = await execGit(cmd, cwd);
    return output || 'No differences found.';
  },
};
