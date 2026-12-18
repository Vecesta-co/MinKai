# MinKai - Testing Locally with Real Hardware

> Manual verification checklist for running MinKai against a real ComfyUI (real GPU), promoting starter templates from UNVERIFIED to verified.

Part of MinKai - by Vansh Dhawan / Vecesta.co. Licensed under Apache-2.0.

Everything in CI runs against `@minkai/fake-comfyui`, a recorded HTTP/WebSocket
replay server. That proves the client logic, not real generation. This checklist
is the manual pass that promotes the four starter templates from **UNVERIFIED**
to verified on real hardware. Do it on a machine with a real GPU before tagging a
release that claims local generation works.

> MinKai never downloads weights and bundles none (ADR-002). You install ComfyUI
> and every model file yourself. ComfyUI is GPL-3.0 and runs as a separate
> process; MinKai talks to it only over HTTP/WebSocket.

## Anima + SnapRef local path (D10)

The `anima-snapref-local` template is Anima Base v1 with the SnapRef custom node between the diffusion model and the sampler. When no reference image is attached, `bypassReferenceNode` rewires KSampler to load the model directly from UNETLoader; with a reference image, the file is uploaded and SnapRefSimple (node `10`) is wired to KSampler. Preflight reports 5/5 when all four model files and the `SnapRefSimple` node are present.

```mermaid
flowchart LR
  Studio["Studio: select Anima Base v1 + SnapRef<br/>(anima-snapref-local)"] --> Req["POST /api/jobs"]
  Req --> Engine["JobEngine -> ComfyUIProvider"]
  Engine --> Inject["injectParams into anima-snapref-local template"]
  Inject --> HasRef{"Reference image attached?"}
  HasRef -->|"yes"| Upload["Upload image to ComfyUI<br/>SnapRefSimple (node 10) reference set"]
  HasRef -->|"no"| Bypass["bypassReferenceNode<br/>KSampler model <- [1, 0]"]
  Upload --> Graph["Workflow: UNETLoader (1), CLIPLoader (2), VAELoader (3),<br/>EmptyLatentImage (4), CLIPTextEncode (6/7), SnapRefSimple (10),<br/>KSampler (5, model <- 10), VAEDecode (8), SaveImage (9)"]
  Bypass --> Graph2["Workflow: KSampler (5, model <- UNETLoader 1)<br/>SnapRefSimple bypassed"]
  Graph --> Comfy["ComfyUI HTTP /prompt + WebSocket progress + /history"]
  Graph2 --> Comfy
  Comfy --> Output["/view output bytes -> AssetStore -> asset in Studio gallery"]
```

The four user-supplied files for this template, installed under ComfyUI's `models/` folder:

- `models/diffusion_models/anima-base-v1.0.safetensors`
- `models/text_encoders/qwen_3_06b_base.safetensors`
- `models/vae/qwen_image_vae.safetensors`
- `models/loras/snapref_v3.safetensors`

Copy the `comfyui_nodes/snapref` folder from <https://github.com/ArcAnima/SnapRef> into `ComfyUI/custom_nodes/snapref` and restart ComfyUI. Anima Base v1 and SnapRef weights are **non-commercial**; MinKai does not bundle or download them. The CPU verification results are recorded in [RELEASE.md](RELEASE.md).

### Partial verification status

The Anima + SnapRef template has been verified on CPU only (GT 730, 8 GB RAM): a text-only 1024x1024 / 30-step job (~2 h 22 m) and a SnapRefSimple reference run at 512x512 / 5 steps (~19 min 57 s). Reference-generation **quality** on a GPU remains UNVERIFIED. The remaining templates (SD 1.5 t2i/i2i, Wan 2.2 t2v/i2v) are still **UNVERIFIED** on real hardware. Use the sections below for the full pass.

## 0. Prerequisites

- [ ] A GPU with enough VRAM for the template you will run (see the fit badge on
      the Studio model picker; SD 1.5 ≈ 4 GB min, Wan 2.2 5B ≈ 8 GB min).
- [ ] Current GPU drivers (`nvidia-smi` works on NVIDIA; ROCm on AMD).
- [ ] Python 3.12+ and Git (ComfyUI's own requirements).
- [ ] Node 24+ and pnpm 12 for MinKai (`pnpm i` already run).

## 1. Install and start ComfyUI

- [ ] Clone ComfyUI **outside** this repo: `git clone https://github.com/comfyanonymous/ComfyUI`.
- [ ] Install its dependencies per its README (e.g. `pip install -r requirements.txt`).
- [ ] Start it bound to loopback: `python main.py --listen 127.0.0.1 --port 8188`.
- [ ] Confirm `http://127.0.0.1:8188/system_stats` returns JSON with
      `system.comfyui_version` and a `devices` array. Record the version: `________`.
- [ ] Confirm `http://127.0.0.1:8188/object_info` returns the node catalog.

## 2. Install the model files (you, not MinKai)

Place each file in the exact folder under your ComfyUI `models/` directory. The
readiness panel and preflight name these paths if anything is missing.

| Template          | File                                     | Folder                     |
| ----------------- | ---------------------------------------- | -------------------------- |
| SD 1.5 t2i / i2i  | `v1-5-pruned-emaonly-fp16.safetensors`   | `models/checkpoints/`      |
| Wan 2.2 t2v / i2v | `wan2.2_ti2v_5B_fp16.safetensors`        | `models/diffusion_models/` |
| Wan 2.2 t2v / i2v | `umt5_xxl_fp8_e4m3fn_scaled.safetensors` | `models/text_encoders/`    |
| Wan 2.2 t2v / i2v | `wan2.2_vae.safetensors`                 | `models/vae/`              |

- [ ] Download each from its official Comfy-Org Hugging Face page (the readiness
      panel links the exact page). Verify the filename matches exactly.
- [ ] Restart ComfyUI so it rescans `models/`.

## 3. Connect MinKai

- [ ] `pnpm dev`; open `http://localhost:5173`.
- [ ] Providers page → **Local ComfyUI** panel. Set Base URL (default
      `http://127.0.0.1:8188`). If your ComfyUI sits behind an auth proxy, set the
      Auth header name and store its value as the ComfyUI API key (write-only).
- [ ] Click **Check connection**. Expect: **Connected**, the version from step 1,
      a non-zero node count, and your GPU listed under Devices.
- [ ] Under **Starter templates**, expect every template you installed models for
      to read **Ready**.

## 4. Preflight: actionable missing-piece messages

- [ ] Temporarily rename one model file (e.g. the SD 1.5 checkpoint) and restart
      ComfyUI. Click **Check connection**.
- [ ] Confirm the SD 1.5 templates now read **Missing pieces** and name the exact
      file and the folder to put it in, with a download-page link.
- [ ] (Optional) Call `POST /api/comfyui/preflight` with
      `{ "modelId": "comfyui-sd15-t2i" }` and confirm `ok: false` plus the same
      `missingModels` entry.
- [ ] Restore the filename, restart ComfyUI, re-check: **Ready** again.

## 5. Run each starter template end to end

For each: pick the model in Studio, enter a prompt, generate, and confirm a real
output lands in the gallery (not the Mock provider's synthetic PNG).

- [ ] **SD 1.5 text-to-image** (`comfyui-sd15-t2i`): a real image appears; progress
      advances over the WebSocket; the asset opens in the lightbox.
- [ ] **SD 1.5 image-to-image** (`comfyui-sd15-i2i`): drop a reference image first;
      confirm it uploads via `/upload/image` and the result reflects it.
- [ ] **Wan 2.2 text-to-video** (`comfyui-wan22-t2v`): a real video/webm appears and
      plays; note the generation time and peak VRAM: `________`.
- [ ] **Wan 2.2 image-to-video** (`comfyui-wan22-i2v`): with a reference image, a
      real video appears.
- [ ] For each, confirm the fit badge matched reality (runs-well / runs-slow /
      won't-fit) and note any mismatch for the catalog estimates (BACKLOG).

## 6. Enhance prompt with a real LLM

- [ ] Start an OpenAI-compatible server (Ollama: `ollama serve`, default
      `http://localhost:11434/v1`; or LM Studio's local server).
- [ ] Providers → OpenAI-compatible LLM: set Base URL and a model id (e.g.
      `llama3.1`); store an API key only if your server requires one.
- [ ] In Studio, type a short prompt and click **Enhance prompt**. Confirm the
      before/after view shows a real rewrite, and **Use enhanced** replaces the
      prompt. Try both Image and Video modes (different system prompts).

## 7. Cancel, disconnect, reconnect

- [ ] Start a long Wan 2.2 video run; click **Cancel**. Confirm ComfyUI interrupts
      (`POST /interrupt`) and the job ends `canceled`, not hung.
- [ ] Mid-run, stop ComfyUI (Ctrl+C). Confirm the job fails with a plain-language
      "Provider unavailable" message and a retry action — no raw stack.
- [ ] Restart ComfyUI and retry the job; confirm the WebSocket reconnects and the
      run completes.

## 8. Record the result

- [ ] Note GPU, driver, ComfyUI version, and per-template success/time above.
- [ ] If all four templates ran, update their `verification` from `unverified` and
      record the real-hardware pass in REFERENCES.md and the Phase Report.
- [ ] File any node/model/VRAM mismatch in docs/BACKLOG.md.

## What CI already proves (no GPU needed)

`pnpm check` runs the injection engine, a full generation, mid-run disconnect +
reconnect, cancel, preflight (missing nodes/models), the LLM adapter, and fit
badges — all against `@minkai/fake-comfyui` and mocked HTTP. Those results are
**contract-level only**; this checklist is the real-hardware confirmation.
