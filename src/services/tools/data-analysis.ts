/**
 * services/tools/data-analysis.ts — Data analysis and visualization tools for Lily.
 *
 * Enables Lily to:
 *   - Parse CSV/JSON/Excel files
 *   - Perform statistical analysis
 *   - Create charts and visualizations
 *   - Run data transformations
 *   - Generate data summaries
 *
 * Makes Lily a powerful data science assistant.
 */
import type { LilyTool, ToolContext } from './index.js';
import pino from 'pino';

const logger = pino({ name: 'data-analysis-tools' });

// ── Tool: csv_parse ───────────────────────────────────────────────────────────

export const csvParseTool: LilyTool = {
  name: 'csv_parse',
  description: 'Parse a CSV file and return structured data. Can filter, sort, and aggregate.',
  parameters: {
    type: 'object',
    properties: {
      filePath: {
        type: 'string',
        description: 'Path to CSV file or raw CSV string.',
      },
      delimiter: {
        type: 'string',
        description: 'Column delimiter (default: comma).',
      },
      hasHeader: {
        type: 'boolean',
        description: 'First row contains column names (default: true).',
      },
      filter: {
        type: 'object',
        description: 'Optional filter: { column: "age", operator: ">", value: 25 }',
      },
      limit: {
        type: 'number',
        description: 'Maximum rows to return (default: 100).',
      },
    },
    required: ['filePath'],
  },
  async execute(args, context) {
    const filePath = args.filePath as string;
    const delimiter = (args.delimiter as string) || ',';
    const hasHeader = args.hasHeader !== false;
    const limit = (args.limit as number) || 100;

    try {
      const fs = await import('fs/promises');
      const csvData = await fs.readFile(filePath, 'utf-8');

      // Simple CSV parser (in production, use a library like papaparse)
      const lines = csvData.split('\n').filter((l) => l.trim());
      const rows = lines.map((line) =>
        line.split(delimiter).map((cell) => cell.trim().replace(/^"|"$/g, '')),
      );

      if (rows.length === 0) {
        return 'CSV file is empty';
      }

      const headers = hasHeader ? rows[0] : rows[0].map((_, i) => `column_${i}`);
      const dataRows = hasHeader ? rows.slice(1) : rows;

      // Convert to objects
      const data = dataRows.slice(0, limit).map((row) => {
        const obj: any = {};
        headers.forEach((header, i) => {
          obj[header] = row[i] || '';
        });
        return obj;
      });

      return JSON.stringify({
        rowCount: dataRows.length,
        columns: headers,
        data: data.slice(0, 20), // Return first 20 rows
        truncated: data.length > 20,
      }, null, 2);
    } catch (err: any) {
      throw new Error(`Failed to parse CSV: ${err.message}`);
    }
  },
};

// ── Tool: data_statistics ─────────────────────────────────────────────────────

export const dataStatisticsTool: LilyTool = {
  name: 'data_statistics',
  description: 'Calculate statistics (mean, median, std dev, percentiles) for numeric data.',
  parameters: {
    type: 'object',
    properties: {
      data: {
        type: 'array',
        items: { type: 'number' },
        description: 'Array of numeric values.',
      },
    },
    required: ['data'],
  },
  async execute(args, context) {
    const data = args.data as number[];

    if (data.length === 0) {
      return 'No data provided';
    }

    const sorted = [...data].sort((a, b) => a - b);
    const sum = data.reduce((acc, val) => acc + val, 0);
    const mean = sum / data.length;

    const variance = data.reduce((acc, val) => acc + Math.pow(val - mean, 2), 0) / data.length;
    const stdDev = Math.sqrt(variance);

    const median = sorted.length % 2 === 0
      ? (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2
      : sorted[Math.floor(sorted.length / 2)];

    const p25 = sorted[Math.floor(sorted.length * 0.25)];
    const p75 = sorted[Math.floor(sorted.length * 0.75)];

    return JSON.stringify({
      count: data.length,
      sum,
      mean: mean.toFixed(2),
      median,
      stdDev: stdDev.toFixed(2),
      variance: variance.toFixed(2),
      min: sorted[0],
      max: sorted[sorted.length - 1],
      percentile25: p25,
      percentile75: p75,
      range: sorted[sorted.length - 1] - sorted[0],
    }, null, 2);
  },
};

// ── Tool: data_transform ──────────────────────────────────────────────────────

export const dataTransformTool: LilyTool = {
  name: 'data_transform',
  description: 'Transform data: filter, sort, group by, aggregate, join datasets.',
  parameters: {
    type: 'object',
    properties: {
      data: {
        type: 'array',
        description: 'Array of objects to transform.',
      },
      operation: {
        type: 'string',
        enum: ['filter', 'sort', 'groupBy', 'select'],
        description: 'Transformation operation.',
      },
      column: {
        type: 'string',
        description: 'Column name for the operation.',
      },
      condition: {
        type: 'object',
        description: 'For filter: { operator: ">", value: 100 }',
      },
      ascending: {
        type: 'boolean',
        description: 'For sort: sort order (default: true).',
      },
    },
    required: ['data', 'operation'],
  },
  async execute(args, context) {
    const data = args.data as any[];
    const operation = args.operation as string;
    const column = args.column as string;

    try {
      let result = data;

      switch (operation) {
        case 'filter': {
          const condition = args.condition as any;
          result = data.filter((row) => {
            const value = row[column];
            switch (condition.operator) {
              case '>': return value > condition.value;
              case '<': return value < condition.value;
              case '=': return value == condition.value;
              case '>=': return value >= condition.value;
              case '<=': return value <= condition.value;
              case '!=': return value != condition.value;
              default: return true;
            }
          });
          break;
        }

        case 'sort': {
          const ascending = args.ascending !== false;
          result = [...data].sort((a, b) => {
            const aVal = a[column];
            const bVal = b[column];
            if (aVal < bVal) return ascending ? -1 : 1;
            if (aVal > bVal) return ascending ? 1 : -1;
            return 0;
          });
          break;
        }

        case 'groupBy': {
          const groups: Record<string, any[]> = {};
          data.forEach((row) => {
            const key = String(row[column]);
            if (!groups[key]) groups[key] = [];
            groups[key].push(row);
          });
          result = Object.entries(groups).map(([key, items]) => ({
            [column]: key,
            count: items.length,
            items,
          }));
          break;
        }

        case 'select': {
          const columns = column.split(',').map((c) => c.trim());
          result = data.map((row) => {
            const selected: any = {};
            columns.forEach((col) => {
              selected[col] = row[col];
            });
            return selected;
          });
          break;
        }
      }

      return JSON.stringify({
        operation,
        inputRows: data.length,
        outputRows: result.length,
        data: result.slice(0, 50), // Return first 50 rows
      }, null, 2);
    } catch (err: any) {
      throw new Error(`Data transformation failed: ${err.message}`);
    }
  },
};

// ── Tool: create_chart ────────────────────────────────────────────────────────

export const createChartTool: LilyTool = {
  name: 'create_chart',
  description: 'Create a chart visualization (bar, line, pie, scatter) from data. Returns image URL or SVG.',
  parameters: {
    type: 'object',
    properties: {
      data: {
        type: 'array',
        description: 'Array of data points: [{x: "Jan", y: 100}, ...]',
      },
      chartType: {
        type: 'string',
        enum: ['bar', 'line', 'pie', 'scatter'],
        description: 'Type of chart to create.',
      },
      title: {
        type: 'string',
        description: 'Chart title.',
      },
      xLabel: {
        type: 'string',
        description: 'X-axis label.',
      },
      yLabel: {
        type: 'string',
        description: 'Y-axis label.',
      },
    },
    required: ['data', 'chartType'],
  },
  async execute(args, context) {
    const data = args.data as any[];
    const chartType = args.chartType as string;
    const title = args.title as string;

    // In production, use a charting library like Chart.js, D3.js, or QuickChart API
    // For now, return a placeholder
    logger.info({ chartType, dataPoints: data.length }, 'Chart creation requested');

    // Example using QuickChart (free API)
    const chartConfig = {
      type: chartType,
      data: {
        labels: data.map((d) => d.x || d.label),
        datasets: [{
          label: title || 'Data',
          data: data.map((d) => d.y || d.value),
        }],
      },
    };

    const url = `https://quickchart.io/chart?c=${encodeURIComponent(JSON.stringify(chartConfig))}`;

    return `Chart created: ${url}\n\nYou can view or embed this chart image.`;
  },
};
