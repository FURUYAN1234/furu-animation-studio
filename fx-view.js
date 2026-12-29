import * as T from 'three';
import {ParticleSystem,BatchedRenderer,ConstantValue,ConstantColor,Vector4} from 'three.quarks';
import {EffectComposer,RenderPass,EffectPass,BloomEffect,VignetteEffect,ToneMappingEffect,ToneMappingMode} from 'postprocessing';

const colors={sparks:[5,1.65,.24,1],fire:[2.6,.26,.018,.75],magic:[.44,2.2,4,.86],smoke:[.24,.29,.36,.065],rain:[.56,.86,1,.55]};
function emitter(kind,scene,batch){
 let seed=57391;
 const rnd=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
 const rain=kind==='rain',smoke=kind==='smoke',fire=kind==='fire',magic=kind==='magic';
 const map=document.createElement('canvas');map.width=map.height=64;
 const c=map.getContext('2d');c.translate(32,32);
 if(rain){c.rotate(.15);c.scale(.045,1)}
 const g=c.createRadialGradient(0,0,0,0,0,32);g.addColorStop(0,'white');g.addColorStop(.26,'#ffffffad');g.addColorStop(1,'#ffffff00');
 c.fillStyle=g;c.fillRect(-32,-32,64,64);
 const mat=new T.MeshBasicMaterial({transparent:true,blending:smoke?T.NormalBlending:T.AdditiveBlending,depthWrite:false,map:new T.CanvasTexture(map)});
 const shape={type:'studio',update(){},initialize(p){
  const a=rnd()*Math.PI*2,r=rnd(),dx=Math.cos(a),dz=Math.sin(a);
  if(rain){p.position.set(rnd()*16-8,6,rnd()*22-16);p.velocity.set(-1.2,-10-rnd()*4,0)}
  else if(magic){p.position.set(dx*1.35,1.65+dz*1.35,-5.5+r*.5);p.velocity.set(-dz*.4,dx*.4,r-.5)}
  else if(smoke||fire){p.position.set(dx*.48*r,smoke?1.3:.06,dz*.48*r-5);p.velocity.set(.36*dx,smoke?1+r:1.4+r*2.2,.28*dz)}
  else{p.position.set(0,.14,-5);p.velocity.set(dx*r*3,1+r*3,dz*r*3)}
 }};
 const system=new ParticleSystem({duration:100,looping:true,shape,material:mat,
  startColor:new ConstantColor(new Vector4(...colors[kind])),startLife:new ConstantValue(rain?.66:smoke?1.8:magic?1.6:.67),
  startSize:new ConstantValue(rain?.45:smoke?1.25:fire?.43:magic?.095:.07),emissionOverTime:new ConstantValue(rain?1550:smoke?22:fire?110:200),
  behaviors:[{type:'studio',initialize(){},reset(){},frameUpdate(){},update(p,dt){
   const t=p.age/p.life;p.color.w=colors[kind][3]*(1-t*t);
   if(kind==='sparks')p.velocity.y-=9.8*dt;
   if(fire){p.size.multiplyScalar(1-dt*1.9);p.size.y*=1+dt*1.35;p.color.y=.04+.42*(1-t)**3;p.color.x=3.1*(1-t*.65)}
  }}]});
 scene.add(system.emitter);batch.addSystem(system);
 return ()=>{seed=57391;system.restart()};
}
export function createFx(renderer,scene,camera,p,aux){
 const ids=p.fx.effects,has=x=>ids.includes(x);
 const batch=new BatchedRenderer();scene.add(batch);
 const reset=ids.filter(id=>Object.hasOwn(colors,id)).map(k=>emitter(k,scene,batch));
 let at=-1;
 const flame=has('fire')?new T.PointLight(0xff7021,5,6):null;
 if(flame){flame.position.set(0,.78,-5);scene.add(flame)}
 const tracks=aux.tracks.map(({kind,frames})=>{
  const n=frames[0].length/7;
  const mesh=new T.InstancedMesh(kind==='shards'?new T.OctahedronGeometry(.19).scale(.72,1.45,.78):new T.BoxGeometry(.15,1,.44),
   new T.MeshStandardMaterial({color:kind==='shards'?0xffce7e:0xe8b76d,emissive:kind==='shards'?0x9a460e:0x642713,metalness:.52,roughness:.19,flatShading:true}),n);
  mesh.frustumCulled=false;scene.add(mesh);
  const o=new T.Object3D();
  return f=>{const row=frames[Math.min(f,frames.length-1)];
   for(let i=0;i<n;i++){o.position.fromArray(row,i*7);o.quaternion.fromArray(row,i*7+3);o.updateMatrix();mesh.setMatrixAt(i,o.matrix)}
   mesh.instanceMatrix.needsUpdate=true};
 });
 if(aux.trees){
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(aux.trees.positions,3));geo.setIndex(aux.trees.indices);geo.computeVertexNormals();
  const forest=new T.InstancedMesh(geo,new T.MeshStandardMaterial({color:0x427b64,roughness:1,side:T.DoubleSide}),70);
  const o=new T.Object3D();
  for(let i=0;i<70;i++){
   o.position.set((i%2?1:-1)*(3.55+(i*19%23)*.22),0,-2-i*.53);
   o.rotation.y=i*2.4;o.scale.setScalar(2.3+(i*31%27)*.15);o.updateMatrix();forest.setMatrixAt(i,o.matrix);
  }
  scene.add(forest);
 }
 let glow;
 if(has('glow')){
  renderer.toneMapping=T.NoToneMapping;
  glow=new EffectComposer(renderer,{frameBufferType:T.HalfFloatType});
  glow.addPass(new RenderPass(scene,camera));
  glow.addPass(new EffectPass(camera,new BloomEffect({mipmapBlur:true,luminanceThreshold:.65,intensity:p.bloom*2}),new VignetteEffect({darkness:.35}),new ToneMappingEffect({mode:ToneMappingMode.ACES_FILMIC})));
 }
 return {glow,update(frame){
   if(flame)flame.intensity=6+1.2*Math.sin(frame*1.45)+Math.cos(frame*.43);
   if(reset.length){
    if(frame<at){reset.forEach(fn=>fn());at=-1}
    if(at<0)for(let i=0;i<38;i++)batch.update(1/24);
    while(at<frame){batch.update(1/24);at++}
   }
   tracks.forEach(f=>f(frame));
 },dispose(){glow?.dispose()}};
}