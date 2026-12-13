"""Build the Brawl Racer kart as a GLB, all from code.
Run:  blender -b --python tools/build_kart.py
Blender axes: +X = kart's left, -Y = front, +Z = up. Exports to glTF with +Z forward.
Node contract (used by js/view/kartview.js):
  body                         fixed parts; panel material is named "Paint"
  steer_FL / steer_FR          front wheel yaw pivots -> spin_FL / spin_FR
  spin_FL, spin_FR, spin_RL, spin_RR   wheel spin pivots; children wheel_<pos>_<street|chunky|slick>
  steering                     steering wheel pivot (turn about its local Y in three.js); children grip_L, grip_R
  bumper_<foambrick|rubberpad|doubletube|chunky>   front + rear bumper sets, show one
  socket_seat, socket_exhaust, pedal_L, pedal_R    attachment points
"""
import bpy, sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from bl_common import *

reset()
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "assets", "models", "kart.glb")

PAINT = mat("Paint", "#1f8a8a", 0.35)
FRAME = mat("Frame", "#3a3d42", 0.4, 0.8)
DARK = mat("Dark", "#17181a", 0.7)
RUBBER = mat("Rubber", "#0e0e0f", 0.85)
METAL = mat("Metal", "#9aa0a6", 0.3, 0.9)
ENGINE = mat("Engine", "#25272b", 0.5, 0.6)
PLATE = mat("Plate", "#f2efe6", 0.5)
GOLD = mat("Gold", "#c9a23a", 0.3, 0.9)

root = empty("kart", (0, 0, 0))
parts = []

# floor pan and frame rails
parts.append(box("pan", (0.60, 1.30, 0.03), (0, -0.12, 0.115), DARK, 0.01))
for sx in (-1, 1):
    parts.append(tube("rail", [(sx * 0.31, -0.88, 0.13), (sx * 0.33, -0.3, 0.12), (sx * 0.33, 0.45, 0.13), (sx * 0.27, 0.80, 0.17)], 0.024, FRAME))
    parts.append(tube("nerf", [(sx * 0.33, -0.38, 0.14), (sx * 0.52, -0.33, 0.16), (sx * 0.58, -0.22, 0.17), (sx * 0.58, 0.16, 0.17), (sx * 0.52, 0.27, 0.16), (sx * 0.33, 0.32, 0.14)], 0.022, FRAME, smooth_path=False))
    parts.append(box("pod", (0.17, 0.50, 0.15), (sx * 0.46, -0.04, 0.215), PAINT, 0.045, segs=4))
parts.append(tube("frontbar", [(-0.31, -0.88, 0.13), (0, -0.93, 0.13), (0.31, -0.88, 0.13)], 0.024, FRAME))
parts.append(tube("rearbar", [(-0.27, 0.80, 0.17), (0, 0.84, 0.17), (0.27, 0.80, 0.17)], 0.024, FRAME))

# nose fairing and number plate
parts.append(box("nose", (0.36, 0.34, 0.20), (0, -0.74, 0.25), PAINT, 0.06, rot=(math.radians(-22), 0, 0), segs=4))
parts.append(box("noseplate", (0.22, 0.012, 0.15), (0, -0.905, 0.265), PLATE, 0.004, rot=(math.radians(-22), 0, 0)))
parts.append(box("dash", (0.26, 0.10, 0.16), (0, -0.50, 0.33), PAINT, 0.04, rot=(math.radians(-40), 0, 0)))

# steering column
parts.append(tube("column", [(0, -0.60, 0.15), (0, -0.215, 0.555)], 0.018, FRAME, smooth_path=False))
# front axle beam and rear axle
parts.append(cyl("faxle", 0.02, 0.98, (0, -0.62, 0.17), FRAME, rot=(0, math.radians(90), 0)))
parts.append(cyl("raxle", 0.024, 1.02, (0, 0.55, 0.19), METAL, rot=(0, math.radians(90), 0)))
parts.append(cyl("disc", 0.085, 0.012, (0.16, 0.55, 0.19), METAL, rot=(0, math.radians(90), 0)))

# seat
parts.append(box("seatbase", (0.40, 0.40, 0.07), (0, 0.20, 0.205), PAINT, 0.03))
parts.append(box("seatback", (0.40, 0.07, 0.46), (0, 0.43, 0.42), PAINT, 0.03, rot=(math.radians(-14), 0, 0)))
for sx in (-1, 1):
    parts.append(box("bolster", (0.05, 0.36, 0.17), (sx * 0.205, 0.24, 0.29), PAINT, 0.022))
parts.append(box("seatpad", (0.30, 0.30, 0.03), (0, 0.19, 0.25), DARK, 0.012))
parts.append(box("backpad", (0.30, 0.03, 0.32), (0, 0.395, 0.43), DARK, 0.012, rot=(math.radians(-14), 0, 0)))

# roll hoop with braces
parts.append(tube("hoop", [(-0.27, 0.56, 0.14), (-0.25, 0.60, 0.78), (-0.12, 0.62, 0.99), (0.12, 0.62, 0.99), (0.25, 0.60, 0.78), (0.27, 0.56, 0.14)], 0.026, FRAME))
for sx in (-1, 1):
    parts.append(tube("brace", [(sx * 0.22, 0.61, 0.84), (sx * 0.25, 0.80, 0.19)], 0.018, FRAME, smooth_path=False))

# engine on the kart's right side (-X), exhaust to the rear
parts.append(box("block", (0.22, 0.24, 0.20), (-0.36, 0.52, 0.30), ENGINE, 0.025))
parts.append(box("fins", (0.18, 0.18, 0.10), (-0.36, 0.50, 0.44), METAL, 0.012))
parts.append(cyl("filter", 0.06, 0.12, (-0.36, 0.36, 0.40), PLATE, rot=(math.radians(90), 0, 0), bevel=0.012))
parts.append(box("tank", (0.16, 0.16, 0.09), (0.36, 0.50, 0.30), PLATE, 0.03))
parts.append(tube("pipe", [(-0.36, 0.62, 0.38), (-0.38, 0.78, 0.40), (-0.36, 0.90, 0.34)], 0.022, METAL))
parts.append(cyl("muffler", 0.05, 0.20, (-0.36, 0.93, 0.33), METAL, rot=(math.radians(100), 0, 0), bevel=0.015))

attach(join(parts, "body"), root, (0, 0, 0))

# steering wheel: node tilted to the column, wheel built in the node's local space
steer = empty("steering", (0, -0.215, 0.555), root, rot=(math.radians(-43), 0, 0))
sw = [torus("rim", 0.145, 0.019, (0, 0, 0), DARK), box("spoke", (0.27, 0.03, 0.014), (0, 0, 0), METAL, 0.004),
      box("spoke2", (0.03, 0.14, 0.014), (0, -0.07, 0), METAL, 0.004), cyl("hub", 0.035, 0.03, (0, 0, 0), PAINT, bevel=0.006)]
attach_local(join(sw, "steering_wheel"), steer)
empty("grip_L", (0.145, 0, 0), steer)
empty("grip_R", (-0.145, 0, 0), steer)

# wheels: three sets per corner
def wheel(name, r, w, kind):
    ps = [cyl("tire", r, w, (0, 0, 0), RUBBER, rot=(0, math.radians(90), 0), verts=28, bevel=min(0.045, w * 0.3), segs=4)]
    hub_m = GOLD if kind == "slick" else METAL
    ps.append(cyl("hub", r * 0.56, w * 1.02, (0, 0, 0), hub_m, rot=(0, math.radians(90), 0), verts=20, bevel=0.008))
    ps.append(cyl("cap", r * 0.2, w * 1.08, (0, 0, 0), DARK, rot=(0, math.radians(90), 0), verts=12))
    if kind == "chunky":
        for i in range(12):
            a = i / 12 * math.tau
            ps.append(box("knob", (w * 0.92, 0.05, 0.035), (0, math.cos(a) * (r + 0.008), math.sin(a) * (r + 0.008)), RUBBER, 0.008, rot=(a + math.pi / 2, 0, 0)))
    elif kind == "street":
        for sx in (-0.25, 0.25):
            ps.append(torus("groove", r + 0.002, 0.006, (sx * w, 0, 0), DARK, rot=(0, math.radians(90), 0), major=28, minor=6))
    return join(ps, name)

SIZES = {"street": (0.0, 0.0), "chunky": (0.022, 0.03), "slick": (-0.004, 0.045)}
for pos, x, y, r0, w0, front in (("FL", 0.555, -0.62, 0.165, 0.15, True), ("FR", -0.555, -0.62, 0.165, 0.15, True),
                                 ("RL", 0.545, 0.55, 0.19, 0.21, False), ("RR", -0.545, 0.55, 0.19, 0.21, False)):
    c = (x, y, r0 + 0.004)
    parent, ppos = root, (0, 0, 0)
    if front:
        parent = empty("steer_" + pos, c, root); ppos = c
    spin = empty("spin_" + pos, c, parent, ppos)
    for kind, (dr, dw) in SIZES.items():
        attach_local(wheel(f"wheel_{pos}_{kind}", r0 + dr, w0 + dw, kind), spin)

# bumper sets (front + rear), each one object
ORANGE = mat("BumpOrange", "#f2701d", 0.8); RED = mat("BumpRed", "#d93a2b", 0.8)
BLUE = mat("BumpBlue", "#2f62c9", 0.75); PURPLE = mat("BumpPurple", "#7b4fc4", 0.6)
GREY = mat("BumpGrey", "#2e3136", 0.9); LIGHT = mat("BumpLight", "#8a8f96", 0.8)
FY, RY, BZ = -1.0, 0.92, 0.19

def bset(name, fn):
    attach(join(fn(), "bumper_" + name), root, (0, 0, 0))

bset("foambrick", lambda: [box("b", (0.30, 0.17, 0.17), (x, FY - (0.02 if i == 1 else 0), BZ), m, 0.035, segs=4)
                           for i, (x, m) in enumerate(((-0.33, RED), (0, ORANGE), (0.33, RED)))]
     + [box("b", (0.30, 0.13, 0.14), (x, RY, BZ + 0.01), m, 0.03) for x, m in ((-0.17, ORANGE), (0.17, RED))]
     + [box("m", (0.70, 0.05, 0.05), (0, FY + 0.09, BZ - 0.03), FRAME, 0.01)])
bset("rubberpad", lambda: [box("b", (1.02, 0.11, 0.15), (0, FY, BZ), BLUE, 0.04, segs=4)]
     + [box("rib", (0.035, 0.125, 0.165), (x, FY, BZ), BLUE, 0.012) for x in (-0.36, -0.24, -0.12, 0, 0.12, 0.24, 0.36)]
     + [box("b", (0.62, 0.09, 0.13), (0, RY, BZ + 0.01), BLUE, 0.035)])
bset("doubletube", lambda: [tube("t", [(-0.52, FY + 0.16, z), (-0.46, FY, z), (0, FY - 0.03, z), (0.46, FY, z), (0.52, FY + 0.16, z)], 0.052, PURPLE)
                            for z in (BZ - 0.055, BZ + 0.06)]
     + [tube("t", [(-0.32, RY - 0.06, BZ + 0.01), (0, RY + 0.02, BZ + 0.01), (0.32, RY - 0.06, BZ + 0.01)], 0.05, PURPLE)]
     + [cyl("clamp", 0.062, 0.05, (x, FY - 0.012, BZ), METAL, rot=(0, 0, 0), verts=14) for x in (-0.25, 0.25)])
bset("chunky", lambda: [box("b", (1.06, 0.20, 0.21), (0, FY - 0.01, BZ + 0.005), GREY, 0.05, segs=4)]
     + [box("i", (0.20, 0.03, 0.10), (x, FY - 0.105, BZ + 0.005), LIGHT, 0.012) for x in (-0.34, 0, 0.34)]
     + [box("b", (0.66, 0.14, 0.17), (0, RY + 0.01, BZ + 0.01), GREY, 0.045)])

empty("socket_seat", (0, 0.20, 0.245), root)
empty("socket_exhaust", (-0.36, 1.04, 0.31), root)
empty("pedal_L", (0.13, -0.66, 0.20), root)
empty("pedal_R", (-0.13, -0.66, 0.20), root)

export_glb(os.path.abspath(OUT))
tris = sum(len(o.data.loop_triangles) or (o.data.calc_loop_triangles() or len(o.data.loop_triangles)) for o in bpy.data.objects if o.type == "MESH")
print("TRIS", tris, "OBJECTS", len([o for o in bpy.data.objects if o.type == "MESH"]))
