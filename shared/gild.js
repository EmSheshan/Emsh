/* gild.js — lights the book covers live. Each face is drawn with its real surface slope, so foil flashes as a book turns. */
const VS=`#version 300 es
in vec2 a;out vec2 u;void main(){u=a;gl_Position=vec4(a.x*2.-1.,1.-a.y*2.,0,1);}`;
const FS=`#version 300 es
precision highp float;in vec2 u;out vec4 o;uniform sampler2D C,N;uniform mat3 M;uniform vec2 S;uniform vec3 P;uniform vec2 L;uniform float Q;
float map(float i){return texture(N,vec2((clamp(u.x,.004,.996)+i)/3.,u.y)).r;}
float band(float x,float c,float w){x=(x-c)/w;return exp(-x*x);}
void main(){
  vec3 c=pow(texture(C,u).rgb,vec3(2.2));float m=smoothstep(.3,.7,map(2.));
  vec2 g=(vec2(map(0.),map(1.))-.502)*2.;
  vec3 n=normalize(M*normalize(vec3(-g*mix(1.,.62,m),1.)));
  vec3 p=P+M*vec3((u-.5)*S,0.);
  vec3 v=normalize(vec3(-p.xy*.62,1.)),r=reflect(-v,n);
  // a tall window up and to the left, a thin second light, and the warm wall all around; the pointer carries the window
  float t=r.x*.86+r.y*.5,k=L.x*.5+L.y*.25;
  float key=band(t,-.34+k,.17),rim=band(t,.40+k,.055),fill=band(t,.64+k*.6,.085),sky=smoothstep(.5,-.9,r.y);
  vec3 env=vec3(.34,.27,.17)+vec3(.62,.50,.34)*sky*.55+vec3(1.,.93,.78)*(key*2.4+rim*1.4+fill*1.7);
  vec3 foil=c*env*1.35+vec3(1.,.9,.66)*pow(key,3.)*.42+vec3(1.,.9,.7)*(pow(rim,3.)+pow(fill,3.)*1.2)*.2;
  vec3 l=normalize(vec3(-.45+L.x*.8,-.6+L.y*.6,.8));
  float d=max(dot(n,l),0.);vec3 cloth=c*(.34+.82*d)+c*pow(1.-max(dot(n,v),0.),3.)*.5;
  cloth=mix(cloth,c*(.42+.72*d)+vec3(1.,.98,.92)*(key*.17+rim*.24+fill*.13+pow(key,6.)*.16)+c*sky*.12,Q);
  o=vec4(pow(clamp(mix(cloth,foil,m),0.,1.),vec3(1./2.2)),1.);
}`;
let gl,cv,un={},tex={},ok=false;
const load=async s=>createImageBitmap(await(await fetch(s)).blob(),{premultiplyAlpha:'none',colorSpaceConversion:'none'});
const mk=i=>{const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,i);gl.generateMipmap(gl.TEXTURE_2D);for(const[k,v]of[[gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,k,v);return t};
export const GILD={
  get ok(){return ok},
  async start(dir,faces){
    if(cv)return;cv=document.createElement('canvas');gl=cv.getContext('webgl2',{alpha:false,preserveDrawingBuffer:true});if(!gl)return;
    const p=gl.createProgram();for(const[t,s]of[[gl.VERTEX_SHADER,VS],[gl.FRAGMENT_SHADER,FS]]){const h=gl.createShader(t);gl.shaderSource(h,s);gl.compileShader(h);if(!gl.getShaderParameter(h,gl.COMPILE_STATUS)){console.error(gl.getShaderInfoLog(h));return}gl.attachShader(p,h)}
    gl.bindAttribLocation(p,0,'a');gl.linkProgram(p);gl.useProgram(p);for(const k of['C','N','M','S','P','L','Q'])un[k]=gl.getUniformLocation(p,k);
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([0,0,1,0,0,1,1,1]),gl.STATIC_DRAW);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);gl.uniform1i(un.C,0);gl.uniform1i(un.N,1);
    const aniso=gl.getExtension('EXT_texture_filter_anisotropic');
    for(const k of faces){const[a,b]=await Promise.all(['color','slope'].map(n=>load(`${dir}${k}-${n}.webp`)));tex[k]=[mk(a),mk(b)];if(aniso)for(const t of tex[k]){gl.bindTexture(gl.TEXTURE_2D,t);gl.texParameterf(gl.TEXTURE_2D,aniso.TEXTURE_MAX_ANISOTROPY_EXT,8)}}
    cv.addEventListener('webglcontextlost',()=>{ok=false});ok=true;
  },
  /* el: a 2D canvas on the face; m: DOMMatrix of the face; at: its centre and L: the light, both in book heights */
  face(el,key,m,at,L){
    const w=el.width,h=el.height;if(!ok||!w)return;if(cv.width<w||cv.height<h){cv.width=Math.max(cv.width,w);cv.height=Math.max(cv.height,h)}
    gl.viewport(0,cv.height-h,w,h);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,tex[key][0]);gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,tex[key][1]);
    const u=(a,b,c)=>{const l=Math.hypot(a,b,c)||1;return[a/l,b/l,c/l]};
    gl.uniformMatrix3fv(un.M,false,[...u(m.m11,m.m12,m.m13),...u(m.m21,m.m22,m.m23),...u(m.m31,m.m32,m.m33)]);
    gl.uniform2f(un.S,w/h,1);gl.uniform3f(un.P,...at);gl.uniform2f(un.L,...L);gl.uniform1f(un.Q,key.startsWith('lacadia')?1:0);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
    el.getContext('2d').drawImage(cv,0,0,w,h,0,0,w,h);
  }
};
