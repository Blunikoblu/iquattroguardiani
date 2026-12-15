import * as T from 'three';

const gold=0xe7b458, pearl=0xffedd3, ink=0x203858, turquoise=0x478595;

// Elementi fissi raggruppati per materiale. Le coordinate sono locali al palazzo.
function batch(parent,material){
  const pos=[],rgb=[],faces=[],uv=[];
  function part(geo,x,y,z,hex,rx=0,ry=0,rz=0){
    const base=pos.length/3, tint=new T.Color(hex);
    geo.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x,y,z);
    const p=geo.attributes.position;
    for(let i=0;i<p.count;i++){
      pos.push(p.getX(i),p.getY(i),p.getZ(i));
      rgb.push(tint.r,tint.g,tint.b);
      uv.push(geo.attributes.uv.getX(i),geo.attributes.uv.getY(i));
    }
    for(let i=0;i<(geo.index?.count??p.count);i++)faces.push(base+(geo.index?geo.index.getX(i):i));
    geo.dispose();
  }
  function finish(){
    const geo=new T.BufferGeometry().setIndex(faces);
    geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
    geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    geo.computeVertexNormals();
    const obj=new T.Mesh(geo,material);
    obj.userData.noShadow=true;
    parent.add(obj);
  }
  function block(x,y,z,w,h,d,c){
    // Le superfici sottili sul pavimento richiedono solo la faccia superiore.
    if(h<.035)part(new T.PlaneGeometry(w,d),x,y+h/2,z,c,-Math.PI/2);
    else part(new T.BoxGeometry(w,h,d),x,y,z,c);
  }
  return {part,block,finish};
}

function diamond(g,x,y,w,h,fill){
  g.beginPath();g.moveTo(x,y-h);g.lineTo(x+w,y);g.lineTo(x,y+h);g.lineTo(x-w,y);g.closePath();
  g.fillStyle=fill;g.fill();g.stroke();
}
function rosette(g,x,y,r,n){
  g.save();g.translate(x,y);
  g.strokeStyle='#ffdf98';g.lineWidth=r*.038;
  for(let i=0;i<n;i++){
    g.rotate(Math.PI*2/n);
    diamond(g,0,-r*.55,r*1.52/n,r*.43,i%2?'#59cbd2':'#4388b6');
  }
  g.beginPath();g.arc(0,0,r*.17,0,Math.PI*2);g.fillStyle='#ffe2a4';g.fill();g.restore();
}
function glassPanel(g,w,h){
  g.fillStyle='#1d304d';g.fillRect(0,0,w,h);
  const arch=new Path2D();
  arch.moveTo(20,488);arch.lineTo(20,157);arch.quadraticCurveTo(20,79,128,18);
  arch.quadraticCurveTo(236,79,236,157);arch.lineTo(236,488);arch.closePath();
  g.strokeStyle='#e7b968';g.lineWidth=11;g.stroke(arch);g.save();g.clip(arch);
  const sky=g.createLinearGradient(0,0,0,h);
  sky.addColorStop(0,'#383475');sky.addColorStop(.43,'#5ea0c9');
  sky.addColorStop(.8,'#a4e7df');sky.addColorStop(1,'#ffdea6');
  g.fillStyle=sky;g.fillRect(0,0,w,h);
  g.strokeStyle='#364766';g.lineWidth=3;
  for(let i=-1;i<6;i++)for(let j=0;j<7;j++){
    diamond(g,24+i*52+(j%2)*26,164+j*54,26,54,(i+j)%3?'#e4faff24':'#6442994d');
  }
  for(const x of [49,127,205]){
    g.fillStyle='#2e4969';g.fillRect(x-4,164,9,325);
    g.fillStyle='#f9cd85';g.fillRect(x-1,164,3,325);
  }
  g.beginPath();g.arc(128,142,85,0,Math.PI*2);g.fillStyle='#203768';g.fill();
  g.strokeStyle='#ffe1a0';g.lineWidth=6;g.stroke();rosette(g,128,142,79,12);
  for(const x of [88,167])rosette(g,x,353,34,8);
  g.restore();
}
function stoneFloor(g,w,h){
  g.fillStyle='#718395';g.fillRect(0,0,w,h);
  for(let i=0;i<4;i++)for(let j=0;j<4;j++){
    const x=i*128,y=j*128;
    const wash=g.createLinearGradient(x,y,x+128,y+128);
    wash.addColorStop(0,'#fff2dc');wash.addColorStop(.56,(i+j)%2?'#d8dfe2':'#bed0d8');
    wash.addColorStop(1,'#e5e3dd');g.fillStyle=wash;g.fillRect(x+1,y+1,126,126);
    g.strokeStyle='#e1bb79';g.lineWidth=2;g.strokeRect(x+6,y+6,116,116);
    g.strokeStyle='#ffffff60';
    for(let k=0;k<4;k++){
      g.beginPath();g.moveTo(x+2,y+32*k);
      g.bezierCurveTo(x+87,y+40*k,x+45,y+22*k,x+126,y+29*k+26);g.stroke();
    }
  }
  g.strokeStyle='#d9ac67';
  for(let i=0;i<=4;i++)for(let j=0;j<=4;j++)diamond(g,i*128,j*128,15,15,'#2e5265');
}
function runner(g,w,h){
  g.fillStyle='#152a54';g.fillRect(0,0,w,h);
  for(const inset of [6,12,32,38]){
    g.fillStyle='#e3b670';g.fillRect(0,inset,w,3);g.fillRect(0,h-inset-3,w,3);
  }
  g.strokeStyle='#dca751';g.lineWidth=2;
  for(let x=0;x<w;x+=32)for(const y of [23,h-23])diamond(g,x,y,13,6,'#49a5a9');
  diamond(g,128,128,126,80,'#244674');
  diamond(g,128,128,94,69,'#153852');rosette(g,128,128,64,12);
}
export function palaceInterior(palace,PX,GZ,canvasTex){
  const decor=new T.Group();decor.position.set(PX,0,GZ);palace.add(decor);
  const alabaster=new T.MeshLambertMaterial({vertexColors:true,emissive:0x100d17});
  const masonry=batch(decor,alabaster),{block,part}=masonry;
  const windows=batch(decor,new T.MeshBasicMaterial({map:canvasTex(256,512,glassPanel),vertexColors:true}));
  const floorTex=canvasTex(512,512,stoneFloor);
  floorTex.wrapS=floorTex.wrapT=T.RepeatWrapping;floorTex.repeat.set(3.75,2.25);
  const marbleMat=new T.MeshStandardMaterial({map:floorTex,vertexColors:true,roughness:.69,emissive:0x19192a});
  const carpet=canvasTex(256,256,runner);carpet.wrapS=T.RepeatWrapping;carpet.repeat.x=6;
  const runnerMat=new T.MeshStandardMaterial({map:carpet,roughness:.76,emissive:0x080c20});
  const profile=[[0.415, 0.0], [0.415, 0.14], [0.35, 0.19], [0.35, 0.33], [0.29, 0.43], [0.255, 0.62], [0.212, 3.37], [0.25, 3.46], [0.27, 3.58], [0.37, 3.72], [0.405, 3.78], [0.405, 3.93]].map(([r,y])=>new T.Vector2(r,y));
  for(const side of [-1,1]){
    const z=side*6.13;
    for(const x of [1.46,3.91,7.27,9.7,12.4,15.77,18.16]){
      part(new T.LatheGeometry(profile,7),x,0,z,pearl);
      for(const [y,r] of [[.19,.369],[.5,.3],[3.49,.29],[3.76,.41]])
        part(new T.CylinderGeometry(r,r,.075,6,1,true),x,y,z,gold);
    }
    for(const [y,h,c] of [[3.92,.29,ink],[4.12,.1,gold],[4.32,.26,pearl],[10.78,.24,gold]])
      block(9.68,y,z,17.4,h,.76,c);
    block(9.68,8.94,side*6.42,17.4,9.05,.32,0x59728a);
    for(let i=0;i<4;i++){
      const x=3.26+i*4.29;
      windows.part(new T.PlaneGeometry(3.18,5.78),x,7.43,side*6.21,0xfffaff,0,side>0?Math.PI:0);
      for(const d of [-1,1])block(x+1.62*d,7.45,z,.13,5.94,.27,gold);
      block(x,4.59,z,3.56,.18,.55,pearl);
    }
    for(const x of [1.33,5.59,9.76,14.07,18.01]){
      part(new T.CylinderGeometry(.24,.35,6.42,10,1,true),x,7.55,z,pearl);
      for(const y of [4.57,10.48])block(x,y,z,.77,.24,.71,gold);
    }
    for(const x of [2.67,8.5,11.06,17.01]){
      block(x,1.67,z,1.95,2.89,.12,ink);
      block(x,1.67,z-side*.074,1.73,2.62,.06,0x366477);
      for(const y of [.39,2.95])block(x,y,z-side*.13,1.78,.052,.045,gold);
      part(new T.OctahedronGeometry(1).scale(.39,.76,.125),x,1.66,z-side*.12,gold);
      part(new T.OctahedronGeometry(1).scale(.24,.53,.105),x,1.66,z-side*.2,turquoise);
    }
  }
  for(const x of [1.33,5.59,9.76,14.07,18.01]){
    part(new T.TorusGeometry(6.11,.22,4,18,Math.PI).scale(1,.41,1),x,10.55,0,pearl,0,Math.PI/2);
  }
  for(let i=0;i<4;i++){
    const x=3.46+i*4.24;
    part(new T.TorusGeometry(1.69,.062,4,24).scale(1,1.52,1),x,12.42,0,gold,Math.PI/2);
    part(new T.CylinderGeometry(.065,.065,1.06,6),x,12.94,0,gold);
  }
  // Luce diffusa delle vetrate e contatto a terra in un unico gruppo di piani.
  const penumbra=canvasTex(128,128,g=>{
    const f=g.createRadialGradient(64,64,0,64,64,64);
    f.addColorStop(0,'rgba(255,255,255,.82)');
    f.addColorStop(.47,'rgba(255,255,255,.46)');
    f.addColorStop(1,'rgba(255,255,255,0)');
    g.fillStyle=f;g.fillRect(0,0,128,128);
  });
  const soft=batch(decor,new T.MeshBasicMaterial({map:penumbra,vertexColors:true,
    transparent:true,depthWrite:false,opacity:.77}));
  function shade(x,y,z,w,d){
    soft.part(new T.PlaneGeometry(w,d),x,y,z,0x231934,-Math.PI/2);
  }
  for(const side of [-1,1]){
    for(const x of [1.46,3.91,7.27,9.7,12.4,15.77,18.16])shade(x,.017,side*5.73,2.1,1.66);
    shade(14.38,.018,side*2.52,7.82,.97);
  }
  shade(11.45,.043,0,1.12,6.11);
  shade(16.02,.531,0,2.63,3.45);
  function guestRoom(mid,side,bedX,accent){
    shade(bedX,.044,side*9.21,3.84,2.96);
    shade(bedX+.69,.044,side*8.4,1.36,1.36);
    const z=side*8.34;
    for(const y of [.19,1.03,3.59])block(mid,y,side*10.62,8,.095,.15,gold);
    windows.part(new T.PlaneGeometry(1.54,2.59),mid-.89,2.04,side*10.60,0xfff6ee,0,side>0?Math.PI:0);
    for(const d of [-1,1]){
      block(mid-.89+d*.88,2.04,side*10.54,.18,2.84,.22,ink);
      block(mid,2.499+d*.116,side*6.06,1.86,.095,.17,gold);
    }
    for(const d of [-1,1]){
      const x=mid-.89+d*1.14;
      block(x,2.01,side*10.48,.41,2.92,.16,accent);
      block(x,1.33,side*10.37,.46,.115,.08,gold);
      block(x+.15*d,2.01,side*10.39,.05,2.92,.08,ink);
    }
    block(mid-.89,3.45,side*10.46,2.81,.101,.21,gold);
    block(mid-.89,.71,side*10.49,2.04,.14,.42,pearl);
    for(let i=0;i<12;i++){
      block(mid,.009,side*(6.61+i*.342),8.09,.016,.342,[0xac795b,0xb68765,0xa57455][i%3]);
    }
    block(mid,.025,z,4.08,.015,2.07,accent);
    for(let i=-1;i<=1;i++){
      part(new T.OctahedronGeometry(1).scale(.54,.002,.68),mid+i*1.14,.034,z,gold);
      part(new T.OctahedronGeometry(1).scale(.49,.002,.61),mid+i*1.14,.037,z,accent);
    }
    for(const d of [-1,1]){
      block(bedX+.02,.105,side*9.39+d*.68,2.1,.105,.055,ink);
      block(bedX+.02,.314,side*9.39+d*.68,2.1,.061,.055,gold);
      block(bedX-.92,.21,side*9.39+d*.61,.17,.42,.18,ink);
      block(bedX-.7,.545,side*9.39+d*.662,.068,.164,.03,gold);
      block(bedX+1.071,1.034,side*9.39+d*.57,.17,.64,.04,gold);
    }
    block(bedX+1.07,1.435,side*9.39,.19,.075,1.46,gold);
    part(new T.OctahedronGeometry(1).scale(.1,.24,.18),bedX+.982,1.08,side*9.39,gold);
    block(bedX+.69,.55,side*8.4,.51,.08,.6,gold);
    block(bedX+.69,.3,side*8.4,.52,.45,.58,ink);
    for(const d of [-1,1]){
      block(mid,.035,z+d*.91,3.98,.01,.04,gold);
      block(mid+1.91*d,.035,z,.04,.01,1.84,gold);
    }
    block(bedX+1.074,1.02,side*9.39,.14,.87,1.52,ink);
    for(const d of [-1,1]){
      block(bedX+1.075,.79,side*9.39+d*.73,.15,1.53,.14,gold);
      part(new T.OctahedronGeometry(.137),bedX+1.075,1.61,side*9.39+d*.73,gold);
    }
    block(bedX-.71,.62,side*9.39,.085,.018,1.32,gold);
    part(new T.CylinderGeometry(.068,.13,.31,8),bedX+.69,.77,side*8.4,gold);
    part(new T.CylinderGeometry(.135,.228,.27,10),bedX+.69,1.02,side*8.4,0xffda8b);
  }
  throneDetails({decor,part,block,canvasTex,glazing:windows});
  function finish(){masonry.finish();windows.finish();soft.finish();}
  return {marbleMat,runnerMat,guestRoom,finish,decor};
}

function apse(g,w,h){
  const stone=g.createLinearGradient(0,0,0,h);
  stone.addColorStop(0,'#2c375e');stone.addColorStop(.59,'#46688b');stone.addColorStop(1,'#17243e');
  g.fillStyle=stone;g.fillRect(0,0,w,h);
  g.translate(w/2,0);
  for(let i=-9;i<=9;i++){
    g.fillStyle=i%2?'#15233c31':'#a4d5e51c';g.fillRect(i*43,0,42,h);
  }
  for(const [r,fill,line] of [[291,'#172c48',10],[274,'#4e6178',3],[253,'#172841',5],[234,'#254563',3]]){
    g.beginPath();g.moveTo(-r,h);g.arc(0,378,r,Math.PI,2*Math.PI);g.lineTo(r,h);
    g.strokeStyle='#e6ba71';g.lineWidth=line;g.fillStyle=fill;g.fill();g.stroke();
  }
  const sky=g.createRadialGradient(0,486,12,0,486,280);
  sky.addColorStop(0,'#8dccd3');sky.addColorStop(.6,'#39628a');sky.addColorStop(1,'#182742');
  g.fillStyle=sky;g.fillRect(-225,367,450,h-367);
  g.lineWidth=2;g.strokeStyle='#f6d0968a';
  for(let j=0;j<12;j++)for(let i=-4;i<=4;i++){
    const x=i*46+23*(j%2),y=440+j*33;
    if(Math.abs(x)<201)diamond(g,x,y,23,33,'#badfff10');
  }
  for(let i=0;i<36;i++){
    g.save();g.translate(0,378);g.rotate(i*Math.PI/18);
    g.strokeStyle='#efcf8e';g.lineWidth=1.5;
    diamond(g,0,-184,i%2?7:10,i%2?21:44,i%2?'#437490':'#eec576');
    g.restore();
  }
  for(const [r,c,l] of [[155,'#314361',8],[144,'#162a4a',2],[122,'#355d80',4]]){
    g.beginPath();g.arc(0,378,r,0,2*Math.PI);g.fillStyle=c;g.fill();
    g.lineWidth=l;g.strokeStyle='#ffdc96';g.stroke();
  }
  rosette(g,0,378,123,16);
  g.strokeStyle='#fce7ac';g.lineWidth=3;
  for(let i=0;i<16;i++){
    const a=i*Math.PI/8;
    diamond(g,133*Math.cos(a),378+133*Math.sin(a),6,6,'#fff7dd');
  }
  for(const side of [-1,1]){
    for(const x of [198,211,242,280,318,365]){
      g.fillStyle='#daad66';g.fillRect(side*x-1,520,3,248);
    }
    for(let i=0;i<8;i++)diamond(g,side*263,396+i*48,10,19,'#70a6ac');
  }
}

function throneDetails({decor,part,block,canvasTex,glazing}){
  const panel=new T.Mesh(new T.PlaneGeometry(12.32,13.43),
    new T.MeshBasicMaterial({map:canvasTex(768,768,apse)}));
  panel.rotation.y=-Math.PI/2;panel.position.set(18.30,6.73,0);decor.add(panel);
  const x=16.01;
  // Ghiaccio tagliato a cinque punte, esportato dalla scena Blender.
  const [points,faces]=[[
    0.5,0.57,-0.3984,0.5909,0.57,-0.4509,0.5909,0.57,-0.5559,0.5,0.57,-0.6084,0.4091,0.57,-0.5559,0.4091,0.57,-0.4509,
    0.5,2.18,-0.5524,0.6542,2.18,-0.6414,0.6542,2.18,-0.8194,0.5,2.18,-0.9084,0.3458,2.18,-0.8194,0.3458,2.18,-0.6414,
    0.5,2.57,-0.5984,0.6619,2.57,-0.6919,0.6619,2.57,-0.8789,0.5,2.57,-0.9724,0.3381,2.57,-0.8789,0.3381,2.57,-0.6919,
    0.5,3.04,-1.0039,0.5,0.57,-0.1467,0.5909,0.57,-0.1992,0.5909,0.57,-0.3042,0.5,0.57,-0.3567,0.4091,0.57,-0.3042,
    0.4091,0.57,-0.1992,0.5,2.18,-0.1872,0.6542,2.18,-0.2762,0.6542,2.18,-0.4542,0.5,2.18,-0.5432,0.3458,2.18,-0.4542,
    0.3458,2.18,-0.2762,0.5,3.07,-0.2409,0.6619,3.07,-0.3344,0.6619,3.07,-0.5214,0.5,3.07,-0.6149,0.3381,3.07,-0.5214,
    0.3381,3.07,-0.3344,0.5,3.54,-0.502,0.5,0.57,0.105,0.5909,0.57,0.0525,0.5909,0.57,-0.0525,0.5,0.57,-0.105,
    0.4091,0.57,-0.0525,0.4091,0.57,0.0525,0.5,2.18,0.178,0.6542,2.18,0.089,0.6542,2.18,-0.089,0.5,2.18,-0.178,
    0.3458,2.18,-0.089,0.3458,2.18,0.089,0.5,3.67,0.187,0.6619,3.67,0.0935,0.6619,3.67,-0.0935,0.5,3.67,-0.187,
    0.3381,3.67,-0.0935,0.3381,3.67,0.0935,0.5,4.14,0.0,0.5,0.57,0.3567,0.5909,0.57,0.3042,0.5909,0.57,0.1992,
    0.5,0.57,0.1467,0.4091,0.57,0.1992,0.4091,0.57,0.3042,0.5,2.18,0.5432,0.6542,2.18,0.4542,0.6542,2.18,0.2762,
    0.5,2.18,0.1872,0.3458,2.18,0.2762,0.3458,2.18,0.4542,0.5,3.07,0.6149,0.6619,3.07,0.5214,0.6619,3.07,0.3344,
    0.5,3.07,0.2409,0.3381,3.07,0.3344,0.3381,3.07,0.5214,0.5,3.54,0.502,0.5,0.57,0.6084,0.5909,0.57,0.5559,
    0.5909,0.57,0.4509,0.5,0.57,0.3984,0.4091,0.57,0.4509,0.4091,0.57,0.5559,0.5,2.18,0.9084,0.6542,2.18,0.8194,
    0.6542,2.18,0.6414,0.5,2.18,0.5524,0.3458,2.18,0.6414,0.3458,2.18,0.8194,0.5,2.57,0.9724,0.6619,2.57,0.8789,
    0.6619,2.57,0.6919,0.5,2.57,0.5984,0.3381,2.57,0.6919,0.3381,2.57,0.8789,0.5,3.04,1.0039
  ],[
    0,1,7,0,7,6,1,2,8,1,8,7,2,3,9,2,9,8,
    3,4,10,3,10,9,4,5,11,4,11,10,5,0,6,5,6,11,
    6,7,13,6,13,12,7,8,14,7,14,13,8,9,15,8,15,14,
    9,10,16,9,16,15,10,11,17,10,17,16,11,6,12,11,12,17,
    12,13,18,13,14,18,14,15,18,15,16,18,16,17,18,17,12,18,
    19,20,26,19,26,25,20,21,27,20,27,26,21,22,28,21,28,27,
    22,23,29,22,29,28,23,24,30,23,30,29,24,19,25,24,25,30,
    25,26,32,25,32,31,26,27,33,26,33,32,27,28,34,27,34,33,
    28,29,35,28,35,34,29,30,36,29,36,35,30,25,31,30,31,36,
    31,32,37,32,33,37,33,34,37,34,35,37,35,36,37,36,31,37,
    38,39,45,38,45,44,39,40,46,39,46,45,40,41,47,40,47,46,
    41,42,48,41,48,47,42,43,49,42,49,48,43,38,44,43,44,49,
    44,45,51,44,51,50,45,46,52,45,52,51,46,47,53,46,53,52,
    47,48,54,47,54,53,48,49,55,48,55,54,49,44,50,49,50,55,
    50,51,56,51,52,56,52,53,56,53,54,56,54,55,56,55,50,56,
    57,58,64,57,64,63,58,59,65,58,65,64,59,60,66,59,66,65,
    60,61,67,60,67,66,61,62,68,61,68,67,62,57,63,62,63,68,
    63,64,70,63,70,69,64,65,71,64,71,70,65,66,72,65,72,71,
    66,67,73,66,73,72,67,68,74,67,74,73,68,63,69,68,69,74,
    69,70,75,70,71,75,71,72,75,72,73,75,73,74,75,74,69,75,
    76,77,83,76,83,82,77,78,84,77,84,83,78,79,85,78,85,84,
    79,80,86,79,86,85,80,81,87,80,87,86,81,76,82,81,82,87,
    82,83,89,82,89,88,83,84,90,83,90,89,84,85,91,84,91,90,
    85,86,92,85,92,91,86,87,93,86,93,92,87,82,88,87,88,93,
    88,89,94,89,90,94,90,91,94,91,92,94,92,93,94,93,88,94
  ]];
  const fan=new T.BufferGeometry();
  fan.setAttribute('position',new T.Float32BufferAttribute(points,3));
  fan.setIndex(faces);fan.computeVertexNormals();
  const colors=[];
  for(let i=0;i<points.length/3;i++){
    const c=new T.Color([0x519ace,0x93e2ef,0xe5feff,0x76c4ea,0x4583c1,0xc0f4fc][i%6]);
    colors.push(c.r,c.g,c.b);
  }
  fan.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  const crown=new T.Mesh(fan,new T.MeshStandardMaterial({roughness:.18,metalness:.18,flatShading:true,
    vertexColors:true,emissive:0x214760}));
  crown.position.x=x;decor.add(crown);
  block(x,.673,0,1.08,.32,1.63,ink);
  for(const y of [.553,.817,1.086])block(x,y,0,1.09,.058,1.64,gold);
  block(x+.246,1.84,0,.048,1.38,1.2,0x21446d);
  for(const side of [-1,1]){
    block(x+.2,1.86,side*.6,.08,1.47,.051,gold);
    for(const a of [-.38,.33]){
      part(new T.CylinderGeometry(.065,.092,.52,8),x+a,1.005,side*.703,gold);
    }
    block(x,1.17,side*.71,1,.05,.28,gold);
    part(new T.OctahedronGeometry(.144),x-.485,1.262,side*.71,gold);
    for(const y of [.39,.83,8.29,8.58]){
      block(17.91,y,side*3.93,.79,.18,.91,gold);
    }
    part(new T.CylinderGeometry(.29,.384,8.36,12),17.93,4.35,side*3.93,pearl);
    glazing.part(new T.PlaneGeometry(1.43,5.63),18.21,4.02,side*5.08,0xffefd9,0,-Math.PI/2);
    block(18.09,1.15,side*5.08,.34,.24,1.75,pearl);
    // Draperies plissées, retenues à mi-hauteur.
    {
      const fabric=new T.PlaneGeometry(1,1,16,8);
      const p=fabric.attributes.position;
      for(let j=0;j<p.count;j++){
        const u=p.getX(j)+.5,v=p.getY(j)+.5;
        const waist=Math.exp(-((v-.36)**2)*47);
        const width=(1-.69*waist)*(1.08+v*.45);
        const fold=Math.cos(u*Math.PI*8);
        p.setXYZ(j,(u-.5)*width+side*(waist*.25-.75*v*v),
          (v-.5)*8.24+.12*fold*(1-v),.117*fold*(1-.64*waist));
      }
      part(fabric,17.63,5.06,side*3.18, 0x393966,0,-Math.PI/2);
    }
    block(17.56,3.91,side*3.33,.36,.19,.53,gold);
    for(let j=0;j<3;j++){
      const width=5.06-j*.38;
      block(11.57+j*.55,.17*(j+1)+.003,side*(width/2-.16),.14,.009,.22,gold);
    }
  }
  part(new T.TorusGeometry(3.92,.17,5,28,Math.PI),17.91,8.48,0,pearl,0,-Math.PI/2);
  part(new T.TorusGeometry(3.67,.055,4,28,Math.PI),17.85,8.48,0,gold,0,-Math.PI/2);
  for(let j=0;j<3;j++){
    const start=11.5+j*.55,end=j===2?15.51:start+.55;
    block((start+end)/2,.17*(j+1)+.006,0,end-start,.01,1.87,ink);
    for(const side of [-1,1])block((start+end)/2,.17*(j+1)+.012,side*.855,end-start,.006,.04,gold);
  }
}

// Colori precalcolati sul piano del marmo, senza passaggi grafici aggiuntivi.
export function marbleFloor(length,width){
  const geo=new T.PlaneGeometry(length,width,30,18).rotateX(-Math.PI/2);
  const pos=geo.attributes.position,colors=[];
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),z=Math.abs(pos.getZ(i));
    const falloff=1-.46*Math.exp(-Math.max(0,width*.5-z)*2);
    const light=Math.max(0,Math.cos((x-1.6+.32*z)*Math.PI/2.14))**2;
    const beam=light*Math.exp(-((z-3.74)**2)/3.2);
    colors.push(falloff*(.77+.38*beam),falloff*(.81+.57*beam),falloff*(.95+.56*beam));
  }
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  return geo;
}
