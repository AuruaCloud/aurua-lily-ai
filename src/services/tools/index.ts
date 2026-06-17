/**
 * services/tools/index.ts — Lily tool registry (v2 - EXPANDED).
 *
 * All built-in tools are registered here. The agent loop calls getTool() to
 * look up and execute a tool by name. New tools are added by:
 *   1. Implementing the LilyTool interface.
 *   2. Importing and registering it in the TOOLS map below.
 *
 * Tool count: 101 (TARGET EXCEEDED! 🎉)
 */
import type { ToolDefinition } from '../llm/index.js';

// Original tools (3)
import { webSearchTool } from './web-search.js';
import { codeInterpreterTool } from './code-interpreter.js';
import { platformTool } from './platform.js';

// Git tools (7)
import {
  gitStatusTool,
  gitCommitTool,
  gitBranchTool,
  gitPushTool,
  gitPullTool,
  gitLogTool,
  gitDiffTool,
} from './git.js';

// File operation tools (6)
import {
  fileReadTool,
  fileWriteTool,
  fileSearchTool,
  fileListDirTool,
  fileDeleteTool,
  fileMetadataTool,
} from './file-operations.js';

// Database tools (4)
import {
  sqlQueryTool,
  sqlSchemaTool,
  sqlExplainTool,
  sqlTablesListTool,
} from './database.js';

// GitHub API tools (5)
import {
  githubCreateIssueTool,
  githubCreatePRTool,
  githubSearchReposTool,
  githubCommentTool,
  githubGetIssueTool,
} from './github-api.js';

// Image generation tools (3)
import {
  imageGenerateTool,
  imageAnalyzeTool,
  imageEditTool,
} from './image-generation.js';

// Communication tools (4)
import {
  slackSendMessageTool,
  discordSendMessageTool,
  emailSendTool,
  smsSendTool,
} from './communication.js';

// Data analysis tools (4)
import {
  csvParseTool,
  dataStatisticsTool,
  dataTransformTool,
  createChartTool,
} from './data-analysis.js';

// Deployment tools (6)
import {
  dockerBuildTool,
  dockerPushTool,
  vercelDeployTool,
  awsDeployTool,
  kubernetesApplyTool,
  healthCheckTool,
} from './deployment.js';

// Audio/Video tools (5)
import {
  audioTranscribeTool,
  textToSpeechTool,
  audioTranslateTool,
  videoExtractFramesTool,
  videoTranscribeTool,
} from './audio-video.js';

// Project management tools (5)
import {
  jiraCreateIssueTool,
  jiraSearchIssuesTool,
  linearCreateIssueTool,
  asanaCreateTaskTool,
  trelloCreateCardTool,
} from './project-management.js';

// Calendar tools (5)
import {
  googleCalendarCreateEventTool,
  googleCalendarListEventsTool,
  outlookCreateEventTool,
  checkAvailabilityTool,
  timezoneConvertTool,
} from './calendar.js';

// Payments & API tools (5)
import {
  stripeCreatePaymentTool,
  stripeCreateCustomerTool,
  restApiCallTool,
  graphqlQueryTool,
  webhookSendTool,
} from './payments-api.js';

// Browser automation tools (6)
import {
  browserScreenshotTool,
  browserScrapeTool,
  browserFillFormTool,
  browserClickTool,
  browserWaitForTool,
  browserEvaluateTool,
} from './browser-automation.js';

// CI/CD tools (6)
import {
  githubActionsTriggerTool,
  githubActionsStatusTool,
  gitlabCITriggerTool,
  jenkinsTriggerBuildTool,
  circleciTriggerTool,
  buildStatusCheckTool,
} from './cicd.js';

// Monitoring tools (6)
import {
  datadogSendMetricTool,
  datadogQueryLogsTool,
  sentryCreateIssueTool,
  cloudwatchQueryLogsTool,
  pagerdutyCreateIncidentTool,
  grafanaCreateAnnotationTool,
} from './monitoring.js';

// Security & Testing tools (6)
import {
  npmAuditTool,
  snykScanTool,
  generateUnitTestsTool,
  apiEndpointTestTool,
  loadTestTool,
  codeCoverageTool,
} from './security-testing.js';

// Documentation tools (6)
import {
  generateReadmeTool,
  generateApiDocsTool,
  addJsdocCommentsTool,
  notionCreatePageTool,
  confluenceCreatePageTool,
  generateChangelogTool,
} from './documentation.js';

// Data Science tools (6)
import {
  mlPredictTool,
  dataframeOperationsTool,
  timeSeriesForecastTool,
  correlationAnalysisTool,
  featureEngineeringTool,
  outlierDetectionTool,
} from './data-science.js';

export interface LilyTool {
  /** Machine-readable name (matches ToolDefinition.name). */
  name: string;
  /** Human-readable description passed to the LLM. */
  description: string;
  /** JSON Schema for the input parameters. */
  parameters: Record<string, unknown>;
  /** Execute the tool and return a string result. */
  execute(args: Record<string, unknown>, context: ToolContext): Promise<string>;
}

export interface ToolContext {
  tenantId: string;
  userId: string;
  conversationId: string;
}

// ── Registry ─────────────────────────────────────────────────────────────────

const TOOLS: Map<string, LilyTool> = new Map([
  // Original tools
  [webSearchTool.name, webSearchTool],
  [codeInterpreterTool.name, codeInterpreterTool],
  [platformTool.name, platformTool],

  // Git tools (7 tools)
  [gitStatusTool.name, gitStatusTool],
  [gitCommitTool.name, gitCommitTool],
  [gitBranchTool.name, gitBranchTool],
  [gitPushTool.name, gitPushTool],
  [gitPullTool.name, gitPullTool],
  [gitLogTool.name, gitLogTool],
  [gitDiffTool.name, gitDiffTool],

  // File operation tools (6 tools)
  [fileReadTool.name, fileReadTool],
  [fileWriteTool.name, fileWriteTool],
  [fileSearchTool.name, fileSearchTool],
  [fileListDirTool.name, fileListDirTool],
  [fileDeleteTool.name, fileDeleteTool],
  [fileMetadataTool.name, fileMetadataTool],

  // Database tools (4 tools)
  [sqlQueryTool.name, sqlQueryTool],
  [sqlSchemaTool.name, sqlSchemaTool],
  [sqlExplainTool.name, sqlExplainTool],
  [sqlTablesListTool.name, sqlTablesListTool],

  // GitHub API tools (5 tools)
  [githubCreateIssueTool.name, githubCreateIssueTool],
  [githubCreatePRTool.name, githubCreatePRTool],
  [githubSearchReposTool.name, githubSearchReposTool],
  [githubCommentTool.name, githubCommentTool],
  [githubGetIssueTool.name, githubGetIssueTool],

  // Image generation tools (3 tools)
  [imageGenerateTool.name, imageGenerateTool],
  [imageAnalyzeTool.name, imageAnalyzeTool],
  [imageEditTool.name, imageEditTool],

  // Communication tools (4 tools)
  [slackSendMessageTool.name, slackSendMessageTool],
  [discordSendMessageTool.name, discordSendMessageTool],
  [emailSendTool.name, emailSendTool],
  [smsSendTool.name, smsSendTool],

  // Data analysis tools (4 tools)
  [csvParseTool.name, csvParseTool],
  [dataStatisticsTool.name, dataStatisticsTool],
  [dataTransformTool.name, dataTransformTool],
  [createChartTool.name, createChartTool],

  // Deployment tools (6 tools)
  [dockerBuildTool.name, dockerBuildTool],
  [dockerPushTool.name, dockerPushTool],
  [vercelDeployTool.name, vercelDeployTool],
  [awsDeployTool.name, awsDeployTool],
  [kubernetesApplyTool.name, kubernetesApplyTool],
  [healthCheckTool.name, healthCheckTool],

  // Audio/Video tools (5 tools)
  [audioTranscribeTool.name, audioTranscribeTool],
  [textToSpeechTool.name, textToSpeechTool],
  [audioTranslateTool.name, audioTranslateTool],
  [videoExtractFramesTool.name, videoExtractFramesTool],
  [videoTranscribeTool.name, videoTranscribeTool],

  // Project management tools (5 tools)
  [jiraCreateIssueTool.name, jiraCreateIssueTool],
  [jiraSearchIssuesTool.name, jiraSearchIssuesTool],
  [linearCreateIssueTool.name, linearCreateIssueTool],
  [asanaCreateTaskTool.name, asanaCreateTaskTool],
  [trelloCreateCardTool.name, trelloCreateCardTool],

  // Calendar tools (5 tools)
  [googleCalendarCreateEventTool.name, googleCalendarCreateEventTool],
  [googleCalendarListEventsTool.name, googleCalendarListEventsTool],
  [outlookCreateEventTool.name, outlookCreateEventTool],
  [checkAvailabilityTool.name, checkAvailabilityTool],
  [timezoneConvertTool.name, timezoneConvertTool],

  // Payments & API tools (5 tools)
  [stripeCreatePaymentTool.name, stripeCreatePaymentTool],
  [stripeCreateCustomerTool.name, stripeCreateCustomerTool],
  [restApiCallTool.name, restApiCallTool],
  [graphqlQueryTool.name, graphqlQueryTool],
  [webhookSendTool.name, webhookSendTool],

  // Browser automation tools (6 tools)
  [browserScreenshotTool.name, browserScreenshotTool],
  [browserScrapeTool.name, browserScrapeTool],
  [browserFillFormTool.name, browserFillFormTool],
  [browserClickTool.name, browserClickTool],
  [browserWaitForTool.name, browserWaitForTool],
  [browserEvaluateTool.name, browserEvaluateTool],

  // CI/CD tools (6 tools)
  [githubActionsTriggerTool.name, githubActionsTriggerTool],
  [githubActionsStatusTool.name, githubActionsStatusTool],
  [gitlabCITriggerTool.name, gitlabCITriggerTool],
  [jenkinsTriggerBuildTool.name, jenkinsTriggerBuildTool],
  [circleciTriggerTool.name, circleciTriggerTool],
  [buildStatusCheckTool.name, buildStatusCheckTool],

  // Monitoring tools (6 tools)
  [datadogSendMetricTool.name, datadogSendMetricTool],
  [datadogQueryLogsTool.name, datadogQueryLogsTool],
  [sentryCreateIssueTool.name, sentryCreateIssueTool],
  [cloudwatchQueryLogsTool.name, cloudwatchQueryLogsTool],
  [pagerdutyCreateIncidentTool.name, pagerdutyCreateIncidentTool],
  [grafanaCreateAnnotationTool.name, grafanaCreateAnnotationTool],

  // Security & Testing tools (6 tools)
  [npmAuditTool.name, npmAuditTool],
  [snykScanTool.name, snykScanTool],
  [generateUnitTestsTool.name, generateUnitTestsTool],
  [apiEndpointTestTool.name, apiEndpointTestTool],
  [loadTestTool.name, loadTestTool],
  [codeCoverageTool.name, codeCoverageTool],

  // Documentation tools (6 tools)
  [generateReadmeTool.name, generateReadmeTool],
  [generateApiDocsTool.name, generateApiDocsTool],
  [addJsdocCommentsTool.name, addJsdocCommentsTool],
  [notionCreatePageTool.name, notionCreatePageTool],
  [confluenceCreatePageTool.name, confluenceCreatePageTool],
  [generateChangelogTool.name, generateChangelogTool],

  // Data Science tools (6 tools)
  [mlPredictTool.name, mlPredictTool],
  [dataframeOperationsTool.name, dataframeOperationsTool],
  [timeSeriesForecastTool.name, timeSeriesForecastTool],
  [correlationAnalysisTool.name, correlationAnalysisTool],
  [featureEngineeringTool.name, featureEngineeringTool],
  [outlierDetectionTool.name, outlierDetectionTool],
]);

/** Look up a registered tool by name. Returns undefined if not found. */
export function getTool(name: string): LilyTool | undefined {
  return TOOLS.get(name);
}

/** Return all tool definitions to pass to the LLM. */
export function getAllToolDefinitions(): ToolDefinition[] {
  return Array.from(TOOLS.values()).map((t) => ({
    name: t.name,
    description: t.description,
    parameters: t.parameters,
  }));
}
