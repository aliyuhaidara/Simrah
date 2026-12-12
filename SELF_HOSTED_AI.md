# Running Simrah on your own AI

This guide covers how to host Simrah's AI yourself (pictures, short videos and text, including a strong reasoning model for Research), so the app stops depending on paid AI services. Simrah 2.68 can already use all of it. You rent the GPU, start the servers, and paste their addresses into **Administration → Keys & services**.

Prices below are what public trackers listed in late 2026. GPU prices move every week, so check the provider's own page before you commit.

---

## 1. The short answer

| What | Open project (GitHub) | Model to run | GPU it needs | Licence of the model |
|---|---|---|---|---|
| **Pictures** | `mudler/LocalAI` (one server for pictures, text and video) | **FLUX.1 schnell** | 12–24 GB (an RTX 3090/4090) | Apache 2.0: free for business use |
| Pictures (alternative) | `lllyasviel/stable-diffusion-webui-forge` | FLUX.1 schnell or an SDXL model | 8–24 GB | check each model |
| **Short videos** | `mudler/LocalAI` (`/video`) or `comfyanonymous/ComfyUI` | **Wan 2.2 TI2V-5B** (5-second 480p/720p clips) | 24 GB (an RTX 4090) | Apache 2.0 |
| **Everyday chat** (cheap, fast) | `ollama/ollama` or `ggml-org/llama.cpp` | gpt-oss-20b, or a Qwen model of about 14 B | 16–24 GB | Apache 2.0 |
| **Research reasoning** (the "very intelligent" model) | `vllm-project/vllm` | **gpt-oss-120b** | one 80 GB card (H100) | Apache 2.0 |

**The cheapest sensible plan:**
- One **RTX 4090 (24 GB)** runs pictures, short videos and an everyday model.
- Rent an **H100** only for the hours you need the big reasoning model, or keep Research on OpenRouter until usage justifies it.

---

## 2. Where to rent the GPU

Your cPanel host cannot do this: it has no GPU and limits processes. The AI runs on a separate GPU machine, and Simrah (still on cPanel) calls it over https.

| Option | Price seen (late 2026) | Good for |
|---|---|---|
| **Vast.ai** (marketplace) | RTX 4090 from about **$0.14–0.38/hour**; H100 about **$1.70–2.00/hour** | Cheapest, but hosts vary and some are interruptible |
| **RunPod** Community Cloud | RTX 4090 about **$0.34/hour**; H100 PCIe from about **$1.99/hour** | Easy: every pod gets an https address automatically |
| Serverless GPU (**RunPod Serverless**, **Modal**) | billed per second while working | Low traffic: you pay only while a picture is drawn, but the first request after a pause is slow (cold start) |
| **Your own PC** with a used RTX 3090 | one-off purchase + electricity | Cheapest over a year. Needs steady power (inverter/solar) and a tunnel such as Cloudflare Tunnel for an https address |

**What it costs in practice:**
- An RTX 4090 left on all day: about $0.30/hour × 720 hours, roughly **$220 a month**.
- Switched on only 8 hours a day: about **$75 a month**.
- **Per picture:** FLUX.1 schnell takes about 5 seconds per 1024×1024 picture on a 4090. At $0.30/hour that is around **$0.0004 a picture**, against about $0.003 on fal.ai and $0.01 on Meta. Put your own estimate in *Estimated cost per picture* so the usage reports stay honest.

---

## 3. Step by step: pictures and video with LocalAI on RunPod

1. Create a RunPod account and add a small credit.
2. **Deploy a pod** with an RTX 4090 (24 GB) and a 60 GB disk.
3. Use the LocalAI image for NVIDIA GPUs from its GitHub page, for example `localai/localai:latest-gpu-nvidia-cuda-12`. Expose port **8080**.
4. Set the environment variable `API_KEY` to a long random password. Simrah sends it; strangers can't use your GPU without it.
5. When the pod is running, open its address: `https://<pod-id>-8080.proxy.runpod.net`. In LocalAI's **Models** page, install **flux.1-schnell**. For video, install a Wan 2.2 TI2V-5B model if the gallery lists one. If it doesn't, run Wan in ComfyUI instead (section 5).
6. In Simrah open **Administration → Keys & services → Own AI server** and set:
   - **Use the own image server:** On
   - **Kind of server:** OpenAI-compatible (LocalAI)
   - **Server address:** `https://<pod-id>-8080.proxy.runpod.net/v1`
   - **Server key:** the `API_KEY` from step 4
   - **Model name:** `flux.1-schnell` · **Steps:** `4` · **Picture size:** 1024 × 1024 (768 is faster)
7. Press **Test**. Simrah asks for a small picture and shows it. **Image Studio** now uses your server. If your server is off and Google or Meta pictures are also set up, those answer instead, so users never see an error.
8. **Video** (optional):
   - Set **Use the own server for short AI videos** to On.
   - **Video address:** `https://<pod-id>-8080.proxy.runpod.net/video`
   - **Video model name:** the name you installed.
   - Then open **Administration → AI video**, switch it on and keep the allowance small, for example 2 clips per person and 20 per day. A 5-second clip can take several minutes even on a 4090, so Simrah makes one clip at a time on your server.

**Using Stable Diffusion WebUI Forge instead of LocalAI:**
- Start Forge with `--api --listen`. Put a password in front of it (for example `--api-auth`), or keep it private behind a tunnel.
- In Simrah choose **Kind of server: Stable Diffusion WebUI**, with the address `https://…` and no `/v1`.

---

## 4. Step by step: the big reasoning model for Research

The Research quality test (Administration → Research → Quality test) tells you whether a model is good enough. Run it on the model you have now, then on your own, and compare.

1. Rent one **H100 80 GB**. On RunPod, pick a vLLM template or the `vllm/vllm-openai` image.
2. Start it with the model `openai/gpt-oss-120b` and an API key, for example `--api-key <long random password>`. It fits on one H100 when context and parallel users stay modest. Longer documents or many researchers at once need a bigger card (H200) or two.
3. In Simrah open **Administration → Keys & services → Research AI** and set:
   - **Research provider:** OpenRouter, or your own OpenAI-compatible server
   - **OpenRouter API key:** your vLLM `--api-key`
   - **Research model:** `openai/gpt-oss-120b`
   - **Address:** `https://<pod-id>-8000.proxy.runpod.net/v1`
   - **Web search for literature tasks:** Off. A self-hosted model cannot search the web itself; Simrah's own OpenAlex literature search still works.
   - **Model price:** your H100 hourly rent ÷ the calls you expect, for the cost reports.
4. Press **Test**, then run the **Quality test**.

**Running costs:** at about $2/hour, an H100 on all day is about **$1,440 a month**, and 4 hours a day is about $240. Until research traffic is steady, the cheaper path is to keep Research on OpenRouter with an open model (DeepSeek, gpt-oss-120b, Qwen) at a few dollars per million words. Self-host once the monthly OpenRouter bill passes the rent.

**Everyday chat on your own server:**
- Run **Ollama** or **llama.cpp** (`llama-server`) on the same 4090 as LocalAI, or let LocalAI serve a text model too.
- In **Keys & services → AI**: choose **OpenAI**, put your server's `…/v1` address in its address box, the server password as the key, and the model name (for example `gpt-oss:20b` in Ollama).

---

## 5. Video with ComfyUI (if LocalAI's gallery has no Wan model)

ComfyUI runs Wan 2.2 well (24 GB, or less with GGUF models), but its API takes whole "workflows", not a simple prompt. The usual setup:
- Run ComfyUI with `--listen`.
- Put a small bridge in front of it that accepts `{model, prompt}` and returns the MP4. Several open "ComfyUI API wrapper" projects do this.
- Point **Video address** at the bridge. Simrah accepts a raw MP4, base64 in JSON (`data[0].b64_json`), or a link on the same server.

---

## 6. Safety and limits that stay on

- Every picture and clip is logged in **Usage & cost** as provider **own**, at your estimated price.
- The AI video allowances (per person, per day) and Simrah AI credit still apply.
- Addresses must be https. Plain http is accepted only for a server on the same machine as Simrah (127.0.0.1).
- Licences:
  - FLUX.1 schnell, Wan 2.2 and gpt-oss are Apache 2.0.
  - **FLUX.1 dev is non-commercial.** Don't use it for paying users.
  - LTX video models need a paid licence above a revenue threshold.
  - Gemma has its own terms.

## 7. Sources

- FLUX schnell as the self-hosting starting point and its VRAM: https://pinggy.io/blog/best_free_open_source_ai_image_generators_to_self_host/ · https://www.digitalapplied.com/blog/local-image-generation-flux-stable-diffusion-comfyui-2026
- LocalAI image generation (OpenAI `/v1/images/generations`, stable-diffusion.cpp backend): https://localai.io/docs/features/image-generation/
- LocalAI video generation (`/video`, NVIDIA CUDA only): https://localai.io/docs/features/video-generation/
- Wan 2.2 and LTX licences and VRAM: https://www.spheron.network/blog/kling-ai-alternative-self-host-wan-and-ltx-video-2026/ · https://ltx.io/blog/open-video-model-vram-requirements
- gpt-oss-120b on one H100 with vLLM: https://docs.gitlab.com/administration/gitlab_duo_self_hosted/vllm_gpt_oss_120b/ · https://aihostingindex.com/guides/gpt-oss-120b/
- GPU prices: https://www.amcompute.com/gpu-cloud-prices/rtx-4090 · https://gpus.io/en/gpus/rtx4090 · https://www.runpod.io/gpu-cloud/pricing · https://vast.ai/blog/how-much-does-it-cost-to-rent-a-gpu-in-the-cloud
