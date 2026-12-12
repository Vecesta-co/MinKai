#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { FakeComfyServer } from './server.js';

// Standalone runner for manual UI testing against a fake ComfyUI, e.g.
//   node dist/cli.js --port 8188 --step-delay 400
const { values } = parseArgs({
  options: {
    port: { type: 'string', default: '8188' },
    'step-delay': { type: 'string', default: '200' },
    scenario: { type: 'string' },
    'missing-node': { type: 'string', multiple: true, default: [] },
    'empty-models': { type: 'boolean', default: false },
    combo: { type: 'string', default: 'classic' },
  },
});

const server = new FakeComfyServer({
  port: Number(values.port),
  stepDelayMs: Number(values['step-delay']),
  missingNodes: values['missing-node'],
  models: values['empty-models'] ? {} : undefined,
  comboStyle: values.combo === 'v3' ? 'v3' : 'classic',
});
if (values.scenario) server.forcedScenario = values.scenario;

await server.start();
process.stdout.write(
  `Fake ComfyUI listening on ${server.baseUrl} (ws ${server.baseUrl.replace('http', 'ws')}/ws)\n`,
);
process.stdout.write('Press Ctrl+C to stop.\n');
