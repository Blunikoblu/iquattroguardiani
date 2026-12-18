import * as T from 'three';

// Il cono mantiene il perno originale. Il bordo sfuma con la distanza
// dall'ottica e il lampo dipende dalla direzione dello spettatore.
export function faro(beam,pivot,halo,length){
  const mat=beam.material;
  mat.opacity=1;
  mat.forceSinglePass=true;
  mat.onBeforeCompile=shader=>{
    shader.vertexShader='varying float falloff; varying float flash;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      falloff=1.-uv.y;
      vec3 axis=normalize(mat3(modelMatrix)*vec3(0.,-1.,0.));
      vec3 toEye=normalize(cameraPosition-(modelMatrix*vec4(position,1.)).xyz);
      flash=pow(max(0.,dot(axis,toEye)),18.);
    `);
    shader.fragmentShader='varying float falloff; varying float flash;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float dist=clamp(falloff,0.,1.);
      diffuseColor.a*= (.33+flash*.50)*pow(1.-dist,1.55);
    `);
  };
  mat.needsUpdate=true;
  // La fascia centrale è più luminosa e stretta del fascio diffuso.
  const inner=new T.Mesh(beam.geometry,mat);
  inner.position.copy(beam.position);inner.rotation.copy(beam.rotation);
  inner.scale.set(.36,1,.36);pivot.add(inner);
  const lens=new T.Mesh(new T.SphereGeometry(.48,12,8),new T.MeshBasicMaterial({color:0xffe6a1}));
  pivot.add(lens);
  const axis=new T.Vector3(),eye=new T.Vector3();
  lens.onBeforeRender=(renderer,scene,camera)=>{
    pivot.getWorldPosition(eye);eye.subVectors(camera.position,eye).normalize();
    axis.set(1,0,0).transformDirection(pivot.matrixWorld);
    const k=Math.pow(Math.max(0,axis.dot(eye)),36);
    halo.material.fog=false;halo.material.opacity=.46+.53*k;
    halo.scale.setScalar(length*(.09+.13*k));
    lens.material.color.setHex(0xffe6a1).multiplyScalar(1.7+3*k);
  };
}

// Profili lontani a colori per vertice, una sola chiamata di disegno per isola.
export function panorama(g,id,animated){
  const v=[],colors=[],color=new T.Color(),matrix=new T.Matrix4(),o=new T.Object3D(),point=new T.Vector3();
  const rock=new T.IcosahedronGeometry(1,0),round=new T.IcosahedronGeometry(1,1);
  const spire=new T.CylinderGeometry(.13,1,1,6).toNonIndexed(),wall=new T.CylinderGeometry(.8,1,1,7).toNonIndexed();
  const {sin,cos,PI}=Math,tau=2*PI;
  function shape(geo,tint,x,y,z,w,h,d,az=0,tilt=0){
    o.position.set(x,y,z);o.rotation.set(0,az,tilt,'YXZ');o.scale.set(w,h,d);o.updateMatrix();matrix.copy(o.matrix);
    color.setHex(tint);
    const p=geo.attributes.position;
    for(let i=0;i<p.count;i++){
      point.fromBufferAttribute(p,i).applyMatrix4(matrix);
      v.push(point.x,point.y,point.z);colors.push(color.r,color.g,color.b);
    }
  }
  const cliff={selva:0x486658,monte:0x393440,risacca:0x537682,solaria:0xd9a967}[id];
  for(let i=0;i<30;i++){
    const a=tau*i/30,r=12+sin(i*7),h=2+i%4;
    shape(rock,cliff,r*cos(a),-1.6,r*sin(a),2.6,h,2.4,-a, .24);
    shape(rock,cliff,.61*r*cos(a),-6,.61*r*sin(a),2.8,5+i%6,2.6,-a,-.41);
  }
  if(id==='selva'){
    for(let i=0;i<24;i++){
      const a=i*2.4,r=4+i%9,x=cos(a)*r,z=sin(a)*r,h=9+15*(.5+.5*cos(i*4));
      shape(wall,0x645249,x,h/2,z,.79,h,.74);
      for(let j=0;j<4;j++){
        shape(round,[0x417064,0x75ac90,0xa0c9b8,0xc0dfd4][j],x+cos(j+i)*2,h+j*1.35,z+sin(j+i)*2,4.2-j*.32,1.96,3.8);
      }
    }
  }else if(id==='monte'){
    for(let i=0;i<16;i++){
      const a=i*tau/16,h=10+12*(.5+.5*sin(i*7));
      shape(rock,i%2?0x39364a:0x242531,7*cos(a),h*.45,7*sin(a),3.7,h*.67,3.8,-a,.32);
      for(let k=0;k<4;k++){
        const d=10.6-k*1.13;
        shape(wall,0xffbf50,d*cos(a),3+k*3.6,d*sin(a),.18,4,.18,-a,.31);
      }
    }
  }else if(id==='risacca'){
    for(let i=0;i<14;i++){
      const x=-13+i*2;
      shape(round,0x47acba,x,1.59,1.4*sin(i*.62),2.7,.45,3);
      for(const s of [-1,1])shape(rock,0x557c70,x,1.9,s*(5+i%3),2.4,1+i%4,2.5);
    }
    // Due correnti trasparenti descrivono archi opposti sopra la sorgente.
    const trails=[];
    for(const side of [-1,1]){
      const knots=[];
      for(let j=0;j<=16;j++){
        const u=j/16;
        knots.push(new T.Vector3((u-.5)*21,2.1+Math.sin(Math.PI*u)*(side===1?17:11),side*3.4*Math.sin(u*Math.PI)));
      }
      const line=new T.CatmullRomCurve3(knots);
      const shell=new T.Mesh(new T.TubeGeometry(line,32,.98,7,false),
        new T.MeshBasicMaterial({color:0x42cfe2,transparent:true,opacity:.57,depthWrite:false,fog:false}));
      g.add(shell);
      const drops=new T.InstancedMesh(rock,new T.MeshBasicMaterial({color:0xc2ffff,fog:false}),21);
      drops.frustumCulled=false;g.add(drops);trails.push({side,line,drops});
    }
    const bead=new T.Object3D(),tangent=new T.Vector3();
    animated.push(t=>{
      if(!g.parent.visible)return;
      for(const {side,line,drops} of trails){
        for(let i=0;i<drops.count;i++){
          const u=(10+i/drops.count+side*(t*.18%1))%1;
          line.getPoint(u,bead.position);
          bead.lookAt(line.getTangent(u,tangent).add(bead.position));
          bead.scale.set(.32,.33,.79);bead.updateMatrix();drops.setMatrixAt(i,bead.matrix);
        }
        drops.instanceMatrix.needsUpdate=true;
      }
    });
    const spray=[];
    for(const s of [-1,1])for(let i=0;i<24;i++){
      const h=i*.9;
      shape(rock,0x8ddaea,s*(12.5+h*.12),1.6+s*h,2*sin(i*.22),1.45,1.54,1);
      spray.push(s*(13+h*.12),h-10,2*sin(i*.22));
    }
    const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(spray,3));
    const mist=new T.Points(geo,new T.PointsMaterial({color:0xffffff,size:.55}));g.add(mist);
    animated.push((t,dt)=>{
      if(!g.parent.visible)return;
      const p=geo.attributes.position;
      for(let i=0;i<p.count;i++)p.setY(i,((p.getY(i)+12+dt*(i<24?-4:4)+24)%24)-12);
      p.needsUpdate=true;
    });
  }else{
    for(let i=0;i<26;i++){
      const a=i*2.4,r=5+i%8,x=r*cos(a),z=r*sin(a),h=5+(i*7%14)+i%5;
      shape(wall,i%2?0xffe7c3:0xf1c789,x,h/2,z,1.67,h,1.67);
      shape(round,0xffcb68,x,h,z,1.72,1.88,1.72);
      shape(spire,0xca792a,x,h+2,z,.37,3,.37);
      for(let j=2;j<h;j+=3.8)shape(wall,0xa46537,x,j,z,1.8,.34,1.8);
    }
    const specks=[];
    for(let i=0;i<9;i++){
      const a=i*.7,r=2+(i%3)*3.5,h=10+(i%4)*6;
      for(let y=4;y<h-1;y+=3){
        for(let j=0;j<5;j++)specks.push(r*cos(a)+1.2*cos(j*1.25),y,r*sin(a)+1.2*sin(j*1.25));
      }
    }
    const ports=new T.Points(new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(specks,3)),
      new T.PointsMaterial({color:0xffcf71,size:.59,fog:false}));
    g.add(ports);
    for(let i=0;i<7;i++)shape(wall,0xd18c3e,0,3+i*5,0,2.07,.42,2.07);
    shape(wall,0xe3aa54,0,33.6,0,2.46,.7,2.46);
    shape(spire,0xe9a64a,0,37.9,0,2.22,3.5,2.22);
  }
  if(id==='monte'){
    const gold=new T.MeshBasicMaterial({color:0xf9bd5f,fog:false});
    for(let j=0;j<7;j++){
      const a=tau*j/7;
      const knots=[];
      for(let k=0;k<=10;k++){
        const r=(1-k/11)*11+.3;
        knots.push(new T.Vector3(r*sin(a+.059*sin(k*2)),1.8+k*2.7,r*cos(a+.059*sin(k*2))));
      }
      g.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(knots),23,.115,4,false),gold));
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(v,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));geo.computeVertexNormals();
  const surface=new T.MeshLambertMaterial({vertexColors:true});
  surface.onBeforeCompile=shader=>{shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight += diffuseColor.rgb * .36;\n#include <opaque_fragment>')};
  const m=new T.Mesh(geo,surface);
  m.userData.noShadow=true;g.add(m);
}
