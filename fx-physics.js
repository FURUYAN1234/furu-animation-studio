import R from '@dimforge/rapier3d-compat';
let ready;
export async function shards(frames){
 await (ready??=R.init());
 const world=new R.World({x:0,y:-9.81,z:0});
 try{
  world.timestep=1/96;
  world.createCollider(R.ColliderDesc.cuboid(24,.1,24).setTranslation(0,-.1,0));
  const bodies=Array.from({length:28},(_,i)=>{
   const a=i*2.39996,r=.35+.42*(i%4);
   const b=world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(.42*(i%7-3),1.2+.38*Math.floor(i/7)+.3*Math.cos(a),-5+Math.sin(a)*.6)
    .setLinvel(Math.cos(a)*r,1+i%6*.52,Math.sin(a)*r).setAngvel({x:i%5,y:2,z:-3}));
   world.createCollider(R.ColliderDesc.cuboid(.16,.16,.16).setRestitution(.53),b);return b;
  });
  return {kind:'shards',frames:Array.from({length:Math.min(frames,240)},()=>{
   for(let sub=0;sub<4;sub++)world.step();
   return bodies.flatMap(b=>{const p=b.translation(),q=b.rotation();return [p.x,p.y,p.z,q.x,q.y,q.z,q.w].map(x=>+x.toFixed(5))});
  })};
 }finally{world.free()}
}