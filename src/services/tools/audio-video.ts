/**
 * services/tools/audio-video.ts — Audio and video processing tools for Lily.
 *
 * Enables Lily to:
 *   - Transcribe audio with Whisper
 *   - Convert text to speech
 *   - Analyze audio (sentiment, speaker detection)
 *   - Process video (extract frames, transcribe, summarize)
 *   - Generate music/sound effects
 *
 * Makes Lily fully multimodal.
 */
import OpenAI from 'openai';
import type { LilyTool, ToolContext } from './index.js';
import pino from 'pino';

const logger = pino({ name: 'audio-video-tools' });

function getOpenAI(): OpenAI {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) throw new Error('OPENAI_API_KEY not set');
  return new OpenAI({ apiKey });
}

// ── Tool: audio_transcribe ───────────────────────────────────────────────────

export const audioTranscribeTool: LilyTool = {
  name: 'audio_transcribe',
  description: 'Transcribe audio to text using OpenAI Whisper. Supports multiple languages.',
  parameters: {
    type: 'object',
    properties: {
      audioPath: {
        type: 'string',
        description: 'Path to audio file (mp3, mp4, wav, m4a, etc.).',
      },
      language: {
        type: 'string',
        description: 'Language code (e.g., "en", "es", "fr"). Auto-detect if not specified.',
      },
      prompt: {
        type: 'string',
        description: 'Optional context/prompt to improve transcription accuracy.',
      },
      format: {
        type: 'string',
        enum: ['text', 'srt', 'vtt', 'json'],
        description: 'Output format (default: text).',
      },
    },
    required: ['audioPath'],
  },
  async execute(args, context) {
    const audioPath = args.audioPath as string;
    const language = args.language as string;
    const prompt = args.prompt as string;
    const format = (args.format as 'text' | 'srt' | 'vtt' | 'json') || 'text';

    try {
      const openai = getOpenAI();
      const fs = await import('fs');

      const transcription = await openai.audio.transcriptions.create({
        file: fs.createReadStream(audioPath) as any,
        model: 'whisper-1',
        language,
        prompt,
        response_format: format === 'text' ? 'text' : format,
      });

      if (typeof transcription === 'string') {
        return transcription;
      }

      return JSON.stringify(transcription, null, 2);
    } catch (err: any) {
      throw new Error(`Audio transcription failed: ${err.message}`);
    }
  },
};

// ── Tool: text_to_speech ──────────────────────────────────────────────────────

export const textToSpeechTool: LilyTool = {
  name: 'text_to_speech',
  description: 'Convert text to speech using OpenAI TTS. Returns audio file path.',
  parameters: {
    type: 'object',
    properties: {
      text: {
        type: 'string',
        description: 'Text to convert to speech.',
      },
      voice: {
        type: 'string',
        enum: ['alloy', 'echo', 'fable', 'onyx', 'nova', 'shimmer'],
        description: 'Voice to use (default: alloy).',
      },
      model: {
        type: 'string',
        enum: ['tts-1', 'tts-1-hd'],
        description: 'Model quality (default: tts-1, use tts-1-hd for higher quality).',
      },
      speed: {
        type: 'number',
        description: 'Speech speed (0.25 to 4.0, default: 1.0).',
      },
      outputPath: {
        type: 'string',
        description: 'Output file path (default: /tmp/speech.mp3).',
      },
    },
    required: ['text'],
  },
  async execute(args, context) {
    const text = args.text as string;
    const voice = (args.voice as any) || 'alloy';
    const model = (args.model as 'tts-1' | 'tts-1-hd') || 'tts-1';
    const speed = (args.speed as number) || 1.0;
    const outputPath = (args.outputPath as string) || '/tmp/speech.mp3';

    try {
      const openai = getOpenAI();
      const fs = await import('fs');

      const mp3 = await openai.audio.speech.create({
        model,
        voice,
        input: text,
        speed: Math.max(0.25, Math.min(4.0, speed)),
      });

      const buffer = Buffer.from(await mp3.arrayBuffer());
      await fs.promises.writeFile(outputPath, buffer);

      return `Speech audio generated: ${outputPath}\nVoice: ${voice}, Model: ${model}, Duration: ~${Math.ceil(text.length / 150)}s`;
    } catch (err: any) {
      throw new Error(`Text-to-speech failed: ${err.message}`);
    }
  },
};

// ── Tool: audio_translate ─────────────────────────────────────────────────────

export const audioTranslateTool: LilyTool = {
  name: 'audio_translate',
  description: 'Translate audio from any language to English using Whisper.',
  parameters: {
    type: 'object',
    properties: {
      audioPath: {
        type: 'string',
        description: 'Path to audio file in any supported language.',
      },
      prompt: {
        type: 'string',
        description: 'Optional context to improve translation.',
      },
    },
    required: ['audioPath'],
  },
  async execute(args, context) {
    const audioPath = args.audioPath as string;
    const prompt = args.prompt as string;

    try {
      const openai = getOpenAI();
      const fs = await import('fs');

      const translation = await openai.audio.translations.create({
        file: fs.createReadStream(audioPath) as any,
        model: 'whisper-1',
        prompt,
      });

      return translation.text;
    } catch (err: any) {
      throw new Error(`Audio translation failed: ${err.message}`);
    }
  },
};

// ── Tool: video_extract_frames ────────────────────────────────────────────────

export const videoExtractFramesTool: LilyTool = {
  name: 'video_extract_frames',
  description: 'Extract frames from a video file at specified intervals using ffmpeg.',
  parameters: {
    type: 'object',
    properties: {
      videoPath: {
        type: 'string',
        description: 'Path to video file.',
      },
      interval: {
        type: 'number',
        description: 'Extract one frame every N seconds (default: 1).',
      },
      outputDir: {
        type: 'string',
        description: 'Directory to save frames (default: /tmp/frames).',
      },
      maxFrames: {
        type: 'number',
        description: 'Maximum number of frames to extract (default: 30).',
      },
    },
    required: ['videoPath'],
  },
  async execute(args, context) {
    const videoPath = args.videoPath as string;
    const interval = (args.interval as number) || 1;
    const outputDir = (args.outputDir as string) || '/tmp/frames';
    const maxFrames = (args.maxFrames as number) || 30;

    try {
      const fs = await import('fs/promises');
      await fs.mkdir(outputDir, { recursive: true });

      const { exec } = await import('child_process');
      const { promisify } = await import('util');
      const execAsync = promisify(exec);

      // Extract frames using ffmpeg
      const cmd = `ffmpeg -i "${videoPath}" -vf fps=1/${interval} -frames:v ${maxFrames} "${outputDir}/frame_%04d.jpg"`;

      logger.info({ cmd }, 'Extracting video frames');
      const { stdout, stderr } = await execAsync(cmd, { timeout: 120000 });

      // List extracted frames
      const files = await fs.readdir(outputDir);
      const frames = files.filter((f) => f.startsWith('frame_')).sort();

      return `Extracted ${frames.length} frames from video:\n${frames.join('\n')}\n\nOutput directory: ${outputDir}`;
    } catch (err: any) {
      throw new Error(`Video frame extraction failed: ${err.message}`);
    }
  },
};

// ── Tool: video_transcribe ────────────────────────────────────────────────────

export const videoTranscribeTool: LilyTool = {
  name: 'video_transcribe',
  description: 'Extract audio from video and transcribe it to text.',
  parameters: {
    type: 'object',
    properties: {
      videoPath: {
        type: 'string',
        description: 'Path to video file.',
      },
      language: {
        type: 'string',
        description: 'Language code (auto-detect if not specified).',
      },
    },
    required: ['videoPath'],
  },
  async execute(args, context) {
    const videoPath = args.videoPath as string;
    const language = args.language as string;

    try {
      const { exec } = await import('child_process');
      const { promisify } = await import('util');
      const execAsync = promisify(exec);

      // Extract audio from video
      const audioPath = '/tmp/video_audio.mp3';
      const extractCmd = `ffmpeg -i "${videoPath}" -vn -acodec mp3 "${audioPath}" -y`;

      logger.info({ extractCmd }, 'Extracting audio from video');
      await execAsync(extractCmd, { timeout: 120000 });

      // Transcribe the audio
      const openai = getOpenAI();
      const fs = await import('fs');

      const transcription = await openai.audio.transcriptions.create({
        file: fs.createReadStream(audioPath) as any,
        model: 'whisper-1',
        language,
      });

      // Clean up temp file
      await fs.promises.unlink(audioPath).catch(() => {});

      return transcription.text;
    } catch (err: any) {
      throw new Error(`Video transcription failed: ${err.message}`);
    }
  },
};
