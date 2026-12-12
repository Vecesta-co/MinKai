import type { ModelFileSpec, ParamSpec } from '../schema.js';

const PROMPT_MAX = 8000;

export function promptParams(positiveNode: string, negativeNode: string): ParamSpec[] {
  return [
    {
      name: 'prompt',
      nodeId: positiveNode,
      input: 'text',
      type: 'string',
      label: 'Prompt',
      maxLength: PROMPT_MAX,
      required: true,
    },
    {
      name: 'negativePrompt',
      nodeId: negativeNode,
      input: 'text',
      type: 'string',
      label: 'Negative prompt',
      maxLength: PROMPT_MAX,
    },
  ];
}

export function samplerParams(
  samplerNode: string,
  maxSteps: number,
  maxGuidance: number,
): ParamSpec[] {
  return [
    { name: 'seed', nodeId: samplerNode, input: 'seed', type: 'seed', label: 'Seed' },
    {
      name: 'steps',
      nodeId: samplerNode,
      input: 'steps',
      type: 'int',
      label: 'Steps',
      min: 1,
      max: maxSteps,
    },
    {
      name: 'guidance',
      nodeId: samplerNode,
      input: 'cfg',
      type: 'float',
      label: 'Guidance (CFG)',
      min: 0,
      max: maxGuidance,
    },
  ];
}

export function imageInputParam(nodeId: string): ParamSpec {
  return {
    name: 'image',
    nodeId,
    input: 'image',
    type: 'image',
    label: 'Reference image',
    required: true,
  };
}

// Official download pages from the ComfyUI docs; shown to the user, never fetched.
export const SD15_CHECKPOINT: Omit<ModelFileSpec, 'nodeId' | 'input'> = {
  folder: 'checkpoints',
  filename: 'v1-5-pruned-emaonly-fp16.safetensors',
  source:
    'https://huggingface.co/Comfy-Org/stable-diffusion-v1-5-archive/blob/main/v1-5-pruned-emaonly-fp16.safetensors',
};

export function wan22Models(unetNode: string, clipNode: string, vaeNode: string): ModelFileSpec[] {
  return [
    {
      nodeId: unetNode,
      input: 'unet_name',
      folder: 'diffusion_models',
      filename: 'wan2.2_ti2v_5B_fp16.safetensors',
      source:
        'https://huggingface.co/Comfy-Org/Wan_2.2_ComfyUI_Repackaged/blob/main/split_files/diffusion_models/wan2.2_ti2v_5B_fp16.safetensors',
    },
    {
      nodeId: clipNode,
      input: 'clip_name',
      folder: 'text_encoders',
      filename: 'umt5_xxl_fp8_e4m3fn_scaled.safetensors',
      source:
        'https://huggingface.co/Comfy-Org/Wan_2.1_ComfyUI_repackaged/blob/main/split_files/text_encoders/umt5_xxl_fp8_e4m3fn_scaled.safetensors',
    },
    {
      nodeId: vaeNode,
      input: 'vae_name',
      folder: 'vae',
      filename: 'wan2.2_vae.safetensors',
      source:
        'https://huggingface.co/Comfy-Org/Wan_2.2_ComfyUI_Repackaged/blob/main/split_files/vae/wan2.2_vae.safetensors',
    },
  ];
}

// Wan22ImageToVideoLatent steps width/height by 32; the caps keep the default
// 720p-class output within what the 5B model was trained for.
export function wan22VideoParams(latentNode: string, saveNode: string): ParamSpec[] {
  return [
    {
      name: 'width',
      nodeId: latentNode,
      input: 'width',
      type: 'int',
      label: 'Width',
      min: 256,
      max: 1280,
      multipleOf: 32,
    },
    {
      name: 'height',
      nodeId: latentNode,
      input: 'height',
      type: 'int',
      label: 'Height',
      min: 256,
      max: 1280,
      multipleOf: 32,
    },
    {
      name: 'frames',
      nodeId: latentNode,
      input: 'length',
      type: 'int',
      label: 'Frames',
      min: 1,
      max: 121,
    },
    { name: 'fps', nodeId: saveNode, input: 'fps', type: 'float', label: 'FPS', min: 1, max: 60 },
  ];
}

// MinKai estimate: the ComfyUI docs say the 5B model "should fit well on 8GB
// vram with the ComfyUI native offloading"; RAM and recommended VRAM are ours.
// Disk is the sum of the three official files (9.31 + 6.27 + 1.31 GB).
export const WAN22_REQUIREMENT = { minVramGb: 8, recommendedVramGb: 16, minRamGb: 32, diskGb: 17 };

// MinKai estimate for SD 1.5 fp16 (a 2.1 GB checkpoint).
export const SD15_REQUIREMENT = { minVramGb: 4, recommendedVramGb: 6, minRamGb: 8, diskGb: 2.2 };
