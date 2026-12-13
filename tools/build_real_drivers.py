"""Turn the finished character models (3d/characters, standing, one fused mesh) into game drivers.
Run:  blender -b --python tools/build_real_drivers.py
Each driver becomes one skinned mesh with the joint names the game already animates (see tools/build_drivers.py):
hips > torso > head, torso > arm_S > forearm_S > hand_S > fingers_S, hips > leg_S > shin_S > foot_S.
The game model is a light copy (about 18,000 triangles) with its own clean texture, baked from the full model, so
no colour bleeds across the old texture seams. Joint positions are measured from the mesh (slices across the body find the arms, legs and neck). Skin weights are
painted by region with soft blends at each joint. Every bone points straight up with no rest rotation, which is
what the game's IK expects. Blender axes: +X = character's left, -Y = front, +Z = up.
"""
import bpy, os, json, struct, math, tempfile
import numpy as np
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.normpath(os.path.join(HERE, "..", ".."))
OUT = os.path.normpath(os.path.join(HERE, "..", "assets", "models"))
CHARS = [
    dict(id="bomber", src=os.path.join(ROOT, "3d", "characters", "starter-01-bomber", "hq-pass", "bomber-hq-v3.glb")),      # free local model: keeps her real face
    dict(id="masked", src=os.path.join(ROOT, "3d", "characters", "starter-03-masked", "tripo-h31", "masked-tripo-h31.glb")),  # Tripo H3.1: the better mask
]
TRIS, TEX = 18000, 2048


CELL = 0.005


def raster(P, tris):
    """Front view of the body as a filled grid (5 mm cells), from points sampled across every triangle."""
    k = max(1, min(30, 1500000 // len(tris))); rng = np.random.default_rng(1); a, b, c = P[tris[:, 0]], P[tris[:, 1]], P[tris[:, 2]]
    u, v = rng.random((len(tris), k, 1)), rng.random((len(tris), k, 1)); f = (u + v) > 1; u, v = np.where(f, 1 - u, u), np.where(f, 1 - v, v)
    S = np.vstack([P, (a[:, None] + u * (b - a)[:, None] + v * (c - a)[:, None]).reshape(-1, 3)])
    col = np.clip(((S[:, 0] + 0.6) / CELL).astype(int), 0, 239); row = np.clip((S[:, 2] / CELL).astype(int), 0, 399)
    G = np.zeros((400, 240), bool); G[row, col] = True
    Y0 = np.full((400, 240), 9.0); Y1 = np.full((400, 240), -9.0); np.minimum.at(Y0, (row, col), S[:, 1]); np.maximum.at(Y1, (row, col), S[:, 1])
    return G, Y0, Y1


def measure(P, tris):
    H = float(P[:, 2].max()); s = H / 1.7; G, Y0, Y1 = raster(P, tris)

    def runs(z):   # filled stretches across the body at height z; a gap is two or more empty cells
        r = int(z / CELL); cols = np.nonzero(G[r])[0]
        if len(cols) == 0: return []
        out = []
        for part in np.split(cols, np.where(np.diff(cols) > 2)[0] + 1):
            if len(part) < 2: continue
            x0, x1 = part[0] * CELL - 0.6, (part[-1] + 1) * CELL - 0.6
            out.append(dict(x0=x0, x1=x1, cx=(x0 + x1) / 2, cy=float(Y0[r, part].min() + Y1[r, part].max()) / 2))
        return out

    arm = {}
    for z in np.arange(0.33 * H, 0.84 * H, CELL):
        rr = runs(z)
        if len(rr) >= 3:
            L, R = rr[-1], rr[0]
            if L["cx"] > 0.16 * s and R["cx"] < -0.16 * s and L["x1"] - L["x0"] < 0.20 * s and R["x1"] - R["x0"] < 0.20 * s:
                arm[round(float(z), 4)] = (L, R, (rr[-2]["x1"] + L["x0"]) / 2, (rr[1]["x0"] + R["x1"]) / 2)
    zs = sorted(arm); groups, cur = [], [zs[0]]
    for a, b in zip(zs, zs[1:]):
        if b - a < 0.05: cur.append(b)
        else: groups.append(cur); cur = [b]
    groups.append(cur); print('ARMROWS', [(round(g[0], 3), round(g[-1], 3)) for g in groups])
    zs = [q for g in groups if len(g) >= 3 for q in g]; low, top = zs[0], zs[-1]
    tip = low if low < 0.44 * H else 0.40 * H          # hands resting on the thighs: guess the fingertips
    at = lambda z: arm[min(zs, key=lambda q: abs(q - z))]
    sh_z = min(max(top + 0.12 * s, 0.76 * H), 0.80 * H); wr_z = tip + 0.17 * s; kn_z = tip + 0.09 * s; el_z = wr_z + 0.47 * (sh_z - wr_z)
    # Above the cuffs the sleeves sit against the jacket, so there is no gap to find. There the arm is taken as the
    # outer strip of the outline, one sleeve wide.
    D = 0.115 * s
    def outer(z): rr = runs(z); return rr[-1]["x1"], -rr[0]["x0"]
    def ycen(z, xa, xb):
        r = int(z / CELL); c0, c1 = sorted((int((xa + 0.6) / CELL), int((xb + 0.6) / CELL))); c = np.arange(c0, c1 + 1); c = c[G[r, c]]
        return float(Y0[r, c].min() + Y1[r, c].max()) / 2 if len(c) else 0.0
    z0 = tip - 0.04; rows = np.arange(z0, sh_z + 0.12 * s, CELL); bL, bR, hw = [], [], []
    for z in rows:
        L, R, gl, gr = at(z); oL, oR = outer(z); t = min(1.0, max(0.0, (z - top) / 0.06))
        bL.append(gl + (oL - D - gl) * t); bR.append(-gr + (oR - D + gr) * t); hw.append(0.006 + 0.014 * t)
    def central(z): return [i for i in runs(z) if abs(i["cx"]) < 0.16 * s]
    crotch, mid = 0.40 * H, 0.0
    for z in np.arange(0.30 * H, 0.56 * H, CELL):
        c = central(z)
        if len(c) >= 2: crotch, mid = float(z), (c[0]["x1"] + c[-1]["x0"]) / 2
    def legs(z):
        c = runs(z)
        if len(c) >= 2: return c[-1], c[0]
        i = c[0]; w = (i["x1"] - i["x0"]) / 4
        return dict(cx=i["cx"] + w, cy=i["cy"]), dict(cx=i["cx"] - w, cy=i["cy"])
    hip_z, knee_z, ank_z = 0.525 * H, 0.285 * H, 0.06 * H
    cy = max(central(hip_z) or runs(hip_z), key=lambda i: i["x1"] - i["x0"])["cy"]
    best = (1e9, 0.86 * H, cy)
    for z in np.arange(0.83 * H, 0.90 * H, CELL):
        c = [i for i in runs(z) if i["x0"] < 0 < i["x1"]]
        if c and c[0]["x1"] - c[0]["x0"] < best[0]: best = (c[0]["x1"] - c[0]["x0"], float(z), c[0]["cy"])
    neck_z, neck_y = best[1], best[2]
    J = {"hips": (0, cy, hip_z + 0.02), "torso": (0, cy, hip_z + 0.10), "head": (0, neck_y, neck_z)}
    for side, k, sg in (("L", 0, 1), ("R", 1, -1)):
        a_wr, a_kn = at(wr_z)[k], at(kn_z)[k]
        for name, z in (("arm_", sh_z), ("forearm_", el_z)):
            if z <= top: i = at(z)[k]; J[name + side] = (i["cx"], i["cy"], z)
            else: o = outer(z)[k]; J[name + side] = (sg * (o - D / 2), ycen(z, sg * (o - D), sg * o), z)
        J["hand_" + side] = (a_wr["cx"], a_wr["cy"], wr_z); J["fingers_" + side] = (a_kn["cx"], a_kn["cy"], kn_z)
        kn, an = legs(knee_z)[k], legs(ank_z)[k]
        J["leg_" + side] = (mid + (kn["cx"] - mid) * 0.85, cy, hip_z); J["shin_" + side] = (kn["cx"], kn["cy"], knee_z)
        J["foot_" + side] = (an["cx"], an["cy"] + 0.03 * s, ank_z)
    aux = dict(z0=z0, bL=np.array(bL), bR=np.array(bR), hw=np.array(hw), low=low, tip=tip, top=top,
               sh_z=sh_z, el_z=el_z, wr_z=wr_z, kn_z=kn_z, crotch=crotch, mid=mid, hip_z=hip_z, knee_z=knee_z, ank_z=ank_z, neck_z=neck_z, s=s)
    return H, {k: tuple(round(float(c), 4) for c in v) for k, v in J.items()}, aux


BONES = [("hips", None), ("torso", "hips"), ("head", "torso")]
for S in ("L", "R"):
    BONES += [("arm_" + S, "torso"), ("forearm_" + S, "arm_" + S), ("hand_" + S, "forearm_" + S), ("fingers_" + S, "hand_" + S),
              ("leg_" + S, "hips"), ("shin_" + S, "leg_" + S), ("foot_" + S, "shin_" + S)]


def paint(P, J, A):
    """Skin weights by body region. sm(a, b, v) runs 0 at a to 1 at b."""
    x, y, z = P.T; s = A["s"]; W = {}
    def sm(a, b, v): t = np.clip((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
    idx = np.clip(np.round((z - A["z0"]) / CELL).astype(int), 0, len(A["hw"]) - 1); band = (z >= A["tip"] - 0.03).astype(float)
    arm = {}
    for S, sg, b in (("L", 1, A["bL"]), ("R", -1, A["bR"])):
        sz = A["sh_z"]
        a = sm(b[idx] - A["hw"][idx], b[idx] + A["hw"][idx], sg * x) * band * sm(sz + 0.09 * s, sz + 0.01 * s, z)
        arm[S] = a
        tf, th, tg = sm(A["el_z"] + 0.04, A["el_z"] - 0.04, z), sm(A["wr_z"] + 0.025, A["wr_z"] - 0.025, z), sm(A["kn_z"] + 0.015, A["kn_z"] - 0.015, z)
        W["arm_" + S] = a * (1 - tf); W["forearm_" + S] = a * tf * (1 - th); W["hand_" + S] = a * th * (1 - tg); W["fingers_" + S] = a * tg
    body = np.clip(1 - arm["L"] - arm["R"], 0, 1)
    lz = sm(A["hip_z"] + 0.05 * s, A["hip_z"] - 0.07 * s, z); wd = np.where(z > A["crotch"], 0.03, 0.004)
    sL = np.clip((x - (A["mid"] - wd)) / (2 * wd), 0, 1)
    ts, tf = sm(A["knee_z"] + 0.05, A["knee_z"] - 0.05, z), sm(A["ank_z"] + 0.03, A["ank_z"] - 0.03, z)
    for S, side in (("L", sL), ("R", 1 - sL)):
        leg = body * lz * side
        W["leg_" + S] = leg * (1 - ts); W["shin_" + S] = leg * ts * (1 - tf); W["foot_" + S] = leg * tf
    rest = body * (1 - lz); tz = J["torso"][2]
    tt, thd = sm(tz - 0.06, tz + 0.06, z), sm(A["neck_z"] - 0.03, A["neck_z"] + 0.03, z)
    W["hips"] = rest * (1 - tt); W["torso"] = rest * tt * (1 - thd); W["head"] = rest * thd
    return W


def build(spec):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=spec["src"], merge_vertices=True)
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    for o in list(bpy.context.scene.objects):
        if o.type != "MESH": bpy.data.objects.remove(o)
    bpy.ops.object.select_all(action="DESELECT")
    for o in meshes: o.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    if len(meshes) > 1: bpy.ops.object.join()
    hi = bpy.context.view_layer.objects.active; hi.name = "full_model"
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    hi.data.calc_loop_triangles(); n0 = len(hi.data.loop_triangles)
    H, J, A = measure(np.array([v.co[:] for v in hi.data.vertices]), np.array([t.vertices[:] for t in hi.data.loop_triangles]))   # on the full model
    # light copy for the game
    ob = hi.copy(); ob.data = hi.data.copy(); ob.name = "driver_mesh"; bpy.context.scene.collection.objects.link(ob)
    bpy.ops.object.select_all(action="DESELECT"); ob.select_set(True); bpy.context.view_layer.objects.active = ob
    m = ob.modifiers.new("dec", "DECIMATE"); m.ratio = TRIS / n0; bpy.ops.object.modifier_apply(modifier=m.name)
    me = ob.data
    for p in me.polygons: p.use_smooth = True
    # fresh UVs and a texture baked from the full model
    while me.uv_layers: me.uv_layers.remove(me.uv_layers[0])
    bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.002); bpy.ops.object.mode_set(mode="OBJECT")
    img = bpy.data.images.new(spec["id"] + "_color", TEX, TEX, alpha=False)
    mat = bpy.data.materials.new("driver_" + spec["id"]); mat.use_nodes = True; nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED"); tex = nt.nodes.new("ShaderNodeTexImage"); tex.image = img
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"]); bsdf.inputs["Metallic"].default_value = 0.0; bsdf.inputs["Roughness"].default_value = 0.85
    me.materials.clear(); me.materials.append(mat); nt.nodes.active = tex
    sc = bpy.context.scene; sc.render.engine = "CYCLES"; sc.cycles.device = "CPU"; sc.cycles.samples = 4
    bpy.ops.object.select_all(action="DESELECT"); hi.select_set(True); ob.select_set(True); bpy.context.view_layer.objects.active = ob
    bpy.ops.object.bake(type="DIFFUSE", pass_filter={"COLOR"}, use_selected_to_active=True, cage_extrusion=0.008, max_ray_distance=0.03, margin=8)
    png = os.path.join(tempfile.gettempdir(), spec["id"] + "_color.png"); img.filepath_raw = png; img.file_format = "PNG"; img.save()
    bpy.data.objects.remove(hi)
    P = np.array([v.co[:] for v in me.vertices]); W = paint(P, J, A)
    names = [b[0] for b in BONES]; M = np.stack([W[b] for b in names], 1)
    M[M < 0.02] = 0; keep = np.argsort(-M, 1)[:, 4:]; np.put_along_axis(M, keep, 0, 1)
    tot = M.sum(1); bad = tot < 1e-4; M[bad, names.index("hips")] = 1; M /= M.sum(1)[:, None]
    for j, b in enumerate(names):
        vg = ob.vertex_groups.new(name=b)
        for i in np.nonzero(M[:, j])[0]: vg.add([int(i)], float(M[i, j]), "REPLACE")
    arm = bpy.data.armatures.new("driver"); rig = bpy.data.objects.new("driver", arm); bpy.context.scene.collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig; bpy.ops.object.mode_set(mode="EDIT")
    for bn, parent in BONES:
        eb = arm.edit_bones.new(bn); eb.head = Vector(J[bn]); eb.tail = eb.head + Vector((0, 0, 0.06)); eb.roll = 0
        if parent: eb.parent = arm.edit_bones[parent]; eb.use_connect = False
    bpy.ops.object.mode_set(mode="OBJECT")
    ob.parent = rig; mod = ob.modifiers.new("skin", "ARMATURE"); mod.object = rig
    path = os.path.join(OUT, f"driver_{spec['id']}.glb")
    bpy.ops.object.select_all(action="DESELECT"); ob.select_set(True); rig.select_set(True)
    kw = dict(filepath=path, export_format="GLB", export_image_format="JPEG", export_skins=True, export_animations=False, export_apply=False, use_selection=True)
    try: bpy.ops.export_scene.gltf(export_image_quality=85, **kw)
    except TypeError: bpy.ops.export_scene.gltf(**kw)
    b = open(path, "rb").read(); g = json.loads(b[20:20 + struct.unpack("<I", b[12:16])[0]])
    rot = [n["name"] for n in g["nodes"] if "rotation" in n and max(abs(q) for q in n["rotation"][:3]) > 1e-3]
    me.calc_loop_triangles()
    print("REALDRIVER", spec["id"], "H", round(H, 3), "tris", n0, "->", len(me.loop_triangles), "unweighted", int(bad.sum()), "bytes", len(b), "rotated_nodes", rot)
    print("MEASURE", spec["id"], {k: round(float(v), 3) for k, v in A.items() if not isinstance(v, np.ndarray)})
    print("JOINTS", spec["id"], json.dumps(J))


for c in CHARS:
    build(c)
