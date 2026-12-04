# CINCOG local model roster

The November 28, 2026 equipment check offered each receiver the same 64 words, the fragment **WOOD**, and the last-half rule. On Windows 11 with Ollama 0.40.19, 48 of 62 shortlisted checkpoints produced a valid native distribution. Twenty-seven fit fully on the RTX 4060. The other 21 used host RAM.

## Selection for the scored experiment

- **Combined model spill into system RAM must stay below 16 GB** (strictly less than 16,000,000,000 bytes). Windows and other applications typically use about 16 GB before inference on this 32 GiB PC. The RTX 4060 has a separate 8 GiB of video memory. Apply the limit to the host portion of the resident model allocations.
- **47 of the 48 working checkpoints are approved for local experiments.** Skip regular `clef:27b-q4_K_M` on this PC, including serving aliases for those weights. It passed the native check and spilled **16.27 GB** (16,273,805,146 bytes) into host RAM, exceeding the local limit. It used **5.47 GB** on GPU and whole-PC RAM peaked at **31.36 GB**. Clef 27B Artemis IQ4_XS stays in the suite at 10.73 GB host spill and 25.75 GB whole-PC peak. PPLX and D3 27B Q4 also stay in the suite.
- **14 builds are excluded from the scored experiment.** Their decision interface, package format, prompt template or tensor layout prevented a usable native reply. The exact tags and reasons appear under technical exclusions.

Eligibility describes future runs. The earlier five-model receiver pilot used Ollama 0.40.15 and produced 45 scored distributions. The November 28 qualification checked hardware fit and native responses.

## Hardware and interpretation

The Windows 11 machine has **32 GiB of system RAM** and an **RTX 4060 with 8 GiB of video memory**. Windows reported 31.86 GiB of usable physical RAM (34.21 decimal GB). Table values are decimal GB. GPU allocation and host spill are Ollama’s resident model allocations after the reply. Whole-system RAM includes Windows and other applications and was sampled approximately every 250 ms. Shorter peaks may fall between samples.

**C2 with two checkpoints.** Both checkpoints together must stay below 16 GB of host spill. Two QB instances using Tev1 0.8B Q8 and Laya 421M Typed BF16 were resident together. Their GPU allocations added to **2.10 GB** (1.31 + 0.79), with **0.00 GB** of combined model host spill. Whole-machine use peaked at 16.16 GB RAM and 3.58 GB GPU. In Missing Letters, two agent instances shared one D1 3B Q8 checkpoint and one 3.27 GB GPU allocation. For a new C2 pairing, read both host allocations from the same residency snapshot. Contexts, buffers and placement on the shared GPU can change each model’s spill.

To check the cap, sum `size - size_vram` for the experiment’s resident model entries from the same Ollama `/api/ps` response. Count a shared model entry once. The sum must be strictly less than 16,000,000,000 bytes. Use the unrounded byte counts. An allocation equal to the limit is ineligible.

## Single-checkpoint measurements

| Checkpoint | GPU GB | Host spill GB | Whole-system RAM peak GB | Scored-experiment status |
|---|---:|---:|---:|---|
| `aminroudaki/decisio-gemma-tuned:q4_k_m` | 6.10 | 3.71 | 18.68 | Eligible |
| `aminroudaki/decisio-gemma:q4_k_m` | 6.12 | 3.97 | 19.26 | Eligible |
| `aminroudaki/decisio-v3:q4_k_m` | 6.10 | 3.71 | 19.06 | Eligible |
| `ASymptOmatik/d3-q4_K_M:27b` | 5.20 | 14.49 | 28.52 | Eligible |
| `clef-flash:9b-q8_0` | 5.51 | 6.27 | 21.75 | Eligible |
| `clef:27b-q4_K_M` | 5.47 | 16.27 | 31.36 | Skip on this PC |
| `d1-omni:600m-bf16` | 3.08 | 0.00 | 16.14 | Eligible |
| `d1-omni:600m-q8_0` | 2.78 | 0.00 | 16.07 | Eligible |
| `d1:3b-q8_0` | 3.27 | 0.00 | 15.03 | Eligible |
| `d3:2b-q8_0` | 3.08 | 0.00 | 15.57 | Eligible |
| `d3:4b-q8_0` | 5.61 | 0.00 | 16.37 | Eligible |
| `d3:9b-q8_0` | 5.44 | 5.34 | 20.79 | Eligible |
| `FrontiersMind/lumma-fev-27b-v2:latest` | 6.28 | 13.38 | 27.85 | Eligible |
| `FrontiersMind/lumma-fev-4b-v2:latest` | 3.81 | 0.00 | 15.10 | Eligible |
| `Gabriel382/biolaya-systemone:421m` | 0.79 | 0.00 | 14.92 | Eligible |
| `hal-x/thx-02:q4_k_m` | 4.26 | 0.00 | 15.39 | Eligible |
| `hf.co/fxoz/pplx-decider-flash-v1.3-GGUF:Q4_K_M` | 4.59 | 0.00 | 15.97 | Eligible |
| `kev:0.8b-bf16` | 3.33 | 0.00 | 15.81 | Eligible |
| `kev:0.8b-q8_0` | 2.63 | 0.00 | 15.14 | Eligible |
| `kev:4b-bf16` | 6.62 | 4.67 | 20.10 | Eligible |
| `kev:4b-q4_K_M` | 6.57 | 0.00 | 15.68 | Eligible |
| `kev:4b-q8_0` | 5.98 | 0.00 | 15.81 | Eligible |
| `kev:9b-bf16` | 6.72 | 12.80 | 28.75 | Eligible |
| `kev:9b-q4_K_M` | 6.57 | 0.00 | 16.43 | Eligible |
| `kev:9b-q8_0` | 6.57 | 4.56 | 20.22 | Eligible |
| `laya:322m-multilingual-bf16` | 0.73 | 0.00 | 15.55 | Eligible |
| `laya:421m-english-bf16` | 0.77 | 0.00 | 14.92 | Eligible |
| `laya:421m-typed-decisions-bf16` | 0.79 | 0.00 | 14.83 | Eligible |
| `milkey/jad:7b-a1b-Q8_0` | 6.25 | 3.61 | 17.59 | Eligible |
| `mrscratchcat22/aurelis:2b-v1.5` | 3.17 | 0.00 | 15.07 | Eligible |
| `mrscratchcat22/aurelis:2b-v7` | 2.81 | 0.00 | 14.97 | Eligible |
| `mrscratchcat22/aurelis:2b-v8` | 3.17 | 0.00 | 15.25 | Eligible |
| `nimble-v3:9b-bf16` | 6.37 | 12.80 | 28.78 | Eligible |
| `nimble-v3:9b-q4_K_M` | 6.17 | 0.00 | 15.84 | Eligible |
| `nimble-v3:9b-q8_0` | 6.18 | 4.56 | 20.18 | Eligible |
| `nimble:9b-bf16` | 6.37 | 12.80 | 28.91 | Eligible |
| `nimble:9b-q4_K_M` | 6.17 | 0.00 | 16.26 | Eligible |
| `nimble:9b-q8_0` | 6.18 | 4.56 | 20.17 | Eligible |
| `pplx-decider:27b-q4_K_M` | 5.43 | 14.51 | 29.48 | Eligible |
| `tev1:0.8b-bf16` | 2.01 | 0.00 | 15.25 | Eligible |
| `tev1:0.8b-q8_0` | 1.31 | 0.00 | 14.97 | Eligible |
| `tev1:4b-bf16` | 6.22 | 4.67 | 19.79 | Eligible |
| `tev1:4b-q4_K_M` | 3.95 | 0.00 | 15.28 | Eligible |
| `tev1:4b-q8_0` | 5.58 | 0.00 | 16.07 | Eligible |
| `turintech/clef-artemis:iq4_xs` | 6.33 | 10.73 | 25.75 | Eligible |
| `turintech/clef-flash-artemis:iq4_xs` | 5.99 | 0.00 | 16.57 | Eligible |
| `turintech/kev-27b-artemis:iq4_xs` | 6.63 | 11.21 | 26.41 | Eligible |
| `turintech/pplx-decider-27b-artemis:q4_k_s` | 6.37 | 12.02 | 26.54 | Eligible |

## Technical exclusions

Nine earlier failures were investigated from their receipts and packages. Four more builds returned format errors in the fresh sweep, and one completion-only build was screened out. The causes below apply to these exact packages on stock Windows Ollama 0.40.19.

| Checkpoint or checkpoints | Reason for exclusion |
|---|---|
| `Gabriel382/biojev-systemone:0.8b`, `Gabriel382/biojev-systemone:4b`, `Gabriel382/biojev-systemone:9b`, `jersobh/jeff-2b-decision:latest`, `parable/tinyjev:latest` | Stock Ollama rejected the format. The installed weights lacked the native decision metadata expected by the loader. |
| `actbro/minicpm5-2b-jev:2b`, `mrscratchcat22/aurelis:2b-v5` | The packages used legacy decision metadata. The native endpoint rejected the format. |
| `aminroudaki/decisio:q4_k_m` | The 35.5B package advertised decision support but exposed no native decision-type key. Its canonical tag returned a format error before loading. |
| `mrscratchcat22/aurelis:2b-v6`, `run-saina/saina-helm-0.8b:0.8b-bf16` | The runner could not find the System One prompt template. |
| `run-saina/saina-helm-2-0.8b:0.8b-f16`, `run-saina/saina-helm-2-omni-0.8b:0.8b-f16` | The stock loader expected 326 tensors and reported 320. |
| `iapp/openthai-systemone:0.8b-q8_0`, `richardyoung/bev:Q4_K_M` | The installed builds exposed completion only. OpenThai returned a native endpoint error. BEV was skipped after its capability check. |

JAD 7B-A1B Q8 is included among the working builds. Its first request exceeded the 4K serving context. The same menu succeeded on its published 8K configuration.
