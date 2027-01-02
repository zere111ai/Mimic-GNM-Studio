# Mimic GNM Studio

**English** · [简体中文](README.zh-CN.md)

**Build a 3D head from photos or a short video, then animate it with a webcam.** Try a built-in character in the browser, or use the optional ComfyUI nodes to fit a head locally. Bring the result into the editor to sculpt facial features, apply a portrait texture, style the hair, and export a rigged GLB.

[Editor guide (Chinese)](docs/guide.md) · [Changelog](CHANGELOG.md) · [ComfyUI setup and troubleshooting (Chinese)](ComfyUI-MimicStudio/README.md) · [Photo workflow](ComfyUI-MimicStudio/example_workflows/Mimic_Reference.json) · [Video workflow](ComfyUI-MimicStudio/example_workflows/Mimic_Video.json)

![Textured head in the Mimic editor with a full-resolution blue hairstyle selected in the AnyHair library](docs/studio.png)

## Features

| Tool | What you can do |
| --- | --- |
| Head fitting | Start with a webcam, a built-in head, or 1–5 photos of the same person. ComfyUI can also sample multiple angles from a video to estimate a single head shape. |
| Sculpting and textures | Adjust facial features, expressions, head and neck pose, and gaze. Extract a 1K, 2K, or 4K texture from a frontal portrait while keeping the current shape. |
| Preview and lighting | Switch between English and Chinese, inspect the full head or face mask in topology, wireframe, silver, or textured views, and adjust the lighting. |
| AnyHair | Choose from 27 lightweight hairstyles and load full-resolution models individually. Adjust color, clumping, and shine. Preview strand motion on supported WebGPU devices. |
| Capture and playback | Track one person in real time. Record the rendered video or save motion as JSON for later playback. Video formats depend on the browser. |
| GLB export | Save the current pose as a static mesh or export a neutral head with 52 expression targets and bones for the neck, head, and both eyes. |

## Release Downloads (v1.2.0)

Two pre-built packages are provided on [GitHub Releases](https://github.com/zere111ai/Mimic-GNM-Studio/releases):

| Edition | Archive | Size | Included Assets | Best For |
| --- | --- | --- | --- | --- |
| **Toy Lite (Compressed)** | `Mimic-GNM-Studio-Toy-Lite-v1.2.zip` | **~44.5 MB** (< 50 MB) | Compressed built-in 51-blendshape head (`12.96 MB` WebP + pruned morphs), 27 lightweight AnyHair styles, whitelisted `.dat` extensions, zero external links, mobile front-camera & safe-area support | Direct upload to **Bilibili Toy** or fast static web hosting |
| **Full HD Edition** | `Mimic-GNM-Studio-Full-HD-v1.2.zip` | **~380 MB** | Lossless full-resolution 51-blendshape head (original PNG maps + unpruned morphs), all **27 offline full-resolution AnyHair GLB models** (loaded locally with zero network dependency), plus local launcher | Local desktop HD preview, offline demos, and high-quality recording |

See [CHANGELOG.md](CHANGELOG.md) for the full v1.2.0 release notes.

## Quick start — browser editor 1.2

Install Node.js 22 or later and run these commands from the repository root. Basic editing and webcam tracking work without ComfyUI or additional model downloads.

```sh
npm ci
npm run dev
```

Open the local URL printed in the terminal in a recent version of Chrome or Edge. Select **EN** if the interface opens in Chinese. Choose a character under **References → Built-in**, then select **Capture → Start Camera**. Face the camera in even lighting and try blinking, opening your mouth, or turning your head. Remote camera access requires HTTPS.

To serve a production build locally, install Python 3.10 or later and run the following commands. On Windows, you can also double-click `Start-Mimic.cmd` after building.

```sh
npm run build
python start_mimic.py
```

The launcher opens http://127.0.0.1:3000/ by default and selects a free port if needed. The optional GMR v4 backend requires additional dependencies and weights. See the [editor guide (Chinese)](docs/guide.md).

## From ComfyUI to live capture

1. **Install the nodes.** Copy the [ComfyUI-MimicStudio](ComfyUI-MimicStudio) folder into `ComfyUI/custom_nodes/`. Follow the [node setup guide (Chinese)](ComfyUI-MimicStudio/README.md) to install dependencies and download and verify the models. You can reuse compatible resources from LHNodes GNM Studio.
2. **Fit a head.** Drag either workflow JSON into ComfyUI. For photos, use a clear frontal portrait and angled views from both sides with a neutral expression. For video, start with a 2–4 second clip of one person slowly turning their head.
3. **Import the result.** Find `character.glb` or `identity.npz` in the character folder under `ComfyUI/output/Mimic/`. Open **References → Import Avatar**, choose either file, and leave **Load mesh and rig only** unchecked.
4. **Keep the shape while changing the look.** In GNM editing mode, use **Load portrait · Texture only**. **Add Photos** will refit the head. Select **Full Head** and **Solid** to try hairstyles. Green borders indicate lightweight models and blue borders indicate loaded full-resolution models.
5. **Animate and save.** Use **Capture → Start Camera** to drive the imported character. **References → Camera** changes the head shape to match the person on camera. Save a local preset, then select **Full Head**, **Solid**, and **Texture** before choosing **Export rigged GLB**.

## Files, compatibility, and privacy

- **Editing later.** Keep the original workflow outputs and your browser presets. Presets are specific to the browser and site address and exclude generated hair strands. Third-party GLB and VRM files, meshes with modified topology, and finished GLB exports use the generic importer. Available expressions depend on the rig.
- **Rigged exports.** The GLB includes current materials and visible hair. Hair dynamics, extra GPU strands, custom shaders, lighting, and recorded motion stay outside the file. Save motion separately as JSON.
- **Performance.** Start with 1K textures and lightweight hairstyles, then increase texture resolution and strand density as needed. The repository includes the editor’s quantized identity basis. Download inference weights and full-resolution hairstyles separately. See the [hairstyle filename map](full-models.json).
- **Privacy.** Webcam tracking runs locally in your browser by default. Optional GMR inference sends cropped reference images to the backend serving the current site. Use portraits with permission and protect models and recordings that contain facial data.

## Credits

Mimic uses [Google GNM](https://github.com/google/GNM), [GMR v4](https://huggingface.co/google/gmr-v4), [MediaPipe](https://github.com/google-ai-edge/mediapipe), [Three.js](https://threejs.org/), and [AnyHair](https://github.com/baitouwuya/any-hair). The ComfyUI runtime adapts code from [LHNodes GNM Studio](https://github.com/zere111ai/ComfyUI-LHNodes/tree/main/gnm_studio).

For third-party sources, modifications, and licenses, see the [editor notices](public/NOTICE.txt), [license directory](public/licenses), [AnyHair license](public/anyhair/LICENSE.txt), and [node notices](ComfyUI-MimicStudio/NOTICE.txt).
