// Dev data for tools/pose_author.js: the newer pose presets, written as where the limbs point (see pose_author.js for
// the frames). Author them in tools/harness.html and paste the angles into POSE_PRESETS:
//   const A = await import("./pose_author.js"), S = (await import("./pose_specs.js")).SPECS;
//   A.author(S["Arms crossed"])

const relaxedL = { upper: [0.18, -1, 0.02], lower: [0.12, -1, 0.15] };
const relaxedR = { upper: [-0.18, -1, 0.02], lower: [-0.12, -1, 0.15] };
const stance = { thigh_l: [0, 0, 5], thigh_r: [0, 0, -5] };

export const SPECS = {
    // ---------------------------------------------------------------- standing
    "Hands on hips": {
        joints: { ...stance, head: [-3, 0, 0] },
        arm_l: { upper: [0.62, -0.72, -0.22], lower: [-0.6, -0.7, 0.35] },
        arm_r: { upper: [-0.62, -0.72, -0.22], lower: [0.6, -0.7, 0.35] },
        after: { hand_l: [0, 0, 25], hand_r: [0, 0, -25] },
    },
    "Arms crossed": {
        joints: { ...stance },
        arm_l: { upper: [0.18, -0.85, 0.5], lower: [-0.95, 0.12, 0.3] },
        arm_r: { upper: [-0.2, -0.82, 0.55], lower: [0.95, 0.22, 0.25] },
    },
    "Waving": {
        joints: { ...stance, head: [0, -8, 4] },
        arm_l: relaxedL,
        arm_r: { upper: [-0.85, 0.3, 0.3], lower: [-0.15, 1, 0.15], twist: 0 },
    },
    "Hands behind back": {
        joints: { ...stance, spine2: [-4, 0, 0] },
        arm_l: { upper: [0.22, -0.88, -0.4], lower: [-0.75, -0.3, -0.55] },
        arm_r: { upper: [-0.22, -0.88, -0.4], lower: [0.75, -0.3, -0.55] },
    },
    "Pointing": {
        joints: { ...stance, chest: [0, 8, 0] },
        arm_l: relaxedL,
        arm_r: { upper: [-0.08, 0.05, 1], lower: [-0.05, 0.08, 1] },
    },
    "Thinking": {
        joints: { ...stance, head: [6, 0, -6] },
        arm_r: { upper: [-0.12, -0.78, 0.6], lower: [0.3, 0.9, 0.25] },
        arm_l: { upper: [0.12, -0.88, 0.45], lower: [-0.95, 0.12, 0.25] },
    },
    "Hands behind head": {
        joints: { ...stance, spine2: [-5, 0, 0] },
        arm_l: { upper: [0.85, 0.45, -0.05], lower: [-0.9, 0.2, -0.38] },
        arm_r: { upper: [-0.85, 0.45, -0.05], lower: [0.9, 0.2, -0.38] },
    },
    "Looking back": {
        joints: { hips: [0, 0, 0], spine1: [0, 10, 0], spine2: [0, 12, 0], chest: [0, 10, 0], neck: [0, 35, 0], head: [-5, 40, 0], ...stance },
        arm_l: { upper: [0.2, -1, -0.1], lower: [0.1, -1, 0.1] },
        arm_r: { upper: [-0.2, -1, 0.1], lower: [-0.1, -1, 0.2] },
    },
    "Peace sign": {
        joints: { ...stance, head: [0, 0, 8] },
        arm_l: relaxedL,
        arm_r: { upper: [-0.3, -0.65, 0.7], lower: [0.18, 0.95, 0.1] },
    },
    "Salute": {
        joints: { ...stance },
        arm_l: relaxedL,
        arm_r: { upper: [-0.75, 0.05, 0.65], lower: [0.75, 0.6, -0.1] },
    },
    "Hands together": {
        joints: { ...stance, head: [8, 0, 0] },
        arm_l: { upper: [0.12, -0.97, 0.2], lower: [-0.45, -0.82, 0.35] },
        arm_r: { upper: [-0.12, -0.97, 0.2], lower: [0.45, -0.82, 0.35] },
    },
    // ---------------------------------------------------------------- action
    "Jumping": {
        joints: { spine2: [-5, 0, 0], head: [-10, 0, 0] },
        arm_l: { upper: [0.6, 0.78, 0.1], lower: [0.4, 0.9, 0.1] },
        arm_r: { upper: [-0.6, 0.78, 0.1], lower: [-0.4, 0.9, 0.1] },
        leg_l: { upper: [0.08, -0.55, 0.83], lower: [0, -0.9, -0.45] },
        leg_r: { upper: [-0.05, -0.9, 0.25], lower: [0, -0.55, -0.85] },
        after: { foot_l: [30, 0, 0], foot_r: [40, 0, 0] },
    },
    "Kicking": {
        joints: { spine1: [-8, 0, 0], spine2: [-6, 0, 0], head: [8, 0, 0] },
        arm_l: { upper: [0.45, -0.6, 0.65], lower: [-0.3, 0.85, 0.4] },
        arm_r: { upper: [-0.6, -0.65, -0.4], lower: [-0.1, -0.7, 0.7] },
        leg_r: { upper: [-0.05, 0.15, 1], lower: [-0.05, 0.3, 1] },
        leg_l: { upper: [0.1, -1, -0.12], lower: [0, -1, -0.05] },
        after: { foot_r: [20, 0, 0] },
    },
    "Punching": {
        joints: { hips: [0, 25, 0], spine2: [0, -12, 0], chest: [0, -12, 0], head: [0, -5, 0] },
        arm_r: { upper: [-0.12, 0.02, 1], lower: [-0.1, 0.04, 1] },
        arm_l: { upper: [0.35, -0.8, 0.45], lower: [-0.15, 0.92, 0.3] },
        leg_l: { upper: [0.2, -0.92, 0.35], lower: [0.1, -1, 0.05] },
        leg_r: { upper: [-0.15, -0.9, -0.4], lower: [-0.05, -0.95, -0.3] },
    },
    "Cheering": {
        joints: { ...stance, head: [-15, 0, 0] },
        arm_l: { upper: [0.55, 0.83, 0.1], lower: [0.3, 0.95, 0.05] },
        arm_r: { upper: [-0.55, 0.83, 0.1], lower: [-0.3, 0.95, 0.05] },
    },
    // ---------------------------------------------------------------- sitting / kneeling
    "Sitting, legs crossed": {
        joints: { spine2: [4, 0, 0] },
        leg_l: { upper: [0.1, -0.05, 1], lower: [0.02, -1, 0.08] },
        leg_r: { upper: [0.22, 0.2, 0.95], lower: [0.15, -0.92, 0.3] },
        arm_l: { upper: [0.05, -0.85, 0.5], lower: [-0.1, -0.35, 0.95] },
        arm_r: { upper: [-0.05, -0.85, 0.5], lower: [0.2, -0.3, 0.95] },
        after: { foot_r: [25, 0, 0] },
    },
    "Hugging knees": {
        joints: { hips: [-30, 0, 0], spine1: [30, 0, 0], spine2: [22, 0, 0], chest: [12, 0, 0], head: [5, 0, 0] },
        leg_l: { upper: [0.1, 0.5, 0.86], lower: [0, -0.8, -0.55] },
        leg_r: { upper: [-0.1, 0.5, 0.86], lower: [0, -0.8, -0.55] },
        arm_l: { upper: [0.3, -0.45, 0.85], lower: [-0.75, -0.15, 0.65] },
        arm_r: { upper: [-0.3, -0.5, 0.82], lower: [0.75, -0.05, 0.65] },
        after: { foot_l: [-15, 0, 0], foot_r: [-15, 0, 0] },
    },
    "Leaning back": {
        joints: { hips: [-22, 0, 0], spine1: [8, 0, 0], spine2: [6, 0, 0], head: [12, 0, 0] },
        leg_l: { upper: [0.08, -0.2, 1], lower: [0.05, -0.55, 0.85] },
        leg_r: { upper: [-0.08, 0.25, 1], lower: [0, -0.95, 0.3] },
        arm_l: { upper: [0.35, -0.75, -0.55], lower: [0.35, -0.75, -0.55] },
        arm_r: { upper: [-0.35, -0.75, -0.55], lower: [-0.35, -0.75, -0.55] },
        after: { hand_l: [0, 0, 60], hand_r: [0, 0, -60] },
    },
    "Seiza": {
        joints: { head: [5, 0, 0] },
        leg_l: { upper: [0.05, -0.2, 1], lower: [0, 0.05, -1] },
        leg_r: { upper: [-0.05, -0.2, 1], lower: [0, 0.05, -1] },
        arm_l: { upper: [0.1, -0.95, 0.3], lower: [-0.05, -0.3, 0.95] },
        arm_r: { upper: [-0.1, -0.95, 0.3], lower: [0.05, -0.3, 0.95] },
        after: { foot_l: [45, 0, 0], foot_r: [45, 0, 0] },
    },
    "On one knee": {
        joints: { spine2: [6, 0, 0] },
        leg_l: { upper: [0.08, -0.1, 1], lower: [0, -1, -0.02] },
        leg_r: { upper: [-0.05, -1, -0.05], lower: [0, -0.05, -1] },
        arm_l: { upper: [0.1, -0.7, 0.7], lower: [0.05, -0.4, 0.9] },
        arm_r: relaxedR,
        after: { foot_r: [45, 0, 0] },
    },
    // ---------------------------------------------------------------- lying
    "Lying on stomach, feet up": {
        joints: { hips: [90, 0, 0], spine1: [-18, 0, 0], spine2: [-18, 0, 0], chest: [-12, 0, 0], neck: [-10, 0, 0], head: [-15, 0, 0] },
        arm_l: { upper: [0.1, 0.35, 0.93], lower: [-0.35, 0.55, -0.75] },
        arm_r: { upper: [-0.1, 0.35, 0.93], lower: [0.35, 0.55, -0.75] },
        leg_l: { upper: [0.05, -1, 0], lower: [0, 0.15, -1] },
        leg_r: { upper: [-0.05, -1, 0], lower: [0, -0.45, -0.9] },
        after: { foot_l: [30, 0, 0], foot_r: [30, 0, 0] },
    },
    "Lying, hands behind head": {
        joints: { hips: [-90, 0, 0], head: [10, 0, 0] },
        arm_l: { upper: [0.85, 0.45, -0.05], lower: [-0.9, 0.2, -0.38] },
        arm_r: { upper: [-0.85, 0.45, -0.05], lower: [0.9, 0.2, -0.38] },
        leg_l: { upper: [0.05, -1, 0], lower: [0, -1, 0] },
        leg_r: { upper: [-0.05, -0.6, 0.8], lower: [0, -0.6, -0.8] },
        after: { foot_l: [30, 0, 0] },
    },
};
