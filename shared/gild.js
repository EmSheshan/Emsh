/* gild.js — lights the book covers live. Each face is drawn with its real surface slope, so foil flashes as a book turns. */
const VS=`#version 300 es
in vec2 a;out vec2 u;void main(){u=a;gl_Position=vec4(a.x*2.-1.,1.-a.y*2.,0,1);}`;
const FS=`#version 300 es
precision highp float;in vec2 u;out vec4 o;uniform sampler2D C,N;uniform mat3 M;uniform vec2 S;uniform vec3 P;uniform vec2 L;uniform float Q;
uniform vec2 R,B;uniform float K,E,F;
const vec3 WARM=vec3(1.,.93,.78);
float band(float x,float c,float w){x=(x-c)/w;return exp(-x*x);}
// a see-through dome of tinted glass over a bright cup: q runs -1..1 across it
vec3 glass(vec2 q,vec3 tint,vec3 p,vec3 l){
  float z=sqrt(max(1.-dot(q,q),0.));vec3 n=normalize(vec3(q*.92,z+.12)),v=normalize(vec3(-p.xy*.62,1.)),lv=v*M,ll=l*M;
  vec3 b=refract(-lv,n,.68);float deep=(z*.75+.45)/max(-b.z,.3);vec2 f=q+b.xy*deep;float fr=length(f);
  // the cup under the glass: a pale reflector with a small four-point star pressed into it, darker up its walls
  float star=smoothstep(.05,-.03,sqrt(abs(f.x))+sqrt(abs(f.y))-.74);
  vec3 cup=mix(vec3(.96),vec3(.45),star)*mix(1.,.30,smoothstep(.55,1.08,fr));
  vec3 c=cup*pow(tint,vec3(.35+deep*.62));
  // light gathers on the side away from the lamp
  float far=dot(normalize(q+1e-4),-normalize(ll.xy));c+=mix(tint,vec3(1.),.35)*smoothstep(.1,1.,far)*smoothstep(.35,.86,length(q))*smoothstep(1.02,.88,length(q))*.75;
  float fres=.04+.75*pow(1.-max(dot(n,lv),0.),3.);
  vec3 r=reflect(-lv,n);vec2 w=r.xy-ll.xy*1.02;
  float win=smoothstep(.31,.25,abs(w.x*.85+w.y*.5))*smoothstep(.36,.30,abs(w.y*.85-w.x*.5));
  return c+WARM*fres*.5+vec3(1.,.99,.96)*win*.92;
}
vec3 shade(vec2 u){
  vec3 c=pow(texture(C,u,-1.).rgb,vec3(2.2));vec3 N3=texture(N,u,-1.).rgb;float m=smoothstep(.3,.7,N3.b);
  vec2 g=(N3.rg-.502)*2.;
  vec3 n=normalize(M*normalize(vec3(-g*mix(1.,.62,m),1.)));
  vec3 p=P+M*vec3((u-.5)*S,0.);
  vec3 v=normalize(vec3(-p.xy*.62,1.)),r=reflect(-v,n);
  // a tall window up and to the left, a thin second light, and the warm wall all around; the pointer carries the window
  float t=r.x*.86+r.y*.5,k=L.x*.5+L.y*.25;
  float key=band(t,-.34+k,.17),rim=band(t,.40+k,.055),fill=band(t,.64+k*.6,.085),sky=smoothstep(.5,-.9,r.y);
  vec3 env=vec3(.34,.27,.17)+vec3(.62,.50,.34)*sky*.55+WARM*(key*2.4+rim*1.4+fill*1.7);
  vec3 foil=c*env*1.35+vec3(1.,.9,.66)*pow(key,3.)*.42+vec3(1.,.9,.7)*(pow(rim,3.)+pow(fill,3.)*1.2)*.2;
  vec3 l=normalize(vec3(-.45+L.x*.8,-.6+L.y*.6,.8));
  float d=max(dot(n,l),0.);vec3 cloth=c*(.34+.82*d)+c*pow(1.-max(dot(n,v),0.),3.)*.5;
  cloth=mix(cloth,c*(.42+.72*d)+vec3(1.,.98,.92)*(key*.17+rim*.24+fill*.13+pow(key,6.)*.16)+c*sky*.12,Q);
  c=mix(cloth,foil,m);
  if(K>.5){ // the Pokédex's three buttons, placed as in its cover art (1200 by 1500)
    vec2 a=u*vec2(1200.,1500.)-vec2(0.,190.);
    for(int i=0;i<3;i++){vec2 q=(a-vec2(690.+136.*float(i),0.))/47.;if(dot(q,q)<1.)c=glass(q,i==0?vec3(1.,.10,.07):i==1?vec3(1.,.60,.04):vec3(.07,.80,.24),p,l);}
  }
  return clamp(c,0.,1.);
}
void main(){
  // four looks at every pixel (two on a slow machine, F), averaged as light, so thin foil lines stay whole instead of breaking into dots
  vec2 x=dFdx(u),y=dFdy(u);vec3 c=vec3(0.);
  vec2 f=(u*(S+2.*B)-B)/S,s=(S+2.*B)/S;x*=s;y*=s;
  c+=shade(f+x*.125+y*.375);c+=shade(f-x*.125-y*.375);
  if(F>.5){c+=shade(f+x*.375-y*.125);c+=shade(f-x*.375+y*.125);c*=.5;}
  // the face's own rounded outline, softened over one screen pixel (E), with clear space around it;
  // a side whose radius is negative meets another face, so it isn't softened
  vec2 e=(f-.5)*S;float q=e.x<0.?R.x:R.y,join=step(q,-.0001);q=max(q,0.);vec2 h=abs(e)-S*.5+q;h.x-=join*E;
  float d=length(max(h,0.))+min(max(h.x,h.y),0.)-q,o1=clamp(.5-d/E,0.,1.)*texture(C,f).a;
  o=vec4(pow(c*.5,vec3(1./2.2))*o1,o1);
}`;
// A slope picture holds three grey ones side by side (slope across, slope down, foil). They are put into
// one texture's red, green and blue, so the light reads them all in one go.
const PACK=`#version 300 es
precision highp float;uniform sampler2D T;out vec4 o;void main(){ivec2 p=ivec2(gl_FragCoord.xy);int w=textureSize(T,0).x/3;
o=vec4(texelFetch(T,p,0).r,texelFetch(T,p+ivec2(w,0),0).r,texelFetch(T,p+ivec2(w*2,0),0).r,1.);}`;
let gl,cv,main,pack,un={},tex={},ok=false,aniso,dir,asked={};
const load=async s=>createImageBitmap(await(await fetch(s)).blob(),{premultiplyAlpha:'none',colorSpaceConversion:'none'});
// the unpacked picture is let go at once
let size;
const mk=(i,grey)=>{size=[i.width,i.height];const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);if(grey)gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,gl.RED,gl.UNSIGNED_BYTE,i);else gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,i);i.close();if(grey)return packed(t);return sampled(t)};
const sampled=t=>{gl.generateMipmap(gl.TEXTURE_2D);for(const[k,v]of[[gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,k,v);return t};
function packed(from){
  const W=size[0]/3,H=size[1],t=gl.createTexture(),f=gl.createFramebuffer();
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
  gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,t);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,W,H,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
  gl.bindFramebuffer(gl.FRAMEBUFFER,f);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t,0);
  gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,from);gl.useProgram(pack);gl.viewport(0,0,W,H);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.deleteFramebuffer(f);gl.deleteTexture(from);gl.useProgram(main);
  gl.bindTexture(gl.TEXTURE_2D,t);return sampled(t);
}
export const GILD={
  get ok(){return ok},
  fine:true,moving:false,
  has(key){return key in tex},
  async start(from,faces){
    if(cv)return;dir=from;cv=document.createElement('canvas');gl=cv.getContext('webgl2',{alpha:true,antialias:false});if(!gl)return;
    const program=fs=>{const p=gl.createProgram();for(const[t,s]of[[gl.VERTEX_SHADER,VS],[gl.FRAGMENT_SHADER,fs]]){const h=gl.createShader(t);gl.shaderSource(h,s);gl.compileShader(h);if(!gl.getShaderParameter(h,gl.COMPILE_STATUS)){console.error(gl.getShaderInfoLog(h));return}gl.attachShader(p,h)}
      gl.bindAttribLocation(p,0,'a');gl.linkProgram(p);return p};
    pack=program(PACK);const p=main=program(FS);if(!pack||!main)return;gl.useProgram(p);for(const k of['C','N','M','S','P','L','Q','R','B','K','E','F'])un[k]=gl.getUniformLocation(p,k);
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([0,0,1,0,0,1,1,1]),gl.STATIC_DRAW);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);gl.uniform1i(un.C,0);gl.uniform1i(un.N,1);
    aniso=gl.getExtension('EXT_texture_filter_anisotropic');
    // if the graphics card gives up, the plain pictures take over
    const mine=cv;cv.addEventListener('webglcontextlost',()=>{if(cv!=mine)return;ok=false;gl=null;tex={};document.documentElement.classList.remove('lit');document.querySelectorAll('.lit-face').forEach(e=>e.classList.remove('lit-face'))});
    for(const k of faces)await this.need(k);ok=!!gl;
  },
  /* Loads one face's pictures, once. The insides wait until their book is about to open. */
  need(k){
    return asked[k]??=(async()=>{const t=[];for(const[i,n]of['color','slope'].entries()){const pic=await load(`${dir}${k}-${n}.webp`);if(!gl){pic.close();return}
      t.push(mk(pic,i));if(aniso)gl.texParameterf(gl.TEXTURE_2D,aniso.TEXTURE_MAX_ANISOTROPY_EXT,4)}tex[k]=t})().catch(()=>{});
  },
  /* Gives all of it back, once the page has turned into a dex. */
  stop(){if(!gl){cv=null;asked={};return}const g=gl;ok=false;gl=null;tex={};asked={};g.getExtension('WEBGL_lose_context')?.loseContext();cv.width=cv.height=1;cv=null},
  /* el: a 2D canvas on the face; m: DOMMatrix of the face; at: its centre and L: the light, both in book heights.
     pad: clear pixels left around the face; round: its corner radii, left and right, negative for a side that joins another face; soft: canvas pixels to a screen pixel; high: its height in book heights */
  face(el,key,m,at,L,pad,round,high=1,soft=1){
    const w=el.width,h=el.height;if(!ok||!w)return;if(cv.width<w||cv.height<h){cv.width=Math.max(cv.width,w);cv.height=Math.max(cv.height,h)}
    gl.viewport(0,cv.height-h,w,h);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,tex[key][0]);gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,tex[key][1]);
    const u=(a,b,c)=>{const l=Math.hypot(a,b,c)||1;return[a/l,b/l,c/l]};
    gl.uniformMatrix3fv(un.M,false,[...u(m.m11,m.m12,m.m13),...u(m.m21,m.m22,m.m23),...u(m.m31,m.m32,m.m33)]);
    const px=high/(h-2*pad);gl.uniform2f(un.S,(w-2*pad)*px,high);gl.uniform2f(un.B,pad*px,pad*px);gl.uniform1f(un.E,soft*px);gl.uniform1f(un.F,GILD.fine&&!GILD.moving?1:0);gl.uniform2f(un.R,...round);gl.uniform1f(un.K,key=='lacadia-cover'?1:0);gl.uniform3f(un.P,...at);gl.uniform2f(un.L,...L);gl.uniform1f(un.Q,key.startsWith('lacadia')?1:0);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
    const c=el.getContext('2d');c.globalCompositeOperation='copy';c.drawImage(cv,0,0,w,h,0,0,w,h);
  }
};
