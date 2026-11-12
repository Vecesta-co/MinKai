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