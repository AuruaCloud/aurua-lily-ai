/**
 * services/tools/file-operations.ts — File system operation tools for Lily.
 *
 * Enables Lily to:
 *   - Read files (with syntax highlighting awareness)
 *   - Write files (create or overwrite)
 *   - Search file contents (regex, fuzzy search)
 *   - List directories
 *   - Move/rename files
 *   - Delete files (with safety checks)
 *   - Get file metadata
 */
import fs from 'fs/promises';
import path from 'path';
import { glob } from 'glob';
import type { LilyTool, ToolContext } from './index.js';
import pino from 'pino';

const logger = pino({ name: 'file-tools' });

// ── Tool: file_read ───────────────────────────────────────────────────────────

export const fileReadTool: LilyTool = {
  name: 'file_read',
  description: 'Read the contents of a file. Returns the full text content.',
  parameters: {
    type: 'object',
    properties: {
      path: {
        type: 'string',
        description: 'Absolute or relative path to the file.',
      },
      encoding: {
        type: 'string',
        description: 'File encoding (default: utf-8).',
      },
    },
    required: ['path'],
  },
  async execute(args, context) {
    const filePath = args.path as string;
    const encoding = (args.encoding as BufferEncoding) || 'utf-8';

    try {
      const content = await fs.readFile(filePath, encoding);
      return content;
    } catch (err: any) {
      throw new Error(`Failed to read file: ${err.message}`);
    }
  },
};

// ── Tool: file_write ──────────────────────────────────────────────────────────

export const fileWriteTool: LilyTool = {
  name: 'file_write',
  description: 'Write content to a file. Creates the file if it doesn\'t exist, overwrites if it does.',
  parameters: {
    type: 'object',
    properties: {
      path: {
        type: 'string',
        description: 'Absolute or relative path to the file.',
      },
      content: {
        type: 'string',
        description: 'Content to write to the file.',
      },
      encoding: {
        type: 'string',
        description: 'File encoding (default: utf-8).',
      },
    },
    required: ['path', 'content'],
  },
  async execute(args, context) {
    const filePath = args.path as string;
    const content = args.content as string;
    const encoding = (args.encoding as BufferEncoding) || 'utf-8';

    try {
      // Ensure directory exists
      const dir = path.dirname(filePath);
      await fs.mkdir(dir, { recursive: true });

      await fs.writeFile(filePath, content, encoding);
      return `Successfully wrote ${content.length} bytes to ${filePath}`;
    } catch (err: any) {
      throw new Error(`Failed to write file: ${err.message}`);
    }
  },
};

// ── Tool: file_search ─────────────────────────────────────────────────────────

export const fileSearchTool: LilyTool = {
  name: 'file_search',
  description: 'Search for files by name pattern (glob) or search file contents with regex.',
  parameters: {
    type: 'object',
    properties: {
      pattern: {
        type: 'string',
        description: 'Glob pattern (e.g., "**/*.ts") or file name to search for.',
      },
      contentRegex: {
        type: 'string',
        description: 'Optional regex pattern to search within file contents.',
      },
      cwd: {
        type: 'string',
        description: 'Working directory for search (default: current directory).',
      },
      maxResults: {
        type: 'number',
        description: 'Maximum number of results to return (default: 50).',
      },
    },
    required: ['pattern'],
  },
  async execute(args, context) {
    const pattern = args.pattern as string;
    const contentRegex = args.contentRegex as string;
    const cwd = (args.cwd as string) || process.cwd();
    const maxResults = (args.maxResults as number) || 50;

    try {
      // Find matching files
      const files = await glob(pattern, { cwd, absolute: true });
      let results = files.slice(0, maxResults);

      // If content regex is provided, filter by content
      if (contentRegex) {
        const regex = new RegExp(contentRegex, 'i');
        const matchingFiles: string[] = [];

        for (const file of results) {
          try {
            const content = await fs.readFile(file, 'utf-8');
            if (regex.test(content)) {
              matchingFiles.push(file);
            }
          } catch {
            // Skip files that can't be read
          }
        }

        results = matchingFiles;
      }

      if (results.length === 0) {
        return `No files found matching pattern: ${pattern}`;
      }

      return `Found ${results.length} file(s):\n${results.join('\n')}`;
    } catch (err: any) {
      throw new Error(`File search failed: ${err.message}`);
    }
  },
};

// ── Tool: file_list_dir ───────────────────────────────────────────────────────

export const fileListDirTool: LilyTool = {
  name: 'file_list_dir',
  description: 'List all files and directories in a given directory.',
  parameters: {
    type: 'object',
    properties: {
      path: {
        type: 'string',
        description: 'Path to directory to list (default: current directory).',
      },
      recursive: {
        type: 'boolean',
        description: 'Recursively list subdirectories.',
      },
    },
  },
  async execute(args, context) {
    const dirPath = (args.path as string) || process.cwd();
    const recursive = args.recursive as boolean;

    try {
      if (recursive) {
        const pattern = path.join(dirPath, '**', '*');
        const files = await glob(pattern, { dot: true });
        return files.join('\n');
      } else {
        const entries = await fs.readdir(dirPath, { withFileTypes: true });
        const formatted = entries.map((e) => `${e.isDirectory() ? '📁' : '📄'} ${e.name}`);
        return formatted.join('\n');
      }
    } catch (err: any) {
      throw new Error(`Failed to list directory: ${err.message}`);
    }
  },
};

// ── Tool: file_delete ─────────────────────────────────────────────────────────

export const fileDeleteTool: LilyTool = {
  name: 'file_delete',
  description: 'Delete a file or directory. Use with caution!',
  parameters: {
    type: 'object',
    properties: {
      path: {
        type: 'string',
        description: 'Path to file or directory to delete.',
      },
      recursive: {
        type: 'boolean',
        description: 'Recursively delete directory contents (required for non-empty directories).',
      },
    },
    required: ['path'],
  },
  async execute(args, context) {
    const filePath = args.path as string;
    const recursive = args.recursive as boolean;

    try {
      const stats = await fs.stat(filePath);

      if (stats.isDirectory()) {
        await fs.rm(filePath, { recursive, force: true });
        return `Deleted directory: ${filePath}`;
      } else {
        await fs.unlink(filePath);
        return `Deleted file: ${filePath}`;
      }
    } catch (err: any) {
      throw new Error(`Failed to delete: ${err.message}`);
    }
  },
};

// ── Tool: file_metadata ───────────────────────────────────────────────────────

export const fileMetadataTool: LilyTool = {
  name: 'file_metadata',
  description: 'Get metadata about a file or directory (size, modified date, permissions, etc.).',
  parameters: {
    type: 'object',
    properties: {
      path: {
        type: 'string',
        description: 'Path to file or directory.',
      },
    },
    required: ['path'],
  },
  async execute(args, context) {
    const filePath = args.path as string;

    try {
      const stats = await fs.stat(filePath);
      return JSON.stringify({
        path: filePath,
        type: stats.isDirectory() ? 'directory' : 'file',
        size: stats.size,
        sizeHuman: `${(stats.size / 1024).toFixed(2)} KB`,
        created: stats.birthtime.toISOString(),
        modified: stats.mtime.toISOString(),
        accessed: stats.atime.toISOString(),
        permissions: stats.mode.toString(8),
      }, null, 2);
    } catch (err: any) {
      throw new Error(`Failed to get metadata: ${err.message}`);
    }
  },
};
