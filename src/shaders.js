// The vertex shader bends the photo, the fragment shader dyes the fabric and relights the body.
//
// Mask channels: R = fabric, G = trim, B = background.
// Textures are twice as tall as the logical frame (the lower half is the drawn
// continuation of the body), hence the 0.5 in TX() and MK().

// warp() must stay in sync with warpPoint() in renderer.js, which moves the charm.
export const VERTEX = `
attribute vec2 a_uv;
uniform vec2 u_res,u_img,u_off,u_c0,u_c1,u_d0,u_d1;
uniform float u_scale,u_r,u_size,u_body,u_breath,u_sway;
uniform vec2 u_armL,u_armR;
varying vec2 v_uv;varying float v_shade;
vec2 warp(vec2 p,vec2 c,vec2 D,inout float sh){
  vec2 d=p-c;float n=length(d*vec2(1.0,1.05))/u_r;
  float w=1.0-smoothstep(0.30,1.45,n);
  float f=mix(0.28,1.0,smoothstep(-1.15,0.45,d.y/u_r))*(1.0-0.55*smoothstep(0.45,0.95,d.y/u_r));
  float wf=w*f;float st=clamp(D.y/(u_r*2.6),-0.25,0.25);
  vec2 o=D*wf;o.y+=d.y*st*wf;o.x-=d.x*st*0.45*wf;
  o+=d*(u_size-1.0)*(1.0-smoothstep(0.15,1.35,n));
  sh+=dot(D,vec2(-0.25,-1.0))/u_r*0.22*wf;
  return o;}
void main(){
  vec2 p=a_uv*u_img;float sh=0.0;
  vec2 q=p+warp(p,u_c0,u_d0,sh)+warp(p,u_c1,u_d1,sh);
  q.y+=u_body;vec2 n=a_uv;
  float up=1.0-smoothstep(0.30,1.0,n.y);
  float chest=exp(-pow((n.y-0.6)/0.28,2.0))*(1.0-smoothstep(0.22,0.36,abs(n.x-0.5)));
  q.y-=u_breath*u_img.y*0.0065*up;
  q.x+=(p.x-u_img.x*0.5)*u_breath*0.007*chest;
  q.y+=(p.y-u_img.y*0.62)*u_breath*0.005*chest;
  float al=1.0-smoothstep(0.205,0.255,n.x),ar=smoothstep(0.745,0.795,n.x);
  float down=smoothstep(0.12,1.0,n.y);
  q+=(u_armL*al+u_armR*ar)*down;
  q.x+=u_sway*(1.15-n.y*0.55);
  vec2 s=q*u_scale+u_off;
  gl_Position=vec4(s.x/u_res.x*2.0-1.0,1.0-s.y/u_res.y*2.0,0.0,1.0);
  v_uv=a_uv;v_shade=sh;}`;

export const FRAGMENT = `
precision highp float;
uniform sampler2D u_tex,u_mask;uniform vec2 u_img;
uniform vec3 u_k1,u_k2,u_kt;uniform float u_pat,u_shine;
varying vec2 v_uv;varying float v_shade;
uniform vec3 u_ll,u_lr,u_amb;
vec4 TX(vec2 u){return texture2D(u_tex,vec2(u.x,u.y*0.5));}
vec4 MK(vec2 u){return texture2D(u_mask,vec2(u.x,u.y*0.5));}
vec3 pattern(vec2 p){
  vec3 a=u_k1,b=u_k2;float k=u_pat;
  if(k<0.5)return a;
  if(k<1.5)return mix(a,b,step(0.5,fract((p.x+p.y)/46.0)));
  if(k<2.5){vec2 g=p/42.0;g.x+=0.5*step(1.0,mod(floor(g.y),2.0));return mix(a,b,smoothstep(0.24,0.2,length(fract(g)-0.5)));}
  if(k<3.5){vec2 g=floor(p/34.0);return mix(a,b,mod(g.x+g.y,2.0));}
  return mix(a,b,smoothstep(0.42,0.78,v_uv.y));
}
void main(){
  float ext=max(-v_uv.y,v_uv.y-2.0);vec4 tx;vec3 m;
  if(ext>0.0){vec2 uv=vec2(v_uv.x,clamp(v_uv.y,0.0,2.0));float k=(5.0+ext*36.0)/u_img.x;tx=vec4(0.0);m=vec3(0.0);
    for(int i=-3;i<=3;i++){vec2 o=vec2(float(i)*k,0.0);tx+=TX(uv+o);m+=MK(uv+o).rgb;}
    tx/=7.0;m/=7.0;}
  else{tx=TX(v_uv);m=MK(v_uv).rgb;}
  vec3 c=tx.rgb;
  float Lm=dot(c,vec3(0.2126,0.7152,0.0722));
  vec2 p=v_uv*u_img;
  {
    float s=pow(clamp(Lm/0.085,0.0,4.0),0.85);
    vec3 pc=pattern(p);
    vec3 nb=pc*min(s,1.15)+max(s-1.15,0.0)*0.22;
    nb+=vec3(u_shine*smoothstep(0.1,0.24,Lm)*0.55);
    c=mix(c,clamp(nb,0.0,1.0),m.r);
    float Lp=dot(tx.rgb,vec3(0.2,0.7,0.1));
    vec3 np=u_kt*clamp(Lp/0.45,0.35,1.25)+max(Lp-0.55,0.0)*0.4;
    c=mix(c,np,m.g);
  }
  c*=1.0+clamp(v_shade,-0.18,0.18);
  vec2 d=clamp(v_uv,0.0,1.0)-0.5;c*=1.0-dot(d,d)*0.25;c*=1.0-0.5*smoothstep(0.0,1.0,ext);
  {vec2 px=1.0/u_img;float gl0=0.0,gr0=0.0;
    for(int i=1;i<=5;i++){float o=float(i*i)*2.6*px.x;gl0+=MK(v_uv-vec2(o,0.0)).b;gr0+=MK(v_uv+vec2(o,0.0)).b;}
    gl0*=0.2;gr0*=0.2;float Lz=dot(c,vec3(0.2126,0.7152,0.0722));
    float sl=1.0-smoothstep(0.1,0.55,v_uv.x),sr=smoothstep(0.45,0.9,v_uv.x);
    c*=u_amb;c*=1.0+(u_ll*sl+u_lr*sr)*0.38;
    c+=(u_ll*gl0+u_lr*gr0)*(0.12+0.75*Lz);}
  float body=1.0-m.b;
  float e=smoothstep(0.0,0.03,v_uv.x)*smoothstep(1.0,0.97,v_uv.x)*(1.0-smoothstep(0.8,1.0,ext));
  body*=e;
  float shd=0.0;
  {vec2 px=1.0/u_img;
    float o=MK(v_uv+vec2(-10.0,-22.0)*px).b+MK(v_uv+vec2(10.0,-22.0)*px).b+MK(v_uv+vec2(0.0,-34.0)*px).b+MK(v_uv+vec2(0.0,-12.0)*px).b;
    shd=(1.0-o*0.25)*0.34*e;}
  float a=body+shd*(1.0-body);
  gl_FragColor=vec4(a>0.001?c*body/a:vec3(0.0),a);}`;
