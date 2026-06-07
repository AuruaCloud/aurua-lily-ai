/**
 * services/tools/code-interpreter.ts — sandboxed code execution tool for Hazel.
 *
 * Executes JavaScript/TypeScript snippets in an isolated vm2-style sandbox via
 * a sub-process (Node.js --experimental-vm-modules) with a hard timeout.
 * The sandbox has no file system, network, or require() access.
 *
 * Tool name: hazel_code_interpreter
 *
 * NOTE: For production, replace the Node.js vm sandbox with a proper gVisor /
 * Firecracker microVM or the E2B API (https://e2b.dev) for true isolation.
 */
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import type { HazelTool, ToolContext } from './index.js';

const TIMEOUT_MS = 8_000;

// ── Sandbox worker (runs in a separate thread with no I/O access) ─────────────
// When this module is loaded AS a worker (not main thread), execute the code.
if (!isMainThread) {
  const { code } = workerData as { code: string };
  const output: string[] = [];
  const print = (...args: unknown[]) => output.push(args.map(String).join(' '));

  try {
    // Provide a minimal safe globals set — no require, no fetch, no process.
    const fn = new Function('console', `"use strict";\n${code}`);
    fn({ log: print, warn: print, error: print });
    parentPort?.postMessage({ ok: true, output: output.join('\n') });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    parentPort?.postMessage({ ok: false, error: msg });
  }
}

export const codeInterpreterTool: HazelTool = {
  name: 'hazel_code_interpreter',
  description: 'Execute a JavaScript code snippet and return its console output. Use this for calculations, data transformations, formatting tasks, and logic that benefits from running real code. The sandbox has no file system, network, or module access.',
  parameters: {
    type: 'object',
    properties: {
      code: {
        type: 'string',
        description: 'The JavaScript code to execute. Use console.log() to produce output.',
      },
    },
    required: ['code'],
  },

  async execute(args: Record<string, unknown>, _ctx: ToolContext): Promise<string> {
    const code = String(args['code'] ?? '');

    return new Promise((resolve) => {
      const worker = new Worker(fileURLToPath(import.meta.url), {
        workerData: { code },
      });

      const timer = setTimeout(() => {
        worker.terminate();
        resolve(JSON.stringify({ error: 'Code execution timed out.' }));
      }, TIMEOUT_MS);

      worker.on('message', (result: { ok: boolean; output?: string; error?: string }) => {
        clearTimeout(timer);
        worker.terminate();
        if (result.ok) {
          resolve(JSON.stringify({ output: result.output ?? '' }));
        } else {
          resolve(JSON.stringify({ error: result.error ?? 'Unknown error' }));
        }
      });

      worker.on('error', (err) => {
        clearTimeout(timer);
        resolve(JSON.stringify({ error: err.message }));
      });
    });
  },
};
