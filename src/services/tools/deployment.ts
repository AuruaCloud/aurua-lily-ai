/**
 * services/tools/deployment.ts — Deployment and DevOps tools for Lily.
 *
 * Enables Lily to:
 *   - Build and push Docker images
 *   - Deploy to AWS, Vercel, Netlify
 *   - Manage Kubernetes resources
 *   - Run CI/CD pipelines
 *   - Monitor application health
 *
 * Makes Lily a full-stack DevOps assistant.
 */
import { exec } from 'child_process';
import { promisify } from 'util';
import type { LilyTool, ToolContext } from './index.js';
import pino from 'pino';

const execAsync = promisify(exec);
const logger = pino({ name: 'deployment-tools' });

// ── Tool: docker_build ────────────────────────────────────────────────────────

export const dockerBuildTool: LilyTool = {
  name: 'docker_build',
  description: 'Build a Docker image from a Dockerfile.',
  parameters: {
    type: 'object',
    properties: {
      imageName: {
        type: 'string',
        description: 'Docker image name and tag (e.g., myapp:latest).',
      },
      context: {
        type: 'string',
        description: 'Build context path (default: current directory).',
      },
      dockerfile: {
        type: 'string',
        description: 'Path to Dockerfile (default: ./Dockerfile).',
      },
      buildArgs: {
        type: 'object',
        description: 'Build arguments as key-value pairs.',
      },
    },
    required: ['imageName'],
  },
  async execute(args, context) {
    const imageName = args.imageName as string;
    const buildContext = (args.context as string) || '.';
    const dockerfile = (args.dockerfile as string) || 'Dockerfile';
    const buildArgs = (args.buildArgs as Record<string, string>) || {};

    try {
      let cmd = `docker build -t ${imageName} -f ${dockerfile}`;

      // Add build args
      for (const [key, value] of Object.entries(buildArgs)) {
        cmd += ` --build-arg ${key}=${value}`;
      }

      cmd += ` ${buildContext}`;

      logger.info({ cmd }, 'Building Docker image');
      const { stdout, stderr } = await execAsync(cmd, { timeout: 300000 }); // 5 min timeout

      return `Docker image built successfully: ${imageName}\n\n${stdout}\n${stderr}`;
    } catch (err: any) {
      throw new Error(`Docker build failed: ${err.message}`);
    }
  },
};

// ── Tool: docker_push ─────────────────────────────────────────────────────────

export const dockerPushTool: LilyTool = {
  name: 'docker_push',
  description: 'Push a Docker image to a registry (Docker Hub, ECR, GCR, etc.).',
  parameters: {
    type: 'object',
    properties: {
      imageName: {
        type: 'string',
        description: 'Docker image name and tag to push.',
      },
      registry: {
        type: 'string',
        description: 'Registry URL (optional, defaults to Docker Hub).',
      },
    },
    required: ['imageName'],
  },
  async execute(args, context) {
    const imageName = args.imageName as string;
    const registry = args.registry as string;

    try {
      const fullName = registry ? `${registry}/${imageName}` : imageName;

      if (registry) {
        // Tag for custom registry
        await execAsync(`docker tag ${imageName} ${fullName}`);
      }

      logger.info({ fullName }, 'Pushing Docker image');
      const { stdout, stderr } = await execAsync(`docker push ${fullName}`, { timeout: 600000 }); // 10 min

      return `Docker image pushed successfully: ${fullName}\n\n${stdout}`;
    } catch (err: any) {
      throw new Error(`Docker push failed: ${err.message}`);
    }
  },
};

// ── Tool: vercel_deploy ───────────────────────────────────────────────────────

export const vercelDeployTool: LilyTool = {
  name: 'vercel_deploy',
  description: 'Deploy a project to Vercel. Requires Vercel CLI installed and authenticated.',
  parameters: {
    type: 'object',
    properties: {
      projectPath: {
        type: 'string',
        description: 'Path to project directory (default: current directory).',
      },
      production: {
        type: 'boolean',
        description: 'Deploy to production (default: false, deploys to preview).',
      },
      env: {
        type: 'object',
        description: 'Environment variables as key-value pairs.',
      },
    },
  },
  async execute(args, context) {
    const projectPath = (args.projectPath as string) || '.';
    const production = args.production as boolean;
    const env = (args.env as Record<string, string>) || {};

    try {
      let cmd = `cd ${projectPath} && vercel`;
      if (production) cmd += ' --prod';

      // Add env vars
      for (const [key, value] of Object.entries(env)) {
        cmd += ` --env ${key}=${value}`;
      }

      logger.info({ cmd, production }, 'Deploying to Vercel');
      const { stdout, stderr } = await execAsync(cmd, { timeout: 300000 });

      return `Deployed to Vercel ${production ? '(production)' : '(preview)'}:\n\n${stdout}`;
    } catch (err: any) {
      throw new Error(`Vercel deployment failed: ${err.message}`);
    }
  },
};

// ── Tool: aws_deploy ──────────────────────────────────────────────────────────

export const awsDeployTool: LilyTool = {
  name: 'aws_deploy',
  description: 'Deploy to AWS using AWS CLI (S3, Lambda, ECS, etc.).',
  parameters: {
    type: 'object',
    properties: {
      service: {
        type: 'string',
        enum: ['s3', 'lambda', 'ecs', 'eb'],
        description: 'AWS service to deploy to.',
      },
      source: {
        type: 'string',
        description: 'Source file or directory to deploy.',
      },
      target: {
        type: 'string',
        description: 'Target resource (bucket name, function name, etc.).',
      },
      region: {
        type: 'string',
        description: 'AWS region (default: us-east-1).',
      },
    },
    required: ['service', 'source', 'target'],
  },
  async execute(args, context) {
    const service = args.service as string;
    const source = args.source as string;
    const target = args.target as string;
    const region = (args.region as string) || 'us-east-1';

    try {
      let cmd = '';

      switch (service) {
        case 's3':
          cmd = `aws s3 sync ${source} s3://${target} --region ${region}`;
          break;
        case 'lambda':
          cmd = `aws lambda update-function-code --function-name ${target} --zip-file fileb://${source} --region ${region}`;
          break;
        case 'ecs':
          cmd = `aws ecs update-service --cluster ${target} --service ${source} --force-new-deployment --region ${region}`;
          break;
        case 'eb':
          cmd = `cd ${source} && eb deploy ${target} --region ${region}`;
          break;
        default:
          throw new Error(`Unknown AWS service: ${service}`);
      }

      logger.info({ cmd, service }, 'Deploying to AWS');
      const { stdout, stderr } = await execAsync(cmd, { timeout: 600000 });

      return `Deployed to AWS ${service}:\n\n${stdout}\n${stderr}`;
    } catch (err: any) {
      throw new Error(`AWS deployment failed: ${err.message}`);
    }
  },
};

// ── Tool: kubernetes_apply ────────────────────────────────────────────────────

export const kubernetesApplyTool: LilyTool = {
  name: 'kubernetes_apply',
  description: 'Apply Kubernetes manifests using kubectl.',
  parameters: {
    type: 'object',
    properties: {
      manifestPath: {
        type: 'string',
        description: 'Path to YAML manifest file or directory.',
      },
      namespace: {
        type: 'string',
        description: 'Kubernetes namespace (default: default).',
      },
      dryRun: {
        type: 'boolean',
        description: 'Perform a dry run without actually applying.',
      },
    },
    required: ['manifestPath'],
  },
  async execute(args, context) {
    const manifestPath = args.manifestPath as string;
    const namespace = (args.namespace as string) || 'default';
    const dryRun = args.dryRun as boolean;

    try {
      let cmd = `kubectl apply -f ${manifestPath} --namespace ${namespace}`;
      if (dryRun) cmd += ' --dry-run=client';

      logger.info({ cmd, namespace, dryRun }, 'Applying Kubernetes manifests');
      const { stdout, stderr } = await execAsync(cmd, { timeout: 120000 });

      return `Kubernetes manifests applied ${dryRun ? '(dry run)' : ''}:\n\n${stdout}\n${stderr}`;
    } catch (err: any) {
      throw new Error(`Kubernetes apply failed: ${err.message}`);
    }
  },
};

// ── Tool: health_check ────────────────────────────────────────────────────────

export const healthCheckTool: LilyTool = {
  name: 'health_check',
  description: 'Check the health of a service/endpoint. Returns status code and response.',
  parameters: {
    type: 'object',
    properties: {
      url: {
        type: 'string',
        description: 'URL to check (must include protocol: http:// or https://).',
      },
      method: {
        type: 'string',
        enum: ['GET', 'POST', 'HEAD'],
        description: 'HTTP method (default: GET).',
      },
      timeout: {
        type: 'number',
        description: 'Timeout in milliseconds (default: 5000).',
      },
    },
    required: ['url'],
  },
  async execute(args, context) {
    const url = args.url as string;
    const method = (args.method as string) || 'GET';
    const timeout = (args.timeout as number) || 5000;

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), timeout);

      const startTime = Date.now();
      const response = await fetch(url, {
        method,
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      const latency = Date.now() - startTime;
      const body = await response.text();

      return JSON.stringify({
        url,
        status: response.status,
        statusText: response.statusText,
        latency: `${latency}ms`,
        headers: Object.fromEntries(response.headers.entries()),
        bodyPreview: body.slice(0, 500),
        healthy: response.ok,
      }, null, 2);
    } catch (err: any) {
      return JSON.stringify({
        url,
        status: 0,
        error: err.message,
        healthy: false,
      }, null, 2);
    }
  },
};
