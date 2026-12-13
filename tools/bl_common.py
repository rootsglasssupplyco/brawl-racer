"""Shared helpers for the Brawl Racer Blender build scripts (run headless with blender -b --python)."""
import bpy, math
from mathutils import Vector, Matrix, Euler


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    if not bpy.context.scene.world:
        bpy.context.scene.world = bpy.data.worlds.new("World")


_mats = {}


def mat(name, hex_color, rough=0.6, metal=0.0, emit=0.0):
    if name in _mats:
        return _mats[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes.get("Principled BSDF")
    h = hex_color.lstrip("#")
    rgb = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    lin = [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in rgb]
    b.inputs["Base Color"].default_value = (*lin, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    if emit:
        b.inputs["Emission Color"].default_value = (*lin, 1)
        b.inputs["Emission Strength"].default_value = emit
    _mats[name] = m
    return m


def _finish(obj, material, bevel=0.0, segs=3, smooth=True, subsurf=0):
    """Apply modifiers and return a clean mesh object in world coordinates."""
    if bevel > 0:
        md = obj.modifiers.new("bevel", "BEVEL")
        md.width = bevel; md.segments = segs; md.limit_method = "ANGLE"; md.angle_limit = math.radians(40)
    if subsurf:
        md = obj.modifiers.new("sub", "SUBSURF"); md.levels = subsurf; md.render_levels = subsurf
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(obj.evaluated_get(dg))
    me.transform(obj.matrix_world)
    new = bpy.data.objects.new(obj.name, me)
    bpy.context.scene.collection.objects.link(new)
    bpy.data.objects.remove(obj, do_unlink=True)
    if smooth:
        for p in me.polygons:
            p.use_smooth = True
        try:
            me.set_sharp_from_angle(angle=math.radians(50))
        except Exception:
            pass
    if material:
        me.materials.append(material)
    return new


def box(name, size, loc, material, bevel=0.02, rot=(0, 0, 0), segs=3, subsurf=0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    o = bpy.context.active_object; o.name = name; o.scale = size
    return _finish(o, material, bevel, segs, subsurf=subsurf)


def cyl(name, r, depth, loc, material, rot=(0, 0, 0), verts=24, bevel=0.0, r2=None, segs=3):
    if r2 is None:
        bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=depth, location=loc, rotation=rot)
    else:
        bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r, radius2=r2, depth=depth, location=loc, rotation=rot)
    o = bpy.context.active_object; o.name = name
    return _finish(o, material, bevel, segs)


def ball(name, radius, loc, material, scale=(1, 1, 1), rot=(0, 0, 0), segs=20):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segs, ring_count=max(8, segs // 2), radius=radius, location=loc, rotation=rot)
    o = bpy.context.active_object; o.name = name; o.scale = scale
    return _finish(o, material)


def torus(name, R, r, loc, material, rot=(0, 0, 0), major=28, minor=10):
    bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, major_segments=major, minor_segments=minor, location=loc, rotation=rot)
    o = bpy.context.active_object; o.name = name
    return _finish(o, material)


def tube(name, pts, radius, material, closed=False, smooth_path=True, res=4):
    cu = bpy.data.curves.new(name, "CURVE"); cu.dimensions = "3D"
    cu.bevel_depth = radius; cu.bevel_resolution = res; cu.use_fill_caps = True
    if smooth_path:
        sp = cu.splines.new("BEZIER"); sp.bezier_points.add(len(pts) - 1)
        for bp, p in zip(sp.bezier_points, pts):
            bp.co = p; bp.handle_left_type = bp.handle_right_type = "AUTO"
        sp.resolution_u = 8
    else:
        sp = cu.splines.new("POLY"); sp.points.add(len(pts) - 1)
        for pp, p in zip(sp.points, pts):
            pp.co = (*p, 1)
    sp.use_cyclic_u = closed
    o = bpy.data.objects.new(name, cu); bpy.context.scene.collection.objects.link(o)
    return _finish(o, material)


def limb(name, r_top, r_bot, length, top, material, bevel=None):
    """Tapered rounded segment hanging down (-Z) from the point `top`."""
    loc = (top[0], top[1], top[2] - length / 2)
    return cyl(name, r_bot, length, loc, material, verts=16, r2=r_top, bevel=bevel if bevel is not None else min(r_top, r_bot) * 0.7, segs=3)


def join(objs, name):
    objs = [o for o in objs if o]
    if len(objs) == 1:
        objs[0].name = name; return objs[0]
    with bpy.context.temp_override(active_object=objs[0], selected_editable_objects=objs, selected_objects=objs):
        bpy.ops.object.join()
    objs[0].name = name; objs[0].data.name = name
    return objs[0]


def empty(name, pos, parent=None, parent_pos=(0, 0, 0), rot=(0, 0, 0)):
    e = bpy.data.objects.new(name, None); e.empty_display_size = 0.05
    bpy.context.scene.collection.objects.link(e)
    e.location = Vector(pos) - Vector(parent_pos); e.rotation_euler = rot
    if parent:
        e.parent = parent
    return e


def attach(obj, node, node_pos):
    """Parent a world-space mesh to a node sitting at node_pos (node must be unrotated)."""
    obj.data.transform(Matrix.Translation(-Vector(node_pos)))
    obj.location = (0, 0, 0); obj.parent = node
    return obj


def attach_local(obj, node):
    """Parent a mesh that was already built in the node's local space."""
    obj.location = (0, 0, 0); obj.parent = node
    return obj


def export_glb(path):
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", export_apply=True, export_yup=True,
                              export_animations=False, export_materials="EXPORT")
    print("EXPORTED", path)
