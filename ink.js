// The look: matte white models in soft light. Technical lines appear only where you point or tap.
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js';
THREE.ColorManagement.enabled = false;

export const U = { // shared by every material
  uBg: { value: new THREE.Color('#eceeef') }, uInk: { value: new THREE.Color('#101315') }, uPlate: { value: 0 }, uDraw: { value: 1 }, uTime: { value: 0 }, uDpr: { value: 1 }, uRes: { value: new THREE.Vector2(1, 1) },
  uSun: { value: new THREE.Vector3(-.7, .56, .44).normalize() }, uShadow: { value: null }, uShadowM: { value: new THREE.Matrix4() }, uFocus: { value: new THREE.Vector3() },
  uLens: { value: new THREE.Vector3(-999, -999, 0) }, uPulse: { value: new THREE.Vector4(0, 0, 0, 99) }
};

export const common = /* glsl */`
uniform vec3 uBg,uInk,uSun,uFocus,uLens; uniform vec4 uPulse; uniform float uPlate,uDraw,uTime,uDpr; uniform vec2 uRes;
float rule(float h,float px,float gap){ // hairlines, evenly spaced on screen at any distance
  float fw=max(fwidth(h),1e-5), L=log2(fw*gap*uDpr), b=floor(L), t=L-b, c=exp2(b+1.);
  float d1=abs(fract(h/c+.5)-.5)*c/fw, d2=abs(fract(h/c)-.5)*c/fw, w=px*uDpr*.5;
  return max(1.-smoothstep(w-.5,w+.6,d1),(1.-smoothstep(w-.5,w+.6,d2))*(1.-smoothstep(.2,.9,t))); }
float lens(){ return uLens.z*(1.-smoothstep(.72,1.,length(gl_FragCoord.xy/uDpr-uLens.xy)/118.)); }
float ring(vec3 w){ float d=length(w.xz-uPulse.xz); return exp(-pow((d-uPulse.w*95.)/9.,2.))*exp(-uPulse.w*1.25); }
float grown(vec3 w){ return uDraw>=1.?1e3:uDraw*1500.-length(w.xz-uFocus.xz)-w.y*1.4; }
`;

export const solid = extra => new THREE.ShaderMaterial({
  uniforms: { ...U, uTint: { value: new THREE.Color('#fff') }, uTintOn: { value: 0 }, uTintKind: { value: 2 }, ...extra },
  side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1.2, polygonOffsetUnits: 2,
  vertexShader: /* glsl */`
attribute float aH,aK,aA; uniform mat4 uShadowM; varying vec3 vN,vW; varying float vH,vK,vA; varying vec4 vS;
void main(){ mat4 M=modelMatrix;
#ifdef USE_INSTANCING
 M=modelMatrix*instanceMatrix;
#endif
 vec4 w=M*vec4(position,1.); vW=w.xyz; vN=normalize(mat3(M)*normal); vH=aH; vK=aK; vA=aA; vS=uShadowM*vec4(w.xyz+vN*.3,1.); gl_Position=projectionMatrix*viewMatrix*w; }`,
  fragmentShader: common + /* glsl */`
uniform sampler2D uShadow; uniform vec3 uTint; uniform float uTintOn,uTintKind; varying vec3 vN,vW; varying float vH,vK,vA; varying vec4 vS;
float lit(){ vec3 p=vS.xyz/vS.w*.5+.5; if(p.x<.002||p.x>.998||p.y<.002||p.y>.998||p.z>1.) return 1.; float s=0.;
 for(int i=0;i<4;i++)for(int j=0;j<4;j++) s+=step(p.z-.0013,texture2D(uShadow,p.xy+(vec2(i,j)-1.5)*1.25/2048.).r); return s/16.; }
void main(){
 float g=grown(vW); if(g<0.) discard;
 vec3 V=normalize(cameraPosition-vW), N=normalize(vN); if(dot(N,V)<0.) N=-N;
 float dist=length(cameraPosition-vW), nl=max(dot(N,uSun),0.), sh=lit(), far=exp(-dist*.00085), L=lens(), R=ring(vW);
 float soft=.5+.5*N.y, low=mix(.9,1.,smoothstep(0.,6.,vW.y));
 float light=(.50+.16*soft+.50*nl*sh)*low*mix(.93,1.,vA);
 vec3 day=mix(vec3(.60,.635,.68),vec3(1.),smoothstep(.36,1.0,light)), night=mix(vec3(.05),vec3(.30,.31,.33),smoothstep(.35,1.1,light));
 vec3 c=mix(day,night,uPlate);
 if(vK>4.5){ c=uBg*mix(.968,1.03,smoothstep(.85,1.3,vA))*mix(mix(.86,1.,sh),1.,uPlate*.6); far=exp(-dist*.0022); }
 else if(vK>1.5&&vK<3.5){ float me=1.-step(.5,abs(vK-uTintKind)); vec3 glass=mix(vec3(.70,.735,.77)*mix(.82,1.,light),vec3(.02),uPlate); c=mix(glass,uTint*mix(.84,1.04,light),uTintOn*me); }
 c=mix(uBg,c,far);
 float k=rule(vH,1.,8.); vec3 plan=mix(uBg,mix(uInk,vec3(1.),uPlate),k*.55); if(vK>1.5&&vK<3.5&&uTintOn>.5) plan=mix(uBg,uTint,max(k,.35));
 float show=max(max(L,min(R*1.4,1.)),1.-smoothstep(0.,190.,g)*step(uDraw,.9999)-step(1.,uDraw));
 gl_FragColor=vec4(mix(c,plan,clamp(show,0.,1.)),1.);
}`
});

export const outline = () => new THREE.ShaderMaterial({
  uniforms: U, transparent: true, depthWrite: false,
  vertexShader: /* glsl */`attribute float aF; varying float vO; varying vec3 vW; uniform vec2 uRes; uniform float uDpr;
void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vec4 v=viewMatrix*w; float px=aF*projectionMatrix[1][1]*uRes.y*.5/max(-v.z,.1)/uDpr; vO=smoothstep(2.,8.,px)*exp(v.z*.0016); gl_Position=projectionMatrix*v; }`,
  fragmentShader: common + /* glsl */`varying float vO; varying vec3 vW; void main(){ float g=grown(vW); if(g<0.) discard; float a=.15+.75*lens()+ring(vW)+.6*(1.-smoothstep(0.,220.,g))*step(uDraw,.9999); gl_FragColor=vec4(mix(uInk,vec3(1.),uPlate),vO*min(a,.9)); }`
});

export const dots = () => new THREE.ShaderMaterial({
  uniforms: { ...U, uMix: { value: 1 }, uSize: { value: 1 }, uSwirl: { value: 0 }, uHand: { value: new THREE.Vector3(1e6, 0, 0) }, uSway: { value: 0 }, uNone: { value: new THREE.Color('#b3babf') }, uOnly: { value: new THREE.Vector4(0, 0, 0, 0) } },
  transparent: true,
  vertexShader: /* glsl */`
attribute vec3 aFrom; attribute vec4 aInkA,aInkB; attribute float aR; uniform float uMix,uSize,uSwirl,uTime,uDpr,uSway,uDraw; uniform vec2 uRes; uniform vec3 uHand,uFocus; uniform vec4 uPulse; varying vec4 vC;
void main(){ float t=clamp(uMix*1.5-aR*.5,0.,1.); t=t*t*(3.-2.*t);
 vec3 p=mix(aFrom,position,t); float fly=sin(t*3.14159), a=aR*39.;
 p+=fly*uSwirl*vec3(sin(a+t*4.),.55+.8*fract(aR*13.),cos(a*1.3+t*3.));
 p+=uSway*vec3(sin(uTime*.5+a),cos(uTime*.4+a*2.),sin(uTime*.45+a*3.));
 float d=length(p.xz-uPulse.xz); p.y+=exp(-pow((d-uPulse.w*95.)/9.,2.))*exp(-uPulse.w*1.25)*(5.+6.*fract(aR*7.));
 vec3 h=p-uHand; float push=exp(-dot(h,h)/260.); p+=normalize(h+vec3(.001))*push*9.+push*4.*vec3(sin(uTime*2.+a),cos(uTime*2.+a),0.);
 vC=mix(aInkA,aInkB,t);
 vec4 v=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*v;
 gl_PointSize=clamp(uSize*projectionMatrix[1][1]*uRes.y*.5/max(-v.z,.1),1.4*uDpr,16.*uDpr); if(uDraw<1.&&length(p.xz-uFocus.xz)>uDraw*1500.-60.) gl_Position=vec4(2.,2.,2.,1.); }`,
  fragmentShader: common + /* glsl */`varying vec4 vC; uniform vec3 uNone; uniform vec4 uOnly;
void main(){ float r=length(gl_PointCoord-.5); if(r>.5) discard; vec3 c=mix(uNone,vC.rgb,step(.5,vC.a));
 float other=uOnly.a*step(.03,length(vC.rgb-uOnly.rgb)+step(vC.a,.5)); c=mix(c,mix(vec3(.80,.82,.835),vec3(.2),uPlate),other*.9);
 gl_FragColor=vec4(c,1.-smoothstep(.38,.5,r)); }`
});
