# The stills and film shots: a modelled phone, showing real captures of the app, inside the same concrete world.
#   cine.py <shot> [final]                 one still
#   cine.py <shot> film <first> <last>     film frames, 24 a second
import sys,os,time,json; sys.path.insert(0,os.path.dirname(__file__)); from kit import *
import grade as G
CAP=os.environ['CAP']; SHOT=ARGS[0]; FILM='film' in ARGS; V=Vector
F0,F1=(int(ARGS[2]),int(ARGS[3])) if FILM else (0,0)
s=reset(); rnd=random.Random(11)
W,H=(1920,804) if FILM else (3840,1608)
s.render.resolution_x=W; s.render.resolution_y=H; s.render.resolution_percentage=100 if FINAL or FILM else 32
if FILM: s.cycles.samples=56; s.cycles.adaptive_threshold=.05; s.render.use_persistent_data=True
elif FINAL: s.cycles.samples=320
PING=[0,1,2,3,2,1]
def rrect(w,h,r,n=14):
    p=[]
    for cx,cy,a0 in ((w/2-r,h/2-r,0),(-w/2+r,h/2-r,90),(-w/2+r,-h/2+r,180),(w/2-r,-h/2+r,270)):
        for i in range(n+1): a=math.radians(a0+90*i/n); p.append((cx+r*math.cos(a),cy+r*math.sin(a)))
    return p
def screenmat(files,strength):
    "one material per screen image, so the film can step the display"
    ms=[]
    for f in files:
        m=mat('scr',(.004,.004,.005),.06,coat=1); t=m.node_tree; b=t.nodes['Principled BSDF']; im=t.nodes.new('ShaderNodeTexImage'); im.image=bpy.data.images.load(os.path.join(CAP,f),check_existing=True); im.interpolation='Cubic'
        t.links.new(im.outputs[0],b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value=strength; ms.append(m)
    return ms
def phone(files,h=1.0,loc=(0,0,0),rot=(0,0,0),strength=2.2,frame=None):
    "unbranded slab, standing upright and facing -Y; height h"
    w=h*.478; d=h*.05; r=h*.072; root=link(bpy.data.objects.new('phone',None))
    p=rrect(w,h,r); n=len(p); v=[(x,-d/2,z) for x,z in p]+[(x,d/2,z) for x,z in p]; f=[tuple(range(n))[::-1],tuple(range(n,2*n))]+[(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)]
    body=obj('body',v,f,frame or mat('ti',(.10,.105,.115),.24,1)); mod_apply(body,'BEVEL',width=h*.0065,segments=5,limit_method='ANGLE',angle_limit=math.radians(50)); smooth(body)
    gl=rrect(w-h*.010,h-h*.010,r-h*.005); glass=obj('glass',[(x,-d/2-h*.0006,z) for x,z in gl],[tuple(range(len(gl)))[::-1]],mat('bez',(.002,.002,.003),.05,coat=1))
    sh=h-h*.030; sw=sh*390/844; q=rrect(sw,sh,r-h*.015); me=obj('screen',[(x,-d/2-h*.0011,z) for x,z in q],[tuple(range(len(q)))[::-1]]); uv=me.data.uv_layers.new()
    for l in me.data.loops: x,_,z=me.data.vertices[l.vertex_index].co; uv.data[l.index].uv=(x/sw+.5,z/sh+.5)
    ms=screenmat(files,strength); [me.data.materials.append(m) for m in ms]
    for z0,l in ((.21,.10),(.09,.06),(.015,.06)): box((h*.006,d*.42,h*l),(-w/2-h*.0015,0,h*z0),m=body.data.materials[0],bevel=h*.002).parent=root
    for o in (body,glass,me): o.parent=root
    root.location=loc; root.rotation_euler=rot; root['scr']=me.name; root['n']=len(ms); return root
def show(ph,i):
    me=bpy.data.objects[ph['scr']].data; me.polygons[0].material_index=i%ph['n']; me.update()
def frames(name,k): return [f'{name}/ui_w{i}.png' for i in PING]
ease=lambda t:t*t*(3-2*t)
BLU=(.02,.16,1)
def nogloss(kinds=('AREA','POINT')):
    "lamps light the set but never show up as white boxes in glass or water"
    for o in bpy.data.objects:
        if o.type=='LIGHT' and o.data.type in kinds: o.visible_glossy=False
upd=lambda t,f:None; grade=dict(look='AgX - High Contrast')

if SHOT=='monolith':
    con=concrete('c',(.075,.08,.09),.62); box((140,140,.1),(0,30,-.05),m=water(.5,.09,(.005,.007,.011),.02))
    for i in range(9):
        y=3+i*5.4
        for sx in (-1,1):
            box((2.0,2.0,34),(sx*(11.6),y,13),m=con,bevel=.05); box((4,1.0,1.8),(sx*13.6,y+2.7,7.5),m=con)
            if i%2: box((.05,.07,30),(sx*10.5,y-1.02,13),m=emis('st%d%d'%(i,sx),(.02,.12,1),2.4))
        box((26,1.6,2.2),(0,y,17.4),m=con)
    box((90,.6,70),(0,54,10),m=con); [box((.6,90,60),(sx*16.5,30,12),m=con) for sx in (-1,1)]
    P=phone(frames('sliced',0),11.6,(1.5,11.5,5.74),(0,0,math.radians(-8)),1.25)
    torus(8.2,.085,(1.7,24,7.0),(math.pi/2,0,0),emis('o',(.55,.8,1),11),256); torus(9.0,.025,(1.7,24,7.0),(math.pi/2,0,0),emis('o2',BLU,14),256)
    red=mat('redcloak',(.40,.006,.004),.62); bump(red,30,.3,4,.01); cloak(1.85,(-2.15,4.3,.12),red,3,-.35); st=concrete('s',(.05,.053,.06),.5)
    for i in range(12): box((1.5,.92,.22),(-2.1+rnd.uniform(-.05,.05),-4.6+i*1.0,.02),(0,0,rnd.uniform(-.05,.05)),st,.02)
    for i in range(34):
        a=rnd.uniform(0,6.28); q=rnd.uniform(4.2,7.5); shard(rnd.uniform(.05,.26),(1.7+math.cos(a)*q,rnd.uniform(9,19),6.2+math.sin(a)*q*.85),con if i%5 else red,i,.45)
    C=camera((-.6,-9.5,1.35),(.25,13,4.35),43)
    area((-10,4,17),(1,13,4),2.2,9000,(.85,.92,1)); area((9,30,12),(1.7,13,5),5,9000,(.05,.22,1)); area((-5,-1.5,4.2),(-2.1,4.3,1.1),.9,170,(1,.92,.88)); area((1.7,11,5),(-2,4,1),4,240,(.2,.4,1))
    def upd(t,f): e=ease(t); C.location=(-1.5+1.1*e,-13.6+4.4*e,1.0+.45*e); C.rotation_euler=(V((.0,13,5.35))-V(C.location)).to_track_quat('-Z','Y').to_euler(); show(P,f//2)
    area((-12,-6,9),(-10,4,6),4,900,(.35,.55,1)); area((12,-6,9),(10,4,6),4,700,(.2,.4,1)); nogloss()
    grade.update(exposure=.2,bloom=.06,thr=1.2,haze=((.022,.065,.15),14,66,.85),sat=1.08,near=2.5,far=60)

elif SHOT=='chorus':
    src=load(['Hand  - Realistic'])[0]; base=bake(src,'hand'); bpy.data.objects.remove(src); center(base)
    bm=bmesh.new(); bm.from_mesh(base.data); top=max(v.co.z for v in bm.verts); bmesh.ops.delete(bm,geom=[f for f in bm.faces if all(v.co.z>top-.004 for v in f.verts)],context='FACES'); ed=[e for e in bm.edges if e.is_boundary]
    for k in range(16):
        r=bmesh.ops.extrude_edge_only(bm,edges=ed); vs=[g for g in r['geom'] if isinstance(g,bmesh.types.BMVert)]; c=sum((v.co for v in vs),V())/len(vs)
        for v in vs: v.co.z+=.035; f=1+.028*math.sin(min(1,k/9)*math.pi/2); v.co.x=c.x+(v.co.x-c.x)*f; v.co.y=c.y+(v.co.y-c.y)*f
        ed=[g for g in r['geom'] if isinstance(g,bmesh.types.BMEdge) and g.is_boundary]
    bm.normal_update(); bm.to_mesh(base.data); bm.free(); v=verts(base); v*=6.2; setverts(base,v); smooth(base); base.hide_render=True
    porc=mat('porc',(.60,.61,.64),.2,coat=.6,sss=.1,sssr=(.6,.7,1)); chrome=mat('chrome',(.82,.85,.9),.05,1); blk=mat('blk',(.012,.013,.016),.16,coat=.8); rd=mat('rd',(.50,.008,.005),.2,coat=.6); hands=[]
    P=phone(frames('mercury',0),3.75,(0,2.2,0),(0,0,0),1.25)
    for ri,(y,n,R,sc) in enumerate([(-1.6,7,2.45,.62),(.6,9,2.75,.78),(3.0,12,3.1,1.0),(5.6,14,3.3,1.0),(8.4,15,3.5,1.0)]):
        for i in range(n):
            a=(i+rnd.uniform(-.18,.18))/n*6.2832+ri*.55+.35; p=V((math.cos(a)*R*1.45,y+rnd.uniform(-.4,.4),math.sin(a)*R*.92)); q=rnd.random(); m=rd if (ri,i) in ((1,4),(3,2)) else chrome if q<.22 else blk if q<.42 else porc
            o=bpy.data.objects.new('h',base.data); link(o); o=bpy.data.objects.new('h',base.data.copy()) if False else o; o.data=base.data.copy(); setmat(o,m)
            tgt=V((math.cos(a)*.45,2.2+ri*1.0,math.sin(a)*.8)); d=(tgt-p).normalized(); sc2=sc*rnd.uniform(.9,1.08); o.rotation_euler=(d.to_track_quat('-Z','Y')@Euler((rnd.uniform(-.2,.2),rnd.uniform(-.2,.2),rnd.uniform(0,6.28))).to_quaternion()).to_euler(); o.location=p; o.scale=(sc2*rnd.choice([1,-1]),sc2,sc2); hands.append((o,p.copy(),d,rnd.uniform(0,6.28)))
    con=concrete('w',(.05,.055,.065),.5)
    for i in range(10): torus(5.6,.5,(0,-3+i*2.6,0),(math.pi/2,0,0),con,14,6).scale=(1.25,1,1) if False else (1,1,1)
    torus(2.95,.024,(0,4.4,0),(math.pi/2,0,0),emis('rg',(.55,.8,1),9)); torus(3.9,.02,(0,9,0),(math.pi/2,0,0),emis('rg2',(.01,.1,1),9))
    sphere(2.2,(0,30,0),emis('end',(.01,.05,.3),1.2)); point((0,5.2,0),1900,(.12,.34,1),.8); point((0,.6,0),70,(.35,.6,1),.6); area((-3.6,-6.2,3.0),(0,1,0),1.4,420,(.92,.96,1)); area((3.8,-5.0,-2.2),(0,1,0),.8,120,(1,.14,.06)); nogloss(('POINT',)); bpy.data.objects[P['scr']].data.materials[0]; [setattr(m.node_tree.nodes['Principled BSDF'].inputs['Coat Weight'],'default_value',0) or setattr(m.node_tree.nodes['Principled BSDF'].inputs['Roughness'],'default_value',.6) for m in bpy.data.objects[P['scr']].data.materials]
    C=camera((0,-6.6,0),(0,2,0),42)
    def upd(t,f):
        e=ease(t); C.location=(.25-.5*t,-7.6+1.9*t,-.1+.15*t); C.rotation_euler=(V((0,2,0))-V(C.location)).to_track_quat('-Z','Y').to_euler()@Matrix.Identity(3) if False else (V((0,2,0))-V(C.location)).to_track_quat('-Z','Y').to_euler(); show(P,f//2)
        for o,p,d,ph in hands: o.location=p+d*(.34*t-.2+.05*math.sin(f*.13+ph))
    grade.update(exposure=.1,bloom=.06,thr=1.2,haze=((.02,.09,.24),7,26,.8),sat=1.1,near=2,far=26)

elif SHOT=='macro':
    P=phone(['sliced/ui_cam.png'] if 'shutter' in ARGS or FILM else frames('sliced',0),1.0,(0,0,.03),(math.radians(-90),0,0),1.35)
    box((8,8,.1),(0,0,-.052),m=concrete('fl',(.02,.022,.027),.32))
    C=camera((.36,-1.02,.235),(.0,-.33,.055),74); C.data.dof.use_dof=True; C.data.dof.aperture_fstop=1.5; C.data.sensor_width=36
    foc=link(bpy.data.objects.new('foc',None)); foc.location=(0,-.36,.055); C.data.dof.focus_object=foc
    box((.012,1.7,.012),(-1.25,.7,.62),(0,0,.12),emis('t1',(.6,.82,1),26)); box((.012,2.4,.012),(.95,.9,.75),(0,0,-.2),emis('t2',BLU,40)); box((1.6,.012,.012),(.1,1.9,.42),(0,0,0),emis('t3',(1,.03,.01),30))
    for i in range(60): sphere(rnd.uniform(.0006,.002),(rnd.choice([-1,1])*rnd.uniform(.3,1.1),rnd.uniform(-.3,1.4),rnd.uniform(.05,.5)),emis('d%d'%i,(.4,.65,1),rnd.uniform(1,7)),2)
    area((-1.2,-.3,1.0),(0,-.2,0),.35,9,(.8,.9,1)); area((1.2,.7,.35),(0,0,0),.25,7,(1,.12,.04)); nogloss()
    def upd(t,f): e=ease(t); C.location=(.40-.24*e,-1.0+.10*e,.30+.12*e); C.rotation_euler=(V((.0,-.31+.03*e,.055))-V(C.location)).to_track_quat('-Z','Y').to_euler(); show(P,0)
    grade.update(exposure=.1,bloom=.07,thr=1.1,sat=1.08,near=.4,far=5,vig=.4)

elif SHOT=='colonnade':
    con=concrete('c',(.07,.075,.085),.6); box((160,160,.1),(0,40,-.05),m=water(.55,.06,(.005,.007,.011),.03)); ST=[['sliced/ui_cam.png'],['sliced/ui_dev3.png'],frames('sliced',0),['sliced/ui_Vertigo.png'],['sliced/ui_save.png']]; Ps=[]
    for i,f in enumerate(ST): Ps.append(phone(f,4.6,(-5.7+i*2.85,6.6+abs(i-2)*-.9,2.42),(0,0,math.radians((i-2)*-13)),1.25))
    for i in range(7):
        y=11+i*5
        for sx in (-1,1): box((1.7,1.8,30),(sx*(8.8+0*i),y,12),m=con,bevel=.05); box((.04,.06,26),(sx*7.9,y-.93,12),m=emis('st%d%d'%(i,sx),(.02,.12,1),2.2 if i%2 else 0))
        box((20,1.4,1.8),(0,y,12.4),m=con)
    box((90,.6,60),(0,48,10),m=con); [box((.6,90,60),(sx*13,30,12),m=con) for sx in (-1,1)]; torus(4.6,.07,(0,30,4.6),(math.pi/2,0,0),emis('o',(.55,.8,1),12),256); torus(5.2,.022,(0,30,4.6),(math.pi/2,0,0),emis('o2',(1,.03,.01),12),256)
    C=camera((0,-7.2,1.15),(0,8,2.35),44)
    area((-9,-1,11),(0,7,2),2,2600,(.85,.92,1)); area((8,20,9),(0,7,3),4,4200,(.05,.22,1)); area((-1.5,-3.5,3.4),(-4.3,1,1),.8,150,(1,.92,.88)); area((-8,-6,7),(-9,8,5),4,600,(.3,.5,1)); area((8,-6,7),(9,8,5),4,600,(.3,.5,1)); nogloss()
    def upd(t,f): C.location=(-3.0+2.8*ease(t),-7.6+.6*t,.75+.5*t); C.rotation_euler=(V((-.6+.6*t,8,2.75))-V(C.location)).to_track_quat('-Z','Y').to_euler(); [show(p,f//2) for p in Ps]
    grade.update(exposure=.4,bloom=.06,thr=1.2,haze=((.02,.06,.14),14,50,.85),sat=1.06,near=2.5,far=48)

elif SHOT=='layers':
    N='sliced'; M=json.load(open(f'{CAP}/{N}/meta.json')); w,h,pw,ph,pad=[M[k] for k in ('w','h','pw','ph','pad')]
    D=np.fromfile(f'{CAP}/{N}/front.f32',np.float32).reshape(h,w); B=np.fromfile(f'{CAP}/{N}/back.f32',np.float32).reshape(ph,pw); L=np.fromfile(f'{CAP}/{N}/fill.rgba',np.uint8).reshape(ph,pw,4)
    im=bpy.data.images.load(f'{CAP}/{N}.jpg'); im.scale(w,h); px=np.array(im.pixels[:],np.float32).reshape(h,w,4)[::-1]
    def tex(name,a):
        i=bpy.data.images.new(name,a.shape[1],a.shape[0],alpha=True); i.pixels.foreach_set(a[::-1].astype(np.float32).ravel()); i.pack(); return i
    fb=np.zeros((h,w,4),np.float32); lf=L[pad:pad+h,pad:pad+w].astype(np.float32)/255; hid=lf[...,3:]>.5; bg=np.where(hid,lf,np.concatenate([px[...,:3]*.55,np.ones((h,w,1))],-1)); bg[...,3]=1
    near=D>.42; cut=px.copy(); cut[...,3]=near
    def sheet(name,z,a=None,st=1.0,rel=0,g=4):
        "photo-shaped surface in the layer stack, optionally raised by the measured depth"
        ny,nx=h//g,w//g; ys,xs=np.mgrid[0:ny,0:nx]; dd=D[np.minimum(ys*g+g//2,h-1),np.minimum(xs*g+g//2,w-1)]; co=np.stack([(xs/(nx-1)-.5)*3,z+0-dd*rel,(.5-ys/(ny-1))*4],-1).reshape(-1,3); i=(ys[:-1,:-1]*nx+xs[:-1,:-1]).ravel(); f=np.stack([i,i+nx,i+nx+1,i+1],-1)
        me=bpy.data.meshes.new(name); me.from_pydata(co.tolist(),[],f.tolist()); uv=me.uv_layers.new(); li=np.empty(len(me.loops),np.int32); me.loops.foreach_get('vertex_index',li); u=np.stack([(li%nx)/(nx-1),1-(li//nx)/(ny-1)],-1); uv.data.foreach_set('uv',u.astype(np.float32).ravel()); o=link(bpy.data.objects.new(name,me)); smooth(o)
        m=bpy.data.materials.new(name); m.use_nodes=True; t=m.node_tree; t.nodes.clear(); ti=t.nodes.new('ShaderNodeTexImage'); ti.image=tex(name,a); e=t.nodes.new('ShaderNodeEmission'); e.inputs[1].default_value=st; tr=t.nodes.new('ShaderNodeBsdfTransparent'); mx=t.nodes.new('ShaderNodeMixShader'); ou=t.nodes.new('ShaderNodeOutputMaterial')
        t.links.new(ti.outputs[0],e.inputs[0]); t.links.new(ti.outputs[1],mx.inputs[0]); t.links.new(tr.outputs[0],mx.inputs[1]); t.links.new(e.outputs[0],mx.inputs[2]); t.links.new(mx.outputs[0],ou.inputs[0]); setmat(o,m); return o
    sheet('photo',-3.6,px,1.25); sheet('front',-1.05,cut,1.3,.75); sheet('hidden',3.4,bg,1.3)
    # measured relief as hairlines, far = red, near = bone
    cols=[emis('rl%d'%i,tuple((1-i/7)*np.array((.85,.012,.004))+i/7*np.array((1,.78,.58))),1.5+i*.45) for i in range(8)]
    for r in range(0,110):
        y=int((r+.5)/110*h); pts=[]; lv=None
        for c in range(0,241):
            x=min(w-1,int(c/240*w)); d=float(D[y,x]); k=min(7,int(d*8)); p=((c/240-.5)*3,1.35-d*1.15,(.5-y/h)*4)
            if lv is None: lv=k
            pts.append(p)
            if k!=lv or c==240:
                if len(pts)>1: tube(pts,.0042,cols[lv],4)
                pts=[p]; lv=k
    hair=emis('hair',(.45,.7,1),2.2)
    for z in (-3.6,-1.05,1.35,3.4): tube([(-1.56,z,-2.08),(1.56,z,-2.08),(1.56,z,2.08),(-1.56,z,2.08)],.004,hair,4,True)
    for sx in (-1,1):
        for sz in (-1,1): tube([(sx*1.56,-3.6,sz*2.08),(sx*1.56,3.4,sz*2.08)],.0025,emis('e%d%d'%(sx,sz),BLU,4),4)
    con=concrete('c',(.05,.055,.065),.6); box((80,80,.1),(0,6,-2.75),m=water(.7,.05,(.005,.006,.009),.05)); box((160,.6,50),(20,26,8),m=con)
    for i in range(12): box((1.2,1.4,26),(-14+i*4.6,19,9),m=con,bevel=.04)
    area((-6,-8,7),(0,0,0),2,900,(.8,.9,1)); area((9,9,5),(0,1,0),3,1500,(.05,.22,1)); area((-6,4,12),(4,19,7),4,5200,(.12,.32,1)); area((12,2,9),(24,19,6),4,3000,(.2,.4,1)); nogloss()
    C=camera((-11.5,-9.6,2.6),(.0,-.1,-.25),86)
    grade.update(exposure=0,bloom=.05,thr=1.2,haze=((.015,.045,.11),14,50,.8),sat=1.08,near=5,far=40)

n=max(1,s.get('len',0) or int(os.environ.get('LEN',96))-1)
if not FILM:
    upd(float(os.environ.get('T','.8')),2) if SHOT!='layers' else None
    render('cine_'+SHOT+('_shutter' if 'shutter' in ARGS else ''),**grade)
else:
    out=os.path.join(OUT,'film',SHOT); os.makedirs(out,exist_ok=True); s.render.image_settings.media_type='MULTI_LAYER_IMAGE'; s.render.image_settings.file_format='OPEN_EXR_MULTILAYER'; s.render.image_settings.color_depth='16'; s.render.use_file_extension=False
    for f in range(F0,F1):
        o=os.path.join(out,'%04d'%f)
        if os.path.exists(o+'.png'): continue
        t0=time.time(); upd(f/n,f); s.cycles.seed=f; s.render.filepath=o+'.exr'; bpy.ops.render.render(write_still=True); G.run(o+'.exr',o,**grade)
        for x in ('.exr','.json','_depth.png'): os.path.exists(o+x) and os.remove(o+x)
        print('FRAME',SHOT,f,round(time.time()-t0,1),flush=True)
