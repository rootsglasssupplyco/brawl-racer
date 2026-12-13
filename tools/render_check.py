"""Render a GLB from a few angles for a visual check.
Run: blender -b --python tools/render_check.py -- <in.glb> <out.png> [hide=name1,name2] [dist]
"""
import bpy, sys, math, os
from mathutils import Vector

argv = sys.argv[sys.argv.index("--") + 1:]
src, out = argv[0], argv[1]
hide = argv[2].split("=")[1].split(",") if len(argv) > 2 and argv[2].startswith("hide=") else []
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
for o in list(bpy.data.objects):
    if any(o.name.startswith(h) or h in o.name for h in hide):
        o.hide_render = True
meshes = [o for o in bpy.data.objects if o.type == "MESH" and not o.hide_render]
lo = Vector((1e9,) * 3); hi = Vector((-1e9,) * 3)
for o in meshes:
    for c in o.bound_box:
        w = o.matrix_world @ Vector(c)
        lo = Vector(map(min, lo, w)); hi = Vector(map(max, hi, w))
ctr = (lo + hi) / 2; size = max((hi - lo)) or 1
sc = bpy.context.scene
sc.world = bpy.data.worlds.new("w"); sc.world.use_nodes = True
sc.world.node_tree.nodes["Background"].inputs[0].default_value = (0.32, 0.34, 0.37, 1)
sc.world.node_tree.nodes["Background"].inputs[1].default_value = 0.9
for name, rot, e in (("key", (math.radians(50), 0, math.radians(35)), 3.5), ("fill", (math.radians(60), 0, math.radians(-120)), 1.2)):
    l = bpy.data.lights.new(name, "SUN"); l.energy = e
    ob = bpy.data.objects.new(name, l); ob.rotation_euler = rot; sc.collection.objects.link(ob)
bpy.ops.mesh.primitive_plane_add(size=size * 8, location=(ctr.x, ctr.y, lo.z))
cam_d = bpy.data.cameras.new("cam"); cam_d.lens = 60
cam = bpy.data.objects.new("cam", cam_d); sc.collection.objects.link(cam); sc.camera = cam
for eng in ("BLENDER_EEVEE_NEXT", "BLENDER_EEVEE"):
    try:
        sc.render.engine = eng; break
    except Exception:
        pass
sc.render.resolution_x = 640; sc.render.resolution_y = 520; sc.render.film_transparent = False
dist = float(argv[3]) if len(argv) > 3 else size * 2.4
views = [(-35, 18), (35, 18), (145, 22), (-90, 8)]   # azimuth (0 = looking from the front, -Y), elevation
paths = []
for i, (az, el) in enumerate(views):
    a, e = math.radians(az), math.radians(el)
    pos = ctr + Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e))) * dist
    cam.location = pos
    cam.rotation_euler = (ctr - pos).to_track_quat("-Z", "Y").to_euler()
    p = out.replace(".png", f"_{i}.png"); sc.render.filepath = p; bpy.ops.render.render(write_still=True); paths.append(p)
print("RENDERED", paths)
