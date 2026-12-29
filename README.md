# 🧍 Pose 3D for Forge Neo

<div align="center">

[![Forge Neo](https://img.shields.io/badge/Forge-Neo-blue)](https://github.com/Haoming02/sd-webui-forge-classic/tree/neo)
[![reForge](https://img.shields.io/badge/reForge-Gradio_6-blue)](https://github.com/Panchovix/stable-diffusion-webui-reForge)
[![Gradio](https://img.shields.io/badge/Gradio-4.40_%7C_6-orange)](https://gradio.app/)
[![Version](https://img.shields.io/badge/Version-0.1.2-brightgreen)](https://github.com/eduardoabreu81/sd-pose-3d-neo)
[![License](https://img.shields.io/badge/License-AGPL--3.0-green.svg)](LICENSE)

> **Extension for [Stable Diffusion WebUI Forge - Neo](https://github.com/Haoming02/sd-webui-forge-classic/tree/neo) and [reForge](https://github.com/Panchovix/stable-diffusion-webui-reForge)**

</div>

Pose up to **4 figures in 3D** in a panel inside txt2img and img2img, turn the camera, and **send the picture to a ControlNet unit with one click**. Made for **[Anima](https://huggingface.co/circlestone-labs/Anima)**'s 3D pose ControlNet, which copies the pose and the body's proportions; the same scene also goes out as **OpenPose**, **depth** or a **mask** for other models. The panel **writes the pose into the prompt** too - with several figures, one sentence each, so the model knows who does what.

<p align="center"><img src=".github/images/panel.jpg" alt="The Pose 3D panel: a woman sitting cross-legged and a man with hands on hips, the 3D model picture in the Output section, and what Send adds to the prompt: 1boy, 1girl at the start, a sentence per figure at the end" width="900"></p>

> [!Important]
> Nothing of Forge Neo is changed and generation is never touched: the panel renders a picture, puts it in a ControlNet unit and adds text to the prompt. The only file it writes is the Anima 3D pose model, downloaded once into `models/ControlNet` (see [Installation](#-installation)).

---

## 📋 Table of Contents

- [What's New](#-whats-new)
- [Features](#-features)
- [Installation](#-installation)
- [How to Use](#%EF%B8%8F-how-to-use)
- [Settings](#%EF%B8%8F-settings)
- [Tips](#-tips)
- [Credits](#-credits)

---

## 🆕 What's New

### v0.1.2 - reForge Support

- **Runs on reForge (Gradio 6)** - the Pose 3D panel loads when its accordion is opened, in txt2img and img2img; Forge Neo is unchanged

### v0.1.1

- **No more Weight** - the 3D pose ControlNet copies the pose and the proportions, not the shape of a body: thin, plump or muscular, the picture came out the same ([see it](https://github.com/eduardoabreu81/sd-pose-3d-neo/wiki/Gallery#bodies)). The Weight slider and the presets that only changed it (Slim woman, Plump woman, Big man, Heavy) are gone; give the shape in the prompt
- Scenes saved with a weight still load, without it

### v0.1.0 - First Release

- **Up to 4 figures** with MakeHuman's body - woman ↔ man, child ↔ adult, weight, height and head size, and 10 body presets
- **Drag a hand, foot, head or limb to pull it**, or turn each joint with its rings and sliders, inside a body's range
- **39 pose presets** in five groups, 6 hand presets, and **★ Save** for your own poses
- **Five outputs** - 3D model (Anima 3D pose), OpenPose, OpenPose + hands, depth and mask - sent to the ControlNet unit you pick, which is turned on and given a model that fits
- **The prompt written for you** - each pose's tags and the camera's (`from side`, `from above`...); with several figures, how many at the start and a sentence per figure, from left to right
- **The Anima 3D pose model downloaded** on the first start, when no ControlNet folder has it

Full version history: [Changelog](https://github.com/eduardoabreu81/sd-pose-3d-neo/wiki/Changelog) on the wiki.

---

## 🎯 Features

### 🧍 Figures

- **Up to 4 figures**, each with its own color, so the 3D pose ControlNet tells them apart
- A realistic body - **MakeHuman's** base mesh with its targets: **woman ↔ man**, **child ↔ adult**, **height** (90 to 210 cm) and **head size**
- **6 body presets**: Adult woman, Adult man, Anime girl, Anime boy, Teen, Child
- **The shape comes from the prompt** - thin, plump, curvy, muscular: the 3D pose ControlNet copies the proportions, not the shape, so the panel has no weight ([with and without the words](https://github.com/eduardoabreu81/sd-pose-3d-neo/wiki/Gallery#bodies))
- **Called** - what the prompt calls the figure when there are several: *an old man in a suit*, *a little girl in a yellow dress*... Left empty, it comes from the body (a woman, a girl, a man, a boy)

### 🦾 Posing

- **Drag a hand, foot, head or limb to pull it** - the arm, leg, neck or spine follows
- **Click a part** for its rotation rings, or pick any joint with its **X / Y / Z** sliders; **Joint limits** keep each one inside what a body can do
- **L → R**, **R → L** mirror one side onto the other, **⇋ Flip** swaps them, **⤓ Floor** puts the figure on the ground, **↶ ↷** undo and redo
- **Hands**: Open, Relaxed, Fist, Point, Peace, Grip

### 📚 Pose Presets

<p align="center"><img src=".github/images/poses.jpg" alt="12 presets on Anima: hands on hips, arms crossed, waving, thinking, jumping, punching, kicking, hugging knees, seiza, on one knee, lying with feet up, hands behind head seen from above" width="900"></p>

- Each one large, next to the 3D picture it came from and with its prompt, in the **[wiki's Gallery](https://github.com/eduardoabreu81/sd-pose-3d-neo/wiki/Gallery)**
- **39 presets** in five groups: **Basic**, **Standing** (hands on hips, arms crossed, waving, pointing, peace sign, salute, thinking, looking back...), **Action** (walking, running, jumping, cheering, fighting stance, punching, kicking), **Sitting & kneeling** (cross-legged, hugging knees, leaning back, seiza, on one knee, crouching...) and **Lying** (on the back, side or stomach, cobra, crawling)
- A preset sets the pose, the hands it needs and the figure's **Tags**: what the prompt says about it
- **★ Save** keeps your own poses at the bottom of the list, under **My poses** (in this browser)

### 🎥 Camera

- Drag to orbit, right-drag to pan, the wheel zooms; **Front**, **Side**, **Back**, **Top** and **¾** views, **⛶ Fit**
- **Lens** from 15° to 70°
- The frame follows **Width × Height**, and the picture is made at that size

### 🖼️ Outputs

<p align="center"><img src=".github/images/outputs.jpg" alt="The same two figures as each output: the shaded 3D model, OpenPose sticks, OpenPose with hands, a depth map and a mask with one color per figure" width="900"></p>

| Output | For |
| --- | --- |
| **3D model (Anima 3D pose)** | Anima, with toyxyz's `anima_3dpose` ControlNet-LLLite - copies the pose and the proportions |
| **OpenPose** / **OpenPose + hands** | OpenPose and Union ControlNets (SDXL, SD 1.5...), and the ones of Qwen-Image 2.1, Z-Image, MOSS-Image and Krea 2 with [ControlNet Plus](https://github.com/eduardoabreu81/sd-forge-controlnet-plus) |
| **Depth** | the same models' depth ControlNets |
| **Mask** | a silhouette per figure, one color each, for inpainting and regional prompts |

- **Send to ControlNet** opens ControlNet, puts the picture in the unit you pick, turns it on and, when it has no model yet, picks the one that fits your checkpoint: its own file for Qwen-Image 2.1, Z-Image, MOSS-Image and Krea 2, or else one with `anima_3dpose`, `openpose`, `depth` or `union` in its name
- **⤓ PNG** and **⤓ OpenPose JSON** download the picture and the keypoints; **Save scene** / **Load scene** keep the whole setup as a JSON file

### ✍️ The Prompt

- **One figure** - its tags and the camera's go at the end: `standing, crossed arms, from side`
- **Several figures** - how many at the start, and a sentence per figure at the end, from left to right as the camera sees them:

```text
1boy, 1girl, school uniform, white background. At left, a woman, sitting, indian style. At right, a man, standing, hands on hips.
```

- **The camera's tags** come from where it stands: `from side`, `from behind`, `from above`, `from below`, `straight-on`
- **Called** wins over the body in the count: a Child body called *a little girl* counts as `1girl`
- The **Output** section shows what Send will add (**Start** / **End**); sent again, what it added last time comes out first - your own words never do

<p align="center"><img src=".github/images/two-figures.jpg" alt="Five two-figure scenes on Anima: two girls waving and making a V, a man punching a woman in a fighting stance, a woman sitting cross-legged beside a man with hands on hips, a woman and a man with arms crossed facing away from each other, an old man in a suit beside a waving little girl in a yellow dress" width="900"></p>

Each scene large, next to its 3D picture, is in the **[Gallery](https://github.com/eduardoabreu81/sd-pose-3d-neo/wiki/Gallery#two-figures)**. On Anima, places and one sentence per figure keep who is who and each pose with its figure; with all the tags in one list, the poses and the genders got mixed.

---

## 📦 Installation

1. In Forge Neo or reForge, open **Extensions > Install from URL**
2. Paste `https://github.com/eduardoabreu81/sd-pose-3d-neo` and click **Install**
3. Restart the WebUI

On that start, when no ControlNet folder has an `anima_3dpose` model, the extension downloads **`anima_3dpose_6200.safetensors`** (49 MB) from [toyxyz/Anima_ControlNet-LLLite](https://huggingface.co/toyxyz/Anima_ControlNet-LLLite) into `models/ControlNet`. The file is kept only when its size and SHA-256 match; if the download fails, Forge Neo starts anyway and the console gives the link to get it yourself.

After an update, reload the page with **Ctrl+F5**.

## 🛠️ How to Use

1. Open the **Pose 3D** accordion, under ControlNet
2. Pick a **Pose preset**, or pull the figure into a pose; **+** adds a figure
3. Turn the camera
4. Keep **Output** on **3D model** for Anima (OpenPose or Depth for other models) and click **Send to ControlNet**
5. In the ControlNet unit: Preprocessor **None**, Weight **1**. Generate

Tested on Anima Base 1.0 (30 steps, CFG 4) and on a turbo merge (Euler, 8 steps, Simple, CFG 1).

## ⚙️ Settings

**Settings > Stable Diffusion > Pose 3D**

| Option | Default | |
| --- | --- | --- |
| Download the Anima 3D pose ControlNet when no ControlNet folder has it | on | checked when Forge Neo starts |

In the panel, **Add to the prompt on Send** (Output section) turns the prompt text on and off; it is remembered in the browser.

## 💡 Tips

- **Edit a figure's Tags** after posing it by hand: the preset's tags describe the preset
- **Give each figure its looks in Called** (*a man in a black suit*), not in the rest of the prompt, where they would go to everyone
- **Keep the figures apart** in the picture: overlapping figures are hard to tell apart
- **Write the body's shape in the prompt** (muscular, plump, wide hips...): the 3D model copies the proportions, not the shape - [with and without the words](https://github.com/eduardoabreu81/sd-pose-3d-neo/wiki/Gallery#bodies)
- Some poses are hard for the model whatever the picture (back to back, for example): say it in the prompt too

The **[wiki](https://github.com/eduardoabreu81/sd-pose-3d-neo/wiki)** has the details: every control, the prompt's rules, the outputs, scene files, troubleshooting and development.

## 🙏 Credits

- [Forge Neo](https://github.com/Haoming02/sd-webui-forge-classic/tree/neo) by Haoming02
- [toyxyz](https://huggingface.co/toyxyz) for the [Anima 3D pose ControlNet-LLLite](https://huggingface.co/toyxyz/Anima_ControlNet-LLLite), under its own license - the extension downloads it and does not include it
- The [MakeHuman](https://github.com/makehumancommunity/makehuman) team for the base mesh, skin weights and targets, released under CC0 1.0
- [Three.js](https://threejs.org) (MIT), included in `vendor/three`

---

<div align="center">

Made with ❤️ for the Stable Diffusion community

**[Report Bug](https://github.com/eduardoabreu81/sd-pose-3d-neo/issues)** • **[Request Feature](https://github.com/eduardoabreu81/sd-pose-3d-neo/issues)** • **[☕ Ko-fi](https://ko-fi.com/eduardoabreu81)**

<sub>More Forge Neo extensions at <a href="https://eduardoabreu81.github.io/">eduardoabreu81.github.io</a></sub>

</div>
