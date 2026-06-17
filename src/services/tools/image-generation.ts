/**
 * services/tools/image-generation.ts — Image generation and manipulation tools for Lily.
 *
 * Enables Lily to:
 *   - Generate images with DALL-E 3
 *   - Edit/inpaint images
 *   - Analyze images (vision capability)
 *   - Create variations
 *
 * Requires OpenAI API key with DALL-E access.
 */
import OpenAI from 'openai';
import type { LilyTool, ToolContext } from './index.js';
import pino from 'pino';

const logger = pino({ name: 'image-tools' });

function getOpenAI(): OpenAI {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new Error('OPENAI_API_KEY environment variable not set');
  }
  return new OpenAI({ apiKey });
}

// ── Tool: image_generate ──────────────────────────────────────────────────────

export const imageGenerateTool: LilyTool = {
  name: 'image_generate',
  description: 'Generate an image from a text description using DALL-E 3.',
  parameters: {
    type: 'object',
    properties: {
      prompt: {
        type: 'string',
        description: 'Detailed description of the image to generate.',
      },
      size: {
        type: 'string',
        enum: ['1024x1024', '1792x1024', '1024x1792'],
        description: 'Image size (default: 1024x1024).',
      },
      quality: {
        type: 'string',
        enum: ['standard', 'hd'],
        description: 'Image quality (default: standard). HD costs more.',
      },
      style: {
        type: 'string',
        enum: ['vivid', 'natural'],
        description: 'Image style (default: vivid). Natural is more realistic.',
      },
    },
    required: ['prompt'],
  },
  async execute(args, context) {
    const prompt = args.prompt as string;
    const size = (args.size as '1024x1024' | '1792x1024' | '1024x1792') || '1024x1024';
    const quality = (args.quality as 'standard' | 'hd') || 'standard';
    const style = (args.style as 'vivid' | 'natural') || 'vivid';

    try {
      const openai = getOpenAI();
      const response = await openai.images.generate({
        model: 'dall-e-3',
        prompt,
        size,
        quality,
        style,
        n: 1,
      });

      if (!response.data || response.data.length === 0) {
        throw new Error('No image data returned from DALL-E');
      }

      const imageUrl = response.data[0]?.url;
      const revisedPrompt = response.data[0]?.revised_prompt;

      if (!imageUrl) {
        throw new Error('No image URL returned from DALL-E');
      }

      return JSON.stringify({
        imageUrl,
        revisedPrompt,
        size,
        quality,
        style,
      }, null, 2);
    } catch (err: any) {
      logger.error({ err, prompt }, 'Image generation failed');
      throw new Error(`Image generation failed: ${err.message}`);
    }
  },
};

// ── Tool: image_analyze ───────────────────────────────────────────────────────

export const imageAnalyzeTool: LilyTool = {
  name: 'image_analyze',
  description: 'Analyze an image using GPT-4o vision. Provide image URL or base64 data.',
  parameters: {
    type: 'object',
    properties: {
      imageUrl: {
        type: 'string',
        description: 'URL of the image to analyze (public URL or data URI).',
      },
      question: {
        type: 'string',
        description: 'Optional specific question about the image. If not provided, gives general description.',
      },
      detail: {
        type: 'string',
        enum: ['auto', 'low', 'high'],
        description: 'Level of detail for analysis (default: auto).',
      },
    },
    required: ['imageUrl'],
  },
  async execute(args, context) {
    const imageUrl = args.imageUrl as string;
    const question = (args.question as string) || 'Describe this image in detail.';
    const detail = (args.detail as 'auto' | 'low' | 'high') || 'auto';

    try {
      const openai = getOpenAI();
      const response = await openai.chat.completions.create({
        model: 'gpt-4o',
        messages: [
          {
            role: 'user',
            content: [
              { type: 'text', text: question },
              { type: 'image_url', image_url: { url: imageUrl, detail } },
            ],
          },
        ],
        max_tokens: 1000,
      });

      return response.choices[0]?.message?.content || 'No analysis available.';
    } catch (err: any) {
      logger.error({ err, imageUrl }, 'Image analysis failed');
      throw new Error(`Image analysis failed: ${err.message}`);
    }
  },
};

// ── Tool: image_edit ──────────────────────────────────────────────────────────

export const imageEditTool: LilyTool = {
  name: 'image_edit',
  description: 'Edit an existing image using DALL-E inpainting (requires PNG with transparency for mask).',
  parameters: {
    type: 'object',
    properties: {
      imagePath: {
        type: 'string',
        description: 'Path to the image file to edit (must be PNG).',
      },
      maskPath: {
        type: 'string',
        description: 'Path to the mask image (transparent areas will be edited).',
      },
      prompt: {
        type: 'string',
        description: 'Description of what to paint in the masked area.',
      },
      size: {
        type: 'string',
        enum: ['256x256', '512x512', '1024x1024'],
        description: 'Output image size.',
      },
    },
    required: ['imagePath', 'maskPath', 'prompt'],
  },
  async execute(args, context) {
    const imagePath = args.imagePath as string;
    const maskPath = args.maskPath as string;
    const prompt = args.prompt as string;
    const size = (args.size as '256x256' | '512x512' | '1024x1024') || '1024x1024';

    try {
      const openai = getOpenAI();
      const fs = await import('fs');

      const response = await openai.images.edit({
        model: 'dall-e-2', // DALL-E 3 doesn't support edits yet
        image: fs.createReadStream(imagePath) as any,
        mask: fs.createReadStream(maskPath) as any,
        prompt,
        size,
        n: 1,
      });

      if (!response.data || response.data.length === 0) {
        throw new Error('No image data returned from DALL-E');
      }

      const imageUrl = response.data[0]?.url;

      if (!imageUrl) {
        throw new Error('No image URL returned from DALL-E');
      }

      return `Image edited successfully: ${imageUrl}`;
    } catch (err: any) {
      logger.error({ err, prompt }, 'Image editing failed');
      throw new Error(`Image editing failed: ${err.message}`);
    }
  },
};
