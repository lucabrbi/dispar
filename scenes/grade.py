# Multilayer EXR -> bloom, depth haze, AgX, grain -> PNG + 16-bit disparity
import numpy as np, OpenImageIO as oiio, PyOpenColorIO as ocio, bpy, os, json
def blur(a,s):
    if s<.3: return a
    # fft gaussian with edge padding
    p=int(min(3*s,max(a.shape[:2])//2)); b=np.pad(a,((p,p),(p,p),(0,0)),'edge'); h,w=b.shape[:2]
    fy=np.fft.fftfreq(h)[:,None]; fx=np.fft.rfftfreq(w)[None]; g=np.exp(-2*(np.pi*s)**2*(fx**2+fy**2))
    r=np.stack([np.fft.irfft2(np.fft.rfft2(b[...,i])*g,s=(h,w)) for i in range(b.shape[2])],-1); return r[p:h-p,p:w-p].astype(np.float32)
def run(exr,out,exposure=0,bloom=.12,thr=1.0,haze=None,look='AgX - Medium High Contrast',grain=.012,near=None,far=None,vig=.25,sat=1.0,gain=(1,1,1),ca=0,view='AgX'):
    n=oiio.ImageBuf(exr).nsubimages; ch=[]; pl=[]
    for i in range(n):
        b=oiio.ImageBuf(exr,i,0); sp=b.spec(); ch+=list(sp.channelnames); pl.append(np.asarray(b.get_pixels(oiio.FLOAT)).reshape(sp.height,sp.width,sp.nchannels))
    a=np.concatenate(pl,-1); f=lambda *k:[i for i,c in enumerate(ch) if any(c.endswith(x) for x in k)]
    rgb=a[...,[f('Combined.R')[0],f('Combined.G')[0],f('Combined.B')[0]]].copy(); z=a[...,f('Depth.Z','Depth.V','Depth.X','.Z')[0]].copy()
    rgb=np.nan_to_num(rgb,posinf=100); z=np.nan_to_num(z,nan=1e4,posinf=1e4); h,w=z.shape; k=h/2048
    if haze:
        c,d0,d1,amt=haze; t=(np.clip((z-d0)/(d1-d0),0,1)**1.2*amt*np.where(z>9e3,.12,1))[...,None]; yy=np.linspace(0,1,h)[:,None,None]
        rgb=rgb*(1-t)+np.array(c,np.float32)*t*(.35+.65*yy)
    rgb*=2.0**exposure*np.array(gain,np.float32)
    if bloom:
        lum=rgb.max(-1,keepdims=True); br=rgb*np.clip((lum-thr)/np.maximum(lum,1e-4),0,1); br=np.minimum(br,30)
        g=sum(wt*blur(br,s*k) for s,wt in ((4,.35),(14,.3),(48,.22),(150,.13))); rgb=rgb+g*bloom*6
    if ca:
        import math
        yy,xx=np.mgrid[0:h,0:w]; 
        def sc(c,m): 
            x=np.clip((xx-w/2)*m+w/2,0,w-1).astype(int); y=np.clip((yy-h/2)*m+h/2,0,h-1).astype(int); return c[y,x]
        rgb=np.stack([sc(rgb[...,0],1-ca),rgb[...,1],sc(rgb[...,2],1+ca)],-1)
    yy,xx=np.mgrid[-1:1:h*1j,-1:1:w*1j]; rgb*=(1-vig*np.clip((xx**2+yy**2)/2,0,1))[...,None]
    l=(rgb@np.array([.2126,.7152,.0722],np.float32))[...,None]; rgb=np.maximum(l+(rgb-l)*sat,0)
    cfg=ocio.Config.CreateFromFile(os.path.join(bpy.utils.resource_path('LOCAL'),'datafiles/colormanagement/config.ocio'))
    t=ocio.LookTransform() if False else None
    dv=ocio.DisplayViewTransform(src='Linear Rec.709',display='sRGB',view=view)
    lvt=ocio.LegacyViewingPipeline(); lvt.setDisplayViewTransform(dv); 
    if look and view=='AgX': lvt.setLooksOverrideEnabled(True); lvt.setLooksOverride(look)
    cpu=lvt.getProcessor(cfg).getDefaultCPUProcessor(); img=np.ascontiguousarray(rgb.astype(np.float32)); cpu.applyRGB(img)
    rs=np.random.RandomState(4); n=rs.normal(0,1,(h,w,1))*.75+rs.normal(0,1,(h,w,3))*.35; img=np.clip(img+n*grain*(1-.5*img),0,1).astype(np.float32)
    o=oiio.ImageBuf(oiio.ImageSpec(w,h,3,oiio.UINT8)); o.set_pixels(oiio.ROI(0,w,0,h,0,1,0,3),img); o.write(out+'.png')
    # disparity: 1 = nearest, 0 = farthest
    v=z[z<9e3]; zn=near or np.percentile(v,.3); zf=far or np.percentile(v,99.5); d=np.clip((1/np.clip(z,zn,zf)-1/zf)/(1/zn-1/zf),0,1).astype(np.float32)
    o=oiio.ImageBuf(oiio.ImageSpec(w,h,1,oiio.UINT16)); o.set_pixels(oiio.ROI(0,w,0,h,0,1,0,1),d[...,None].copy()); o.write(out+'_depth.png')
    json.dump({'near':float(zn),'far':float(zf)},open(out+'.json','w')); print('GRADED',out,'near',zn,'far',zf)
