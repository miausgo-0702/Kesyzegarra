"""blender -b -P render.py -- <bake dir> <slug>: roster portrait and figure."""
import bpy, sys, numpy as np, math
from mathutils import Vector
src, slug = sys.argv[sys.argv.index("--")+1:][:2]; d = np.load(f"{src}/{slug}.npz"); bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
P, uv, N = d["drawn"], d["uv"], d["drawn_n"]; me = bpy.data.meshes.new("m"); F = np.arange(len(P)).reshape(-1, 3); me.from_pydata(P.tolist(), [], F.tolist()); l = me.uv_layers.new(); l.data.foreach_set("uv", uv.astype(np.float32).ravel()); me.polygons.foreach_set("use_smooth", [True]*len(F)); me.normals_split_custom_set(N.tolist())
ob = bpy.data.objects.new("m", me); sc.collection.objects.link(ob); m = bpy.data.materials.new("m"); m.use_nodes = True; nt = m.node_tree; b = nt.nodes["Principled BSDF"]; L = nt.links; me.materials.append(m)
def tex(k, raw=False): t = nt.nodes.new("ShaderNodeTexImage"); t.image = bpy.data.images.load(f"{src}/{slug}_{k}.png"); t.image.colorspace_settings.name = "Non-Color" if raw else "sRGB"; return t.outputs[0]
L.new(tex("albedo"), b.inputs["Base Color"]); s = nt.nodes.new("ShaderNodeSeparateColor"); L.new(tex("orm", True), s.inputs[0]); L.new(s.outputs[1], b.inputs["Roughness"]); q = nt.nodes.new("ShaderNodeMath"); q.operation = "MULTIPLY"; q.inputs[1].default_value = .6; L.new(s.outputs[2], q.inputs[0]); L.new(q.outputs[0], b.inputs["Metallic"])
b.inputs["Specular IOR Level"].default_value = .22; n = nt.nodes.new("ShaderNodeNormalMap"); L.new(tex("normal", True), n.inputs[1]); L.new(n.outputs[0], b.inputs["Normal"]); L.new(tex("emissive"), b.inputs["Emission Color"]); b.inputs["Emission Strength"].default_value = 1.6
w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True; w.node_tree.nodes["Background"].inputs[0].default_value = (.5, .5, .52, 1); w.node_tree.nodes["Background"].inputs[1].default_value = .6
for e, c, p, z in ((330, (1, .94, .85), (2.2, 3.4, 3.4), 1.8), (120, (.8, .88, 1), (-3, 2.4, 1.6), 2.), (300, (.92, .95, 1), (-1.6, -3., 3), 1.2), (180, (1, .8, .6), (2.6, -2.4, 2), 1.)):
    a = bpy.data.lights.new("l", "AREA"); a.energy = e*.72; a.color = c; a.size = z; o = bpy.data.objects.new("l", a); sc.collection.objects.link(o); o.location = p; o.rotation_euler = (Vector((0, 0, 1.1))-Vector(p)).to_track_quat("-Z", "Y").to_euler()
def shoot(path, eye, at, lens, size, n):
    c = bpy.data.cameras.new("c"); c.lens = lens; o = bpy.data.objects.new("c", c); sc.collection.objects.link(o); o.location = eye; o.rotation_euler = (Vector(at)-Vector(eye)).to_track_quat("-Z", "Y").to_euler(); sc.camera = o; sc.render.engine = "CYCLES"; sc.cycles.samples = n; sc.cycles.use_denoising = True
    sc.render.resolution_x, sc.render.resolution_y = size; sc.render.film_transparent = True; sc.view_settings.view_transform = "Standard"; sc.render.filepath = path; bpy.ops.render.render(write_still=True)
h = float(d["head"][2]); shoot(f"{src}/{slug}_portrait.png", (.5, 1.75, h+.06), (0, .02, h+.01), 66, (768, 768), 40); shoot(f"{src}/{slug}_full.png", (1.0, 5.2, 1.35), (0, 0, .97), 85, (900, 1300), 32)
