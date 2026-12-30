import bpy,sys,math
from mathutils import Vector
src,out,yaw,w,h=sys.argv[-5],sys.argv[-4],float(sys.argv[-3]),int(sys.argv[-2]),int(sys.argv[-1])
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
s=bpy.context.scene; bpy.context.view_layer.update()
dg=bpy.context.evaluated_depsgraph_get(); P=[]
for o in s.objects:
    if o.type=="MESH" and not o.name.startswith("Icosphere"):
        e=o.evaluated_get(dg); P+=[o.matrix_world@Vector(c) for c in e.bound_box]
    elif o.type=="MESH": o.hide_render=True
lo=Vector([min(p[i] for p in P) for i in range(3)]); hi=Vector([max(p[i] for p in P) for i in range(3)])
c=(lo+hi)/2; r=(hi-lo).length/2; print("BOX",lo,hi)
cam=bpy.data.cameras.new("c"); cam.lens=60; co=bpy.data.objects.new("c",cam); s.collection.objects.link(co); s.camera=co
a=math.radians(yaw); d=Vector((math.sin(a),-math.cos(a),0.28)).normalized()
co.location=c+d*r*(3.3 if w<h else 3.0); co.rotation_euler=(-d).to_track_quat("-Z","Y").to_euler()
def sun(e,v,col):
    l=bpy.data.lights.new("s","SUN"); l.energy=e; l.color=col; l.angle=.2; o=bpy.data.objects.new("s",l); s.collection.objects.link(o); o.rotation_euler=(-Vector(v)).to_track_quat("-Z","Y").to_euler()
sun(3.2,(d.x-.7*d.y,d.y+.7*d.x,1.1),(1,.95,.85)); sun(4,(-d.x,-d.y,.6),(.5,.8,1))
w_=bpy.data.worlds.new("w"); s.world=w_; w_.use_nodes=True; w_.node_tree.nodes["Background"].inputs[0].default_value=(.35,.45,.6,1); w_.node_tree.nodes["Background"].inputs[1].default_value=.7
s.render.engine="CYCLES"; s.cycles.samples=24; s.cycles.use_denoising=True; s.cycles.device="CPU"
s.render.threads_mode="FIXED"; s.render.threads=2
s.render.film_transparent=True; s.render.resolution_x=w; s.render.resolution_y=h; s.view_settings.view_transform="Standard"
s.render.filepath=out; bpy.ops.render.render(write_still=True)
