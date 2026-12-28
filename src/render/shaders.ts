const CAM = `
uniform vec3 uC; uniform vec3 uPiv; uniform float uAsp,uFar,uBias,uZoom;
vec4 project(vec2 uv,float d,out float iz){
  iz=mix(uFar,1.,clamp(d,0.,1.)); float Z=1./iz; vec2 p=(uv-.5)*vec2(uAsp,1.);
  float Zp=1./mix(uFar,1.,uPiv.z), f=(Zp-uC.z)/Zp, dz=max(Z-uC.z,.05);
  vec2 q=(p*Z-uC.xy)/dz*f+uC.xy/Zp; vec2 p0=(uPiv.xy-.5)*vec2(uAsp,1.);
  q=q+p0-((p0*Zp-uC.xy)/(Zp-uC.z)*f+uC.xy/Zp);
  iz=1./dz; return vec4(q.x*2./uAsp*uZoom,-q.y*2.*uZoom,1.-clamp(iz,0.,1.6)/1.6*1.9+uBias,1.);
}`
export const meshV = `#version 300 es
precision highp float; layout(location=0) in vec3 a; out vec2 vUV; out float vD,vI; ${CAM}
void main(){ float iz; gl_Position=project(a.xy,a.z,iz); vUV=a.xy; vD=a.z; vI=iz; }`
export const meshF = `#version 300 es
precision highp float; in vec2 vUV; in float vD,vI; layout(location=0) out vec4 o; layout(location=1) out vec4 g;
uniform sampler2D uPhoto,uDepth,uFill; uniform highp usampler2D uFrom; uniform bool uBack; uniform vec3 uPad; uniform vec2 uLow; uniform float uLod;
void main(){
  if(uBack){ vec2 k=(vUV+uPad.xy)/(1.+2.*uPad.xy); vec4 f=texture(uFill,k);
    // painted colour is held at working size: add the fine grain of the spot it was copied from
    if(f.a>.5&&uLod>.2){ vec2 P=k*vec2(textureSize(uFrom,0)); uvec2 s=texelFetch(uFrom,ivec2(P),0).rg; if(s.x>0u){ vec2 q=(vec2(s)-1.+fract(P))/uLow; f.rgb=clamp(f.rgb+clamp(textureLod(uPhoto,q,0.).rgb-textureLod(uPhoto,q,uLod+.5).rgb,-.10,.10)*.8,0.,1.); } }
    vec3 c=mix(texture(uPhoto,clamp(vUV,0.,1.)).rgb,f.rgb,smoothstep(.15,.85,f.a)); o=vec4(c,1.); g=vec4(vD,0.,0.,1.); return; }
  vec2 e=texture(uDepth,vUV).rg; float d=e.r, gap=vD-e.g, a=1.; if(gap>.03) a=1.-smoothstep(.22,.80,(vD-d)/gap); a=mix(1.,a,smoothstep(.012,.03,vD-d)); if(a<.02) discard;
  o=vec4(texture(uPhoto,vUV).rgb*a,a); g=vec4(d*a,0.,0.,a);
}`
export const quadV = `#version 300 es
precision highp float; out vec2 v; void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2); v=p; gl_Position=vec4(p*2.-1.,0.,1.); }`
// flash falls off with distance squared, then depth of field
export const lensF = `#version 300 es
precision highp float; in vec2 v; out vec4 o; uniform sampler2D uCol,uDep; uniform vec2 uRes; uniform float uBlur,uFocus,uFlash,uFar;
vec3 lit(vec2 p,float d){ vec3 c=texture(uCol,p).rgb; c*=c; if(uFlash>0.){ float iz=mix(uFar,1.,d); float k=iz*iz; vec2 e=2./uRes; float gx=texture(uDep,p+vec2(e.x,0.)).r-texture(uDep,p-vec2(e.x,0.)).r, gy=texture(uDep,p+vec2(0.,e.y)).r-texture(uDep,p-vec2(0.,e.y)).r; float face=1./sqrt(1.+min(4.,(gx*gx+gy*gy)*2.e4)); c*=mix(1.,.30,uFlash)+uFlash*k*4.6*mix(.6,1.,face)*vec3(.97,1.,1.06); } return c; }
float coc(float d){ return clamp(abs(mix(uFar,1.,d)-mix(uFar,1.,uFocus))*1.7-.03,0.,1.)*uBlur*uRes.y*.021; }
void main(){ float d=texture(uDep,v).r; vec3 c=lit(v,d); float n=(fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5)/255.; if(uBlur<=0.){ o=vec4(sqrt(c)+n,1.); return; }
  float r0=coc(d), R=uBlur*uRes.y*.021; vec3 s=c; float w=1.; 
  for(int i=1;i<64;i++){ float f=sqrt(float(i)/64.), a=float(i)*2.39996; float r=f*R; vec2 p=v+vec2(cos(a),sin(a))*r/uRes; float e=texture(uDep,p).r; float k=coc(e); if(e<d) k=min(k,r0); float m=smoothstep(r-1.2,r+.8,k); if(m<=0.) continue; vec3 q=lit(p,e); m*=1.+3.*pow(max(q.r,max(q.g,q.b)),3.); s+=q*m; w+=m; }
  o=vec4(sqrt(s/w)+n,1.); }`
// One-off pass: carry the depth map up to the photo's own resolution, following its colours, so outlines land on real edges.
export const refineF = `#version 300 es
precision highp float; in vec2 v; out vec4 o; uniform sampler2D uPhoto,uDepth; uniform vec2 uLow; uniform float uLod;
void main(){ vec2 uv=vec2(v.x,v.y), t=1./uLow, base=(floor(uv*uLow-.5)+.5)*t; vec3 c=texture(uPhoto,uv).rgb; float s=0.,w=0.,lo=9.;
  for(int y=-5;y<=5;y++) for(int x=-5;x<=5;x++){ vec2 q=base+vec2(x,y)*t; float d=textureLod(uDepth,q,0.).r; lo=min(lo,d); if(abs(x)>3||abs(y)>3) continue;
    vec2 r=(q-uv)*uLow; vec3 e=textureLod(uPhoto,q,uLod).rgb-c; float k=exp(-dot(r,r)*.17-dot(e,e)*95.)+1e-6*exp(-dot(r,r)*.5); s+=d*k; w+=k; }
  o=vec4(s/w,lo,0.,1.); }`
