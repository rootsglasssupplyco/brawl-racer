"""Build the three starter drivers as GLBs, all from code. Proxy models in a chunky toy style;
the look target is art/style/character-style-ref.png.
Run:  blender -b --python tools/build_drivers.py
Blender axes: +X = character's left, -Y = front, +Z = up. Rest pose is standing, arms down.
Node contract (same for every driver, used by js/view/kartview.js):
  driver > hips > torso > head
                  torso > arm_L > forearm_L > hand_L   (and _R)
           hips > leg_L > shin_L > foot_L              (and _R)
Limb segments hang straight down from their joint, so the game can aim them with simple IK.
"""
import bpy, sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bl_common
from bl_common import *

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "assets", "models")
HIPS, TORSO, HEAD = (0, 0, 0.90), (0, 0, 0.96), (0, 0, 1.44)
SH_X, SH_Z, ELBOW_Z, WRIST_Z = 0.245, 1.35, 1.08, 0.84
HIP_X, HIP_Z, KNEE_Z, ANKLE_Z = 0.095, 0.88, 0.48, 0.10
HC = 1.585  # head centre height


def build(spec):
    reset(); bl_common._mats.clear()
    M = {k: mat(spec["id"] + "_" + k, *v) if isinstance(v, tuple) else mat(spec["id"] + "_" + k, v) for k, v in spec["colors"].items()}
    skin, top, pants, shoes, hands = M["skin"], M["top"], M["pants"], M["shoes"], M["hands"]
    root = empty("driver", (0, 0, 0))
    hips = empty("hips", HIPS, root)
    torso = empty("torso", TORSO, hips, HIPS)
    head = empty("head", HEAD, torso, TORSO)

    attach(box("pelvis", (0.36, 0.25, 0.23), (0, 0, 0.90), pants, 0.07, segs=2, subsurf=1), hips, HIPS)

    tp = [box("chest", (0.43, 0.28, 0.48), (0, 0, 1.17), top, 0.10, segs=2, subsurf=1),
          box("yoke", (0.52, 0.25, 0.15), (0, 0, 1.33), top, 0.06, segs=2, subsurf=1),
          cyl("neck", 0.052, 0.10, (0, 0, 1.42), skin, verts=14)]
    tp += spec["torso"](M)
    attach(join(tp, "torso_mesh"), torso, TORSO)

    hp = [ball("skull", 0.15, (0, 0, HC), M.get("headskin", skin), scale=(1, 1.02, 1.12))]
    hp += spec["head"](M)
    attach(join(hp, "head_mesh"), head, HEAD)

    for side, sx in (("L", 1), ("R", -1)):
        sh = (sx * SH_X, 0, SH_Z); el = (sx * SH_X, 0, ELBOW_Z); wr = (sx * SH_X, 0, WRIST_Z)
        arm = empty("arm_" + side, sh, torso, TORSO)
        fore = empty("forearm_" + side, el, arm, sh)
        hand = empty("hand_" + side, wr, fore, el)
        up = [limb("upper", 0.072, 0.062, SH_Z - ELBOW_Z + 0.03, (sh[0], 0, SH_Z + 0.015), M["sleeve"])]
        if spec.get("short_sleeve"):
            up = [limb("sleeve", 0.078, 0.074, 0.17, (sh[0], 0, SH_Z + 0.02), top),
                  limb("upper", 0.056, 0.05, SH_Z - ELBOW_Z - 0.10, (sh[0], 0, SH_Z - 0.12), skin)]
        attach(join(up, "arm_mesh_" + side), arm, sh)
        lo = [limb("fore", 0.06, 0.05, ELBOW_Z - WRIST_Z + 0.03, (el[0], 0, ELBOW_Z + 0.015), M["sleeve"] if not spec.get("short_sleeve") else skin)]
        if "cuff" in M:
            lo.append(cyl("cuff", 0.058, 0.05, (el[0], 0, WRIST_Z + 0.03), M["cuff"], verts=14, bevel=0.01))
        attach(join(lo, "forearm_mesh_" + side), fore, el)
        attach(ball("hand_mesh_" + side, 0.052, (wr[0], -0.005, WRIST_Z - 0.04), hands, scale=(0.75, 1.0, 1.25)), hand, wr)

        hj = (sx * HIP_X, 0, HIP_Z); kn = (sx * HIP_X, 0, KNEE_Z); an = (sx * HIP_X, 0, ANKLE_Z)
        leg = empty("leg_" + side, hj, hips, HIPS)
        shin = empty("shin_" + side, kn, leg, hj)
        foot = empty("foot_" + side, an, shin, kn)
        th = [limb("thigh", spec.get("thigh_r", 0.098), spec.get("thigh_r", 0.098) - 0.012, HIP_Z - KNEE_Z + 0.04, (hj[0], 0, HIP_Z + 0.02), pants)]
        th += spec.get("thigh", lambda M, sx: [])(M, sx)
        attach(join(th, "leg_mesh_" + side), leg, hj)
        attach(limb("shin_mesh_" + side, spec.get("thigh_r", 0.098) - 0.014, spec.get("thigh_r", 0.098) - 0.024, KNEE_Z - ANKLE_Z + 0.05, (kn[0], 0, KNEE_Z + 0.02), pants), shin, kn)
        ft = [box("shoe", (0.125, 0.29, 0.115), (an[0], -0.055, 0.055), shoes, 0.04, segs=2, subsurf=1)]
        if "sole" in M:
            ft.append(box("sole", (0.12, 0.275, 0.03), (an[0], -0.055, 0.015), M["sole"], 0.01))
        attach(join(ft, "foot_mesh_" + side), foot, an)

    path = os.path.abspath(os.path.join(OUT, f"driver_{spec['id']}.glb"))
    export_glb(path)
    print("TRIS", spec["id"], sum(len(o.data.polygons) for o in bpy.data.objects if o.type == "MESH"))


def eyes(M, y=-0.148, z=HC + 0.012, dx=0.056):
    return [ball("eye", 0.021, (sx * dx, y, z), M["eye"], scale=(1, 0.5, 1.25), segs=12) for sx in (-1, 1)] + \
           [box("brow", (0.05, 0.012, 0.012), (sx * dx, y - 0.004, z + 0.045), M["brow"], 0.004, rot=(0, sx * 0.12, 0)) for sx in (-1, 1)] + \
           [ball("nose", 0.016, (0, y - 0.006, z - 0.03), M["skin"], scale=(0.9, 1, 1), segs=10)]


# --- Remi: blonde bob, green bomber jacket, grey cargo pants, white chunky sneakers
def remi_head(M):
    h = M["hair"]
    return eyes(M) + [
        ball("hairtop", 0.166, (0, 0.03, HC + 0.03), h, scale=(1.02, 1.0, 1.05)),
        box("fringe", (0.27, 0.07, 0.085), (0, -0.122, HC + 0.105), h, 0.03, rot=(math.radians(18), 0, 0), segs=2, subsurf=1),
    ] + [box("lock", (0.07, 0.21, 0.27), (sx * 0.14, 0.0, HC - 0.06), h, 0.03, segs=2, subsurf=1) for sx in (-1, 1)] + \
        [box("backhair", (0.30, 0.09, 0.29), (0, 0.13, HC - 0.06), h, 0.035, segs=2, subsurf=1)]


def remi_torso(M):
    return [box("hem", (0.445, 0.295, 0.08), (0, 0, 0.965), M["cuff"], 0.03, segs=2, subsurf=1),
            torus("collar", 0.085, 0.032, (0, 0.005, 1.405), M["cuff"], major=18, minor=8),
            box("tank", (0.10, 0.02, 0.34), (0, -0.136, 1.19), M["under"], 0.006),
            box("pocket", (0.07, 0.02, 0.10), (0.262, 0, 1.24), M["cuff"], 0.006)]


def cargo(M, sx):
    return [box("cargo", (0.05, 0.14, 0.14), (sx * (HIP_X + 0.085), 0, 0.66), M["pants"], 0.02, segs=2, subsurf=1)]


# --- Dax: rust beanie over curly red hair, olive tee, baggy black jeans, tan skate shoes
def dax_head(M):
    curls = [ball("curl", 0.036, (math.sin(a) * 0.148, math.cos(a) * 0.148 + 0.01, HC + 0.0 + (0.012 if i % 2 else -0.012)), M["hair"], segs=10)
             for i, a in enumerate([math.radians(d) for d in (-110, -78, -45, -15, 15, 45, 78, 110, 145, -145, 180)])]
    return eyes(M) + curls + [
        ball("beanie", 0.162, (0, 0.012, HC + 0.055), M["hat"], scale=(1, 1, 0.95)),
        torus("beaniecuff", 0.148, 0.034, (0, 0.012, HC + 0.055), M["hat2"], major=22, minor=8),
    ]


def dax_torso(M):
    return [box("teehem", (0.45, 0.30, 0.12), (0, 0, 0.95), M["top"], 0.04, segs=2, subsurf=1),
            torus("collar", 0.068, 0.014, (0, -0.005, 1.395), M["top2"], major=16, minor=6)]


# --- Zero: blank white mask, lime bucket hat, lime tracksuit, white gloves
def zero_head(M):
    return [ball("mask", 0.128, (0, -0.075, HC - 0.005), M["mask"], scale=(0.92, 0.62, 1.18)),
            box("line", (0.19, 0.012, 0.014), (0, -0.153, HC + 0.02), M["eye"], 0.004),
            cyl("crown", 0.158, 0.12, (0, 0.005, HC + 0.135), M["hat"], verts=24, r2=0.138, bevel=0.03),
            cyl("brim", 0.255, 0.065, (0, 0.005, HC + 0.075), M["hat"], verts=28, r2=0.16, bevel=0.012)]


def zero_torso(M):
    return [box("hem", (0.445, 0.295, 0.08), (0, 0, 0.965), M["top2"], 0.03, segs=2, subsurf=1),
            cyl("collar", 0.085, 0.09, (0, 0.005, 1.42), M["top"], verts=18, bevel=0.02),
            box("zip", (0.012, 0.012, 0.38), (0, -0.14, 1.19), M["top2"], 0.003)]


SPECS = [
    dict(id="bomber", torso=remi_torso, head=remi_head, thigh=cargo, colors=dict(
        skin="#e9bd9f", top="#3f7d4e", sleeve="#3f7d4e", cuff="#2c5a39", under="#3a3d42", pants="#8b8f94", shoes="#f1f1ee",
        sole="#d8d8d2", hands="#262628", hair="#ead9a4", eye="#1d1a18", brow="#7a6843")),
    dict(id="skater", torso=dax_torso, head=dax_head, short_sleeve=True, thigh_r=0.106, colors=dict(
        skin="#f0c8ad", top="#6b7f45", top2="#566838", sleeve="#6b7f45", pants="#1e1f22", shoes="#b08d5e", sole="#e6dcc4",
        hands="#f0c8ad", hair="#c4562b", hat="#b5482a", hat2="#9c3c22", eye="#1d1a18", brow="#a3502c")),
    dict(id="masked", torso=zero_torso, head=zero_head, colors=dict(
        skin="#141416", headskin="#141416", top="#8fd13f", top2="#6fae2c", sleeve="#8fd13f", cuff="#6fae2c", pants="#8fd13f",
        shoes="#9a9da1", sole="#f1f1ee", hands="#f4f2ee", mask="#f4f2ee", hat="#8fd13f", eye="#111111")),
]
for s in SPECS:
    build(s)
