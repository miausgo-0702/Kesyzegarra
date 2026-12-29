"""Bake sunlight visibility and sky occlusion of the static arena.
blender -b -P bake_map.py -- <verdant|aram> <size> <samples> <out dir>
R = sun visibility, G = sky visibility (AO with one bounce), seen from above.
Foliage and towers cast onto the ground but never hide it from the bake camera."""
import bpy, sys, math, json, os
from mathutils import Matrix, Euler
which, size, samples, out = sys.argv[sys.argv.index("--")+1:]; size, samples = int(size), int(samples)
ROOT = os.path.abspath(os.path.dirname(__file__)+"/../..")
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
def load(path, mat=Matrix(), hide=False):
    before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=path); new = [o for o in bpy.data.objects if o not in before]
    for o in new:
        if o.parent is None: o.matrix_world = mat@o.matrix_world
        if hide or any(k in o.name.lower() for k in HIDE): o.visible_camera = False
    return new
HIDE = ("canopy", "tree", "banner", "lantern", "arch /", "ruined_arch")
# glTF (x, y, z) -> Blender (x, -z, y)
def at(x, z, y=0, yaw=0, s=(1, 1, 1)): return Matrix.Translation((x, -z, y))@Matrix.Rotation(yaw, 4, "Z")@Matrix.Diagonal((*s, 1))
if which == "verdant":
    half = 90.; W = .8; sun = (55., -45., 38.)
    load(ROOT+"/client/assets/verdant/environment.glb", at(0, 0, s=(W, W, 1))); load(ROOT+"/client/assets/verdant/foliage.glb", at(0, 0, s=(W, W, 1)), True)
    inner = 225*W/2**.5/2; hm = inner+23*W+6*W; e = hm-6*W-6*W; h, a = (-inner, -inner), (inner, inner)
    L = dict(mid=[h, a], top=[h, (-e, h[1]), (-e, e), (e, e), (a[0], e), a], bot=[h, (h[0], -e), (-e, -e), (e, -e), (e, a[1]), a])
    def sample(l, t):
        P = L[l]; D = [math.dist(p, q) for p, q in zip(P, P[1:])]; r = sum(D)*t
        for (p, q), d in zip(zip(P, P[1:]), D):
            if r <= d: return p[0]+(q[0]-p[0])*r/d, p[1]+(q[1]-p[1])*r/d
            r -= d
        return P[-1]
    for s in json.load(open(ROOT+"/shared/assets/maps/verdant.json"))["structures"]:
        if s["kind"] == "tower": x, z = sample(s["lane"], s["t"]); o = s.get("offset", [0, 0]); x += o[0]; z += o[1]; f = "watchtower"; yaw = 0
        else: x, z = h if s["team"] == "green" else a; f = "sanctuary"; yaw = math.pi/4
        load(f"{ROOT}/client/assets/verdant/{f}_{s['team']}.glb", at(x, z, .02, yaw), True)
else:
    half = 80.; sun = (55., 60., 48.); load(ROOT+"/client/src/verdant3d/aram.glb", at(0, 0))
white = bpy.data.materials.new("white"); white.use_nodes = True; b = white.node_tree.nodes["Principled BSDF"]; b.inputs["Base Color"].default_value = (.5, .5, .5, 1); b.inputs["Roughness"].default_value = 1; b.inputs["Specular IOR Level"].default_value = 0
sc.view_layers[0].material_override = white; sc.render.engine = "CYCLES"; sc.cycles.samples = samples; sc.cycles.use_denoising = True; sc.cycles.max_bounces = 2; sc.cycles.diffuse_bounces = 2
sc.render.resolution_x = sc.render.resolution_y = size; sc.view_settings.view_transform = "Raw"; sc.render.image_settings.file_format = "PNG"; sc.render.image_settings.color_mode = "BW"; sc.render.image_settings.color_depth = "16"
cam = bpy.data.cameras.new("top"); cam.type = "ORTHO"; cam.ortho_scale = half*2; cam.clip_end = 500; c = bpy.data.objects.new("top", cam); c.location = (0, 0, 200); sc.collection.objects.link(c); sc.camera = c
w = bpy.data.worlds.new("sky"); sc.world = w; w.use_nodes = True; bg = w.node_tree.nodes["Background"]
pitch, yaw, adj = sun; t = (pitch-10)/75; pitch -= adj*t*(1-t)
l = bpy.data.lights.new("sun", "SUN"); l.angle = math.radians(1.6); lo = bpy.data.objects.new("sun", l); sc.collection.objects.link(lo)
# Bevy: Ry(yaw) Rx(-pitch) looking down -Z; conjugated by the glTF -> Blender axis change
C = Matrix.Rotation(math.radians(90), 4, "X"); lo.matrix_world = C@(Matrix.Rotation(math.radians(yaw), 4, "Y")@Matrix.Rotation(math.radians(-pitch), 4, "X"))
def go(name, sun_e, sky):
    l.energy = sun_e; bg.inputs[0].default_value = (sky, sky, sky, 1); sc.cycles.max_bounces = 0 if sky == 0 else 2; sc.render.filepath = f"{out}/{which}_{name}.png"; bpy.ops.render.render(write_still=True)
s = math.sin(math.radians(pitch)); go("sun", math.pi/s, 0); go("sky", 0, 1.35)
