# Shared scene kit: Cycles/Metal setup, CC0 mesh loading, materials, EXR -> graded photo + depth.
import bpy, bmesh, sys, os, math, random
import numpy as np
from mathutils import Vector, Matrix, Euler, noise
HERE=os.path.dirname(os.path.abspath(__file__)); OUT=os.path.join(HERE,'out')
HBM=os.environ['HBM']
ARGS=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
FINAL='final' in ARGS
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s=bpy.context.scene; s.render.engine='CYCLES'
    p=bpy.context.preferences.addons['cycles'].preferences
    p.compute_device_type='METAL'; p.get_devices()
    for d in p.devices: d.use=(d.type=='METAL')
    s.cycles.device='GPU'; s.cycles.use_adaptive_sampling=True
    s.cycles.samples=384 if FINAL else 40; s.cycles.adaptive_threshold=0.012 if FINAL else .08
    s.cycles.use_denoising=True; s.cycles.denoiser='OPENIMAGEDENOISE'
    s.cycles.max_bounces=10; s.cycles.glossy_bounces=6; s.cycles.transmission_bounces=10; s.cycles.sample_clamp_indirect=8
    s.cycles.caustics_reflective=False; s.cycles.caustics_refractive=False
    s.render.resolution_x=1536; s.render.resolution_y=2048; s.render.resolution_percentage=100 if FINAL else 35
    s.render.film_transparent=False
    w=bpy.data.worlds.new('w'); s.world=w; w.use_nodes=True
    bg=w.node_tree.nodes.get('Background') or w.node_tree.nodes.new('ShaderNodeBackground')
    if not w.node_tree.nodes.get('World Output'):
        o=w.node_tree.nodes.new('ShaderNodeOutputWorld'); w.node_tree.links.new(bg.outputs[0],o.inputs[0])
    bg.inputs[0].default_value=(0,0,0,1); bg.inputs[1].default_value=1
    s.view_layers[0].use_pass_z=True
    return s
def link(o): bpy.context.scene.collection.objects.link(o); return o
def active(o):
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active=o
def load(names):
    with bpy.data.libraries.load(HBM) as (src,dst): dst.objects=[n for n in names if n in src.objects]
    r=[]
    for o in dst.objects:
        link(o); o.hide_viewport=o.hide_render=False
        for m in o.modifiers:
            if m.type=='MULTIRES': m.levels=m.sculpt_levels=m.render_levels=m.total_levels
            if m.type=='SUBSURF': m.levels=m.render_levels=3
        r.append(o)
    bpy.context.view_layer.update(); return r
def bake(o,name='baked'):
    "evaluated modifiers + world transform -> plain mesh object"
    bpy.context.view_layer.update()
    dg=bpy.context.evaluated_depsgraph_get(); me=bpy.data.meshes.new_from_object(o.evaluated_get(dg))
    me.transform(o.matrix_world); n=link(bpy.data.objects.new(name,me)); return n
def join(objs):
    active(objs[0]); [o.select_set(True) for o in objs]; bpy.ops.object.join(); return objs[0]
def mod_apply(o,t,**kw):
    m=o.modifiers.new('m',t)
    for k,v in kw.items(): setattr(m,k,v)
    active(o); bpy.ops.object.modifier_apply(modifier='m'); return o
def smooth(o,on=True):
    o.data.polygons.foreach_set('use_smooth',[on]*len(o.data.polygons)); o.data.update(); return o
def head(kind='sculpting',eyes=True):
    b=f'GEO-head_{kind}_realistic'; os_=load([b]+([b+'.sclera.L',b+'.sclera.R'] if eyes else []))
    bs=[bake(o) for o in os_]
    for o in os_: bpy.data.objects.remove(o)
    h=join(bs) if len(bs)>1 else bs[0]; center(h); return h
def center(h,height=None):
    v=np.empty(len(h.data.vertices)*3); h.data.vertices.foreach_get('co',v); v=v.reshape(-1,3); lo,hi=v.min(0),v.max(0)
    v-=(lo+hi)/2
    if height: v*=height/(hi[2]-lo[2])
    h.data.vertices.foreach_set('co',v.ravel()); h.data.update(); return h
def verts(o):
    v=np.empty(len(o.data.vertices)*3); o.data.vertices.foreach_get('co',v); return v.reshape(-1,3)
def setverts(o,v): o.data.vertices.foreach_set('co',np.asarray(v).ravel()); o.data.update()
def solid(h,vox):
    "close the neck hole and voxel-remesh to a watertight solid"
    bm=bmesh.new(); bm.from_mesh(h.data); e=[x for x in bm.edges if x.is_boundary]
    if e: bmesh.ops.holes_fill(bm,edges=e,sides=0)
    bm.to_mesh(h.data); bm.free()
    mod_apply(h,'REMESH',mode='VOXEL',voxel_size=vox,use_smooth_shade=True); return h
# ---- materials
def mat(name,color=(.8,.8,.8),rough=.4,metal=0,emit=None,es=0,coat=0,trans=0,ior=1.45,sss=0,sssr=(1,.4,.2)):
    m=bpy.data.materials.new(name); m.use_nodes=True; n=m.node_tree.nodes; b=n.get('Principled BSDF')
    i=b.inputs; i['Base Color'].default_value=(*color,1); i['Roughness'].default_value=rough; i['Metallic'].default_value=metal; i['IOR'].default_value=ior
    if emit: i['Emission Color'].default_value=(*emit,1); i['Emission Strength'].default_value=es
    i['Coat Weight'].default_value=coat; i['Coat Roughness'].default_value=.04; i['Transmission Weight'].default_value=trans
    if sss: i['Subsurface Weight'].default_value=sss; i['Subsurface Radius'].default_value=sssr; i['Subsurface Scale'].default_value=.08
    return m
def emis(name,color,s):
    m=bpy.data.materials.new(name); m.use_nodes=True; t=m.node_tree; t.nodes.clear()
    e=t.nodes.new('ShaderNodeEmission'); e.inputs[0].default_value=(*color,1); e.inputs[1].default_value=s
    o=t.nodes.new('ShaderNodeOutputMaterial'); t.links.new(e.outputs[0],o.inputs[0]); return m
def bump(m,scale=8,strength=.2,detail=8,dist=.05,rough_var=0,coord='Object',kind='noise'):
    t=m.node_tree; b=t.nodes['Principled BSDF']; tc=t.nodes.new('ShaderNodeTexCoord')
    n=t.nodes.new('ShaderNodeTexNoise' if kind=='noise' else 'ShaderNodeTexVoronoi'); n.inputs['Scale'].default_value=scale
    if kind=='noise': n.inputs['Detail'].default_value=detail
    t.links.new(tc.outputs[coord],n.inputs['Vector']); bp=t.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value=strength; bp.inputs['Distance'].default_value=dist
    prev=b.inputs['Normal'].links[0].from_socket if b.inputs['Normal'].links else None
    t.links.new(n.outputs[0],bp.inputs['Height'])
    if prev: t.links.new(prev,bp.inputs['Normal'])
    t.links.new(bp.outputs[0],b.inputs['Normal'])
    if rough_var:
        mr=t.nodes.new('ShaderNodeMapRange'); r=b.inputs['Roughness'].default_value
        mr.inputs['From Min'].default_value=.3; mr.inputs['From Max'].default_value=.7; mr.inputs['To Min'].default_value=max(0,r-rough_var); mr.inputs['To Max'].default_value=min(1,r+rough_var)
        t.links.new(n.outputs[0],mr.inputs['Value']); t.links.new(mr.outputs[0],b.inputs['Roughness'])
    return m
def concrete(name='concrete',c=(.11,.115,.125),rough=.7):
    m=mat(name,c,rough); bump(m,2.2,.35,12,.08,.15); bump(m,38,.25,4,.02); return m
def setmat(o,*ms):
    o.data.materials.clear(); [o.data.materials.append(m) for m in ms]; return o
# ---- objects
def obj(name,v,f,m=None,sm=False):
    me=bpy.data.meshes.new(name); me.from_pydata([tuple(x) for x in v],[],f); me.update(); o=link(bpy.data.objects.new(name,me))
    if m: setmat(o,m)
    if sm: smooth(o)
    return o
def box(size,loc=(0,0,0),rot=(0,0,0),m=None,bevel=0):
    bpy.ops.mesh.primitive_cube_add(size=1,location=loc,rotation=rot); o=bpy.context.object; o.scale=size
    if bevel:
        bpy.ops.object.transform_apply(location=False,rotation=False); mod_apply(o,'BEVEL',width=bevel,segments=2)
    if m: setmat(o,m)
    return o
def sphere(r,loc,m=None,sub=4,scale=None):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=sub,radius=r,location=loc); o=bpy.context.object; smooth(o)
    if scale: o.scale=scale
    if m: setmat(o,m)
    return o
def torus(R,r,loc=(0,0,0),rot=(0,0,0),m=None,seg=192,ms=16):
    bpy.ops.mesh.primitive_torus_add(major_radius=R,minor_radius=r,major_segments=seg,minor_segments=ms,location=loc,rotation=rot); o=bpy.context.object; smooth(o)
    if m: setmat(o,m)
    return o
def tube(pts,r,m,res=8,cyclic=False):
    cu=bpy.data.curves.new('c','CURVE'); cu.dimensions='3D'; cu.bevel_depth=r; cu.bevel_resolution=res//2; cu.resolution_u=6
    sp=cu.splines.new('POLY'); sp.points.add(len(pts)-1); sp.use_cyclic_u=cyclic
    for i,p in enumerate(pts): sp.points[i].co=(*p,1)
    o=link(bpy.data.objects.new('tube',cu)); cu.materials.append(m); return o
def area(loc,target,size,power,color=(1,1,1),sy=None,cam_vis=False,spread=math.pi):
    l=bpy.data.lights.new('a','AREA'); l.energy=power; l.color=color; l.size=size; l.spread=spread
    if sy: l.shape='RECTANGLE'; l.size_y=sy
    o=link(bpy.data.objects.new('a',l)); o.location=loc; o.rotation_euler=(Vector(target)-Vector(loc)).to_track_quat('-Z','Y').to_euler(); o.visible_camera=cam_vis; return o
def point(loc,power,color=(1,1,1),r=.1):
    l=bpy.data.lights.new('p','POINT'); l.energy=power; l.color=color; l.shadow_soft_size=r; o=link(bpy.data.objects.new('p',l)); o.location=loc; o.visible_camera=False; return o
def camera(loc,target,lens=50,roll=0):
    c=bpy.data.cameras.new('c'); c.lens=lens; c.sensor_fit='VERTICAL'; c.sensor_height=36; c.clip_start=.01; c.clip_end=2000
    o=link(bpy.data.objects.new('c',c)); o.location=loc; q=(Vector(target)-Vector(loc)).to_track_quat('-Z','Y'); o.rotation_euler=(q@Euler((0,0,roll)).to_quaternion()).to_euler(); bpy.context.scene.camera=o; return o
def points(co,rad,m,name='pts',attr=None):
    "render-native point cloud (perfect spheres, millions are fine)"
    pc=bpy.data.pointclouds.new(name); pc.resize(len(co)); pc.attributes['position'].data.foreach_set('vector',np.asarray(co,np.float32).ravel())
    ra=pc.attributes.get('radius') or pc.attributes.new('radius','FLOAT','POINT'); ra.data.foreach_set('value',np.asarray(rad,np.float32).ravel())
    if attr is not None: a=pc.attributes.new('tone','FLOAT','POINT'); a.data.foreach_set('value',np.asarray(attr,np.float32).ravel())
    o=link(bpy.data.objects.new(name,pc)); pc.materials.append(m); return o
def shard(r,loc,m,seed,flat=.3):
    rnd=random.Random(seed); bm=bmesh.new()
    for i in range(rnd.randint(7,12)): bm.verts.new((rnd.uniform(-1,1)*r,rnd.uniform(-1,1)*r*.8,rnd.uniform(-1,1)*r*flat))
    bmesh.ops.convex_hull(bm,input=bm.verts); me=bpy.data.meshes.new('sh'); bm.to_mesh(me); bm.free()
    o=link(bpy.data.objects.new('sh',me)); o.location=loc; o.rotation_euler=[rnd.uniform(0,6.28) for _ in range(3)]; setmat(o,m); mod_apply(o,'BEVEL',width=r*.02,segments=2); return o
# ---- render + grade
def render(name,**grade):
    s=bpy.context.scene; s.render.image_settings.media_type='MULTI_LAYER_IMAGE' if hasattr(s.render.image_settings,'media_type') else s.render.image_settings.media_type
    s.render.image_settings.file_format='OPEN_EXR_MULTILAYER'; s.render.image_settings.color_depth='32'
    tag=name+('' if FINAL else '_d'); p=os.path.join(OUT,tag+'.exr'); s.render.filepath=p; s.render.use_file_extension=False
    bpy.ops.render.render(write_still=True); import grade as g; g.run(p,os.path.join(OUT,tag),**grade)
def fragment(r,loc,m,seed,R=None,th=.05,edge=None):
    "curved piece of a broken porcelain shell: irregular outline, real thickness, raw edge"
    rnd=random.Random(seed); R=R or r*2.2; n=rnd.randint(5,8); a0=rnd.random()*6.28
    ang=sorted(a0+(i+rnd.uniform(-.34,.34))/n*6.283 for i in range(n)); pts=[Vector((math.cos(a),math.sin(a)))*r*rnd.uniform(.45,1.15) for a in ang]
    out=[]
    for i in range(n):
        p,q=pts[i],pts[(i+1)%n]; k=9; d=(q-p); nn=Vector((-d.y,d.x))
        for j in range(k):
            t=j/k; w=noise.noise(Vector((seed*3.1+i*7,t*4,0)))*.10*(1-abs(2*t-1)); out.append(p.lerp(q,t)+nn*w)
    rings=9; v=[(0,0,0)]; f=[]
    N=len(out)
    for g in range(1,rings+1):
        for p in out:
            x=p*(g/rings); v.append((x.x,x.y,-(x.length_squared)/(2*R)))
    for j in range(N): f.append((0,1+j,1+(j+1)%N))
    for g in range(rings-1):
        for j in range(N): a=1+g*N+j; b=1+g*N+(j+1)%N; f.append((a,a+N,b+N,b))
    o=obj('frag',v,f,m,True); 
    if edge: o.data.materials.append(edge)
    mod_apply(o,'SOLIDIFY',thickness=r*th*2,offset=0,material_offset_rim=1 if edge else 0,use_even_offset=True); mod_apply(o,'BEVEL',width=r*.012,segments=2,limit_method='ANGLE')
    o.location=loc; o.rotation_euler=[rnd.uniform(0,6.28) for _ in range(3)]; return o
def atlens(u,v,dist):
    "world position at screen coords u,v (-1..1 = frame edge) and distance from the active camera"
    bpy.context.view_layer.update(); c=bpy.context.scene.camera; hh=dist*18/c.data.lens; return c.matrix_world@Vector((u*hh*.75,v*hh,-dist))
def cloak(h,loc,m,seed=1,rot=0):
    "hooded standing figure, folds from layered sines"
    nu,nv=220,120; v=[]; f=[]
    prof=[(0,.255),(.06,.235),(.3,.185),(.55,.160),(.70,.152),(.775,.140),(.815,.118),(.85,.088),(.885,.073),(.92,.068),(.955,.058),(.985,.034),(1,.0)]
    for j in range(nv+1):
        t=j/nv; r=np.interp(t,[p[0] for p in prof],[p[1] for p in prof]); fold=max(0,(.82-t))*.30
        for i in range(nu):
            a=i/nu*6.2832; k=1+fold*(.42*math.sin(a*9+seed+2*math.sin(t*2.2+a))+.25*math.sin(a*17+t*3+seed*2))+.05*math.sin(a*2+t*5)*(1-t)
            v.append((math.cos(a)*r*k*h*1.08,math.sin(a)*r*k*h*.8-h*.035*max(0,(t-.8)/.2),t*h))
    for j in range(nv):
        for i in range(nu): f.append((j*nu+i,j*nu+(i+1)%nu,(j+1)*nu+(i+1)%nu,(j+1)*nu+i))
    o=obj('cloak',v,f,m,True); o.location=loc; o.rotation_euler=(0,0,rot); return o
def water(m_scale=1.2,strength=.08,c=(.008,.010,.013),rough=.03,wave=None):
    m=mat('water',c,rough,coat=0,ior=1.33); bump(m,m_scale,strength,5,.06); return m
