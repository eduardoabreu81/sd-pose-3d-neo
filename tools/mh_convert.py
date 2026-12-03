"""Convert MakeHuman's base mesh, skin weights and body targets (all CC0) into pose3d/mh/body.json + body.bin.

    python tools/mh_convert.py <makehuman>/makehuman pose3d/mh

<makehuman>/makehuman is the folder of a MakeHuman 1.x checkout that holds data/ (only the files listed below are read).
The skin weights are mapped from MakeHuman's 163 bones onto the panel's bones (pose3d/rig.js).

body.bin, little endian, in this order:
    positions   float32 x3 per vertex: the body's vertices, then the joint helper vertices (decimeters, as MakeHuman)
    index       uint16 x3 per triangle (body vertices only)
    skin bones  uint8 x4 per body vertex: indices into body.json "bones"
    skin weights uint8 x4 per body vertex, summing to 255
    targets     per target: uint16 vertex indices, then int16 x3 offsets in units of 2e-4 dm
"""
import json
import os
import struct
import sys

SRC, OUT = sys.argv[1], sys.argv[2]
DATA = os.path.join(SRC, "data")

# MakeHuman bone -> the panel's bone (a list of [bone, share] where a bone is split)
FINGER = {1: "thumb", 2: "index", 3: "middle", 4: "ring", 5: "pinky"}


def our_bone(mh):
    if mh.endswith((".L", ".R")):
        base, side = mh[:-2], "l" if mh.endswith(".L") else "r"
    else:
        base, side = mh, None
    if base in ("root", "spine05", "spine04", "pelvis"):
        return [["hips", 1]]
    if base == "spine03":
        return [["spine1", 1]]
    if base == "spine02":
        return [["spine2", 1]]
    if base in ("spine01", "breast"):
        return [["chest", 1]]
    if base in ("neck01", "neck02"):
        return [["neck", 1]]
    if base == "clavicle":
        return [[f"clavicle_{side}", 1]]
    if base == "shoulder01":
        return [[f"clavicle_{side}", 0.5], [f"upperarm_{side}", 0.5]]
    if base in ("upperarm01", "upperarm02"):
        return [[f"upperarm_{side}", 1]]
    if base in ("lowerarm01", "lowerarm02"):
        return [[f"forearm_{side}", 1]]
    if base == "wrist" or base.startswith("metacarpal"):
        return [[f"hand_{side}", 1]]
    if base.startswith("finger"):
        f, seg = base[6:].split("-")
        return [[f"{FINGER[int(f)]}{seg}_{side}", 1]]
    if base in ("upperleg01", "upperleg02"):
        return [[f"thigh_{side}", 1]]
    if base in ("lowerleg01", "lowerleg02"):
        return [[f"shin_{side}", 1]]
    if base == "foot" or base.startswith("toe"):
        return [[f"foot_{side}", 1]]
    return [["head", 1]]  # neck03, the head and the face


# where the panel's joints sit: a MakeHuman joint (mean of its helper vertices)
JOINTS = {
    "hips": "spine05____head", "spine1": "spine03____head", "spine2": "spine02____head", "chest": "spine01____head",
    "neck": "neck01____head", "head": "neck03____head", "head_top": "head____tail",
    "eye_l": "eye.L____head", "eye_r": "eye.R____head",
}
for s, S in (("l", "L"), ("r", "R")):
    JOINTS.update({
        f"clavicle_{s}": f"clavicle.{S}____head", f"upperarm_{s}": f"upperarm01.{S}____head",
        f"forearm_{s}": f"lowerarm01.{S}____head", f"hand_{s}": f"wrist.{S}____head",
        f"thigh_{s}": f"upperleg01.{S}____head", f"shin_{s}": f"lowerleg01.{S}____head",
        f"foot_{s}": f"foot.{S}____head", f"toe_{s}": f"toe3-1.{S}____head",
    })
    for n, f in FINGER.items():
        for seg in (1, 2, 3):
            JOINTS[f"{f}{seg}_{s}"] = f"finger{n}-{seg}.{S}____head"
        JOINTS[f"{f}_tip_{s}"] = f"finger{n}-3.{S}____tail"

TARGETS = ["macrodetails/caucasian-%s-%s" % (g, a) for g in ("female", "male") for a in ("young", "child")]
# the weight slider, at average muscle
TARGETS += ["macrodetails/universal-%s-%s-averagemuscle-%sweight" % (g, a, w)
            for g in ("female", "male") for a in ("young", "child") for w in ("min", "max")]

# ---- the mesh: the "body" group's faces, its vertices, then the helper vertices the joints need
verts, faces, group = [], [], None
for line in open(os.path.join(DATA, "3dobjs/base.obj")):
    if line.startswith("v "):
        verts.append([float(x) for x in line.split()[1:4]])
    elif line.startswith("g "):
        group = line.split()[1]
    elif line.startswith("f ") and group == "body":
        faces.append([int(t.split("/")[0]) - 1 for t in line.split()[1:]])
skel = json.load(open(os.path.join(DATA, "rigs/default.mhskel")))
body = sorted({i for f in faces for i in f})
helpers = sorted({i for j in JOINTS.values() for i in skel["joints"][j]} - set(body))
order = body + helpers
remap = {o: n for n, o in enumerate(order)}
tris = []
for f in faces:
    f = [remap[i] for i in f]
    for k in range(1, len(f) - 1):
        tris += [f[0], f[k], f[k + 1]]

# ---- skin weights onto the panel's bones: the 4 largest, normalized to 255
mhw = json.load(open(os.path.join(DATA, "rigs/default_weights.mhw")))["weights"]
per = [dict() for _ in body]
for mh, pairs in mhw.items():
    for bone, share in our_bone(mh):
        for vi, w in pairs:
            if vi in remap and remap[vi] < len(body):
                d = per[remap[vi]]
                d[bone] = d.get(bone, 0) + w * share
names = sorted({b for d in per for b in d})
bidx = {b: i for i, b in enumerate(names)}
skin_b, skin_w = [], []
for v, d in enumerate(per):
    top = sorted(d.items(), key=lambda kv: -kv[1])[:4] or [("hips", 1)]
    tot = sum(w for _, w in top)
    ws = [round(255 * w / tot) for _, w in top]
    ws[0] += 255 - sum(ws)
    top += [(top[0][0], 0)] * (4 - len(top))
    ws += [0] * (4 - len(ws))
    skin_b += [bidx[b] for b, _ in top]
    skin_w += ws

# ---- targets, sparse
blob = bytearray()
blob += struct.pack(f"<{len(order) * 3}f", *[c for i in order for c in verts[i]])
blob += struct.pack(f"<{len(tris)}H", *tris)
blob += bytes(skin_b) + bytes(skin_w)
tmeta = {}
for t in TARGETS:
    ids, d = [], []
    for line in open(os.path.join(DATA, "targets", t + ".target")):
        p = line.split()
        if not p or p[0].startswith("#"):
            continue
        i = int(p[0])
        if i in remap:
            ids.append(remap[i])
            for x in p[1:4]:
                q = round(float(x) * 5e3)
                assert -32768 <= q <= 32767, (t, x)
                d.append(q)
    if len(blob) % 2:
        blob += b"\0"
    tmeta[os.path.basename(t)] = {"offset": len(blob), "count": len(ids)}
    blob += struct.pack(f"<{len(ids)}H", *ids) + struct.pack(f"<{len(d)}h", *d)

manifest = {
    "source": "MakeHuman 1.x base mesh, default skeleton weights and targets (CC0 1.0, makehumancommunity.org)",
    "bodyVertices": len(body), "vertices": len(order), "triangles": len(tris) // 3,
    "bones": names,
    "joints": {k: [remap[i] for i in skel["joints"][j]] for k, j in JOINTS.items()},
    "targets": tmeta,
}
os.makedirs(OUT, exist_ok=True)
json.dump(manifest, open(os.path.join(OUT, "body.json"), "w"), separators=(",", ":"))
open(os.path.join(OUT, "body.bin"), "wb").write(blob)
print(len(body), "body vertices,", len(helpers), "helpers,", len(tris) // 3, "triangles,", len(tmeta), "targets,",
      len(blob) // 1024, "KB; bones:", ", ".join(names))
