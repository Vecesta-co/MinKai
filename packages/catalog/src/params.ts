import { z } from 'zod';

export const imageParamsSchema = z.object({
  width: z.number().int().min(64).max(2048),
  height: z.number().int().min(64).max(2048),
  steps: z.number().int().min(1).max(150),
  guidance: z.number().min(0).max(30),
});

export const videoParamsSchema = z.object({
  width: z.number().int().min(64).max(1920),
  height: z.number().int().min(64).max(1080),
  frames: z.number().int().min(1).max(257),
  fps: z.number().int().min(1).max(60),
});

// Hosted models take provider-native knobs rather than width/height/steps. The
// Studio renders aspect_ratio/seed/duration as dedicated controls and generates
// the rest of the form from these schemas. Enums match each provider's docs.
const imageRatios = ['1:1', '16:9', '9:16', '4:3', '3:4'] as const;
const videoRatios = ['16:9', '9:16', '1:1', '4:3', '3:4'] as const;

export const falImageParamsSchema = z.object({
  aspect_ratio: z.enum(imageRatios),
  enable_safety_checker: z.boolean(),
});

export const replicateImageParamsSchema = z.object({
  aspect_ratio: z.enum(imageRatios),
  output_quality: z.number().int().min(0).max(100),
});

export const replicateVideoParamsSchema = z.object({
  aspect_ratio: z.enum(videoRatios),
  resolution: z.enum(['480p', '720p', '1080p']),
  duration: z.union([z.literal(5), z.literal(10)]),
});

export const higgsfieldImageParamsSchema = z.object({
  aspect_ratio: z.enum(imageRatios),
});

export const higgsfieldVideoParamsSchema = z.object({
  aspect_ratio: z.enum(videoRatios),
});
