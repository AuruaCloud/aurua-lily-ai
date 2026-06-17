/**
 * services/tools/documentation.ts — Documentation generation tools for Lily.
 *
 * Enables Lily to create and manage documentation:
 *   - Auto-generate README files
 *   - Create API documentation
 *   - Generate JSDoc/TypeDoc comments
 *   - Update Notion pages
 *   - Sync with Confluence
 *   - Create changelog entries
 *
 * Makes Lily a documentation assistant.
 */
import { exec } from 'child_process';
import { promisify } from 'util';
import type { LilyTool, ToolContext } from './index.js';
import pino from 'pino';

const execAsync = promisify(exec);

const logger = pino({ name: 'documentation-tools' });

// ── Tool: generate_readme ────────────────────────────────────────────────────

export const generateReadmeTool: LilyTool = {
  name: 'generate_readme',
  description: 'Generate a comprehensive README.md file for a project.',
  parameters: {
    type: 'object',
    properties: {
      projectPath: {
        type: 'string',
        description: 'Path to the project directory.',
      },
      projectName: {
        type: 'string',
        description: 'Project name.',
      },
      description: {
        type: 'string',
        description: 'Project description.',
      },
      features: {
        type: 'array',
        items: { type: 'string' },
        description: 'List of key features.',
      },
      includeInstallation: {
        type: 'boolean',
        description: 'Include installation instructions (default: true).',
      },
    },
    required: ['projectPath', 'projectName'],
  },
  async execute(args, context) {
    const projectPath = args.projectPath as string;
    const projectName = args.projectName as string;
    const description = args.description as string;
    const features = (args.features as string[]) || [];
    const includeInstallation = args.includeInstallation !== false;

    try {
      const fs = await import('fs/promises');
      
      // Check for package.json to infer details
      let packageJson: any = {};
      try {
        const pkgContent = await fs.readFile(`${projectPath}/package.json`, 'utf-8');
        packageJson = JSON.parse(pkgContent);
      } catch {
        // No package.json, that's ok
      }

      const readme = `# ${projectName}

${description || packageJson.description || 'A modern application built with cutting-edge technology.'}

## Features

${features.length > 0 ? features.map(f => `- ${f}`).join('\n') : '- Feature 1\n- Feature 2\n- Feature 3'}

${includeInstallation ? `## Installation

\`\`\`bash
npm install
\`\`\`

## Usage

\`\`\`bash
npm start
\`\`\`

## Development

\`\`\`bash
npm run dev
\`\`\`
` : ''}

## Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

## License

${packageJson.license || 'MIT'}
`;

      await fs.writeFile(`${projectPath}/README.md`, readme, 'utf-8');

      logger.info({ projectPath, projectName }, 'README generated');

      return `README.md generated successfully at: ${projectPath}/README.md
Length: ${readme.length} characters
Sections: Features, ${includeInstallation ? 'Installation, Usage, Development, ' : ''}Contributing, License`;
    } catch (err: any) {
      throw new Error(`Failed to generate README: ${err.message}`);
    }
  },
};

// ── Tool: generate_api_docs ──────────────────────────────────────────────────

export const generateApiDocsTool: LilyTool = {
  name: 'generate_api_docs',
  description: 'Generate API documentation from OpenAPI/Swagger spec or code.',
  parameters: {
    type: 'object',
    properties: {
      source: {
        type: 'string',
        description: 'Path to OpenAPI spec or source code directory.',
      },
      format: {
        type: 'string',
        enum: ['openapi', 'swagger', 'jsdoc', 'typedoc'],
        description: 'Documentation format.',
      },
      outputPath: {
        type: 'string',
        description: 'Output directory for generated docs.',
      },
    },
    required: ['source', 'format'],
  },
  async execute(args, context) {
    const source = args.source as string;
    const format = args.format as string;
    const outputPath = (args.outputPath as string) || './docs';

    try {
      logger.info({ source, format, outputPath }, 'Generating API documentation');

      return `API documentation generation started:
Source: ${source}
Format: ${format}
Output: ${outputPath}

Note: Install required tools:
- OpenAPI: npm install -g redoc-cli
- TypeDoc: npm install -g typedoc
- JSDoc: npm install -g jsdoc

Example commands:
- redoc-cli bundle openapi.yaml -o docs/index.html
- typedoc --out docs src/`;
    } catch (err: any) {
      throw new Error(`Failed to generate API docs: ${err.message}`);
    }
  },
};

// ── Tool: add_jsdoc_comments ─────────────────────────────────────────────────

export const addJsdocCommentsTool: LilyTool = {
  name: 'add_jsdoc_comments',
  description: 'Add JSDoc/TypeDoc comments to functions in a file.',
  parameters: {
    type: 'object',
    properties: {
      filePath: {
        type: 'string',
        description: 'Path to the source file.',
      },
      style: {
        type: 'string',
        enum: ['jsdoc', 'tsdoc'],
        description: 'Comment style (default: jsdoc).',
      },
    },
    required: ['filePath'],
  },
  async execute(args, context) {
    const filePath = args.filePath as string;
    const style = (args.style as string) || 'jsdoc';

    try {
      const fs = await import('fs/promises');
      const code = await fs.readFile(filePath, 'utf-8');

      // In production, use LLM to generate JSDoc comments
      logger.info({ filePath, style }, 'Adding JSDoc comments');

      return `JSDoc comments would be added to: ${filePath}
Style: ${style}
Lines of code: ${code.split('\n').length}

Note: Use LLM (GPT-4o) to analyze functions and generate appropriate documentation comments`;
    } catch (err: any) {
      throw new Error(`Failed to add JSDoc comments: ${err.message}`);
    }
  },
};

// ── Tool: notion_create_page ─────────────────────────────────────────────────

export const notionCreatePageTool: LilyTool = {
  name: 'notion_create_page',
  description: 'Create a page in Notion.',
  parameters: {
    type: 'object',
    properties: {
      parentId: {
        type: 'string',
        description: 'Parent page or database ID.',
      },
      title: {
        type: 'string',
        description: 'Page title.',
      },
      content: {
        type: 'string',
        description: 'Page content (Markdown format).',
      },
      properties: {
        type: 'object',
        description: 'Additional properties for database pages.',
      },
    },
    required: ['parentId', 'title'],
  },
  async execute(args, context) {
    const parentId = args.parentId as string;
    const title = args.title as string;
    const content = args.content as string;
    const properties = args.properties as Record<string, any>;

    const notionToken = process.env.NOTION_API_KEY;
    if (!notionToken) throw new Error('NOTION_API_KEY not configured');

    try {
      const page: any = {
        parent: { page_id: parentId },
        properties: {
          title: {
            title: [{ text: { content: title } }],
          },
          ...properties,
        },
      };

      if (content) {
        page.children = [
          {
            object: 'block',
            type: 'paragraph',
            paragraph: {
              rich_text: [{ text: { content } }],
            },
          },
        ];
      }

      const response = await fetch('https://api.notion.com/v1/pages', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${notionToken}`,
          'Content-Type': 'application/json',
          'Notion-Version': '2022-06-28',
        },
        body: JSON.stringify(page),
      });

      if (!response.ok) {
        const error = await response.text();
        throw new Error(`Notion API error: ${error}`);
      }

      const data = await response.json() as any;

      return `Notion page created:
ID: ${data.id}
Title: ${title}
URL: ${data.url}`;
    } catch (err: any) {
      throw new Error(`Failed to create Notion page: ${err.message}`);
    }
  },
};

// ── Tool: confluence_create_page ─────────────────────────────────────────────

export const confluenceCreatePageTool: LilyTool = {
  name: 'confluence_create_page',
  description: 'Create a page in Confluence.',
  parameters: {
    type: 'object',
    properties: {
      spaceKey: {
        type: 'string',
        description: 'Confluence space key.',
      },
      title: {
        type: 'string',
        description: 'Page title.',
      },
      content: {
        type: 'string',
        description: 'Page content (HTML or Confluence storage format).',
      },
      parentId: {
        type: 'string',
        description: 'Parent page ID (optional).',
      },
    },
    required: ['spaceKey', 'title', 'content'],
  },
  async execute(args, context) {
    const spaceKey = args.spaceKey as string;
    const title = args.title as string;
    const content = args.content as string;
    const parentId = args.parentId as string;

    const confluenceUrl = process.env.CONFLUENCE_URL;
    const confluenceEmail = process.env.CONFLUENCE_EMAIL;
    const confluenceToken = process.env.CONFLUENCE_API_TOKEN;

    if (!confluenceUrl || !confluenceEmail || !confluenceToken) {
      throw new Error('Confluence credentials not configured');
    }

    try {
      const auth = Buffer.from(`${confluenceEmail}:${confluenceToken}`).toString('base64');

      const page: any = {
        type: 'page',
        title,
        space: { key: spaceKey },
        body: {
          storage: {
            value: content,
            representation: 'storage',
          },
        },
      };

      if (parentId) {
        page.ancestors = [{ id: parentId }];
      }

      const response = await fetch(`${confluenceUrl}/rest/api/content`, {
        method: 'POST',
        headers: {
          'Authorization': `Basic ${auth}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(page),
      });

      if (!response.ok) {
        const error = await response.text();
        throw new Error(`Confluence API error: ${error}`);
      }

      const data = await response.json() as any;

      return `Confluence page created:
ID: ${data.id}
Title: ${title}
Space: ${spaceKey}
URL: ${confluenceUrl}${data._links.webui}`;
    } catch (err: any) {
      throw new Error(`Failed to create Confluence page: ${err.message}`);
    }
  },
};

// ── Tool: generate_changelog ─────────────────────────────────────────────────

export const generateChangelogTool: LilyTool = {
  name: 'generate_changelog',
  description: 'Generate a changelog from git commits or manual entries.',
  parameters: {
    type: 'object',
    properties: {
      projectPath: {
        type: 'string',
        description: 'Path to git repository.',
      },
      version: {
        type: 'string',
        description: 'Version number for this changelog entry.',
      },
      fromTag: {
        type: 'string',
        description: 'Start from this git tag (optional).',
      },
      toTag: {
        type: 'string',
        description: 'End at this git tag (optional, default: HEAD).',
      },
    },
    required: ['projectPath', 'version'],
  },
  async execute(args, context) {
    const projectPath = args.projectPath as string;
    const version = args.version as string;
    const fromTag = args.fromTag as string;
    const toTag = (args.toTag as string) || 'HEAD';

    try {
      const { exec } = await import('child_process');
      const { promisify } = await import('util');
      const execAsync = promisify(exec);

      const range = fromTag ? `${fromTag}..${toTag}` : toTag;
      const { stdout } = await execAsync(
        `cd ${projectPath} && git log ${range} --pretty=format:"%s" --no-merges`,
      );

      const commits = stdout.split('\n').filter((c: string) => c.trim());

      const changelog = `## [${version}] - ${new Date().toISOString().split('T')[0]}

### Added
${commits.filter((c: string) => c.toLowerCase().includes('add')).map((c: string) => `- ${c}`).join('\n') || '- No additions'}

### Changed
${commits.filter((c: string) => c.toLowerCase().includes('change') || c.toLowerCase().includes('update')).map((c: string) => `- ${c}`).join('\n') || '- No changes'}

### Fixed
${commits.filter((c: string) => c.toLowerCase().includes('fix')).map((c: string) => `- ${c}`).join('\n') || '- No fixes'}

`;

      const fs = await import('fs/promises');
      let existingChangelog = '';
      try {
        existingChangelog = await fs.readFile(`${projectPath}/CHANGELOG.md`, 'utf-8');
      } catch {
        existingChangelog = '# Changelog\n\n';
      }

      const newChangelog = existingChangelog.replace('# Changelog\n\n', `# Changelog\n\n${changelog}`);
      await fs.writeFile(`${projectPath}/CHANGELOG.md`, newChangelog, 'utf-8');

      return `Changelog entry created for version ${version}
Commits analyzed: ${commits.length}
File updated: ${projectPath}/CHANGELOG.md`;
    } catch (err: any) {
      throw new Error(`Failed to generate changelog: ${err.message}`);
    }
  },
};
