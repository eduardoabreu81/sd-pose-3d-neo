// Pose 3D for Forge Neo - the ControlNet a unit gets.
// Run: node --test tests/models_test.mjs

import assert from "node:assert/strict";
import { test } from "node:test";

import { pickControlNet } from "../pose3d/models.js";

// a full ControlNet folder, in the order Forge lists it
const FILES = [
    "None", "MiniMax-H3-Fun-Controlnet-Union-2.0", "Qwen-Image-2.1-Fun-Controlnet-Union", "Z-Image-Fun-Controlnet-Union-2.1",
    "Z-Image-Turbo-Fun-Controlnet-Tile-2.1-2601-8steps", "Z-Image-Turbo-Fun-Controlnet-Union-2.1-lite-2602-8steps", "anima_3dpose_6200",
    "anima_3dpose_outline_1", "control_v11p_sd15_openpose", "controlnet-union-sdxl-promax", "depth-control-lora", "diffusers_xl_depth_full",
    "krea2_turbo_openpose_controlnet", "moss_image_color_depth_control", "moss_image_sft_depth_control_lora", "moss_image_sft_pose_control_lora",
].sort();
const pick = (mode, checkpoint, preset) => pickControlNet(FILES, mode, checkpoint, preset);

test("a model with files of its own gets them", () => {
    for (const [checkpoint, pose, depth] of [
        ["qwen_image_2.1_bf16.safetensors", "Qwen-Image-2.1-Fun-Controlnet-Union", "Qwen-Image-2.1-Fun-Controlnet-Union"],
        ["z_image_turbo_bf16.safetensors [1a2b3c4d]", "Z-Image-Turbo-Fun-Controlnet-Union-2.1-lite-2602-8steps", "Z-Image-Turbo-Fun-Controlnet-Union-2.1-lite-2602-8steps"],
        ["z_image_bf16.safetensors", "Z-Image-Fun-Controlnet-Union-2.1", "Z-Image-Fun-Controlnet-Union-2.1"],
        ["z_image_int8_convrot.safetensors", "Z-Image-Fun-Controlnet-Union-2.1", "Z-Image-Fun-Controlnet-Union-2.1"],
        ["krea2_turbo_int8_convrot.safetensors", "krea2_turbo_openpose_controlnet", "depth-control-lora"],
        ["moss_image_sft_bf16.safetensors", "moss_image_sft_pose_control_lora", "moss_image_sft_depth_control_lora"],
    ]) {
        assert.equal(pick("openpose", checkpoint), pose, checkpoint);
        assert.equal(pick("openpose_hands", checkpoint), pose, checkpoint);
        assert.equal(pick("depth", checkpoint), depth, checkpoint);
    }
});

test("a finetune's name may not say its model: the UI preset does", () => {
    assert.equal(pick("openpose", "beyond_reality_3.safetensors", "Z-Image-Turbo"), "Z-Image-Turbo-Fun-Controlnet-Union-2.1-lite-2602-8steps");
    assert.equal(pick("openpose", "beyond_reality_3.safetensors", "zit"), "Z-Image-Turbo-Fun-Controlnet-Union-2.1-lite-2602-8steps");
    assert.equal(pick("openpose", "solstice.safetensors", "krea"), "krea2_turbo_openpose_controlnet");
    // the checkpoint's own name wins over the preset
    assert.equal(pick("openpose", "moss_image_base.safetensors", "krea"), "moss_image_sft_pose_control_lora");
});

test("the other models never get those files", () => {
    for (const checkpoint of ["", "juggernautXL_v9.safetensors", "v1-5-pruned.safetensors"]) {
        assert.equal(pick("openpose", checkpoint), "control_v11p_sd15_openpose");
        assert.equal(pick("depth", checkpoint), "diffusers_xl_depth_full");
    }
    const few = ["None", "krea2_turbo_openpose_controlnet", "depth-control-lora", "Qwen-Image-2.1-Fun-Controlnet-Union", "controlnet-union-sdxl-promax"];
    assert.equal(pickControlNet(few, "openpose", "juggernautXL_v9"), "controlnet-union-sdxl-promax");
    assert.equal(pickControlNet(few.slice(0, 4), "openpose", "juggernautXL_v9"), null);
});

test("no file of the model: none, rather than one that cannot work", () => {
    assert.equal(pickControlNet(["None", "control_v11p_sd15_openpose", "controlnet-union-sdxl-promax"], "openpose", "krea2_turbo_bf16"), null);
});

test("the 3D model is Anima's, and a mask has no ControlNet", () => {
    assert.equal(pick("model", "anima.safetensors", "anima"), "anima_3dpose_6200");
    assert.equal(pick("mask", "krea2_turbo_bf16"), null);
});
