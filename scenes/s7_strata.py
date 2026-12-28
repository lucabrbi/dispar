import sys,os; sys.path.insert(0,os.path.dirname(__file__)); from kit import *
s=reset(); rnd=random.Random(8); V=Vector
sk=load(['GEO-skeletion.skull','GEO-skeletion.jaw']); bs=[bake(o) for o in sk]; print('SK',[o.name for o in sk]); [bpy.data.objects.remove(o) for o in sk]; h=join(bs) if len(bs)>1 else bs[0]
h.rotation_euler=(math.radians(4),math.radians(5),math.radians(19)); h=bake(h); [bpy.data.objects.remove(o) for o in list(bpy.data.objects) if o.name!=h.name]
center(h,3.35); mod_apply(h,'REMESH',mode='VOXEL',voxel_size=.011 if FINAL else .018,use_smooth_shade=True)
# contour plates cut square to the lens: sockets and cheekbones become nested outlines
v=verts(h); y0,y1=v[:,1].min(),v[:,1].max(); n=40; sp=(y1-y0)/n; bm=bmesh.new()
for i in range(n): bmesh.ops.create_cube(bm,size=1,matrix=Matrix.Translation((0,y0+(i+.5)*sp,0))@Matrix.Diagonal((9,sp*.34,9,1)))
me=bpy.data.meshes.new('c'); bm.to_mesh(me); bm.free(); cu=link(bpy.data.objects.new('c',me))
m=h.modifiers.new('b','BOOLEAN'); m.operation='INTERSECT'; m.object=cu; m.solver='MANIFOLD'; active(h); bpy.ops.object.modifier_apply(modifier='b'); bpy.data.objects.remove(cu)
smooth(h,False)
v=verts(h); lay=np.clip(((v[:,1]-y0)/sp).astype(int),0,n-1); v[:,1]=(v[:,1]-y0)*1.35-1.9; setverts(h,v)
def ramp(name,emit,lo=-1.9,hi=1.3):
    m=mat(name,(.8,.8,.8),.30,coat=.35); t=m.node_tree; g=t.nodes.new('ShaderNodeNewGeometry'); x=t.nodes.new('ShaderNodeSeparateXYZ'); mr=t.nodes.new('ShaderNodeMapRange'); mr.inputs['From Min'].default_value=lo; mr.inputs['From Max'].default_value=hi; r=t.nodes.new('ShaderNodeValToRGB'); e=r.color_ramp.elements
    e[0].position=0; e[0].color=(.80,.72,.60,1); e[1].position=1; e[1].color=(.30,.0015,.0015,1)
    for p,c in ((.22,(.76,.60,.46,1)),(.42,(.74,.20,.11,1)),(.62,(.66,.012,.007,1))): k=e.new(p); k.color=c
    t.links.new(g.outputs['Position'],x.inputs[0]); t.links.new(x.outputs[1],mr.inputs[0]); t.links.new(mr.outputs[0],r.inputs[0]); b=t.nodes['Principled BSDF']; t.links.new(r.outputs[0],b.inputs['Base Color']); t.links.new(r.outputs[0],b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value=emit; return m
setmat(h,ramp('strata',.05))
bone=emis('bone',(.85,.74,.60),.8); redl=emis('redl',(1,.02,.01),1.5)
X,Y,Z=1.62,2.3,2.0
for a in (-1,1):
    for b in (-1,1): tube([(a*X,b*Y,-Z),(a*X,b*Y,Z)],.007,bone,4); tube([(a*X,-Y,b*Z),(a*X,Y,b*Z)],.007,bone,4); tube([(-X,a*Y,b*Z),(X,a*Y,b*Z)],.007,bone if a<0 else redl,4)
for lv,z0,mm in ((0,-2.0,redl),(1,2.0,bone)):
    k=34
    for i in range(k+1):
        for ax in (0,1):
            pts=[]
            for t in np.linspace(-1,1,70):
                x,y=((i/k*2-1)*X,t*Y) if ax else (t*X,(i/k*2-1)*Y); pts.append((x,y,z0+.22*noise.noise(V((x*1.3,y*1.3,lv*5)))*(1-max(abs(x/X),abs(y/Y))**4)))
            tube(pts,.0026,mm,2)
con=concrete('w',(.035,.036,.042),.55); fl=mat('fl',(.012,.012,.015),.08); bump(fl,1.4,.05,5,.03); box((60,60,.1),(0,10,-2.9),m=fl)
for i in range(8):
    for sx in (-1,1): box((1.3,.7,16),(sx*(3.1+i*.12),3.5+i*2.6,3),(0,0,0),con,.03); 
    if i%3==1: box((.03,.04,16),(-2.42-i*.12,3.1+i*2.6,3),m=emis('x%d'%i,(.01,.09,1),2.5)); box((.03,.04,16),(2.42+i*.12,3.1+i*2.6,3),m=emis('y%d'%i,(.01,.09,1),2.5))
torus(2.5,.03,(0,20,.4),(math.pi/2,0,0),emis('ring',(1,.03,.012),9),256); torus(2.75,.012,(0,20,.4),(math.pi/2,0,0),emis('ring2',(1,.75,.55),5),256)
box((60,.2,40),(0,26,5),m=con)
camera((.15,-8.4,.35),(0,0,.0),57)
pl=ramp('pl',.05,-12,-2)
for i in range(22):
    d=rnd.uniform(1.8,5.2); u=rnd.choice([-1,1])*rnd.uniform(.72,1.08); w=rnd.uniform(-1,1); o=fragment(rnd.uniform(.03,.085)*(.5+d*.4),atlens(u,w,d),pl,i+50,R=99,th=.03); o.rotation_euler=(math.pi/2+rnd.uniform(-.3,.3),rnd.uniform(-3,3),rnd.uniform(-.3,.3))
area((-4.2,-5,3.2),(0,-1,.2),1.0,430,(1,.96,.90)); area((3.8,-.5,1.0),(0,0,0),.8,190,(.05,.22,1),4); area((-2.6,3.8,2.4),(0,0,.4),1,330,(.6,.8,1),3); point((0,1.4,.1),110,(1,.04,.015),.3)
render('strata',exposure=.05,bloom=.05,thr=1.2,haze=((.02,.05,.11),8,34,.7),look='AgX - High Contrast',sat=1.08,near=1.8,far=28)
