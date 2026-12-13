import { z } from 'zod';
import type { GraphNode } from './nodes.js';
import t2i from './scenarios/t2i.json' with { type: 'json' };
import i2i from './scenarios/i2i.json' with { type: 'json' };
import t2v from './scenarios/t2v.json' with { type: 'json' };
import i2v from './scenarios/i2v.json' with { type: 'json' };
import animaT2i from './scenarios/anima-t2i.json' with { type: 'json' };
import errorOom from './scenarios/error-oom.json' with { type: 'json' };

// A recorded run: the exact WebSocket message sequence a real ComfyUI emitted
// for a starter template, minus prompt_id (the server injects the live one).
const stepSchema = z.object({
  type: z.string().min(1),
  data: z.record(z.string(), z.unknown()).default({}),
  delayMs: z.number().nonnegative().optional(),
});

const fileRefSchema = z.object({
  filename: z.string().min(1),
  subfolder: z.string().default(''),
  type: z.string().default('output'),
});

export const scenarioSchema = z.object({
  id: z.string().min(1),
  description: z.string().default(''),
  steps: z.array(stepSchema).min(1),
  outputs: z
    .record(
      z.string(),
      z.object({
        images: z.array(fileRefSchema).default([]),
        animated: z.array(z.boolean()).optional(),
      }),
    )
    .default({}),
});
export type Scenario = z.infer<typeof scenarioSchema>;
export type ScenarioStep = z.infer<typeof stepSchema>;

export const SCENARIOS: Record<string, Scenario> = Object.fromEntries(
  [t2i, i2i, t2v, i2v, animaT2i, errorOom].map((raw) => {
    const scenario = scenarioSchema.parse(raw);
    return [scenario.id, scenario];
  }),
);

export function getScenario(id: string): Scenario {
  const scenario = SCENARIOS[id];
  if (!scenario) throw new Error(`Unknown fake ComfyUI scenario: ${id}`);
  return scenario;
}

// Picks the recorded run that matches the submitted graph's shape.
export function pickScenario(graph: Record<string, GraphNode>): Scenario {
  const classes = new Set(Object.values(graph).map((node) => node.class_type));
  const hasImage = classes.has('LoadImage');
  if (classes.has('Wan22ImageToVideoLatent') || classes.has('SaveWEBM'))
    return getScenario(hasImage ? 'i2v' : 't2v');
  // Split-file image models (Anima) use UNETLoader + EmptyLatentImage. SnapRef
  // takes the reference as a file name, so no LoadImage node is present.
  if (classes.has('UNETLoader') && classes.has('EmptyLatentImage')) return getScenario('anima-t2i');
  return getScenario(hasImage ? 'i2i' : 't2i');
}
