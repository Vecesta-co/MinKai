// Node registry mirroring the core ComfyUI classes MinKai's starter templates
// use. Input specs follow the real object_info shapes (verified against the
// ComfyUI sources, read only): classic combos are [[options], config], the V3
// schema uses ["COMBO", {options}]. Only what a client can observe is modeled.

export const DEFAULT_MODELS: Record<string, string[]> = {
  checkpoints: ['v1-5-pruned-emaonly-fp16.safetensors'],
  diffusion_models: ['wan2.2_ti2v_5B_fp16.safetensors', 'anima-base-v1.0.safetensors'],
  text_encoders: ['umt5_xxl_fp8_e4m3fn_scaled.safetensors', 'qwen_3_06b_base.safetensors'],
  vae: ['wan2.2_vae.safetensors', 'qwen_image_vae.safetensors'],
  clip_vision: ['clip_vision_h.safetensors'],
  loras: ['snapref_v3.safetensors'],
};

export const SAMPLERS = [
  'euler',
  'er_sde',
  'euler_cfg_pp',
  'euler_ancestral',
  'dpmpp_2m',
  'dpmpp_2m_sde',
  'dpmpp_3m_sde',
  'ddim',
  'uni_pc',
  'uni_pc_bh2',
];
export const SCHEDULERS = [
  'normal',
  'karras',
  'exponential',
  'sgm_uniform',
  'simple',
  'ddim_uniform',
  'beta',
];

type FolderRef = { folder: string };
type StaticCombo = { options: string[] };
type UploadsCombo = { uploads: true };
type ComboSource = FolderRef | StaticCombo | UploadsCombo;

interface NodeDef {
  // Combo inputs keyed by input name; everything else is a link or scalar.
  combos?: Record<string, ComboSource>;
  scalars?: Record<string, unknown>;
  links?: Record<string, string>;
}

const NODES: Record<string, NodeDef> = {
  CheckpointLoaderSimple: { combos: { ckpt_name: { folder: 'checkpoints' } } },
  UNETLoader: {
    combos: {
      unet_name: { folder: 'diffusion_models' },
      weight_dtype: { options: ['default', 'fp8_e4m3fn', 'fp8_e5m2'] },
    },
  },
  CLIPLoader: {
    combos: {
      clip_name: { folder: 'text_encoders' },
      type: { options: ['stable_diffusion', 'sd3', 'wan', 'hunyuan_video', 'lumina2', 'chroma'] },
      device: { options: ['default', 'cpu'] },
    },
  },
  VAELoader: { combos: { vae_name: { folder: 'vae' } } },
  CLIPVisionLoader: { combos: { clip_name: { folder: 'clip_vision' } } },
  LoadImage: { combos: { image: { uploads: true } } },
  // Custom node pack (custom_nodes/snapref), registered as SnapRefSimple.
  // `reference` is a filename combo with image_upload, like LoadImage; the real
  // node returns MODEL and needs model/clip/vae from the split-file loaders.
  SnapRefSimple: {
    combos: {
      adapter: { folder: 'loras' },
      reference: { uploads: true },
      mode: { options: ['Character & Style', 'Character', 'Style', 'Mix'] },
    },
    scalars: {
      strength: ['FLOAT', { default: 1, min: 0, max: 2, step: 0.05 }],
      fidelity: ['FLOAT', { default: 1, min: 0, max: 1, step: 0.05 }],
    },
    links: { model: 'MODEL', clip: 'CLIP', vae: 'VAE' },
  },
  CLIPTextEncode: { scalars: { text: ['STRING', { multiline: true }] }, links: { clip: 'CLIP' } },
  EmptyLatentImage: {
    scalars: {
      width: ['INT', { default: 512, min: 16, max: 16384, step: 8 }],
      height: ['INT', { default: 512, min: 16, max: 16384, step: 8 }],
      batch_size: ['INT', { default: 1, min: 1, max: 64 }],
    },
  },
  KSampler: {
    combos: { sampler_name: { options: SAMPLERS }, scheduler: { options: SCHEDULERS } },
    scalars: {
      seed: ['INT', { default: 0, min: 0, max: 0xffffffffffffffff }],
      steps: ['INT', { default: 20, min: 1, max: 10000 }],
      cfg: ['FLOAT', { default: 8, min: 0, max: 100, step: 0.1 }],
      denoise: ['FLOAT', { default: 1, min: 0, max: 1, step: 0.01 }],
    },
    links: {
      model: 'MODEL',
      positive: 'CONDITIONING',
      negative: 'CONDITIONING',
      latent_image: 'LATENT',
    },
  },
  VAEDecode: { links: { samples: 'LATENT', vae: 'VAE' } },
  VAEEncode: { links: { pixels: 'IMAGE', vae: 'VAE' } },
  SaveImage: {
    scalars: { filename_prefix: ['STRING', { default: 'ComfyUI' }] },
    links: { images: 'IMAGE' },
  },
  ModelSamplingSD3: {
    scalars: { shift: ['FLOAT', { default: 3, min: 0, max: 100, step: 0.01 }] },
    links: { model: 'MODEL' },
  },
  Wan22ImageToVideoLatent: {
    scalars: {
      width: ['INT', { default: 1280, min: 32, max: 16384, step: 32 }],
      height: ['INT', { default: 704, min: 32, max: 16384, step: 32 }],
      length: ['INT', { default: 49, min: 1, max: 1024, step: 4 }],
      batch_size: ['INT', { default: 1, min: 1, max: 64 }],
    },
    links: { vae: 'VAE', start_image: 'IMAGE' },
  },
  SaveWEBM: {
    combos: { codec: { options: ['vp9', 'av1'] } },
    scalars: {
      filename_prefix: ['STRING', { default: 'video/ComfyUI' }],
      fps: ['FLOAT', { default: 24, min: 1, max: 120, step: 1 }],
      crf: ['FLOAT', { default: 32, min: 0, max: 63, step: 1 }],
    },
    links: { images: 'IMAGE' },
  },
};

export type ComboStyle = 'classic' | 'v3';

export interface GraphNode {
  class_type?: unknown;
  inputs?: Record<string, unknown>;
}

function comboSpec(options: string[], style: ComboStyle): unknown {
  return style === 'v3' ? ['COMBO', { options }] : [options, {}];
}

export function buildObjectInfo(
  models: Record<string, string[]>,
  missingNodes: ReadonlySet<string>,
  uploads: string[],
  style: ComboStyle,
): Record<string, unknown> {
  const info: Record<string, unknown> = {};
  for (const [classType, def] of Object.entries(NODES)) {
    if (missingNodes.has(classType)) continue;
    const required: Record<string, unknown> = {};
    for (const [input, source] of Object.entries(def.combos ?? {})) {
      const options =
        'folder' in source
          ? (models[source.folder] ?? [])
          : 'uploads' in source
            ? ['example.png', ...uploads]
            : source.options;
      required[input] = comboSpec(options, style);
    }
    Object.assign(required, def.scalars ?? {});
    for (const [input, type] of Object.entries(def.links ?? {})) required[input] = [type];
    info[classType] = {
      input: { required },
      output: [],
      output_name: [],
      name: classType,
      display_name: classType,
      category: 'fake',
    };
  }
  return info;
}

// Mirrors execution.validate_prompt for the parts a client can trigger:
// unknown node classes and combo values that are not in the listed options.
export function validatePrompt(
  graph: Record<string, GraphNode>,
  objectInfo: Record<string, unknown>,
): Record<string, unknown> {
  const nodeErrors: Record<string, unknown> = {};
  for (const [nodeId, node] of Object.entries(graph)) {
    const classType = typeof node.class_type === 'string' ? node.class_type : '';
    const info = objectInfo[classType] as
      { input?: { required?: Record<string, unknown> } } | undefined;
    const errors: {
      type: string;
      message: string;
      details: string;
      extra_info: Record<string, unknown>;
    }[] = [];
    if (!info) {
      errors.push({
        type: 'missing_node_type',
        message: `Node type '${classType}' not found`,
        details: '',
        extra_info: {},
      });
    } else {
      const required = info.input?.required ?? {};
      for (const [input, value] of Object.entries(node.inputs ?? {})) {
        const spec = required[input];
        if (!Array.isArray(spec) || typeof value !== 'string') continue;
        const [first, config] = spec as unknown[];
        const options = Array.isArray(first)
          ? first
          : first === 'COMBO' && config !== null && typeof config === 'object'
            ? ((config as Record<string, unknown>).options as unknown[])
            : null;
        if (Array.isArray(options) && !options.includes(value)) {
          errors.push({
            type: 'value_not_in_list',
            message: 'Value not in list',
            details: `${input}: '${value}' not in ${JSON.stringify(options)}`,
            extra_info: { input_name: input },
          });
        }
      }
    }
    if (errors.length > 0) nodeErrors[nodeId] = { class_type: classType, errors };
  }
  return nodeErrors;
}
