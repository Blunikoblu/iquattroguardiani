import * as T from 'three';

export function equilibrio({kit},powers,button,guardian) {
  const {AX,AZ,gL,animated}=kit;
  const gifts=[
    ['marco',1,-1,0x68ddff],['giulia',-1,-1,0xffac56],
    ['luca',-1,1,0xabee71],['sophia',1,1,0xfff3ac]
  ];
  const zones=gifts.map(([id,sx,sz,color])=>{
    const x=AX+sx*3.5,z=AZ+sz*4;
    const contains=(px,pz)=>sx*(px-AX)>.22 && sz*(pz-AZ)>.22 &&
      Math.hypot(px-AX-sx*.24,pz-AZ-sz*.24)<=9.12 && Math.hypot(px-AX-sx*.24,pz-AZ-sz*.24)>=1.04;
    const fx=new T.Group();
    fx.position.set(x,.055,z);fx.visible=false;gL.add(fx);
    const light=new T.MeshBasicMaterial({color,side:T.DoubleSide});
    const add=(geo,mat,parent=fx)=>{
      const m=new T.Mesh(geo,mat);parent.add(m);return m;
    };
    const wave=add(new T.RingGeometry(.96,1,48),light);
    wave.rotation.x=-Math.PI/2;
    const parts=[];
    for(let i=0;i<6;i++){
      const group=new T.Group(), a=i*Math.PI/3;
      group.rotation.y=a;fx.add(group);
      const pivot=new T.Group();group.add(pivot);parts.push(pivot);
      if(id==='marco'){
        const path=new T.CatmullRomCurve3(Array.from({length:10},(_,k)=>{
          const u=k/9;return new T.Vector3(.18+1.9*u,2.7*Math.sin(Math.PI*u),.55*Math.sin(u*5));
        }));
        add(new T.TubeGeometry(path,24,.065,7,false),new T.MeshStandardMaterial({color,emissive:0x13557e,roughness:.16}),pivot);
        add(new T.SphereGeometry(.11,8,6),light,pivot);
      }else if(id==='giulia'){
        const pillar=add(new T.CylinderGeometry(.27,.4,2,7),new T.MeshLambertMaterial({color:0x835b47}),pivot);
        pillar.position.y=1;
        for(let j=0;j<3;j++){
          const rune=add(new T.TorusGeometry(.14,.019,4,4),light,pivot);
          rune.position.set(.338-j*.025,.64+j*.43,0);rune.rotation.y=Math.PI/2;
        }
      }else if(id==='luca'){
        const leaf=new T.SphereGeometry(1,8,5);
        add(leaf,new T.MeshLambertMaterial({color:0x387040}),pivot).scale.set(.09,.1,.24);
        for(const side of [-1,1]){
          const wing=add(leaf,light,pivot);
          wing.scale.set(.24,.032,.125);wing.position.x=.22*side;
        }
        add(new T.ConeGeometry(.05,.13,6).rotateX(Math.PI/2),light,pivot).position.z=.26;
      }else{
        const beam=add(new T.ConeGeometry(.16,3,8),new T.MeshBasicMaterial({color,transparent:true,opacity:.32,depthWrite:false}),pivot);
        beam.position.y=1.5;
        add(new T.OctahedronGeometry(.15),light,pivot).position.y=3;
      }
    }
    let elapsed=6;
    powers.spot({id:'equilibrio-'+id,x,z,r:7,contains,who:[id],shared:true,
      act(){elapsed=0;fx.visible=true;return true;}});
    function tick(dt){
      if(!fx.visible)return;
      elapsed+=dt;
      if(elapsed>=5){fx.visible=false;return;}
      const t=elapsed, k=Math.min(1,t*2,(5-t)*1.5);
      fx.scale.setScalar(Math.max(.001,k));wave.scale.setScalar(1.7+.55*Math.sin(t*3));
      fx.rotation.y=id==='giulia'?0:id==='luca'?-1.5*t:t*.65;
      parts.forEach((p,i)=>{
        const h=Math.sin(t*3+i);
        if(id==='marco'){
          p.scale.y=.8+.23*h;
          const u=(t*1.4+i/6)%1;
          p.children[1].position.set(.18+1.9*u,2.7*Math.sin(Math.PI*u),.55*Math.sin(u*5));
        }else if(id==='luca'){
          p.position.set(1.6+.5*h,1.3+.6*h,0);
          p.children[1].rotation.z=-.55*Math.sin(t*15+i);p.children[2].rotation.z=-p.children[1].rotation.z;
        }else{
          p.position.x=id==='giulia'?1.65:1+.45*h;
          p.scale.y=.88+.16*h;
          if(id==='sophia')p.rotation.z=h*.28;
        }
      });
    }
    return {id,contains,tick};
  });
  animated.push((t,dt,{me})=>{
    for(const z of zones)z.tick(dt);
    const id=guardian();
    const ready=gL.visible && zones.some(z=>z.id===id && z.contains(me.x,me.z));
    button.classList.toggle('ready',ready || powers.spots.some(s=>s.ambientGift && s.who.includes(id)
      && Math.hypot(me.x-s.x,me.z-s.z)<=s.r && (!s.contains||s.contains(me.x,me.z))));
  });
}
