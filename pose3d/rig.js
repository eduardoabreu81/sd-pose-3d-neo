// Pose 3D for Forge Neo - the figure's skeleton, its proportions, poses and pose files.
// Pure data and math, no Three.js: the Node tests import this file directly.
//
// Frame: Y up, the figure faces +Z (toward the default camera), its left side is +X. Lengths are fractions of the
// figure's height. The rest pose is a T-pose: arms along +X (left) and -X (right), palms down, legs straight down.
// A joint's rotation is XYZ Euler degrees in its parent's frame at rest, so the same three numbers mean the same thing
// on every joint of one side:
//   spine, neck, head: +X bends forward, +Y turns to the figure's left, +Z leans to the figure's right
//   arms:      Z is applied first, then Y, then X, each in the parent's frame: -Z lowers the left arm from the T-pose,
//              then -X swings the lowered arm forward (for both arms); the elbow bends with -Y on the left forearm
//              (+Y on the right); the right arm is the mirror of the left (Y and Z negated)
//   legs:      -X lifts the thigh forward, +X on the knee bends it back, +X on the ankle points the toes
//   hips:      the whole figure; +X tips it onto its stomach, -X onto its back

export const VERSION = 1;

export const DEG = Math.PI / 180;

// Fixed proportions of a figure of height 1. "side" bones are written for the left side; the right one mirrors X.
// at: where the joint sits in its parent's frame; tip: the segment's own direction and length (for its mesh).
const LEFT_BONES = [
    { name: "clavicle", parent: "chest", at: [0.015, 0.085, -0.005], tip: [0.115, 0, -0.005] },
    { name: "upperarm", parent: "clavicle", at: [0.115, 0, -0.005], tip: [0.185, 0, 0] },
    { name: "forearm", parent: "upperarm", at: [0.185, 0, 0], tip: [0.145, 0, 0] },
    { name: "hand", parent: "forearm", at: [0.145, 0, 0], tip: [0.058, 0, 0] },
    { name: "thigh", parent: "hips", at: [0.074, -0.035, 0], tip: [0, -0.23, 0] },
    { name: "shin", parent: "thigh", at: [0, -0.23, 0], tip: [0, -0.24, 0] },
    { name: "foot", parent: "shin", at: [0, -0.24, 0], tip: [0, -0.02, 0.12] },
];

// fingers of the left hand: base on the palm, direction, three segment lengths, radius
export const FINGERS = [
    { name: "thumb", base: [0.012, -0.006, 0.02], dir: [0.55, -0.2, 0.81], lengths: [0.024, 0.018, 0.015], radius: 0.0068 },
    { name: "index", base: [0.058, 0, 0.017], dir: [1, 0, 0.06], lengths: [0.025, 0.015, 0.012], radius: 0.0056 },
    { name: "middle", base: [0.06, 0, 0.005], dir: [1, 0, 0], lengths: [0.028, 0.017, 0.013], radius: 0.0058 },
    { name: "ring", base: [0.058, 0, -0.007], dir: [1, 0, -0.05], lengths: [0.026, 0.016, 0.012], radius: 0.0054 },
    { name: "pinky", base: [0.052, 0, -0.018], dir: [1, 0, -0.12], lengths: [0.02, 0.012, 0.011], radius: 0.0048 },
];

const CENTER_BONES = [
    { name: "hips", parent: null, at: [0, 0.55, 0], tip: [0, 0.035, 0] },
    { name: "spine1", parent: "hips", at: [0, 0.035, -0.005], tip: [0, 0.075, 0] },
    { name: "spine2", parent: "spine1", at: [0, 0.075, 0], tip: [0, 0.075, 0] },
    { name: "chest", parent: "spine2", at: [0, 0.075, 0], tip: [0, 0.11, -0.008] },
    { name: "neck", parent: "chest", at: [0, 0.11, -0.008], tip: [0, 0.045, 0.005] },
    { name: "head", parent: "neck", at: [0, 0.045, 0.005], tip: [0, 0.12, 0] },
];

const mirrorX = (v) => [-v[0], v[1], v[2]];

function fingerBones(side) {
    const sx = side === "l" ? 1 : -1;
    const out = [];
    for (const f of FINGERS) {
        const len = Math.hypot(...f.dir);
        const d = f.dir.map((c) => c / len);
        let parent = `hand_${side}`;
        let at = [f.base[0] * sx, f.base[1], f.base[2]];
        f.lengths.forEach((l, i) => {
            const tip = [d[0] * l * sx, d[1] * l, d[2] * l];
            const name = `${f.name}${i + 1}_${side}`;
            out.push({ name, parent, at, tip, finger: f.name, segment: i, radius: f.radius, side });
            parent = name;
            at = tip;
        });
    }
    return out;
}

// All bones in parent-before-child order, at height 1.
export const BONES = (() => {
    const bones = CENTER_BONES.map((b) => ({ ...b, side: null }));
    for (const side of ["l", "r"]) {
        for (const b of LEFT_BONES) {
            const parent = b.parent === "chest" || b.parent === "hips" ? b.parent : `${b.parent}_${side}`;
            const at = side === "l" ? b.at : mirrorX(b.at);
            const tip = side === "l" ? b.tip : mirrorX(b.tip);
            bones.push({ name: `${b.name}_${side}`, parent, at, tip, side });
        }
        bones.push(...fingerBones(side));
    }
    return bones;
})();

export const BONE = Object.fromEntries(BONES.map((b) => [b.name, b]));

// The joints offered in the panel, grouped, with readable names. Fingers are posed through hand presets.
export const JOINT_GROUPS = [
    { label: "Body", joints: ["hips", "spine1", "spine2", "chest", "neck", "head"] },
    { label: "Left arm", joints: ["clavicle_l", "upperarm_l", "forearm_l", "hand_l"] },
    { label: "Right arm", joints: ["clavicle_r", "upperarm_r", "forearm_r", "hand_r"] },
    { label: "Left leg", joints: ["thigh_l", "shin_l", "foot_l"] },
    { label: "Right leg", joints: ["thigh_r", "shin_r", "foot_r"] },
];

const LABELS = {
    hips: "Whole figure", spine1: "Lower spine", spine2: "Mid spine", chest: "Chest", neck: "Neck", head: "Head",
    clavicle: "Collarbone", upperarm: "Shoulder", forearm: "Elbow", hand: "Wrist", thigh: "Hip", shin: "Knee",
    foot: "Ankle",
};

export function jointLabel(name) {
    if (LABELS[name]) return LABELS[name];
    const [base, side] = name.split("_");
    const s = side === "l" ? "Left" : side === "r" ? "Right" : "";
    return `${s} ${(LABELS[base] || base).toLowerCase()}`.trim();
}

export const POSABLE = JOINT_GROUPS.flatMap((g) => g.joints);

// Joint limits in degrees, [min, max] per axis, written for the left side (the right side mirrors Y and Z).
// They keep a joint inside what a body can do; the panel can turn them off.
const LIMITS = {
    hips: [[-180, 180], [-180, 180], [-180, 180]],
    spine1: [[-30, 50], [-30, 30], [-25, 25]],
    spine2: [[-25, 45], [-30, 30], [-25, 25]],
    chest: [[-25, 40], [-30, 30], [-20, 20]],
    neck: [[-40, 50], [-50, 50], [-30, 30]],
    head: [[-40, 40], [-50, 50], [-30, 30]],
    clavicle: [[-20, 20], [-25, 15], [-10, 35]],
    upperarm: [[-180, 180], [-100, 60], [-100, 110]], // X turns the arm on its length: hands behind the back or head
    forearm: [[-90, 90], [-150, 0], [-10, 10]],
    hand: [[-90, 90], [-30, 30], [-80, 80]],
    thigh: [[-175, 40], [-45, 45], [-30, 90]], // X this low only with the leg out to the side (sitting cross-legged)
    shin: [[0, 160], [-15, 15], [-10, 10]],
    foot: [[-30, 50], [-25, 25], [-25, 25]],
};

export function jointLimits(name) {
    const [base, side] = name.split("_");
    const lim = LIMITS[base];
    if (!lim) return [[-180, 180], [-180, 180], [-180, 180]];
    if (side !== "r") return lim;
    return [lim[0], [-lim[1][1], -lim[1][0]], [-lim[2][1], -lim[2][0]]];
}

export function clampRotation(name, rot) {
    const lim = jointLimits(name);
    return rot.map((v, i) => Math.min(lim[i][1], Math.max(lim[i][0], v)));
}

// ---------------------------------------------------------------------------------------------------------------- body

// The body is MakeHuman's (pose3d/mhbody.js): gender, age and weight blend its whole-body shapes. Only what changes the
// silhouette is offered: the 3D pose adapters copy the pose and the proportions, hardly the finer shape of a body.
export const BODY_DEFAULTS = { height: 165, gender: 0, age: 1, weight: 0.5, head: 1 };

// [min, max, step]; the order is the panel's
export const BODY_RANGES = {
    height: [90, 210, 1],
    gender: [0, 1, 0.01],
    age: [0, 1, 0.01],
    weight: [0, 1, 0.01],
    head: [0.85, 1.4, 0.01],
};

// a body takes the defaults for what it leaves out
export const BODY_PRESETS = {
    "Adult woman": { height: 165, gender: 0 },
    "Slim woman": { height: 170, gender: 0, weight: 0.25 },
    "Plump woman": { height: 163, gender: 0, weight: 0.8 },
    "Adult man": { height: 178, gender: 1 },
    "Big man": { height: 185, gender: 1, weight: 0.8 },
    "Heavy": { height: 172, gender: 0.5, weight: 1 },
    "Anime girl": { height: 155, gender: 0, age: 0.8, weight: 0.4, head: 1.18 },
    "Anime boy": { height: 170, gender: 0.9, age: 0.85, weight: 0.4, head: 1.12 },
    "Teen": { height: 155, gender: 0.5, age: 0.5, weight: 0.45 },
    "Child": { height: 130, gender: 0.5, age: 0 },
};

// Scenes from before the MakeHuman body kept other measures (build, and 1 as the middle): only the height and head
// carry over, and the bust says woman or man.
function fromOldBody(body) {
    const out = { height: body.height, head: body.head };
    out.gender = Number(body.bust) > 0.15 ? 0 : 1;
    if (Number.isFinite(Number(body.build))) out.weight = Math.min(1, Math.max(0, 0.5 + (body.build - 1) * 1.2));
    return out;
}

export function normalizeBody(body = {}) {
    if (body && body.build !== undefined && body.gender === undefined) body = fromOldBody(body);
    const out = { ...BODY_DEFAULTS };
    for (const [k, [lo, hi]] of Object.entries(BODY_RANGES)) {
        const v = Number(body?.[k]);
        if (body?.[k] !== undefined && body?.[k] !== null && Number.isFinite(v)) out[k] = Math.min(hi, Math.max(lo, v));
    }
    return out;
}

// ---------------------------------------------------------------------------------------------------------------- poses

// Joint rotations are stored for the posable joints only; fingers come from the hand presets.
// A pose preset may leave joints out: they go back to rest.
export const POSE_PRESETS = {
    // basic
    "T-pose": {},
    "A-pose": {
        upperarm_l: [0, 0, -45], upperarm_r: [0, 0, 45],
    },
    "Standing": {
        upperarm_l: [0, -8, -78], upperarm_r: [0, 8, 78], forearm_l: [0, -12, 0], forearm_r: [0, 12, 0],
        thigh_l: [0, 0, 3], thigh_r: [0, 0, -3],
    },
    // standing
    "Contrapposto": {
        hips: [0, 8, 3], spine2: [0, -4, -3], chest: [0, -4, -2], head: [4, 6, 4], upperarm_l: [0, -10, -80],
        upperarm_r: [0, 15, 72], forearm_l: [0, -20, 0], forearm_r: [0, 45, 0], hand_r: [0, 0, -20],
        thigh_l: [-8, 0, 2], shin_l: [14, 0, 0], thigh_r: [2, 0, -6], foot_l: [8, 0, 0],
    },
    "Hands on hips": {
        thigh_l: [0, 0, 5], thigh_r: [0, 0, -5], head: [-3, 0, 0], upperarm_l: [61, -40, -34], forearm_l: [0, -87, 0],
        upperarm_r: [61, 40, 34], forearm_r: [0, 87, 0], hand_l: [0, 0, 25], hand_r: [0, 0, -25],
    },
    "Arms crossed": {
        thigh_l: [0, 0, 5], thigh_r: [0, 0, -5], upperarm_l: [-3, -69, -60], forearm_l: [0, -97, 0],
        upperarm_r: [-5, 67, 59], forearm_r: [0, 103, 0],
    },
    "Hands behind back": {
        thigh_l: [0, 0, 5], thigh_r: [0, 0, -5], spine2: [-4, 0, 0], upperarm_l: [178, -63, 61],
        forearm_l: [0, -71, 0], upperarm_r: [178, 63, -61], forearm_r: [0, 71, 0],
    },
    "Hands behind head": {
        thigh_l: [0, 0, 5], thigh_r: [0, 0, -5], spine2: [-5, 0, 0], upperarm_l: [-129, -24, -15],
        forearm_l: [0, -133, 0], upperarm_r: [-129, 24, 15], forearm_r: [0, 133, 0],
    },
    "Hands together": {
        thigh_l: [0, 0, 5], thigh_r: [0, 0, -5], head: [8, 0, 0], upperarm_l: [9, -71, -68], forearm_l: [0, -35, 0],
        upperarm_r: [9, 71, 68], forearm_r: [0, 35, 0],
    },
    "Waving": {
        thigh_l: [0, 0, 5], thigh_r: [0, 0, -5], head: [0, -8, 4], upperarm_l: [3, -24, -79], forearm_l: [0, -8, 0],
        upperarm_r: [-90, 19, 19], forearm_r: [0, 61, 0],
    },
    "Pointing": {
        thigh_l: [0, 0, 5], thigh_r: [0, 0, -5], chest: [0, 8, 0], upperarm_l: [3, -24, -79], forearm_l: [0, -8, 0],
        upperarm_r: [-88, 45, 84], forearm_r: [0, 2, 0],
    },
    "Peace sign": {
        thigh_l: [0, 0, 5], thigh_r: [0, 0, -5], head: [0, 0, 8], upperarm_l: [3, -24, -79], forearm_l: [0, -8, 0],
        upperarm_r: [-47, 0, 73], forearm_r: [0, 128, 0],
    },
    "Salute": {
        thigh_l: [0, 0, 5], thigh_r: [0, 0, -5], upperarm_l: [3, -24, -79], forearm_l: [0, -8, 0],
        upperarm_r: [-65, 23, 35], forearm_r: [0, 129, 0],
    },
    "Thinking": {
        thigh_l: [0, 0, 5], thigh_r: [0, 0, -5], head: [6, 0, -6], upperarm_l: [-5, -72, -67], forearm_l: [0, -96, 0],
        upperarm_r: [-35, 17, 83], forearm_r: [0, 127, 0],
    },
    "Looking back": {
        hips: [0, 0, 0], spine1: [0, 10, 0], spine2: [0, 12, 0], chest: [0, 10, 0], neck: [0, 35, 0],
        head: [-5, 40, 0], thigh_l: [0, 0, 5], thigh_r: [0, 0, -5], upperarm_l: [11, -25, -78],
        forearm_l: [0, -13, 0], upperarm_r: [5, 44, 74], forearm_r: [0, 8, 0],
    },
    "Arms raised": {
        upperarm_l: [0, 0, 70], upperarm_r: [0, 0, -70], forearm_l: [0, -10, 0], forearm_r: [0, 10, 0],
        head: [-10, 0, 0],
    },
    // action
    "Walking": {
        spine2: [3, 0, 0], upperarm_l: [20, 0, -78], upperarm_r: [-20, 0, 78], forearm_l: [0, -10, 0],
        forearm_r: [0, 25, 0], thigh_l: [-25, 0, 2], shin_l: [10, 0, 0], foot_l: [-5, 0, 0], thigh_r: [15, 0, -2],
        shin_r: [25, 0, 0], foot_r: [15, 0, 0],
    },
    "Running": {
        spine1: [10, 0, 0], spine2: [5, 0, 0], head: [-12, 0, 0], upperarm_l: [44, 8, -81], forearm_l: [0, -120, 0],
        upperarm_r: [-39, 1, 81], forearm_r: [0, 84, 0], thigh_l: [-63, 1, 3], shin_l: [72, 0, 0], foot_l: [10, 0, 0],
        thigh_r: [30, -4, -3], shin_r: [39, 0, 0], foot_r: [40, 0, 0],
    },
    "Jumping": {
        spine2: [-5, 0, 0], head: [-10, 0, 0], upperarm_l: [-89, -52, -5], forearm_l: [0, -14, 0],
        thigh_l: [-57, 1, 5], shin_l: [83, 0, 0], upperarm_r: [-89, 52, 5], forearm_r: [0, 14, 0],
        thigh_r: [-16, -1, -3], shin_r: [73, 0, 0], foot_l: [30, 0, 0], foot_r: [40, 0, 0],
    },
    "Cheering": {
        thigh_l: [0, 0, 5], thigh_r: [0, 0, -5], head: [-15, 0, 0], upperarm_l: [-106, -54, -19],
        forearm_l: [0, -16, 0], upperarm_r: [-106, 54, 19], forearm_r: [0, 16, 0],
    },
    "Fighting stance": {
        hips: [0, 30, 0], spine2: [5, -10, 0], chest: [0, -10, 0], head: [5, -12, 0], upperarm_l: [-35, 0, -70],
        forearm_l: [0, -125, 0], upperarm_r: [-25, 0, 70], forearm_r: [0, 135, 0], thigh_l: [-30, 0, 12],
        shin_l: [30, 0, 0], thigh_r: [20, 0, -12], shin_r: [25, 0, 0],
    },
    "Punching": {
        hips: [0, 25, 0], spine2: [0, -12, 0], chest: [0, -12, 0], head: [0, -5, 0], upperarm_l: [-32, 7, -69],
        forearm_l: [0, -133, 0], thigh_l: [-24, 16, 12], shin_l: [19, 0, 0], upperarm_r: [-84, 44, 80],
        forearm_r: [0, 2, 0], thigh_r: [5, -45, -15], shin_r: [9, 0, 0],
    },
    "Kicking": {
        spine1: [-8, 0, 0], spine2: [-6, 0, 0], head: [8, 0, 0], upperarm_l: [-43, -8, -63], forearm_l: [0, -113, 0],
        thigh_l: [-5, 45, 10], shin_l: [7, 0, 0], upperarm_r: [34, 3, 52], forearm_r: [0, 76, 0],
        thigh_r: [-115, -45, -10], shin_r: [8, 0, 0], foot_r: [20, 0, 0],
    },
    // sitting & kneeling
    "Sitting": {
        upperarm_l: [-15, 0, -75], upperarm_r: [-15, 0, 75], forearm_l: [0, -35, 0], forearm_r: [0, 35, 0],
        thigh_l: [-88, 0, 4], thigh_r: [-88, 0, -4], shin_l: [88, 0, 0], shin_r: [88, 0, 0],
    },
    "Sitting, legs crossed": {
        spine2: [4, 0, 0], upperarm_l: [-30, -12, -87], forearm_l: [0, -40, 0], thigh_l: [-87, 0, 6],
        shin_l: [82, 0, 0], upperarm_r: [-29, 20, 87], forearm_r: [0, 44, 0], thigh_r: [-100, -7, 13],
        shin_r: [82, 0, 0], foot_r: [25, 0, 0],
    },
    "Sitting cross-legged": {
        spine1: [6, 0, 0], spine2: [4, 0, 0], head: [-6, 0, 0], upperarm_l: [-26, 12, -77],
        upperarm_r: [-26, -12, 77], forearm_l: [0, -38, 0], forearm_r: [0, 38, 0], thigh_l: [-163, 41, 86],
        shin_l: [125, 0, 0], foot_l: [0, 0, -15], thigh_r: [-175, -40, -90], shin_r: [112, 0, 0], foot_r: [0, 0, 15],
    },
    "Hugging knees": {
        hips: [-30, 0, 0], spine1: [30, 0, 0], spine2: [22, 0, 0], chest: [12, 0, 0], head: [5, 0, 0],
        upperarm_l: [-5, -70, -31], forearm_l: [0, -67, 0], thigh_l: [-119, -12, 6], shin_l: [154, 0, 0],
        upperarm_r: [-17, 65, 45], forearm_r: [0, 71, 0], thigh_r: [-119, 12, -6], shin_r: [154, 0, 0],
        foot_l: [-15, 0, 0], foot_r: [-15, 0, 0],
    },
    "Leaning back": {
        hips: [-22, 0, 0], spine1: [8, 0, 0], spine2: [6, 0, 0], head: [12, 0, 0], upperarm_l: [31, 14, -69],
        forearm_l: [0, 0, 0], thigh_l: [-79, 4, 4], shin_l: [22, 0, 0], upperarm_r: [31, -14, 69],
        forearm_r: [0, 0, 0], thigh_r: [-104, 0, -4], shin_r: [87, 0, 0], hand_l: [0, 0, 60], hand_r: [0, 0, -60],
    },
    "Kneeling": {
        upperarm_l: [0, -10, -78], upperarm_r: [0, 10, 78], forearm_l: [0, -20, 0], forearm_r: [0, 20, 0],
        thigh_l: [0, 0, 3], thigh_r: [0, 0, -3], shin_l: [92, 0, 0], shin_r: [92, 0, 0], foot_l: [40, 0, 0],
        foot_r: [40, 0, 0],
    },
    "Seiza": {
        head: [5, 0, 0], upperarm_l: [-17, -7, -84], forearm_l: [0, -56, 0], thigh_l: [-78, -18, 3],
        shin_l: [160, 0, 0], upperarm_r: [-17, 7, 84], forearm_r: [0, 56, 0], thigh_r: [-78, 18, -3],
        shin_r: [160, 0, 0], foot_l: [45, 0, 0], foot_r: [45, 0, 0],
    },
    "On one knee": {
        spine2: [6, 0, 0], upperarm_l: [-44, -7, -84], forearm_l: [0, -21, 0], thigh_l: [-84, 0, 5],
        shin_l: [85, 0, 0], upperarm_r: [3, 24, 79], forearm_r: [0, 8, 0], thigh_r: [3, 0, -3], shin_r: [84, 0, 0],
        foot_r: [45, 0, 0],
    },
    "Crouching": {
        spine1: [25, 0, 0], spine2: [15, 0, 0], head: [-25, 0, 0], upperarm_l: [-45, 0, -70],
        upperarm_r: [-45, 0, 70], forearm_l: [0, -30, 0], forearm_r: [0, 30, 0], thigh_l: [-110, 0, 10],
        thigh_r: [-110, 0, -10], shin_l: [140, 0, 0], shin_r: [140, 0, 0], foot_l: [-25, 0, 0], foot_r: [-25, 0, 0],
    },
    // lying
    "Lying on back": {
        hips: [-90, 0, 0], head: [-10, 0, 0], upperarm_l: [0, -5, -70], upperarm_r: [0, 5, 70],
        forearm_l: [0, -10, 0], forearm_r: [0, 10, 0], thigh_l: [0, 0, 4], thigh_r: [0, 0, -4], foot_l: [30, 0, 0],
        foot_r: [30, 0, 0],
    },
    "Lying, hands behind head": {
        hips: [-90, 0, 0], head: [10, 0, 0], upperarm_l: [-129, -24, -15], forearm_l: [0, -133, 0],
        thigh_l: [-5, 45, 5], shin_l: [3, 0, 0], upperarm_r: [-129, 24, 15], forearm_r: [0, 133, 0],
        thigh_r: [-53, 1, -3], shin_r: [106, 0, 0], foot_l: [30, 0, 0],
    },
    "Lying on side": {
        hips: [0, 0, -90], head: [0, 0, 12], upperarm_l: [11, -29, 84], forearm_l: [0, -49, 0],
        upperarm_r: [-18, 34, 72], forearm_r: [0, 47, 0], thigh_l: [-14, 0, 0], shin_l: [26, 0, 0],
        foot_l: [20, 0, 0], thigh_r: [-57, -2, 3], shin_r: [60, 0, 0], foot_r: [25, 0, 0],
    },
    "Lying on stomach": {
        hips: [90, 0, 0], neck: [-25, 0, 0], head: [-20, 0, 0], upperarm_l: [0, -30, -45], upperarm_r: [0, 30, 45],
        forearm_l: [0, -100, 0], forearm_r: [0, 100, 0], thigh_l: [0, 0, 5], thigh_r: [0, 0, -5], foot_l: [45, 0, 0],
        foot_r: [45, 0, 0],
    },
    "Lying on stomach, feet up": {
        hips: [90, 0, 0], spine1: [-18, 0, 0], spine2: [-18, 0, 0], chest: [-12, 0, 0], neck: [-10, 0, 0],
        head: [-15, 0, 0], upperarm_l: [-108, -21, -84], forearm_l: [0, -123, 0], thigh_l: [0, 0, 3],
        shin_l: [99, 0, 0], upperarm_r: [-108, 21, 84], forearm_r: [0, 123, 0], thigh_r: [0, -1, -3],
        shin_r: [63, 0, 0], foot_l: [30, 0, 0], foot_r: [30, 0, 0],
    },
    "Cobra": {
        hips: [90, 0, 0], spine1: [-25, 0, 0], spine2: [-25, 0, 0], chest: [-20, 0, 0], neck: [-15, 0, 0],
        head: [-10, 0, 0], upperarm_l: [0, -75, -20], upperarm_r: [0, 75, 20], forearm_l: [0, -15, 0],
        forearm_r: [0, 15, 0], hand_l: [0, 0, 70], hand_r: [0, 0, -70], thigh_l: [0, 0, 4], thigh_r: [0, 0, -4],
        foot_l: [50, 0, 0], foot_r: [50, 0, 0],
    },
    "Crawling": {
        hips: [90, 0, 0], head: [-35, 0, 0], neck: [-35, 0, 0], upperarm_l: [0, -90, -10], upperarm_r: [0, 90, 10],
        hand_l: [0, 0, 80], hand_r: [0, 0, -80], thigh_l: [-90, 0, 4], thigh_r: [-90, 0, -4], shin_l: [90, 0, 0],
        shin_r: [90, 0, 0], foot_l: [40, 0, 0], foot_r: [40, 0, 0],
    },
};

// What the panel shows of each preset: its group in the list, the prompt tags that name the pose, and the hands it
// sets (both Relaxed when left out).
export const POSE_INFO = {
    "T-pose": { group: "Basic", tags: "standing, spread arms" },
    "A-pose": { group: "Basic", tags: "standing" },
    "Standing": { group: "Basic", tags: "standing, arms at sides" },
    "Contrapposto": { group: "Standing", tags: "standing, contrapposto" },
    "Hands on hips": { group: "Standing", tags: "standing, hands on hips" },
    "Arms crossed": { group: "Standing", tags: "standing, crossed arms" },
    "Hands behind back": { group: "Standing", tags: "standing, arms behind back" },
    "Hands behind head": { group: "Standing", tags: "standing, arms behind head" },
    "Hands together": { group: "Standing", tags: "standing, own hands together" },
    "Waving": { group: "Standing", tags: "standing, waving", hands: { r: "Open" } },
    "Pointing": { group: "Standing", tags: "standing, pointing", hands: { r: "Point" } },
    "Peace sign": { group: "Standing", tags: "standing, v, hand up", hands: { r: "Peace" } },
    "Salute": { group: "Standing", tags: "standing, salute", hands: { r: "Open" } },
    "Thinking": { group: "Standing", tags: "standing, hand on own chin, thinking" },
    "Looking back": { group: "Standing", tags: "standing, looking back" },
    "Arms raised": { group: "Standing", tags: "standing, arms up", hands: { l: "Open", r: "Open" } },
    "Walking": { group: "Action", tags: "walking" },
    "Running": { group: "Action", tags: "running", hands: { l: "Fist", r: "Fist" } },
    "Jumping": { group: "Action", tags: "jumping, arms up", hands: { l: "Open", r: "Open" } },
    "Cheering": { group: "Action", tags: "cheering, arms up", hands: { l: "Fist", r: "Fist" } },
    "Fighting stance": { group: "Action", tags: "fighting stance", hands: { l: "Fist", r: "Fist" } },
    "Punching": { group: "Action", tags: "punching", hands: { l: "Fist", r: "Fist" } },
    "Kicking": { group: "Action", tags: "kicking", hands: { l: "Fist", r: "Fist" } },
    "Sitting": { group: "Sitting & kneeling", tags: "sitting" },
    "Sitting, legs crossed": { group: "Sitting & kneeling", tags: "sitting, crossed legs" },
    "Sitting cross-legged": { group: "Sitting & kneeling", tags: "sitting, indian style" },
    "Hugging knees": { group: "Sitting & kneeling", tags: "sitting, hugging own legs" },
    "Leaning back": { group: "Sitting & kneeling", tags: "sitting, leaning back, arm support", hands: { l: "Open", r: "Open" } },
    "Kneeling": { group: "Sitting & kneeling", tags: "kneeling" },
    "Seiza": { group: "Sitting & kneeling", tags: "seiza" },
    "On one knee": { group: "Sitting & kneeling", tags: "on one knee" },
    "Crouching": { group: "Sitting & kneeling", tags: "squatting" },
    "Lying on back": { group: "Lying", tags: "lying, on back" },
    "Lying, hands behind head": { group: "Lying", tags: "lying, on back, arms behind head, knee up" },
    "Lying on side": { group: "Lying", tags: "lying, on side" },
    "Lying on stomach": { group: "Lying", tags: "lying, on stomach" },
    "Lying on stomach, feet up": { group: "Lying", tags: "lying, on stomach, feet up, head rest" },
    "Cobra": { group: "Lying", tags: "lying, on stomach, arched back", hands: { l: "Open", r: "Open" } },
    "Crawling": { group: "Lying", tags: "all fours", hands: { l: "Open", r: "Open" } },
};

// Finger curl per hand preset: [thumb, index, middle, ring, pinky], 0 open to 1 closed, and the thumb's swing toward
// the palm.
export const HAND_PRESETS = {
    Open: { curl: [0, 0, 0, 0, 0], spread: 1, thumbIn: 0 },
    Relaxed: { curl: [0.2, 0.25, 0.32, 0.38, 0.45], spread: 0.4, thumbIn: 0.3 },
    Fist: { curl: [0.75, 1, 1, 1, 1], spread: 0, thumbIn: 0.9 },
    Point: { curl: [0.7, 0, 1, 1, 1], spread: 0, thumbIn: 0.9 },
    Peace: { curl: [0.75, 0, 0, 1, 1], spread: 0.9, thumbIn: 0.9 },
    Grip: { curl: [0.45, 0.6, 0.65, 0.7, 0.72], spread: 0.1, thumbIn: 0.7 },
};

// Rotations of the finger bones of one hand for a preset, in the same convention as the joints.
export function handRotations(side, preset) {
    const h = HAND_PRESETS[preset] || HAND_PRESETS.Relaxed;
    const sz = side === "l" ? 1 : -1;
    const out = {};
    const spreadAngles = { index: 6, middle: 0, ring: -6, pinky: -12 };
    FINGERS.forEach((f, fi) => {
        const c = h.curl[fi];
        for (let s = 0; s < 3; s++) {
            const name = `${f.name}${s + 1}_${side}`;
            if (f.name === "thumb") {
                // the thumb folds across the palm (down and toward the little finger)
                const k = [0.5, 0.7, 0.8][s];
                const inward = s === 0 ? h.thumbIn * 35 : 0;
                out[name] = [-c * 45 * k * sz - inward * sz * 0.4, s === 0 ? inward * sz : 0, -c * 50 * k * sz];
            } else {
                const k = [80, 95, 70][s];
                const spread = s === 0 ? (spreadAngles[f.name] || 0) * h.spread : 0;
                out[name] = [0, spread * sz, -c * k * sz];
            }
        }
    });
    return out;
}

export function mirrorRotation(rot) {
    return [rot[0], -rot[1] || 0, -rot[2] || 0];
}

export const otherSide = (name) => (name.endsWith("_l") ? name.slice(0, -2) + "_r" : name.endsWith("_r") ? name.slice(0, -2) + "_l" : name);

// Copy one side onto the other ("l" copies left onto right). Center joints mirror onto themselves only for the
// sideways axes when `center` is true (makes the spine symmetric).
export function mirrorPose(pose, from = "l") {
    const out = { ...pose };
    for (const [name, rot] of Object.entries(pose)) {
        if (name.endsWith(`_${from}`)) out[otherSide(name)] = mirrorRotation(rot);
    }
    for (const name of Object.keys(pose)) {
        if (name.endsWith(`_${from === "l" ? "r" : "l"}`) && !(otherSide(name) in pose)) delete out[name];
    }
    return out;
}

// Swap left and right (a figure seen in a mirror): every side joint takes the other side's mirrored rotation and
// center joints mirror their Y and Z.
export function flipPose(pose) {
    const out = {};
    for (const [name, rot] of Object.entries(pose)) {
        const other = otherSide(name);
        out[other] = mirrorRotation(rot);
    }
    return out;
}

export function presetPose(name) {
    const p = POSE_PRESETS[name];
    return p ? JSON.parse(JSON.stringify(p)) : null;
}

// ---------------------------------------------------------------------------------------------------------------- tags

// "a, b , c" -> ["a", "b", "c"]
export const splitTags = (text) => String(text || "").split(",").map((t) => t.trim()).filter(Boolean);

// Tags for where the camera stands, seen from the figure: toCamera is the way from the figure to the camera, facing
// the way its hips face (unit vectors, y up). A figure lying face up or down has no side to be seen from.
export function cameraTags(toCamera, facing) {
    const clamp = (v) => Math.min(1, Math.max(-1, v));
    const tags = [];
    const elevation = Math.asin(clamp(toCamera[1])) / DEG;
    const fh = Math.hypot(facing[0], facing[2]);
    const ch = Math.hypot(toCamera[0], toCamera[2]);
    let turn = null;
    if (fh > 0.5 && ch > 0.2) {
        turn = Math.acos(clamp((facing[0] * toCamera[0] + facing[2] * toCamera[2]) / (fh * ch))) / DEG;
        if (turn > 135) tags.push("from behind");
        else if (turn > 55) tags.push("from side");
    }
    if (elevation > 30) tags.push("from above");
    else if (elevation < -20) tags.push("from below");
    else if (turn !== null && turn < 20 && Math.abs(elevation) < 15) tags.push("straight-on");
    return tags;
}

// What the prompt calls a figure when there are several (unless the user wrote it): from its body.
export function figureNoun(body) {
    const b = normalizeBody(body);
    if (b.gender < 0.5) return b.age >= 0.9 ? "a woman" : "a girl";
    return b.age >= 0.9 ? "a man" : "a boy";
}

// what a name the user wrote says the figure is: "girl", "boy" or "" when it does not say (the first word that tells)
const SAYS_GIRL = /\b(girls?|wom[ae]n|lady|ladies|female|she|mother|mom|daughter|sister|wife|queen|princess|maid|nun|grandmother|granny|actress|waitress|schoolgirl|girlfriend|bride)\b/i;
const SAYS_BOY = /\b(boys?|m[ae]n|gentleman|gentlemen|male|he|father|dad|son|brother|husband|king|prince|grandfather|grandpa|actor|waiter|schoolboy|boyfriend|monk|butler|groom)\b/i;
export function nameSays(who) {
    const g = SAYS_GIRL.exec(who || "");
    const b = SAYS_BOY.exec(who || "");
    if (g && (!b || g.index <= b.index)) return "girl";
    return b ? "boy" : "";
}

// How many of each, the way the prompts write it: ["1boy", "2girls"]. whos: what the user called each figure, which
// wins over its body ("a little girl" on a child's body is a girl)
export function countTags(bodies, whos = []) {
    const girl = (b, i) => {
        const said = nameSays(whos[i]);
        return said ? said === "girl" : normalizeBody(b).gender < 0.5;
    };
    const girls = bodies.filter(girl).length;
    const boys = bodies.length - girls;
    const out = [];
    if (boys) out.push(`${boys}boy${boys > 1 ? "s" : ""}`);
    if (girls) out.push(`${girls}girl${girls > 1 ? "s" : ""}`);
    return out;
}

// where each figure stands in the picture, from left to right
const PLACES = { 2: ["at left", "at right"], 3: ["at left", "in the center", "at right"], 4: ["at far left", "at left", "at right", "at far right"] };

// What the panel adds to the prompt: { head, tail, sentences }. figures: [{ body, who, tags, x }], x being where the
// figure stands across the picture (smaller is further left); view: the camera's tags.
// One figure: its tags and the camera's, at the end of the prompt.
// Several: how many at the start ("1boy, 1girl"), and at the end a sentence per figure, from left to right, with where
// it stands, who it is and its tags ("At left, a woman, sitting. At right, a man, standing, hands on hips."): tested on
// Anima, the places keep who is who and the sentences keep each pose with its figure.
export function sceneText(figures, view = []) {
    if (!figures.length) return { head: "", tail: "", sentences: false };
    if (figures.length === 1) return { head: "", tail: [...splitTags(figures[0].tags), ...view].join(", "), sentences: false };
    const places = PLACES[figures.length] || PLACES[4];
    const sorted = [...figures].sort((a, b) => a.x - b.x);
    const lines = sorted.map((f, i) => {
        const s = [places[i] || "", String(f.who || "").trim() || figureNoun(f.body), ...splitTags(f.tags)].filter(Boolean).join(", ");
        return `${s[0].toUpperCase()}${s.slice(1)}.`;
    });
    if (view.length) lines.push(`${view.join(", ")}.`);
    return { head: countTags(figures.map((f) => f.body), figures.map((f) => f.who)).join(", "), tail: lines.join(" "), sentences: true };
}

// a prompt that already says how many people there are
const COUNTED = /\b(\d+\+?(girl|boy|other)s?|multiple (girls|boys)|solo)\b/i;

// The prompt with the scene's text added: `previous` is what was added last time ({ head, tail }, as returned), which
// comes out first when the prompt still has it as it was (never the user's own words). A single figure's tags that
// the prompt already has are left out; so is the count when the prompt already says how many.
// Returns { prompt, added: { head, tail } }, the exact text put at the start and at the end.
export function promptWithScene(prompt, scene, previous = {}) {
    let p = String(prompt || "");
    if (previous.head && p.startsWith(previous.head)) p = p.slice(previous.head.length);
    if (previous.tail && p.endsWith(previous.tail)) p = p.slice(0, p.length - previous.tail.length);
    p = p.replace(/^[\s,]+/, "").replace(/[\s,]+$/, "");
    const norm = (t) => t.trim().toLowerCase();
    let tail = scene.tail || "";
    if (!scene.sentences) {
        const have = new Set(p.split(",").map(norm));
        tail = splitTags(tail).filter((t) => !have.has(norm(t))).join(", ");
    }
    const head = scene.head && !COUNTED.test(p) ? scene.head : "";
    let addHead = "";
    if (head) addHead = p ? `${head}, ` : tail ? `${head}${scene.sentences ? ". " : ", "}` : head;
    let addTail = "";
    if (tail) addTail = p ? `${scene.sentences ? (/[.!?]$/.test(p) ? " " : ". ") : ", "}${tail}` : tail;
    return { prompt: addHead + p + addTail, added: { head: addHead, tail: addTail } };
}

// ---------------------------------------------------------------------------------------------------------------- files

const round = (v, d = 3) => Math.round(v * 10 ** d) / 10 ** d;

export function newFigure(over = {}) {
    return {
        body: normalizeBody(over.body),
        pose: over.pose ? { ...over.pose } : presetPose("Standing"),
        hands: { l: "Relaxed", r: "Relaxed", ...(over.hands || {}) },
        // the prompt tags that say what the pose is
        tags: typeof over.tags === "string" ? over.tags : over.pose ? "" : POSE_INFO.Standing.tags,
        // what the prompt calls it when there are several ("" = from the body: a woman, a boy...)
        who: typeof over.who === "string" ? over.who : "",
        position: over.position ? [...over.position] : [0, 0, 0],
        color: over.color || null,
    };
}

export function cleanPose(pose) {
    const out = {};
    for (const name of POSABLE) {
        const r = pose?.[name];
        if (!Array.isArray(r) || r.length !== 3) continue;
        const v = r.map((c) => round(Number(c) || 0, 2));
        if (v.some((c) => c !== 0)) out[name] = v;
    }
    return out;
}

// The scene file: figures with their body, pose, hands, place and color, and the camera.
export function sceneToJSON(scene) {
    return {
        format: "pose3d",
        version: VERSION,
        figures: scene.figures.map((f) => ({
            body: normalizeBody(f.body),
            pose: cleanPose(f.pose),
            hands: { l: f.hands?.l || "Relaxed", r: f.hands?.r || "Relaxed" },
            position: (f.position || [0, 0, 0]).map((c) => round(c, 4)),
            color: f.color || null,
            tags: f.tags || "",
            who: f.who || "",
        })),
        camera: scene.camera
            ? {
                position: scene.camera.position.map((c) => round(c, 4)),
                target: scene.camera.target.map((c) => round(c, 4)),
                fov: round(scene.camera.fov, 2),
            }
            : null,
    };
}

export function sceneFromJSON(data) {
    if (!data || typeof data !== "object") throw new Error("Not a pose file");
    // a single figure saved on its own, or an older file with only "pose"
    let figures = data.figures;
    if (!Array.isArray(figures)) {
        if (data.pose || data.joints) figures = [{ pose: data.joints || data.pose, body: data.body, hands: data.hands }];
        else throw new Error("No figures in this file");
    }
    figures = figures.slice(0, 4).map((f) => newFigure({
        body: f.body,
        pose: cleanPose(f.pose || f.joints || {}),
        hands: f.hands,
        position: Array.isArray(f.position) && f.position.length === 3 ? f.position.map(Number) : [0, 0, 0],
        color: typeof f.color === "string" ? f.color : null,
        tags: typeof f.tags === "string" ? f.tags : "",
        who: typeof f.who === "string" ? f.who : "",
    }));
    if (!figures.length) throw new Error("No figures in this file");
    const c = data.camera;
    const camera = c && Array.isArray(c.position) && Array.isArray(c.target)
        ? { position: c.position.map(Number), target: c.target.map(Number), fov: Number(c.fov) || 35 }
        : null;
    return { figures, camera };
}
