import * as T from 'three';

export function sera({gM,sun,sea,sky,banks,windows,boats,villageLine,villageLanes,haloTex,animated,day}){
  const hemi=gM.children.find(o=>o.isHemisphereLight);
  const iron=new T.MeshStandardMaterial({color:0x314053,metalness:.37,roughness:.48});
  const amber=new T.MeshBasicMaterial({color:0xffdfa1,fog:false});
  const pool=new T.MeshBasicMaterial({map:haloTex,transparent:true,depthWrite:false,blending:T.AdditiveBlending,color:0xffbc60});
  const glow=new T.SpriteMaterial({map:haloTex,transparent:true,depthWrite:false,blending:T.AdditiveBlending,color:0xffbb5c,fog:false});
  const positions=[];
  for(const [i,z] of [21.5,25,29.3,33,37,41,45,49,51.4].entries()){
    positions.push([villageLine(z,2)+(i%2?1:-1)*1.79,villageLine(z,1),z]);
  }
  for(const lane of villageLanes){
    const x=lane.left+1;
    if(Math.abs(x-villageLine(lane.z,2))>3)positions.push([x,lane.height(x,lane.z),lane.z-.57]);
  }
  positions.push([-9,0,11.1],[9,0,11.1],[-4.5,0,18],[4.5,0,18],[-1.5,1.1,2.25],[1.5,1.1,6.35],[-1.5,1.1,10.45]);
  const obj=new T.Object3D();
  function batch(geo,mat,items,place){
    const mesh=new T.InstancedMesh(geo,mat,items.length);
    items.forEach((v,i)=>{
      obj.rotation.set(0,0,0);obj.scale.setScalar(1);
      place(obj,v,i);obj.updateMatrix();mesh.setMatrixAt(i,obj.matrix);
    });
    mesh.userData.noShadow=true;
    gM.add(mesh);return mesh;
  }
  const lampHeight=(z)=>z<11?1.32:2.68;
  batch(new T.CylinderGeometry(.041,.085,1,7),iron,positions,(o,[x,y,z])=>{
    o.scale.y=lampHeight(z);o.position.set(x,y+o.scale.y/2,z);
  });
  batch(new T.CylinderGeometry(.17,.123,.36,6),amber,positions,(o,[x,y,z])=>o.position.set(x,y+lampHeight(z)+.16,z));
  batch(new T.ConeGeometry(.26,.205,6),iron,positions,(o,[x,y,z])=>o.position.set(x,y+lampHeight(z)+.44,z));
  batch(new T.CylinderGeometry(.15,.16,.07,6),iron,positions,(o,[x,y,z])=>o.position.set(x,y+lampHeight(z),z));
  const halos=[];
  function shine(group,x,y,z,size){
    const sprite=new T.Sprite(glow);sprite.position.set(x,y,z);sprite.scale.set(size,size,1);
    group.add(sprite);halos.push(sprite);
  }
  for(const [x,y,z] of positions)shine(gM,x,y+lampHeight(z)+.15,z,1.74);
  const pools=batch(new T.PlaneGeometry(1,1).rotateX(-Math.PI/2),pool,positions,(o,[x,y,z])=>{
    o.position.set(x,z<11?.021:y+.039,z);o.scale.set(3.2,1,3.8);
    if(z>19 && Math.abs(x-villageLine(z,2))<2)o.rotation.x=-Math.atan(villageLine(z+.5,1)-villageLine(z-.5,1));
  });
  const panes=[];
  for(const [i,[x,y,z,w,h]] of windows.entries()){
    if(i%7===4)continue;
    for(const a of [-1,1])for(const b of [-1,1])panes.push([x+a*w*.244,y+b*h*.24,z,w*.425,h*.432,i]);
  }
  const glass=new T.MeshBasicMaterial({transparent:true,depthWrite:false,side:T.DoubleSide});
  const lights=batch(new T.PlaneGeometry(),glass,panes,(o,[x,y,z,w,h])=>{
    o.position.set(x,y,z);o.scale.set(w,h,1);
  });
  panes.forEach((v,i)=>lights.setColorAt(i,new T.Color([0xffcc79,0xffac52,0xffe3aa][v[5]%3]).multiplyScalar(1.7)));
  const lampGeo=new T.SphereGeometry(.15,8,5),mast=new T.CylinderGeometry(.032,.045,1.3,6);
  for(const boat of boats){
    const pole=new T.Mesh(mast,iron);pole.position.set(0,1.02,-1.25);boat.g.add(pole);
    const bulb=new T.Mesh(lampGeo,amber);bulb.position.set(0,1.69,-1.25);boat.g.add(bulb);
    shine(boat.g,0,1.69,-1.25,4.3);
  }
  const starCoords=[];
  for(let i=0;i<470;i++){
    const a=2.39996*i,h=.08+.9*((i*173)%471)/471,r=Math.sqrt(1-h*h);
    starCoords.push(198*r*Math.cos(a),198*h,198*r*Math.sin(a));
  }
  const stars=new T.Points(new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(starCoords,3)),
    new T.PointsMaterial({color:0xfff4da,size:.38,fog:false,transparent:true,depthWrite:false}));
  gM.add(stars);
  const u=sky.uniforms,night={value:0},mist=new T.Color(),tmp=new T.Color();
  sea.userData.night=night;
  let previous=-1;
  animated.push(()=>{
    if(!gM.visible)return;
    const {k}=day(),n=1-k;
    if(n===previous)return;
    previous=night.value=n;
    const dusk=4*n*k,on=T.MathUtils.smoothstep(n,.16,.78);
    function tint(c,dark,light,evening){
      c.setHex(dark).lerp(tmp.setHex(light),k);
      if(evening)c.lerp(tmp.setHex(evening),dusk*.91);
    }
    tint(u.seaHaze.value,0x243455,0xd6e8eb,0xff9666);
    tint(u.lowBlue.value,0x17284e,0x84b7d4,0xa5749d);
    tint(u.highBlue.value,0x060e26,0x2d76b0,0x49578e);
    tint(mist,0x1e2c4e,0xc9dfea,0xda9179);
    u.sunAxis.value.set(-38,32-46*n,-34).normalize();
    u.sunTint.value.setHex(0xffe6be).lerp(tmp.setHex(0xff8846),dusk).multiplyScalar(k);
    hemi.intensity=.44+.53*k;sun.intensity=.26+2.31*k;
    tint(hemi.color,0x9daff3,0xbcd9f3,0xffc7ad);
    tint(hemi.groundColor,0x4e547e,0xaa9b8a,0x976262);
    tint(sun.color,0x93acff,0xffe0b5,0xff975e);
    for(const {cloud} of banks)tint(cloud.material.color,0x2b3859,0xffffff,0xffb397);
    tint(sea.material.emissive,0x020815,0x081d2b);
    stars.material.opacity=.85*on;
    glow.opacity=.78*on;pool.opacity=.56*on;glass.opacity=.79*on;
    lights.visible=pools.visible=stars.visible=on>.001;
    for(const s of halos)s.visible=lights.visible;
    amber.color.setHex(0xc3bba4).lerp(tmp.setHex(0xffc565).multiplyScalar(3.7),on);
  });
  mist.setHex(0xc9dfea);
  return {mist,night};
}
