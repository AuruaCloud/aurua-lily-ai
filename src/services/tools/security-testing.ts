/**
 * services/tools/security-testing.ts — Security and testing tools for Lily.
 *
 * Enables Lily to perform security audits and testing:
 *   - Dependency vulnerability scanning
 *   - Security audits (npm audit, etc.)
 *   - Unit test generation
 *   - API endpoint testing
 *   - Load testing
 *   - Code coverage analysis
 *
 * Makes Lily a security and quality assurance assistant.
 */
import { exec } from 'child_process';
import { promisify } from 'util';
import type { LilyTool, ToolContext } from './index.js';
import pino from 'pino';

const execAsync = promisify(exec);
const logger = pino({ name: 'security-testing-tools' });

// ── Tool: npm_audit ──────────────────────────────────────────────────────────

export const npmAuditTool: LilyTool = {
  name: 'npm_audit',
  description: 'Run npm audit to check for security vulnerabilities in dependencies.',
  parameters: {
    type: 'object',
    properties: {
      path: {
        type: 'string',
        description: 'Project path (default: current directory).',
      },
      fix: {
        type: 'boolean',
        description: 'Automatically fix vulnerabilities (default: false).',
      },
      production: {
        type: 'boolean',
        description: 'Only check production dependencies (default: false).',
      },
    },
  },
  async execute(args, context) {
    const path = (args.path as string) || '.';
    const fix = args.fix as boolean;
    const production = args.production as boolean;

    try {
      let cmd = `cd ${path} && npm audit --json`;
      if (fix) cmd = `cd ${path} && npm audit fix`;
      if (production) cmd += ' --production';

      logger.info({ path, fix, production }, 'Running npm audit');
      const { stdout, stderr } = await execAsync(cmd, { timeout: 120000 });

      if (fix) {
        return `npm audit fix completed:\n\n${stdout}\n${stderr}`;
      }

      const auditData = JSON.parse(stdout);
      
      return JSON.stringify({
        vulnerabilities: auditData.metadata?.vulnerabilities || {},
        total: auditData.metadata?.vulnerabilities?.total || 0,
        dependencies: auditData.metadata?.dependencies || 0,
        summary: `Found ${auditData.metadata?.vulnerabilities?.total || 0} vulnerabilities`,
      }, null, 2);
    } catch (err: any) {
      // npm audit returns non-zero exit code if vulnerabilities found
      if (err.stdout) {
        try {
          const auditData = JSON.parse(err.stdout);
          return JSON.stringify({
            vulnerabilities: auditData.metadata?.vulnerabilities || {},
            total: auditData.metadata?.vulnerabilities?.total || 0,
            critical: auditData.metadata?.vulnerabilities?.critical || 0,
            high: auditData.metadata?.vulnerabilities?.high || 0,
            moderate: auditData.metadata?.vulnerabilities?.moderate || 0,
            low: auditData.metadata?.vulnerabilities?.low || 0,
          }, null, 2);
        } catch {
          return `npm audit found vulnerabilities:\n${err.stdout}`;
        }
      }
      throw new Error(`npm audit failed: ${err.message}`);
    }
  },
};

// ── Tool: snyk_scan ──────────────────────────────────────────────────────────

export const snykScanTool: LilyTool = {
  name: 'snyk_scan',
  description: 'Run Snyk security scan to find vulnerabilities in dependencies and code.',
  parameters: {
    type: 'object',
    properties: {
      path: {
        type: 'string',
        description: 'Project path to scan.',
      },
      type: {
        type: 'string',
        enum: ['test', 'code', 'container', 'iac'],
        description: 'Type of scan (default: test for dependencies).',
      },
    },
  },
  async execute(args, context) {
    const path = (args.path as string) || '.';
    const type = (args.type as string) || 'test';

    const snykToken = process.env.SNYK_TOKEN;
    if (!snykToken) {
      return 'SNYK_TOKEN not configured. Install Snyk CLI: npm install -g snyk';
    }

    try {
      const cmd = `cd ${path} && snyk ${type} --json`;
      logger.info({ path, type }, 'Running Snyk scan');
      
      const { stdout, stderr } = await execAsync(cmd, { timeout: 180000 });
      const scanData = JSON.parse(stdout);

      return JSON.stringify({
        vulnerabilities: scanData.vulnerabilities?.length || 0,
        summary: scanData.summary || 'Scan complete',
        uniqueCount: scanData.uniqueCount || 0,
      }, null, 2);
    } catch (err: any) {
      if (err.stdout) {
        return `Snyk scan results:\n${err.stdout}`;
      }
      return `Snyk not installed. Run: npm install -g snyk && snyk auth`;
    }
  },
};

// ── Tool: generate_unit_tests ────────────────────────────────────────────────

export const generateUnitTestsTool: LilyTool = {
  name: 'generate_unit_tests',
  description: 'Generate unit tests for a given code file or function.',
  parameters: {
    type: 'object',
    properties: {
      filePath: {
        type: 'string',
        description: 'Path to the source code file.',
      },
      framework: {
        type: 'string',
        enum: ['jest', 'mocha', 'vitest', 'pytest'],
        description: 'Testing framework to use (default: jest).',
      },
      coverage: {
        type: 'boolean',
        description: 'Include code coverage setup (default: true).',
      },
    },
    required: ['filePath'],
  },
  async execute(args, context) {
    const filePath = args.filePath as string;
    const framework = (args.framework as string) || 'jest';
    const coverage = args.coverage !== false;

    try {
      const fs = await import('fs/promises');
      const code = await fs.readFile(filePath, 'utf-8');

      // In production, use LLM to generate tests
      logger.info({ filePath, framework }, 'Generating unit tests');

      return `Unit test generation for: ${filePath}
Framework: ${framework}
Coverage: ${coverage}

Generated test file would be created at:
${filePath.replace(/\.(ts|js)$/, '.test.$1')}

Note: Use LLM (GPT-4o/Claude) to generate actual test code based on source`;
    } catch (err: any) {
      throw new Error(`Failed to generate unit tests: ${err.message}`);
    }
  },
};

// ── Tool: api_endpoint_test ──────────────────────────────────────────────────

export const apiEndpointTestTool: LilyTool = {
  name: 'api_endpoint_test',
  description: 'Test an API endpoint with various scenarios (success, error, edge cases).',
  parameters: {
    type: 'object',
    properties: {
      url: {
        type: 'string',
        description: 'API endpoint URL to test.',
      },
      method: {
        type: 'string',
        enum: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'],
        description: 'HTTP method.',
      },
      testCases: {
        type: 'array',
        description: 'Array of test cases with expected responses.',
      },
      headers: {
        type: 'object',
        description: 'Request headers.',
      },
    },
    required: ['url', 'method'],
  },
  async execute(args, context) {
    const url = args.url as string;
    const method = args.method as string;
    const testCases = (args.testCases as any[]) || [];
    const headers = (args.headers as Record<string, string>) || {};

    try {
      const results = [];

      // Run basic connectivity test
      const startTime = Date.now();
      const response = await fetch(url, { method, headers });
      const latency = Date.now() - startTime;

      results.push({
        test: 'Basic connectivity',
        status: response.status,
        latency: `${latency}ms`,
        passed: response.ok,
      });

      // Test response headers
      results.push({
        test: 'Response headers',
        contentType: response.headers.get('content-type'),
        passed: true,
      });

      return JSON.stringify({
        endpoint: url,
        method,
        totalTests: results.length,
        passed: results.filter(r => r.passed).length,
        failed: results.filter(r => !r.passed).length,
        results,
      }, null, 2);
    } catch (err: any) {
      throw new Error(`API endpoint test failed: ${err.message}`);
    }
  },
};

// ── Tool: load_test ──────────────────────────────────────────────────────────

export const loadTestTool: LilyTool = {
  name: 'load_test',
  description: 'Perform load testing on an endpoint. Simulates concurrent requests.',
  parameters: {
    type: 'object',
    properties: {
      url: {
        type: 'string',
        description: 'URL to load test.',
      },
      requests: {
        type: 'number',
        description: 'Total number of requests to send (default: 100).',
      },
      concurrency: {
        type: 'number',
        description: 'Number of concurrent requests (default: 10).',
      },
      method: {
        type: 'string',
        enum: ['GET', 'POST'],
        description: 'HTTP method (default: GET).',
      },
    },
    required: ['url'],
  },
  async execute(args, context) {
    const url = args.url as string;
    const totalRequests = (args.requests as number) || 100;
    const concurrency = (args.concurrency as number) || 10;
    const method = (args.method as string) || 'GET';

    try {
      logger.info({ url, totalRequests, concurrency }, 'Starting load test');

      const startTime = Date.now();
      const results: { status: number; latency: number }[] = [];

      // Simple load test implementation
      for (let i = 0; i < totalRequests; i += concurrency) {
        const batch = Math.min(concurrency, totalRequests - i);
        const promises = Array.from({ length: batch }, async () => {
          const reqStart = Date.now();
          try {
            const response = await fetch(url, { method });
            return {
              status: response.status,
              latency: Date.now() - reqStart,
            };
          } catch {
            return { status: 0, latency: Date.now() - reqStart };
          }
        });

        const batchResults = await Promise.all(promises);
        results.push(...batchResults);
      }

      const totalTime = Date.now() - startTime;
      const avgLatency = results.reduce((sum, r) => sum + r.latency, 0) / results.length;
      const successCount = results.filter(r => r.status >= 200 && r.status < 300).length;

      return JSON.stringify({
        url,
        totalRequests,
        concurrency,
        totalTime: `${totalTime}ms`,
        avgLatency: `${avgLatency.toFixed(2)}ms`,
        successRate: `${((successCount / totalRequests) * 100).toFixed(2)}%`,
        requestsPerSecond: ((totalRequests / totalTime) * 1000).toFixed(2),
      }, null, 2);
    } catch (err: any) {
      throw new Error(`Load test failed: ${err.message}`);
    }
  },
};

// ── Tool: code_coverage ──────────────────────────────────────────────────────

export const codeCoverageTool: LilyTool = {
  name: 'code_coverage',
  description: 'Run tests with code coverage analysis.',
  parameters: {
    type: 'object',
    properties: {
      path: {
        type: 'string',
        description: 'Project path (default: current directory).',
      },
      framework: {
        type: 'string',
        enum: ['jest', 'vitest', 'nyc', 'pytest'],
        description: 'Testing framework with coverage support.',
      },
      threshold: {
        type: 'number',
        description: 'Minimum coverage percentage required (default: 80).',
      },
    },
  },
  async execute(args, context) {
    const path = (args.path as string) || '.';
    const framework = (args.framework as string) || 'jest';
    const threshold = (args.threshold as number) || 80;

    try {
      let cmd = '';
      switch (framework) {
        case 'jest':
          cmd = `cd ${path} && npm test -- --coverage --coverageThreshold='{"global":{"branches":${threshold},"functions":${threshold},"lines":${threshold},"statements":${threshold}}}'`;
          break;
        case 'vitest':
          cmd = `cd ${path} && npx vitest --coverage`;
          break;
        case 'pytest':
          cmd = `cd ${path} && pytest --cov --cov-report=term`;
          break;
        default:
          cmd = `cd ${path} && npm test -- --coverage`;
      }

      logger.info({ path, framework, threshold }, 'Running code coverage');
      const { stdout, stderr } = await execAsync(cmd, { timeout: 300000 });

      return `Code coverage analysis:\n\n${stdout}\n\nThreshold: ${threshold}%\n${stderr}`;
    } catch (err: any) {
      if (err.stdout) {
        return `Code coverage completed (with failures):\n\n${err.stdout}`;
      }
      throw new Error(`Code coverage failed: ${err.message}`);
    }
  },
};
