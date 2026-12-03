# Pose 3D for Forge Neo
# Entry point: the Pose 3D panel in txt2img and img2img. The panel runs in the browser (javascript/pose3d.js loads
# pose3d/app.js when the panel is first opened): it poses 3D figures and renders them as the picture a ControlNet unit
# takes. Nothing is done at generation time and nothing of Forge Neo is patched.
# Before the UI is built, it downloads the ControlNet its "3D model" picture is made for (Anima's 3D pose, 49 MB) when
# no ControlNet folder has it, unless that is turned off in Settings > Stable Diffusion > Pose 3D.

import hashlib
import os
import re

import gradio as gr
from modules import script_callbacks, scripts, shared

__version__ = "0.1.0"

MODEL_URL = "https://huggingface.co/toyxyz/Anima_ControlNet-LLLite/resolve/main/anima_3dpose_6200.safetensors"
MODEL_FILE = "anima_3dpose_6200.safetensors"
MODEL_SIZE = 51_133_576
MODEL_SHA256 = "97542346a658d23ca65368b568aa9aaf2486ccda8942612983aaffdc986cd495"
# any version of the model counts, renamed or not (the outline one is another model)
MODEL_NAME = re.compile(r"anima_3dpose(?!_outline).*\.safetensors$", re.IGNORECASE)
SETTING = "pose3d_download_model"


def find_model(dirs):
    """The path of an Anima 3D pose model in one of the folders (or their subfolders), or None."""
    for d in dirs:
        if not d or not os.path.isdir(d):
            continue
        for root, _, files in os.walk(d):
            for name in files:
                if MODEL_NAME.match(name):
                    return os.path.join(root, name)
    return None


def download_model(folder, url=MODEL_URL, get=None, log=print):
    """Download the model into folder, checking its size and SHA-256; returns its path. A failed download leaves
    nothing behind (the bytes go to a .tmp file, renamed when they check out)."""
    if get is None:
        import requests

        get = requests.get
    os.makedirs(folder, exist_ok=True)
    path = os.path.join(folder, MODEL_FILE)
    tmp = f"{path}.tmp"
    log(f"[Pose 3D] Downloading the Anima 3D pose ControlNet (49 MB) to {path}")
    digest = hashlib.sha256()
    size = 0
    try:
        with get(url, stream=True, timeout=(15, 60)) as r:
            r.raise_for_status()
            with open(tmp, "wb") as f:
                for chunk in r.iter_content(chunk_size=1 << 20):
                    if chunk:
                        f.write(chunk)
                        digest.update(chunk)
                        size += len(chunk)
        if size != MODEL_SIZE or digest.hexdigest() != MODEL_SHA256:
            raise ValueError(f"the file that came is not the expected one ({size} bytes)")
        os.replace(tmp, path)
    finally:
        if os.path.exists(tmp):
            os.remove(tmp)
    log("[Pose 3D] Done.")
    return path


def controlnet_dirs():
    """Where Forge Neo looks for ControlNet models; the first one is where a download goes."""
    out = []
    try:
        from modules_forge.shared import controlnet_dir

        out.append(controlnet_dir)
    except Exception:
        default = os.path.join(getattr(shared, "models_path", "models"), "ControlNet")
        out.append(getattr(shared.cmd_opts, "controlnet_dir", None) or default)
    out.append(getattr(shared.opts, "control_net_models_path", None))
    out.extend(getattr(shared.cmd_opts, "controlnet_dirs", None) or [])
    return [d for d in out if d]


def ensure_model():
    if not shared.opts.data.get(SETTING, True):
        return
    dirs = controlnet_dirs()
    if find_model(dirs):
        return
    try:
        download_model(dirs[0])
    except Exception as e:
        print(f"[Pose 3D] Could not download the Anima 3D pose ControlNet: {e}. Get it from {MODEL_URL}")
        return
    # ControlNet already listed its models: list them again, so the new one is in its menu
    try:
        from lib_controlnet import global_state

        global_state.update_controlnet_filenames()
    except Exception:
        pass


def on_ui_settings():
    section = ("pose3d", "Pose 3D")
    shared.opts.add_option(
        SETTING,
        shared.OptionInfo(
            True,
            "Download the Anima 3D pose ControlNet (anima_3dpose_6200, 49 MB) when no ControlNet folder has it",
            section=section,
            category_id="sd",
        ).info("checked when Forge Neo starts"),
    )


script_callbacks.on_ui_settings(on_ui_settings)
script_callbacks.on_before_ui(ensure_model)


class Pose3DScript(scripts.Script):
    sorting_priority = 12
    create_group = False

    def title(self):
        return "Pose 3D"

    def show(self, is_img2img):
        return scripts.AlwaysVisible

    def ui(self, is_img2img):
        tab = "img2img" if is_img2img else "txt2img"
        with gr.Accordion("Pose 3D", open=False, elem_id=f"pose3d_{tab}_accordion"):
            gr.HTML(f'<div class="pose3d" data-tab="{tab}"></div>')
        return []
