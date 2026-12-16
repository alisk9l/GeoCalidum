import * as T from "three";
import { LineSegments2 } from "three/examples/jsm/lines/LineSegments2.js";
import { LineSegmentsGeometry } from "three/examples/jsm/lines/LineSegmentsGeometry.js";
import { LineMaterial } from "three/examples/jsm/lines/LineMaterial.js";
import { route } from "./model";

const V = T.Vector3, up = new V(0,0,1);
type Point = T.Vector3;
const dir = (a:Point,b:Point) => b.clone().sub(a).normalize();
const side = (a:Point,b:Point) => up.clone().cross(dir(a,b)).normalize();

// Shift both legs of a bend to their intersection, then round the elbow.
function path(points:Point[], offset:number, parentZ:number) {
  const shifted = points.map((p,i) => {
    const a = i ? side(points[i-1],p) : side(p,points[1]);
    const b = i+1 < points.length ? side(p,points[i+1]) : a.clone();
    return p.clone().addScaledVector(a.clone().add(b),offset / Math.max(0.65,1+a.dot(b)));
  });
  if (parentZ !== shifted[0].z) shifted.unshift(shifted[0].clone().setZ(parentZ));
  const result = [shifted[0]];
  for(let i=1;i<shifted.length-1;i++){
    const a=shifted[i-1], b=shifted[i], c=shifted[i+1];
    const r=Math.min(1.45,a.distanceTo(b)*.4,b.distanceTo(c)*.4);
    result.push(...new T.QuadraticBezierCurve3(
      b.clone().addScaledVector(dir(b,a),r), b,
      b.clone().addScaledVector(dir(b,c),r)
    ).getPoints(6));
  }
  result.push(shifted.at(-1)!);
  return result;
}

// One indexed mesh per finish. Parallel transport keeps rings aligned on risers.
function sweep(batch, pts:Point[], radius:number) {
  const {pos,norm,index}=batch, sides=16;
  let axis=side(pts[0],pts[1]);
  if(!axis.lengthSq()) axis.set(1,0,0);
  pts.forEach((p,i)=>{
    const tangent=dir(pts[Math.max(0,i-1)],p).add(dir(p,pts[Math.min(i+1,pts.length-1)])).normalize();
    axis.addScaledVector(tangent,-axis.dot(tangent)).normalize();
    const other=tangent.clone().cross(axis), start=pos.length/3;
    for(let j=0;j<sides;j++){
      const a=j*2*Math.PI/sides;
      const n=axis.clone().multiplyScalar(Math.cos(a)).addScaledVector(other,Math.sin(a));
      pos.push(...p.clone().addScaledVector(n,radius).toArray());
      norm.push(...n.toArray());
      const u=start+j,v=start+(j+1)%sides;
      if(i) index.push(u-sides,v-sides,u,u,v-sides,v);
    }
  });
}

export function tubing(s) {
  const root=new T.Group(), levels=[new T.Group(),new T.Group(),new T.Group()];
  const selected=new Set(route(s.pipes,s.sel));
  const byId=new Map<number,any>(s.pipes.map(p=>[p.id,p]));
  const colors=s.day ? [0x36434b,0x006970,0x771493] : [0xc4d1d6,0x46f3df,0xe29bff];
  const rows=s.pipes.flatMap(pipe=>{
    const k=pipe.id===s.fault?2:selected.has(pipe.id)?1:0;
    if(!k && (!s.show || (pipe.z<0&&!s.under))) return [];
    const pts=pipe.p.map(([x,y])=>new V(x,y,pipe.z)).filter((p,i,a)=>!i||p.distanceTo(a[i-1])>.01);
    if(pts.length<2) return [];
    const parentZ=byId.get(pipe.parent)?.z??pipe.z;
    // Illustrative expansion loops on long exposed spans only.
    if(pipe.z>0 && pts.length===2 && pts[0].distanceTo(pts[1])>=85){
      const [a,b]=pts, mid=a.clone().lerp(b,.5), d=dir(a,b), n=side(a,b);
      const left=mid.clone().addScaledVector(d,-3), right=mid.clone().addScaledVector(d,3);
      pts.splice(1,0,left,left.clone().addScaledVector(n,5),right.clone().addScaledVector(n,5),right);
    }
    return [{pipe,k,pts,parentZ}];
  });
  function build(level:number){
    const group=levels[level];
    const lines=new Map<string,number[]>(), batches=new Map<number,any>();
    const parts=new Map<string,T.Matrix4[]>();
    function part(type:string,p:Point,x:number,y:number,z:number,angle=0){
      if(!parts.has(type)) parts.set(type,[]);
      parts.get(type)!.push(new T.Matrix4().makeRotationZ(angle).scale(new V(x,y,z)).setPosition(p));
    }
    for(const {pipe,k,pts,parentZ} of rows){
      const r=pipe.d/2000+.13;
      const gap=.61;
      if(level && (!pipe.house || pipe.z!==parentZ)){
        const node=pipe.z!==parentZ?pts[0]:pts.at(-1);
        if(pipe.z<0){
          part("vault",node.clone().addScaledVector(up,-.18),2.3,2.3,1.42);
          part("lid",node.clone().addScaledVector(up,.58),1.85,1.85,.13);
        }
      }
      if(level===2 && pipe.z<0 && s.under){
        for(let i=1;i<pts.length;i++){
          const a=pts[i-1],b=pts[i],d=dir(a,b);
          const angle=Math.atan2(d.y,d.x), center=a.clone().lerp(b,.5);
          const width=a.distanceTo(b);
          part("channel",center.clone().addScaledVector(up,-.53),width,2.38,.14,angle);
          for(const j of [-1,1]){
            const edge=center.clone().addScaledVector(side(a,b),j*1.14);
            part("channel",edge,width,.12,1.05,angle);
          }
        }
      }
      for(const sign of level?[-1,1]:[0]){
        const points=path(pts,sign*gap,parentZ);
        if(level<2){
          const key=[k,pipe.d,sign].join(",");
          if(!lines.has(key)) lines.set(key,[]);
          const list=lines.get(key)!;
          points.slice(1).forEach((p,i)=>list.push(...points[i].toArray(),...p.toArray()));
          continue;
        }
        const color=k ? colors[k] : sign<0 ? (s.day?0x8999a3:0xbfced5) : (s.day?0x607786:0x8ca9ba);
        if(!batches.has(color)) batches.set(color,{pos:[],norm:[],index:[]});
        sweep(batches.get(color),points,r);
        for(let i=1;i<points.length;i++){
          const a=points[i-1],b=points[i],len=a.distanceTo(b),d=dir(a,b);
          if(len<2) continue;
          for(let t=1;t<len-.15;t+=3){
            const m=a.clone().addScaledVector(d,t);
            if(!batches.has(0x394751)) batches.set(0x394751,{pos:[],norm:[],index:[]});
            sweep(batches.get(0x394751),[m.clone().addScaledVector(d,-.06),m.clone().addScaledVector(d,.06)],r+.035);
          }
        }
        if(pipe.house) part("lid",points.at(-1),1.12,1.12,1.12);
      }
      if(level===2 && pipe.z>0){
        for(let i=1;i<pts.length;i++){
          const a=pts[i-1],b=pts[i],d=dir(a,b),len=a.distanceTo(b);
          const count=Math.ceil(len/9);
          for(let j=0;j<count;j++){
            const mid=a.clone().lerp(b,(j+.5)/count),height=pipe.z-r;
            part("concrete",mid.clone().setZ(height/2),.55,1.35,height,Math.atan2(d.y,d.x));
            part("lid",mid.clone().setZ(height-.07),.74,2.32,.19,Math.atan2(d.y,d.x));
            part("concrete",mid.clone().setZ(.12),1.1,2.1,.24,Math.atan2(d.y,d.x));
          }
        }
      }
    }
    for(const [key,coords] of lines){
      const [k,diam,sign]=key.split(",").map(Number);
      const color=sign===1&&!k?(s.day?0x637c8b:0x819fb0):colors[k];
      const mat=new LineMaterial({color,linewidth:1,depthWrite:false,alphaToCoverage:true});
      const mesh=new LineSegments2(new LineSegmentsGeometry().setPositions(coords),mat);
      mesh.userData.width=(level?1.05:1.35)+diam/600+[0,.85,1.35][k];
      mesh.frustumCulled=false;mesh.renderOrder=10+k;group.add(mesh);
    }
    for(const [color,b] of batches){
      const geo=new T.BufferGeometry();
      geo.setAttribute("position",new T.Float32BufferAttribute(b.pos,3));
      geo.setAttribute("normal",new T.Float32BufferAttribute(b.norm,3));
      geo.setIndex(b.index);
      const mat=new T.ShaderMaterial({
        uniforms:{tint:{value:new T.Color(color)}},side:T.DoubleSide,
        vertexShader:`varying vec3 n;void main(){n=normal;gl_Position=projectionMatrix*vec4(position,1.);}`,
        fragmentShader:`varying vec3 n;uniform vec3 tint;
        void main(){
          vec3 N=normalize(n);
          float light=max(0.,dot(N,normalize(vec3(-.4,-.5,1.))));
          float shine=pow(max(0.,N.z),22.);
          gl_FragColor=vec4(tint*(.32+.94*light)+vec3(.39*shine),1.);
          #include <colorspace_fragment>
        }`
      });
      const mesh=new T.Mesh(geo,mat);mesh.frustumCulled=false;group.add(mesh);
    }
    for(const [name,matrices] of parts){
      const mesh=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshLambertMaterial({
        transparent:name==="channel",depthWrite:name!=="channel",
        opacity:name==="channel" ? .36 : 1,
        color:name==="channel"?(s.day?0x425461:0x899aa5):name==="lid"?0x414d56:name==="vault"?0x849097:0x999995,side:T.DoubleSide
      }),matrices.length);
      matrices.forEach((m,i)=>mesh.setMatrixAt(i,m));
      mesh.frustumCulled=false;group.add(mesh);
    }
    root.add(group);
  }
  const built=new Set<number>();
  return {root, detail(zoom:number){
    const level=zoom<17.65?0:zoom<19.35?1:2;
    if(!built.has(level)){build(level);built.add(level);}
    levels.forEach((g,i)=>g.visible=i===level);
    for(const o of levels[level].children as any[]){
      if(o.userData.width) o.material.linewidth=o.userData.width *
        (level===0 ? Math.max(.72,1+(zoom-16.5)*.24) : 1+(zoom-17.65)*.42);
    }
  }};
}
