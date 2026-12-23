import * as T from 'three';
import { Avatar } from './avatars.js?v=20261218z';

// Una serie di istanze per forma, indipendente dal numero di ciuffi e rocce.
export function paesaggio(id,g,cx,world,encounter){
  const {animated,canvasTex}=world.kit;
  let seed=cx;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const pick=a=>a[Math.floor(rand()*a.length)];
  const batches=new Map(), dummy=new T.Object3D();
  const tau=Math.PI*2, {sin,cos}=Math;
  const shapes={
    mass:new T.IcosahedronGeometry(1,1), chip:new T.IcosahedronGeometry(1,0),
    blade:new T.ConeGeometry(1,1,4), column:new T.CylinderGeometry(.74,1,1,7),
    ring:new T.TorusGeometry(1,.055,5,28).rotateX(-Math.PI/2),
    pane:new T.BoxGeometry(), oval:new T.SphereGeometry(1,8,6)
  };
  function put(shape,color,x,y,z,w,h,d,yaw=0,tilt=0,roll=0){
    dummy.position.set(x,y,z);dummy.scale.set(w,h,d);dummy.rotation.set(tilt,yaw,roll,'YXZ');dummy.updateMatrix();
    if(!batches.has(shape))batches.set(shape,[]);
    batches.get(shape).push([dummy.matrix.clone(),new T.Color(color)]);
  }
  function flush(){
    const mat=new T.MeshLambertMaterial({color:0xffffff});
    const levels=[];
    for(const [key,items] of batches){
      const m=new T.InstancedMesh(shapes[key],mat,items.length);
      m.position.x=cx;
      items.forEach(([matrix,col],i)=>{m.setMatrixAt(i,matrix);m.setColorAt(i,col)});
      g.add(m);
      if(key==='mass'||key==='oval'||key==='ring'||key==='blade'){
        const low=key==='ring'?new T.TorusGeometry(1,.055,3,14).rotateX(-Math.PI/2):
          key==='blade'?new T.ConeGeometry(1,1,3):shapes.chip;
        levels.push([m,low,shapes[key]]);
      }
    }
    g.userData.setDetail=low=>{
      for(const [mesh,simple,full] of levels)mesh.geometry=low?simple:full;
    };
  }
  function actor(kind,x,z,y,yaw,floating=false){
    const av=new Avatar(kind,0xffebb2,null,{noShadow:floating});
    av.g.position.set(cx+x,y,z);av.g.rotation.y=yaw;g.add(av.g);
    if(!floating)world.solids.push({x:cx+x,z,r:.31});
    animated.push((t,dt)=>{
      if(!g.visible)return;
      if(kind==='spiritoAcqua')return;
      av.update(dt,0,t);
      if(kind!=='zeffira')av.head.rotation.y=.22*sin(t*.71+x);
      if(floating)av.g.position.y=y+.13*sin(t*1.6);
    });
    return av;
  }
  const woods=id==='selva',river=id==='risacca',mount=id==='monte';
  const rocks=woods?[0x314d43,0x49583f,0x617243]:river?[0x597782,0x839c9a,0x425968]:
    mount?[0x242439,0x474555,0x303241,0x575360]:[0xe9c389,0xead8b1,0xbf8656];
  // Dal bordo irregolare ai rilievi sullo sfondo.
  for(let i=0;i<78;i++){
    const a=rand()*tau,r=16.8+rand()*2.2,x=cos(a)*r,z=sin(a)*r;
    if((z>0 && Math.abs(x)<4)||(river && Math.abs(z+2)<3))continue;
    const h=(.6+rand()*2.6)*(mount?2:1);
    put('mass',pick(rocks),x,-1.7,z,1.3+rand(),h,1.6,a,.24*rand());
  }
  const ground=g.children.find(o=>o.geometry?.type==='CylinderGeometry' && o.geometry.parameters.radiusTop===16);
  if(ground){
    const map=canvasTex(512,512,c=>{
      c.fillStyle='#eeeae2';c.fillRect(0,0,512,512);
      for(let i=0;i<3400;i++){
        c.fillStyle=pick(['#30231624','#fffffa67','#64643438']);
        c.fillRect(rand()*512,rand()*512,1+rand()*6,1+rand()*2);
      }
    });
    map.wrapS=map.wrapT=T.RepeatWrapping;map.repeat.set(6,6);
    ground.material.map=map;ground.material.needsUpdate=true;
  }
  function tuft(x,z,size,palette){
    for(let i=0;i<6;i++){
      const a=i*tau/6,h=size*(.5+rand()*.65);
      put('blade',pick(palette),x+.12*cos(a),h*.39,z+.12*sin(a),.046,h,.085,a,.12,.19+rand()*.7);
    }
  }
  if(woods){
    const trees=g.children.filter(o=>o.children[0]?.geometry?.parameters?.height>=26);
    const old=g.children.find(o=>o.geometry?.parameters?.radiusBottom===2.4);
    if(old)trees.push({position:old.position,children:[old]});
    for(const tree of trees){
      const x=tree.position.x-cx,z=tree.position.z,r=tree.children[0].geometry.parameters.radiusBottom;
      for(let i=0;i<9;i++){
        const a=i*tau/9,h=4+rand()*9;
        put('column',pick([0x48392f,0x594532,0x756048]),x+r*.86*cos(a),h*.46,z+r*.86*sin(a),r*.21,h,r*.23,-a,0,.07);
        put('mass',pick(rocks),x+r*cos(a),.36,z+r*sin(a),.65,.42,.8,a);
        if(i%2)continue;
        const bx=x+3*cos(a),bz=z+3*sin(a);
        put('column',0x584736,bx,h*.52+2,bz,.35,5,.34,-a,0,-1.14);
        for(let j=0;j<5;j++){
          const px=bx+2*cos(a)+rand()*2-1,pz=bz+2*sin(a)+rand()*2-1;
          put('mass',pick([0xa3cfb8,0x588f7d,0x396859,0x81b69b]),px,h*.52+3+rand(),pz,1.8,.66,1.53,a);
          for(let k=0;k<4;k++)put('chip',0xbadad0,px+rand()*2-1,h*.52+2.7-rand(),pz,.09,.43,.09,a,.25);
        }
      }
    }
    for(let i=0;i<225;i++){
      const x=rand()*26-13,z=rand()*26-13;
      if(Math.hypot(x,z)>13.9||Math.abs(x+sin(z*.45))<2.1)continue;
      tuft(x,z,.24+rand()*.54,[0x316455,0x6d9954,0x9cad52,0x478574]);
      if(i%3===0)for(let k=0;k<4;k++)put('chip',pick([0x749df9,0x5455cb,0x98def4]),x+rand()*.3,.29+rand()*.2,z+rand()*.3,.095,.105,.09);
    }
    for(let i=0;i<120;i++){
      const a=i*.35,h=i*.081;
      put('chip',pick([0x739354,0xacc872,0x8cad80]),-4+2.42*cos(a),h,-2.5+2.42*sin(a),.18,.27,.11,-a,.4);
    }
    encounter(actor('zeffira',-3.1,5.5,.015,-2.58));
  }else if(mount){
    // Costoloni spezzati, con filoni ramificati che seguono il fianco.
    for(let j=0;j<24;j++){
      const a=j*tau/24;
      for(let i=0;i<8;i++){
        const h=i*5+rand()*2,r=21*(1-h/45)+rand()*2;
        const x=2+r*cos(a),z=-26+r*sin(a);
        if(z>-14 && Math.abs(x)<8)continue;
        put('mass',pick(rocks),x,h,z,2.2+rand()*2,5+rand()*4,2+rand()*2,-a,0,.34);
        if(j%3===0)put('column',0xffbe55,x+2*cos(a),h,z+2*sin(a),.095,7,.085,-a,0,.36);
      }
    }
    for(let i=0;i<300;i++){
      const x=rand()*26-13,z=rand()*25-12;
      if(Math.hypot(x,z)>14||Math.abs(x)<1.9)continue;
      const r=.045+rand()**3*.4;
      put('chip',pick(rocks),x,.04,z,r*1.45,r*.6,r,rand()*tau,.27);
    }
    for(let i=0;i<=16;i++){
      const a=i*Math.PI/16;
      put('mass',pick(rocks),3.3*cos(a),3.3*sin(a),-13.89,.59,.78,.56,0,0,a);
      put('chip',0xefaf50,3.3*cos(a),3.3*sin(a),-13.34,.075,.27,.12,0,0,a);
    }
    for(let i=0;i<8;i++){
      let x=-11+i*3.5;
      for(let j=0;j<12;j++){
        const y=j*2.36+1,dx=rand()*2-1;
        const z=-26+Math.sqrt(Math.max(0,(20-(y+2)*.435)**2-(x-2)**2));
        if(z>-25 && (z<-14||y>9))put('column',0xffbf4f,x+dx*.5,y,z+.13,.057,2.7,.065,0,-.48,-Math.atan(dx/2.36));
        x+=dx;
      }
    }
    actor('custodeRoccia',2.24,-12.1,0,3.58);
  }else if(river){
    for(const side of [-1,1])for(let i=0;i<120;i++){
      const x=rand()*29-14.5,z=-2+side*(2.5+.34*sin(x*1.5)+rand()*.82);
      if(Math.abs(x-3)<1.35 || Math.hypot(x,z)>15)continue;
      const r=.12+rand()*.42;
      put('mass',pick(rocks),x,.03,z,r*1.6,r*.57,r,rand()*tau);
      if(i%2)tuft(x,z+side*.43,.5+rand()*.78,[0x2d6359,0x507e63,0x969b47]);
    }
    for(let i=0;i<70;i++){
      const a=rand()*tau,r=24+rand()*20,h=5+rand()*14;
      put('mass',pick(rocks),cos(a)*r,-6,sin(a)*r,5,h,5,a,.2);
    }
    for(const [x,z] of [[-9,-1.4],[-2,-3],[5,-1.2],[11,-2.6]]){
      for(let i=0;i<46;i++){
        const a=i*.69,h=i*.24,r=.51+.22*cos(h*1.4);
        put('chip',i%3?0xb8edfa:0xffffff,x+r*cos(a),h,z+r*sin(a),.05,.16+rand()*.23,.06,0,.25);
      }
      put('ring',0xf3ffff,x,.109,z,.83,.3,.83);
    }
    for(let i=0;i<160;i++){
      const x=rand()*27-13.5,z=rand()*25-12;
      if(Math.hypot(x,z)>14||Math.abs(x)<2||Math.abs(z+2)<4||Math.abs(x-3)<1.4)continue;
      tuft(x,z,.44,[0x548368,0x9ca554,0x6da292]);
      put('chip',0xbadfef,x,.35,z,.084,.085,.081);
    }
    // Libellule sopra l'acqua, senza occupare il guado.
    const insects=new T.InstancedMesh(shapes.oval,new T.MeshLambertMaterial({color:0xb0f6ea}),25);
    insects.position.x=cx;insects.frustumCulled=false;g.add(insects);
    animated.push(t=>{
      if(!g.visible)return;
      for(let i=0;i<5;i++){
        const x=-9+i*4+sin(t+i)*1.3,y=.69+.21*sin(2*t+i),z=-1+cos(t*.7+i);
        for(let j=0;j<5;j++){
          const side=j%2?1:-1;
          dummy.position.set(x+(j?.087*side:0),y,z+(j>2?.04:0));
          dummy.scale.set(j?.11:.025,.018,j?.028:.15);
          dummy.rotation.set(0,j>2?.3*side:0,j?side*.65*sin(t*34+i):0);
          dummy.updateMatrix();insects.setMatrixAt(i*5+j,dummy.matrix);
        }
      }
      insects.instanceMatrix.needsUpdate=true;
    });
    const riverSpirit=actor('spiritoAcqua',-.7,-1.9,0,0,true);
    riverSpirit.body.visible=false;
    animateRiver(world,g,riverSpirit.g);
  }else{
    const gold=0xc58a41,salt=0xffefd4;
    for(let i=0;i<9;i++){
      const y=2.2+i*3.23,r=2.2-y*.02;
      put('ring',gold,0,y,-13.6,r+.1,1.9,r+.1);
      for(let j=0;j<10;j++){
        const a=tau*(j+.5)/10;
        put('oval',0x497e99,sin(a)*r,y+1.42,-13.6+cos(a)*r,.28,1,.12,a);
      }
    }
    for(let i=0;i<12;i++){
      const a=i*tau/12+.26,x=cos(a)*12.5,z=sin(a)*12.5,h=6+i%4*3;
      if(z>10&&Math.abs(x)<4)continue;
      for(const y of [.26,1,h-.45,h+.04])put('ring',gold,x,y,z,1.31,1.65,1.31);
      for(let k=0;k<8;k++){
        const b=k*tau/8+Math.PI/8;
        for(let y=2.5;y<h-1;y+=3){
          const radius=1.16-.26*y/h,px=x+radius*sin(b),pz=z+radius*cos(b);
          put('pane',0x245276,px,y,pz,.47,1.25,.1,b);
          put('oval',0x4c879d,px,y+.61,pz,.234,.32,.053,b);
          put('pane',gold,px,y-.65,pz,.62,.11,.21,b);
        }
        put('column',salt,x+1.14*cos(b),h/2,z+1.14*sin(b),.085,h,.085);
      }
      put('oval',gold,x,h+3,z,.21,.31,.21);
      put('column',gold,x,h+3.46,z,.044,.98,.044);
    }
    for(let i=0;i<36;i++){
      const a=i*tau/36,r=22+rand()*20,h=4+rand()*16,x=r*cos(a),z=r*sin(a);
      put('column',pick([salt,0xdfba81,0xd7b7a0]),x,h/2-5,z,2,h+10,2);
      put('oval',i%2?gold:salt,x,h,z,1.68,2,1.68);
      put('column',gold,x,h+2,z,.06,2,.06);
    }
    for(let i=0;i<160;i++){
      const a=rand()*tau,r=9.4+rand()*2.1;
      if(Math.abs(cos(a))<.25)continue;
      tuft(r*cos(a),r*sin(a),.51,[0xb78b36,0xe7bd58,0xffdc83]);
    }
    for(const [x,z] of [[-6.5,-2.5],[6.5,-2.8],[-3.5,4.5]]){
      for(let i=-5;i<=5;i++){
        put('pane',i%2?salt:gold,x+i*.21,2.06,z+.84,.205,.26,.055);
        put('oval',i%2?salt:gold,x+i*.21,1.94,z+.84,.102,.107,.04);
      }
      actor(x>0?'mercante':'solare',x,z-.81,.061,Math.PI);
    }
    const plaza=g.children.find(o=>o.geometry?.parameters?.radiusTop===9);
    const tile=canvasTex(512,512,c=>{
      c.fillStyle='#af956e';c.fillRect(0,0,512,512);
      for(let i=0;i<8;i++)for(let j=0;j<8;j++){
        c.fillStyle=pick(['#fff9ec','#fff1db','#faedd7']);c.fillRect(i*64+1,j*64+1,62,62);
        c.fillStyle='#c39847';c.beginPath();c.arc(i*64+32,j*64+32,3,0,tau);c.fill();
      }
    });
    tile.wrapS=tile.wrapT=T.RepeatWrapping;tile.repeat.set(2,2);
    plaza.material.map=tile;plaza.material.needsUpdate=true;
  }
  flush();
}

// Una cresta continua con filamenti trascinati in correnti opposte.
function animateRiver(world,group,root){
  const {animated,canvasTex}=world.kit;
  group.userData.riverRoot=root;
  const wave=new T.SphereGeometry(1,36,28);
  const pos=wave.attributes.position;
  for(let i=0;i<pos.count;i++){
    const u=(pos.getY(i)+1)/2;
    const x=pos.getX(i),z=pos.getZ(i);
    pos.setXYZ(i,x*(.81+.85*(1-u)**5)+.39*Math.sin(6*u)-.8*u**9,
      u*2.85-.44+x*.26*u,z*.6);
  }
  wave.computeVertexNormals();
  const water=new T.MeshPhongMaterial({color:0x168cb4,emissive:0x003957,
    specular:0xdcffff,shininess:47,transparent:true,opacity:.76,depthWrite:false});
  const body=new T.Mesh(wave,water);
  root.add(body);
  const foam=new T.MeshBasicMaterial({color:0xaaffff,transparent:true,opacity:.68,depthWrite:false});
  const streams=[];
  for(let k=0;k<5;k++){
    const path=[];
    for(let i=0;i<=32;i++){
      const u=i/32,a=u*5+k*1.257,r=1.28-.83*u;
      path.push(new T.Vector3(Math.cos(a)*r-.34*u,u*1.92+.05,Math.sin(a)*r*.76));
    }
    const strand=new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(path),36,k%2?.013:.047,5),k%2?foam:water);
    streams.push(strand);root.add(strand);
  }
  const map=canvasTex(128,128,c=>{
    c.translate(64,64);
    const glow=c.createRadialGradient(0,0,0,0,0,64);
    ['#ffffff','#95ecff','#413d94','#071448','#82ffff','transparent'].forEach((color,i)=>
      glow.addColorStop([0,.09,.38,.76,.88,1][i],color));
    c.fillStyle=glow;c.fillRect(-64,-64,128,128);
    c.fillStyle='#fff';
    for(let i=1;i<200;i++){
      const a=i*.049+i%2*Math.PI,r=i*.24+5*Math.sin(i*17);
      c.fillRect(Math.cos(a)*r,Math.sin(a)*r,2,2);
    }
    c.beginPath();c.arc(-22,-23,7,0,Math.PI*2);c.fill();
  });
  const eyes=[-1,1].map(side=>{
    const eye=new T.Sprite(new T.SpriteMaterial({map,depthWrite:false}));
    eye.position.set(-.35+.245*side,1.52+.045*side,.56);
    eye.scale.set(.32,.29,1);eye.renderOrder=4;root.add(eye);return eye;
  });
  const drops=new T.InstancedMesh(new T.SphereGeometry(1,7,5),foam,32);
  drops.frustumCulled=false;root.add(drops);
  const d=new T.Object3D();
  animated.push((t,dt,ctx)=>{
    if(!group.visible)return;
    const p=ctx?.me;
    if(p){
      const angle=Math.atan2(p.x-root.position.x,p.z-root.position.z)-root.rotation.y;
      root.rotation.y+=Math.atan2(Math.sin(angle),Math.cos(angle))*Math.min(1,dt*4);
    }
    const size=group.userData.riverSize??1;
    root.scale.set(size,size*(1+.055*Math.sin(t*1.9)),size);
    streams.forEach((s,i)=>s.rotation.y=.27*Math.sin(t*(i%2?1:-1)+i));
    eyes.forEach((e,i)=>e.material.rotation=.3*Math.sin(t+i));
    for(let i=0;i<drops.count;i++){
      const u=(t*.46+i*.618)%1,a=i*13.7+t*.54,r=1.36-u*.61;
      d.position.set(r*Math.cos(a)-.36*u,.05+u*(2.1+.65*Math.sin(i)),r*Math.sin(a));
      const size=.039*Math.sin(Math.PI*u);
      d.scale.set(size,size*1.65,size);d.updateMatrix();drops.setMatrixAt(i,d.matrix);
    }
    drops.instanceMatrix.needsUpdate=true;
  });
}
