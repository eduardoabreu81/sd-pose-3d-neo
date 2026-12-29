// Pose 3D for Forge Neo - which ControlNet a unit gets when it has none, by the names of the files.

const KIND = { openpose: "pose", openpose_hands: "pose", depth: "depth" };

const QWEN = [/qwen.*2[._]?1.*union/i];
const Z_TURBO = [/z[-_ ]?image.*turbo.*union/i];
const Z_BASE = [/z[-_ ]?image(?!.*turbo).*union/i];

// models that take only their own files. checkpoint: how a checkpoint, or Forge Neo's UI preset, names the model
const FAMILIES = [
    { checkpoint: /qwen.*2[._]?1/i, pose: QWEN, depth: QWEN },
    { checkpoint: /z[-_ ]?image(?:[-_ ]?(?:base|bf16|fp\d+|int\d+|nvfp4)|[.\s[]|$)/i, pose: Z_BASE, depth: Z_BASE },
    { checkpoint: /z[-_ ]?image|^zit$/i, pose: Z_TURBO, depth: Z_TURBO },
    { checkpoint: /krea[-_ ]?2|^krea$/i, pose: [/krea[-_ ]?2.*pose/i], depth: [/krea[-_ ]?2.*depth/i, /^depth-control-lora/i] },
    { checkpoint: /moss/i, pose: [/moss.*pose/i], depth: [/moss(?!.*color).*depth/i] },
];
const THEIRS = /qwen.*2[._]?1|z[-_ ]?image|krea|moss|^depth-control-lora/i;

// for the other models, best first
const OTHERS = {
    model: [/3dpose(?!_outline)/i, /3dpose/i],
    pose: [/openpose/i],
    depth: [/depth/i],
};
// one ControlNet for every kind of control, except the shaded 3D model; not one that names another model
const UNION = /^(?!.*(?:qwen|minimax|flux)).*(?:union|promax)/i;

// files: the names in the unit's list; mode: the panel's output. A model with files of its own gets one of them or none.
export function pickControlNet(files, mode, checkpoint = "", preset = "") {
    const find = (hints, names) => hints.map((hint) => names.find((name) => hint.test(name))).find(Boolean) || null;
    if (mode === "model") return find(OTHERS.model, files);
    const kind = KIND[mode];
    if (!kind) return null;
    // a finetune's name may not say its model: then the preset does
    const family = [checkpoint, preset].map((name) => FAMILIES.find((f) => f.checkpoint.test(name || ""))).find(Boolean);
    if (family) return find(family[kind], files);
    return find([...OTHERS[kind], UNION], files.filter((name) => !THEIRS.test(name)));
}
