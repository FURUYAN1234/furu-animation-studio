// Browser source. Bundle against three 0.187.0 with esbuild, no network dependencies at runtime.
import {createFx} from './fx-view.js';
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {ShaderPass} from 'three/addons/postprocessing/ShaderPass.js';
import {poseAt} from './three-plan.mjs';

const noise=`
float hash(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.54);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
float fbm(vec2 p){float s=0.;float a=.5;for(int i=0;i<5;i++){s+=a*noise(p);p=mat2(1.63,1.21,-1.21,1.63)*p+13.;a*=.52;}return s;}`;
const vertexShader=`varying vec3 pos;void main(){vec4 w=modelMatrix*vec4(position,1.);pos=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`;
const skyShader=`varying vec3 pos;uniform float dawn,time;`+noise+`
void main(){
 vec3 d=normalize(pos-cameraPosition);float h=max(0.,d.y);
 vec3 sun=normalize(vec3(.32,.13,-1.));float s=max(0.,dot(sun,d));
 vec3 c=mix(mix(vec3(.035,.32,.54),vec3(1.9,.66,.29),dawn),mix(vec3(.003,.011,.06),vec3(.046,.115,.39),dawn),smoothstep(.0,.66,h));
 vec2 uv=d.xz/(.07+h)*vec2(1.4,3.2)+vec2(time*.03,0.);
 float n=fbm(uv);float cloud=smoothstep(.48,.78,n)*smoothstep(.02,.16,h);
 c=mix(c,mix(vec3(.05,.26,.42),mix(vec3(2.,.86,.5),vec3(.26,.18,.38),smoothstep(.46,.69,n)),dawn),cloud*.85);
 c+=mix(vec3(.25,.8,1.),vec3(1.,.52,.18),dawn)*(pow(s,14.)*.55+pow(s,180.)*2.+smoothstep(.998,.9983,s)*4.);
 c+=smoothstep(.998,1.,hash(floor(d.xy*520.)))*h*(1.-dawn);
 gl_FragColor=vec4(c,1.);}`;
const waterShader=`varying vec3 pos;uniform float time,dawn;uniform mat4 vp;uniform sampler2D reflection;`+noise+`
void main(){
 vec2 q=pos.xz*vec2(.78,3.9);
 float ripple=fbm(q+vec2(time*.63,-time*.84))-.5;
 vec4 r=vp*vec4(pos,1.);vec2 uv=r.xy/r.w*.5+.5;
 vec3 v=normalize(cameraPosition-pos);
 float f=pow(1.-clamp(v.y,0.,1.),4.);
 uv+=vec2(ripple*.023,ripple*.085)/max(1.,r.w*.085);
 vec3 c=texture2D(reflection,clamp(uv,.001,.999)).rgb;
 c=mix(vec3(.003,.025,.055),c*vec3(.69,.87,1.),.47+.52*f);
 #ifdef STUDIO_WAVES
 vec2 slope=vec2(cos(pos.x*2.3+time*1.6)+sin(pos.z*3.4-time*2.2),sin(pos.x*1.1+pos.z*4.2-time*1.9));
 vec3 across=refract(-v,normalize(vec3(.16*slope.x,1.,.18*slope.y)),.7519);
 float ray=sin(12.*across.x+q.x+time)*cos(9.*across.z+q.y*.74-time);
 c=mix(c,vec3(.02,.29,.35)*(.65+.28*ray),.39*(1.-f));
 c+=vec3(.1,.36,.45)*pow(max(0.,ray),8.);
 #endif
 float glint=pow(max(0.,dot(normalize(vec3(.32,.13,-1.)),reflect(-v,normalize(vec3(ripple*.25,1.,ripple*.72))))),520.);
 gl_FragColor=vec4(c+mix(vec3(.32,.86,1.),vec3(1.,.55,.17),dawn)*glint*3.,1.);}`;
export async function createView(canvas,p,url,width,aux){
 const [w,h]=p.vertical?[width*9/16,width]:[width,width*9/16];
 const bytes=await (await fetch(url)).arrayBuffer();
 const manager=new T.LoadingManager();
 manager.setURLModifier(value=>{if(!value.startsWith('blob:'))throw Error('GLB外部参照');return value});
 const gltf=await new GLTFLoader(manager).parseAsync(bytes,'');
 const surface=document.createElement('canvas');
 canvas.width=w;canvas.height=h;
 const ctx=canvas.getContext('2d',{alpha:false});
 const renderer=new T.WebGLRenderer({canvas:surface,antialias:true,preserveDrawingBuffer:true});
 renderer.setSize(w,h,false);renderer.toneMapping=T.ACESFilmicToneMapping;
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(42,w/h,.04,500);
 const mixer=new T.AnimationMixer(gltf.scene);
 if(gltf.animations.length){
  const clip=gltf.animations[p.clip];
  if(!clip)throw Error('GLB内のアニメーション番号を確認してください');
  const action=mixer.clipAction(clip);action.clampWhenFinished=true;action.setLoop(T.LoopOnce,1);action.play();
 }
 scene.add(gltf.scene);
 scene.background=new T.Color(0x0b172c);
 scene.fog=new T.FogExp2(0x204966,p.fog);
 const ambient=new T.HemisphereLight(0xbbeaff,0x6285ba,1.28),key=new T.DirectionalLight(0xffddb5,2.1);
 key.position.set(4,8,-4);scene.add(ambient,key);
 const uniforms={dawn:{value:0},time:{value:0},reflection:{value:null},vp:{value:new T.Matrix4()}};
 let sky,water,mirror,rt;
 if(p.sky){
  sky=new T.Mesh(new T.SphereGeometry(350,48,24),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,uniforms,vertexShader,fragmentShader:skyShader}));
  sky.renderOrder=-10;scene.add(sky);
 }
 if(p.water||p.fx?.effects.includes('water')){
  rt=new T.WebGLRenderTarget(Math.floor(w*.65),Math.floor(h*.65),{type:T.HalfFloatType});
  mirror=camera.clone();uniforms.reflection.value=rt.texture;
  water=new T.Mesh(new T.PlaneGeometry(500,500),new T.ShaderMaterial({defines:p.fx?.effects.includes('water')?{STUDIO_WAVES:1}:{},uniforms,vertexShader,fragmentShader:waterShader}));
  water.rotation.x=-Math.PI/2;if(p.fx?.effects.includes('water'))water.position.y=.035;scene.add(water);
 }
 let dust;
 if(p.stars){
  let seed=2753;const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const geo=new T.BufferGeometry(),positions=[],colors=[];
  for(let j=0;j<p.stars;j++){positions.push(rand()*100-50,rand()*42-2,rand()*110-65);colors.push(...(rand()<.28?[3,1.1,.26]:[.36,1.6,2.4]))}
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  dust=new T.Points(geo,new T.PointsMaterial({size:.064,vertexColors:true,transparent:true,opacity:.83,blending:T.AdditiveBlending,depthWrite:false}));
  scene.add(dust);
 }
 const fx=aux?createFx(renderer,scene,camera,p,aux):null;
 const composer=new EffectComposer(renderer);
 composer.renderTarget1.samples=2;composer.renderTarget2.samples=2;
 composer.addPass(new RenderPass(scene,camera));
 if(p.bloom)composer.addPass(new UnrealBloomPass(new T.Vector2(w,h),p.bloom,.65,.83));
 const finish=new ShaderPass({uniforms:{tDiffuse:{value:null},frame:{value:0}},
 vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:`varying vec2 v;uniform sampler2D tDiffuse;uniform float frame;void main(){
 vec2 u=v-.5;vec3 c=texture2D(tDiffuse,v).rgb;
 c*=1.-.65*dot(u,u); c+=.012*sqrt(max(c,vec3(.01)))*(fract(sin(dot(v+frame*.0001,vec2(12.9898,78.233)))*43758.5453)-.5);
 gl_FragColor=vec4(c,1.);}`});
 composer.addPass(finish);composer.addPass(new OutputPass());
 const night=new T.Color(0x136585),morning=new T.Color(0xffad86);
 function lettering(frame){
  ctx.drawImage(surface,0,0);
  const opening=Math.min(p.frames*.42,58),ending=Math.min(p.frames*.4,56);
  const phase=frame<opening?1:frame>=p.frames-ending?2:0;
  if(!phase)return;
  const lead=phase===1?Math.min(1,frame/8,(opening-frame)/10):Math.min(1,(frame-p.frames+ending)/11);
  const margin=w*.052,x=phase===1?w-margin:margin;
  const grad=ctx.createLinearGradient(0,h*.65,0,h);
  grad.addColorStop(0,'rgba(2,9,28,0)');grad.addColorStop(1,'rgba(2,9,28,.84)');
  if(phase===1&&!p.title&&!p.author||phase===2&&!p.credit)return;
  ctx.save();ctx.globalAlpha=lead;ctx.fillStyle=grad;ctx.fillRect(0,h*.65,w,h*.35);
  ctx.textAlign=phase===1?'right':'left';ctx.shadowColor='#0a1226';ctx.shadowBlur=w*.006;
  const size=Math.min(w,h);
  function line(text,y,px,color,font){
   ctx.font=px*size+'px '+font;ctx.fillStyle=color;ctx.letterSpacing=px*size*.13+'px';ctx.fillText(text,x,h*y+(1-lead)*size*.018,w-2*margin);
  }
  if(phase===1){
   line(p.title,.86,.071,'#fff9e6','"Yu Mincho","Noto Serif CJK JP",serif');
   line(p.author,.931,.031,'#ffcf78','Georgia,serif');
  }else line(p.credit,.919,.036,'#fff1ca','Georgia,serif');
  ctx.restore();
 }
 function draw(frame){
  let position=frame;
  if(p.fx?.effects.includes('ease')){
   const i=p.keys.findIndex(k=>k.frame>frame);
   if(i>0&&!p.keys[i].cut&&!p.keys[i-1].linear){
    const a=p.keys[i-1].frame,d=p.keys[i].frame-a,u=(frame-a)/d;
    position=a+d*u*u*u*(10+u*(6*u-15));
   }
  }
  const k=poseAt(p.keys,position),t=frame/24;
  fx?.update(frame);
  camera.position.fromArray(k.eye);camera.lookAt(...k.target);camera.rotateZ(k.roll*Math.PI/180);
  camera.fov=k.fov;camera.updateProjectionMatrix();camera.updateMatrixWorld();
  if(gltf.animations.length){const a=mixer.clipAction(gltf.animations[p.clip]);a.reset().play();mixer.setTime(t)}
  if(dust){dust.position.y=Math.sin(t*.36)*1.3;dust.rotation.y=t*.022}
  renderer.toneMappingExposure=k.exposure;uniforms.time.value=t;uniforms.dawn.value=k.dawn;finish.uniforms.frame.value=frame;
  scene.fog.color.copy(night).lerp(morning,k.dawn);key.intensity=1.6+k.dawn*2.1;
  if(sky)sky.position.copy(camera.position);
  if(water){
   mirror.position.copy(camera.position);mirror.position.y*=-1;
   mirror.up.set(0,1,0).applyQuaternion(camera.quaternion);mirror.up.y*=-1;
   mirror.lookAt(k.target[0],-k.target[1],k.target[2]);mirror.fov=k.fov;mirror.updateProjectionMatrix();mirror.updateMatrixWorld();
   uniforms.vp.value.multiplyMatrices(mirror.projectionMatrix,mirror.matrixWorldInverse);
   water.visible=false;if(sky)sky.position.copy(mirror.position);
   renderer.setRenderTarget(rt);renderer.render(scene,mirror);renderer.setRenderTarget(null);
   water.visible=true;if(sky)sky.position.copy(camera.position);
  }
  (fx?.glow??composer).render(0);lettering(frame);if(renderer.getContext().isContextLost())throw Error('WebGL描画が中断しました');
 }
 function dispose(){
  scene.traverse(o=>{o.geometry?.dispose();for(const m of [o.material].flat())if(m){
   for(const x of Object.values(m))if(x?.isTexture)x.dispose();m.dispose();
  }});
  fx?.dispose();rt?.dispose();composer.passes.forEach(pass=>pass.dispose?.());composer.dispose();renderer.dispose();
 }
 return {draw,dispose};
}
export {poseAt};
