/*
 * Exercise reference scene. Offline development renderer only; the app never loads this file.
 *
 * World axes: +y up, the standing actor faces +z, its left side is +x. The ground and every mat top are y = 0.
 * Every pose is authored from contacts: feet, hands and equipment are placed first, then two-bone inverse
 * kinematics finds the knees and elbows. The trunk hinges at the hips instead of folding through the spine.
 */
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';

const V=(x,y,z)=>new THREE.Vector3(x,y,z),Q=()=>new THREE.Quaternion(),X=V(1,0,0),rad=d=>d*Math.PI/180;
const mix=(a,b,t)=>a+(b-a)*t,sides=['L','R'],sign=side=>side==='L'?1:-1;

// ---------- Stage ----------
const scene=new THREE.Scene();scene.background=new THREE.Color('#e9efed');scene.fog=new THREE.Fog('#e9efed',6,13);
const renderer=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});renderer.setSize(800,600);renderer.setPixelRatio(1);renderer.shadowMap.enabled=true;document.body.append(renderer.domElement);
const camera=new THREE.PerspectiveCamera(30,800/600,.01,100);
scene.add(new THREE.HemisphereLight(0xffffff,0x7d8f88,1.9));
const light=new THREE.DirectionalLight(0xffffff,2.6);light.position.set(2.2,4.5,2.6);light.castShadow=true;light.shadow.mapSize.set(2048,2048);light.shadow.radius=5;light.shadow.normalBias=.015;Object.assign(light.shadow.camera,{left:-2.4,right:2.4,top:2.6,bottom:-2.4});scene.add(light);
const rim=new THREE.DirectionalLight(0xdfeeff,.8);rim.position.set(-3,2.5,-2);scene.add(rim);
const floor=new THREE.Mesh(new THREE.PlaneGeometry(40,40),new THREE.MeshStandardMaterial({color:'#a9b8b2',roughness:1}));floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;scene.add(floor);
const mat=new THREE.Mesh(new THREE.BoxGeometry(.9,.03,2.1),new THREE.MeshStandardMaterial({color:'#2b5a51',roughness:1}));mat.receiveShadow=true;mat.position.y=-.015;scene.add(mat);

// ---------- Actor ----------
const gltf=await new GLTFLoader().loadAsync('/trainer-source.glb'),actor=gltf.scene,bones={};scene.add(actor);
/* Training clothes are painted from each vertex's bind-pose position, so they follow the body exactly. */
const skin=new THREE.MeshStandardMaterial({color:'#b9c1bd',roughness:.7,metalness:0});
skin.onBeforeCompile=shader=>{
 shader.vertexShader='varying vec3 vBind;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvBind=position;');
 shader.fragmentShader='varying vec3 vBind;\nfloat edge(float d){float w=fwidth(d)+.0008;return smoothstep(-w,w,d);}\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
  float ax=abs(vBind.x),along=ax>.215?(ax-.186)*.655-(vBind.y-1.378)*.755:0.;
  float neck=1.468-.05*smoothstep(-.02,.09,vBind.z)*(1.-smoothstep(.0,.1,ax));
  float shirt=edge(vBind.y-.955)*edge(neck-vBind.y)*edge(.13-along);
  float trunkOnly=edge(.31-ax);
  float shorts=edge(vBind.y-.6)*edge(.97-vBind.y)*trunkOnly;
  float shoes=edge(.088-vBind.y),sole=edge(.018-vBind.y);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.075,.24,.22),shirt);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.035,.05,.065),shorts);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.06,.075,.09),shoes);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.75,.78,.77),sole);`);
};
actor.traverse(n=>{if(n.isSkinnedMesh){n.skeleton.pose();n.material=skin;n.castShadow=true;n.receiveShadow=true;n.frustumCulled=false;}if(n.isBone)bones[n.name]=n;});
actor.updateMatrixWorld(true);
const wp=name=>bones[name].getWorldPosition(V(0,0,0)),wq=name=>bones[name].getWorldQuaternion(Q());
const bind=Object.entries(bones).map(([name,b])=>({b,p:b.position.clone(),q:b.quaternion.clone(),s:b.scale.clone()}));
const restQ=Object.fromEntries(Object.keys(bones).map(n=>[n,wq(n)])),restP=Object.fromEntries(Object.keys(bones).map(n=>[n,wp(n)]));
const hipRest=restP.upperleg01L.clone().add(restP.upperleg01R).multiplyScalar(.5);

function setWorld(name,q){const b=bones[name];b.quaternion.copy(b.parent.getWorldQuaternion(Q()).invert().multiply(q));b.updateMatrixWorld(true);}
/** Turn a bone by a world-space rotation, keeping its children attached. */
function turn(name,axis,degrees){setWorld(name,Q().setFromAxisAngle(axis,rad(degrees)).multiply(wq(name)));}
/** Orientation whose x axis is dir and whose y axis is pole made perpendicular to dir. */
function frame(dir,pole){const x=dir.clone().normalize(),y=pole.clone().addScaledVector(x,-pole.dot(x)).normalize();return Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x,y,x.clone().cross(y)));}
const between=(restDir,restPole,dir,pole)=>frame(dir,pole).multiply(frame(restDir,restPole).invert());

const chains={leg:{a:'upperleg',b:'lowerleg',end:'foot'},arm:{a:'upperarm',b:'lowerarm',end:'wrist'}},rest={};
for(const side of sides){
 for(const [part,c] of Object.entries(chains)){
  const p0=restP[c.a+'01'+side],p1=restP[c.b+'01'+side],p2=restP[c.end+side],line=p2.clone().sub(p0);
  const pole=part==='leg'?V(0,0,1):p1.clone().sub(p0).addScaledVector(line,-p1.clone().sub(p0).dot(line)/line.lengthSq());
  rest[part+side]={u:p1.clone().sub(p0),l:p2.clone().sub(p1),pole};
 }
 const w=restP['wrist'+side],fingers=restP['finger3-1'+side].clone().sub(w).normalize(),across=restP['finger2-1'+side].clone().sub(restP['finger5-1'+side]),palm=fingers.clone().cross(across).normalize();
 if(palm.dot(V(0,0,1).applyQuaternion(restQ['finger3-1'+side]))<0)palm.negate();rest['hand'+side]={fingers,palm};
}

/** Two-bone solve: put the end joint at goal with the knee or elbow bending toward pole. */
function solve(part,side,goal,pole){
 const c=chains[part],r=rest[part+side],start=wp(c.a+'01'+side),l1=r.u.length(),l2=r.l.length(),line=goal.clone().sub(start);
 const d=THREE.MathUtils.clamp(line.length(),Math.abs(l1-l2)+.002,(l1+l2)*.9995),u=line.normalize(),v=pole.clone().addScaledVector(u,-pole.dot(u)).normalize();
 const a=(l1*l1-l2*l2+d*d)/(2*d),joint=start.clone().addScaledVector(u,a).addScaledVector(v,Math.sqrt(Math.max(0,l1*l1-a*a))),end=start.clone().addScaledVector(u,d);
 const upper=between(r.u,r.pole,joint.clone().sub(start),v),lower=between(r.l,r.pole,end.clone().sub(joint),v);
 for(const n of ['01','02'])setWorld(c.a+n+side,upper.clone().multiply(restQ[c.a+n+side]));
 for(const n of ['01','02'])setWorld(c.b+n+side,lower.clone().multiply(restQ[c.b+n+side]));
 return {lower,dir:end.clone().sub(joint).normalize(),joint,end,pole};
}
/** Place a leg from the ball of the foot. heel lifts the heel about the ball; the toes stay flat unless pointed. */
function leg(side,ball,{heel=0,yaw=0,pole,flatToes=true}={}){
 const s=sign(side),turnY=Q().setFromAxisAngle(V(0,1,0),rad(s*yaw)),q=turnY.clone().multiply(Q().setFromAxisAngle(X,rad(heel)));
 const toBall=restP['toe1-1'+side].clone().sub(restP['foot'+side]);toBall.x=0;
 const ankle=ball.clone().sub(toBall.applyQuaternion(q)),bend=pole||V(0,0,1).applyQuaternion(turnY);
 solve('leg',side,ankle,bend);setWorld('foot'+side,q.clone().multiply(restQ['foot'+side]));
 if(flatToes)for(let i=1;i<6;i++){const n='toe'+i+'-1'+side;setWorld(n,turnY.clone().multiply(restQ[n]));}
}
/** A leg in the air: aim it by joint directions and point the foot by a rotation about x. */
function freeLeg(side,thigh,shin,footPitch){const r=rest['leg'+side],hip=wp('upperleg01'+side),knee=hip.clone().addScaledVector(thigh.clone().normalize(),r.u.length()),ankle=knee.clone().addScaledVector(shin.clone().normalize(),r.l.length());
 const pole=thigh.clone().normalize().sub(shin.clone().normalize());solve('leg',side,ankle,pole.lengthSq()>1e-4?pole:V(0,1,0));setWorld('foot'+side,Q().setFromAxisAngle(X,rad(footPitch)).multiply(restQ['foot'+side]));}
const BALL=.032;
/** Orient the hand and spread its roll along the forearm, as pronation and supination do. */
function hand(side,arm,fingers,palm){
 // The forearm bones are not collinear, so rolling them moves the wrist. Solve again until it is back in place.
 const target=arm.end.clone(),goal=target.clone();
 for(let pass=0;pass<4;pass++){rollHand(side,arm,fingers,palm);goal.add(target).sub(wp('wrist'+side));if(pass<3)arm=solve('arm',side,goal,arm.pole);}
}
function rollHand(side,arm,fingers,palm){
 const r=rest['hand'+side],turnHand=between(r.fingers,r.palm,fingers,palm),delta=turnHand.clone().multiply(arm.lower.clone().invert());
 let twist=2*Math.atan2(delta.x*arm.dir.x+delta.y*arm.dir.y+delta.z*arm.dir.z,delta.w);if(twist>Math.PI)twist-=2*Math.PI;if(twist<-Math.PI)twist+=2*Math.PI;
 for(const [n,f] of [['01',.25],['02',.7]])setWorld('lowerarm'+n+side,Q().setFromAxisAngle(arm.dir,twist*f).multiply(arm.lower).multiply(restQ['lowerarm'+n+side]));
 setWorld('wrist'+side,turnHand.multiply(restQ['wrist'+side]));
}
function curl(side,a,b,c,thumb=0){for(let i=2;i<6;i++){bones['finger'+i+'-1'+side].rotateX(rad(a));bones['finger'+i+'-2'+side].rotateX(rad(b));bones['finger'+i+'-3'+side].rotateX(rad(c));}
 if(thumb){const r=rest['hand'+side],h=wq('wrist'+side).multiply(restQ['wrist'+side].clone().invert()),f=r.fingers.clone().applyQuaternion(h),p=r.palm.clone().applyQuaternion(h),axis=f.clone().cross(p).normalize();bones['wrist'+side].updateMatrixWorld(true);turn('finger1-1'+side,axis,thumb*.35);turn('finger1-2'+side,f,-sign(side)*thumb*.5);turn('finger1-3'+side,f,-sign(side)*thumb*.6);}
 bones['wrist'+side].updateMatrixWorld(true);}
/** Open the hand flat, with every finger and the thumb in the plane of the palm. */
function flatten(side){const palm=rest['hand'+side].palm.clone().applyQuaternion(wq('wrist'+side).multiply(restQ['wrist'+side].clone().invert()));
 for(let f=1;f<6;f++)for(let j=1;j<4;j++){const n='finger'+f+'-'+j+side,q=wq(n),d=V(0,1,0).applyQuaternion(q),level=d.clone().addScaledVector(palm,-d.dot(palm)).normalize();setWorld(n,Q().setFromUnitVectors(d,level).multiply(q));}}
const GRIP={along:.092,out:.03};
/** Close the hand round a bar whose centre is point. The bar runs across the palm. Returns the bar direction. */
function hold(side,point,fingers,palm,pole){
 const f=fingers.clone().normalize(),p=palm.clone().addScaledVector(f,-palm.dot(f)).normalize(),wrist=point.clone().addScaledVector(f,-GRIP.along).addScaledVector(p,-GRIP.out);
 const arm=solve('arm',side,wrist,pole);hand(side,arm,f,p);curl(side,62,82,48,60);
 const real=wp('wrist'+side).addScaledVector(f,GRIP.along).addScaledVector(p,GRIP.out);return {point:real,axis:f.clone().cross(p).normalize(),elbow:arm.joint};
}
/** Place an arm from segment directions. */
function reach(side,upper,lower,fingers,palm,relaxed=true){const r=rest['arm'+side],u=upper.clone().normalize(),l=lower.clone().normalize(),elbow=wp('upperarm01'+side).addScaledVector(u,r.u.length()),bend=u.clone().sub(l),arm=solve('arm',side,elbow.addScaledVector(l,r.l.length()),bend.lengthSq()>1e-4?bend:V(0,0,-1));if(fingers)hand(side,arm,fingers,palm);if(relaxed)curl(side,12,16,10);return arm;}
const relax=(side,swing=0)=>{const s=sign(side);reach(side,V(s*.16,-1,-.04+swing),V(s*.05,-1,.2+swing),V(s*.02,-1,.22+swing),V(-s,-.1,-.12));};

/** Put the hips at a point and tilt the whole trunk forward about them. */
function trunk(hips,pitch){actor.quaternion.setFromAxisAngle(X,rad(pitch));actor.position.copy(hips).sub(hipRest.clone().applyQuaternion(actor.quaternion));actor.updateMatrixWorld(true);}
/** Positive values flex forward relative to the trunk. */
const flex=(names,degrees)=>names.forEach(n=>turn(n,X,degrees/names.length)),neck=d=>flex(['neck01','neck02','neck03','head'],d),upperSpine=d=>flex(['spine03','spine02','spine01'],d);
/** Raise (up) or draw back (back) the shoulder blade relative to the trunk. */
function blade(side,up,back=0){const s=sign(side),q=actor.quaternion;turn('clavicle'+side,V(0,0,1).applyQuaternion(q),s*up);turn('clavicle'+side,V(0,1,0).applyQuaternion(q),s*back);}
const onTrunk=(x,y,z)=>V(x,y,z).applyMatrix4(actor.matrixWorld);

// ---------- Equipment ----------
const props=new Map();
function mesh(name,shape,color,metal){if(!props.has(name)){const m=new THREE.Mesh(shape(),new THREE.MeshStandardMaterial({color,roughness:metal?.35:.65,metalness:metal?.5:.08}));m.castShadow=true;m.receiveShadow=true;scene.add(m);props.set(name,m);}const m=props.get(name);m.visible=true;return m;}
function box(name,p,size,color='#2d3d43'){const m=mesh(name,()=>new THREE.BoxGeometry(1,1,1),color);m.position.set(...p);m.scale.set(...size);m.quaternion.identity();return m;}
function rod(name,a,b,r=.015,color='#4a5a61',metal=false){const m=mesh(name,()=>new THREE.CylinderGeometry(1,1,1,32),color,metal),d=b.clone().sub(a);m.position.copy(a).add(b).multiplyScalar(.5);m.scale.set(r,d.length(),r);m.quaternion.setFromUnitVectors(V(0,1,0),d.normalize());return m;}
function disc(name,centre,axis,from,to,r,color){rod(name,centre.clone().addScaledVector(axis,from),centre.clone().addScaledVector(axis,to),r,color);}
function dumbbell(side,g){disc('db-bar'+side,g.point,g.axis,-.1,.1,.013,'#8d999d');for(const s of [-1,1]){disc('db-in'+side+s,g.point,g.axis,s*.06,s*.095,.055,'#28343a');disc('db-out'+side+s,g.point,g.axis,s*.095,s*.125,.046,'#28343a');}}
const BAND='#e2702a';
function handle(side,g,anchor){disc('handle'+side,g.point,g.axis,-.062,.062,.014,'#2b363b');const back=anchor.clone().sub(g.point).normalize(),yoke=g.point.clone().addScaledVector(back,.1);for(const s of [-1,1])rod('strap'+side+s,g.point.clone().addScaledVector(g.axis,s*.056),yoke,.004,'#2b363b');rod('band'+side,yoke,anchor,.007,BAND);}
function underFeet(points){rod('band-under',points[0],points[1],.007,BAND);}

// ---------- Shared body positions ----------
const stand=(x=.13,yaw=7,z=0)=>{for(const side of sides)leg(side,V(sign(side)*x,BALL,.14+z),{yaw});};
const upright=(drop=.012,pitch=0)=>trunk(V(0,hipRest.y-drop,-.005),pitch);
const shoulderY=.461; // hip to shoulder joint
function squat(phase,{pitch=36,barZ=null,stance=.21,yaw=18}={}){
 const lean=pitch*Math.sin(phase*Math.PI/2),y=mix(hipRest.y-.02,.47,phase);let z=mix(-.005,-.27,phase);
 if(barZ!==null){const o=V(0,1.43-hipRest.y,-.1).applyAxisAngle(X,rad(lean));z=barZ-o.z;}
 trunk(V(0,y,z),lean);neck(-lean*.45);for(const side of sides)leg(side,V(sign(side)*stance,BALL,.13),{yaw});
}
/** Lying face up with the head toward -z. */
function supine(surface=0,z=.12){trunk(V(0,surface+.085,z),-91);neck(-8);}
function kneesUp(z,x=.15){for(const side of sides)leg(side,V(sign(side)*x,BALL,z),{yaw:4,pole:V(sign(side)*.05,1,.25)});}
function armsOnFloor(y=.03){for(const side of sides){const s=sign(side),from=wp('upperarm01'+side),arm=solve('arm',side,V(s*.31,y,from.z+.5),V(s,.1,0));hand(side,arm,V(s*.05,0,1),V(0,-1,0));flatten(side);}}
/** Straight body line from the balls of the feet to the shoulders, face down with the head toward +z. */
function bodyLine(shoulderHeight,ballZ=-.95){
 const pitch=74,ankle=V(0,BALL,ballZ).sub(restP['toe1-1L'].clone().sub(restP.footL).setX(0).applyAxisAngle(X,rad(pitch))),legLength=.853,a=Math.asin((shoulderHeight-ankle.y)/(legLength+shoulderY));
 trunk(V(0,ankle.y+Math.sin(a)*legLength,ankle.z+Math.cos(a)*legLength),90-a*180/Math.PI);
 for(const side of sides)leg(side,V(sign(side)*.11,BALL,ballZ),{heel:pitch,pole:V(0,-1,0)});neck(-14);
}
function press(phase,surface){for(const side of sides){const s=sign(side),sh=wp('upperarm01'+side),low=surface;
 const g=hold(side,V(s*mix(.4,.2,phase),mix(low,sh.y+.6,phase),sh.z+mix(.13,.02,phase)),V(-s*.05*(1-phase),1,0),V(0,0,1),V(s,-.5,.62));dumbbell(side,g);}}

const poses={
 squat(phase){squat(phase);for(const side of sides){const s=sign(side),up=Math.min(1,phase*1.5),a=rad(mix(8,86,up));reach(side,V(s*.12,-Math.cos(a),Math.sin(a)),V(s*mix(.05,-.12,up),-Math.cos(a+.08),Math.sin(a+.08)),V(-s*.05*up,-Math.cos(a+.08),Math.sin(a+.08)),V(-s,mix(0,-.4,up),0));}},
 'band-squat'(phase){squat(phase,{pitch:31,stance:.2,yaw:14});const under=[];for(const side of sides){const s=sign(side),sh=wp('upperarm01'+side),g=hold(side,V(s*.3,sh.y+.05,sh.z+.17),V(s*.05,.9,-.25),V(0,-.2,1),V(s*.35,-1,.25)),a=V(s*.27,.012,.09);handle(side,g,a);under.push(a);}underFeet(under);},
 'barbell-squat'(phase){squat(phase,{pitch:38,barZ:.06});const p=onTrunk(0,1.435,-.105);for(const side of sides){const s=sign(side);blade(side,2,-14);hold(side,V(s*.42,p.y,p.z),V(-s*.12,1,-.12),V(0,.1,1),V(s*.25,-1,-.35));}
  rod('bar',V(-1.02,p.y,p.z),V(1.02,p.y,p.z),.014,'#aab4b7',true);for(const s of [-1,1]){disc('plate'+s,V(s*.76,p.y,p.z),X,-.028,.028,.2,'#27343a');disc('plate2'+s,V(s*.815,p.y,p.z),X,-.018,.018,.15,'#2f6b60');disc('collar'+s,V(s*.86,p.y,p.z),X,-.02,.02,.028,'#8d999d');
   rod('upright'+s,V(s*.6,0,-.52),V(s*.6,1.75,-.52),.03);rod('foot-rail'+s,V(s*.6,.03,-.75),V(s*.6,.03,.35),.03);rod('safety'+s,V(s*.6,.6,-.52),V(s*.6,.6,.3),.022);rod('hook'+s,V(s*.6,1.33,-.52),V(s*.6,1.33,-.43),.018);}rod('rack-top',V(-.6,1.74,-.52),V(.6,1.74,-.52),.03);},
 rdl(phase){const lean=mix(2,72,phase);trunk(V(0,mix(hipRest.y-.02,.835,phase),mix(-.01,-.25,phase)),lean);neck(-lean*.22);for(const side of sides)leg(side,V(sign(side)*.12,BALL,.14),{yaw:5});for(const side of sides){const s=sign(side),sh=wp('upperarm01'+side);dumbbell(side,hold(side,V(s*mix(.2,.17,phase),sh.y-.575,mix(.17,.17,phase)),V(0,-1,.02),V(0,0,-1),V(s*.5,0,-1)));}},
 lunge(phase,side){const u=Math.min(1,phase*1.35),e=u*u*(3-2*u);trunk(V(0,mix(hipRest.y-.02,.5,phase),mix(-.005,-.33,phase)),mix(0,9,phase));neck(-5*phase);
  for(const n of sides){const s=sign(n),back=n===side;leg(n,V(s*.1,BALL+(back?.09*Math.sin(Math.PI*e):0),.14-(back?.86*e:0)),{heel:back?62*e:0,yaw:back?0:3,pole:V(s*.04,back?-.15*e:0,1),flatToes:true});relax(n,0);}},
 'calf-raise'(phase){const lift=48*phase,ankle=V(0,0,0).sub(restP['toe1-1L'].clone().sub(restP.footL).setX(0).applyAxisAngle(X,rad(lift))),flat=restP.footL.y-BALL;trunk(V(0,hipRest.y-.012+ankle.y-flat,mix(-.005,.09,phase)),0);for(const side of sides){leg(side,V(sign(side)*.12,BALL,.14),{heel:lift,yaw:5});relax(side);}},
 march(phase,side,time){upright(.012,3);const theta=time*Math.PI;for(const n of sides){const s=sign(n),swing=Math.sin(theta)*s,lift=Math.max(0,swing),k=lift*lift*(3-2*lift);
   if(k<.001)leg(n,V(s*.1,BALL,.14),{yaw:4});else{const hip=wp('upperleg01'+n),a=rad(88*k),straight=V(s*.1,0,.14),thigh=V(0,-Math.cos(a),Math.sin(a)),r=rest['leg'+n],knee=hip.clone().addScaledVector(thigh,r.u.length()),down=rad(-6*k),raised=knee.add(V(0,-Math.cos(down),Math.sin(down)).multiplyScalar(r.l.length())),flat=straight.setY(BALL).sub(restP['toe1-1'+n].clone().sub(restP['foot'+n]).setX(0)),w=Math.min(1,k*4);
    solve('leg',n,flat.lerp(raised,w),V(s*.05,0,1));setWorld('foot'+n,Q().setFromAxisAngle(X,rad(16*Math.sin(Math.PI*Math.min(1,k*1.2))+4*k)).multiply(restQ['foot'+n]));}
   const a=rad(-swing*36+4);reach(n,V(s*.14,-Math.cos(a),Math.sin(a)),V(-s*.12,-Math.cos(a+rad(88)),Math.sin(a+rad(88))),V(-s*.12,-Math.cos(a+rad(92)),Math.sin(a+rad(92))),V(-s,0,0),false);curl(n,55,75,45,75);}},
 bike(phase,side,time){const crank=V(0,.31,.2),r=.165,theta=time*Math.PI*4/3;trunk(V(0,.985,-.1),36);neck(-22);
  for(const n of sides){const s=sign(n),a=theta+(s<0?Math.PI:0),pedal=V(s*.135,crank.y+r*Math.cos(a),crank.z+r*Math.sin(a));leg(n,pedal.clone().add(V(0,.035+BALL*.4,0)),{heel:14+9*Math.cos(a+Math.PI*.9),pole:V(s*.05,.2,1),flatToes:false});box('pedal'+n,[pedal.x,pedal.y,pedal.z],[.1,.02,.09],'#1f2a2f');rod('axle'+n,V(s*.07,pedal.y,pedal.z),pedal,.008,'#8d999d');rod('crank'+n,V(s*.07,crank.y,crank.z),V(s*.07,pedal.y,pedal.z),.013,'#8d999d');
   hold(n,V(s*.2,1.16,.6),V(-s*.05,-.25,1),V(0,-1,-.25),V(s*.5,-1,0));}
  rod('bar',V(-.28,1.16,.6),V(.28,1.16,.6),.015,'#1f2a2f');rod('stem',V(0,.42,.45),V(0,1.16,.6),.028);rod('seat-tube',crank,V(0,.86,-.13),.03);rod('down-tube',crank,V(0,.52,.47),.035);rod('hub',V(-.06,crank.y,crank.z),V(.06,crank.y,crank.z),.045);rod('chain-stay',crank,V(0,.05,-.42),.028);rod('fork',V(0,.52,.47),V(0,.04,.86),.028);
  disc('flywheel',V(0,.31,.62),X,-.022,.022,.235,'#80908f');disc('flywheel-hub',V(0,.31,.62),X,-.03,.03,.05,'#2d3d43');for(const z of [-.42,.86])rod('base'+z,V(-.26,.035,z),V(.26,.035,z),.03);box('saddle',[0,.875,-.14],[.17,.05,.26],'#1f2a2f');},
 bridge(phase){const a=1+26*phase,shoulder=mix(.078,.068,phase);trunk(V(0,shoulder+Math.sin(rad(a))*shoulderY,Math.cos(rad(a))*shoulderY),-90-a);upperSpine((a-1)*.5);neck((a-1)*.5-8);kneesUp(shoulderY+.46);armsOnFloor();},
 crunch(phase){supine(0,.1);upperSpine(40*phase);neck(4+14*phase);for(const side of sides){const s=sign(side),head=wp('head'),q=wq('head').multiply(restQ.head.clone().invert()),at=head.clone().add(V(s*.115,.05,-.035).applyQuaternion(q)),fingers=V(-s*.45,.45,-.5).applyQuaternion(q),palm=V(-s,-.1,.3).applyQuaternion(q);blade(side,6,-4);const arm=solve('arm',side,at.addScaledVector(fingers.normalize(),-.09),V(s*1,.35,-.05).applyQuaternion(q));hand(side,arm,fingers,palm);curl(side,14,18,10);}kneesUp(.5);},
 'leg-raise'(phase){supine(0,.0);armsOnFloor();for(const side of sides){const a=rad(mix(9,84,phase)),b=a-rad(4),s=sign(side);freeLeg(side,V(0,Math.sin(a),Math.cos(a)),V(0,Math.sin(b),Math.cos(b)),-90-b*180/Math.PI+28);}},
 'dead-bug'(phase,side){supine(0,.1);for(const n of sides){const s=sign(n),k=n===side?phase:0,a=rad(mix(90,13,k)),b=rad(mix(0,9,k));freeLeg(n,V(0,Math.sin(a),Math.cos(a)),V(0,Math.sin(b),Math.cos(b)),-90-b*180/Math.PI+10);
   const armPhase=n!==side?phase:0,c=rad(mix(90,170,armPhase));blade(n,14*armPhase);const d=V(s*.03,Math.sin(c),Math.cos(c));reach(n,d,V(-s*.02,d.y,d.z+.02),d,V(-s,0,0));}},
 'floor-press'(phase){supine(0,.1);kneesUp(.55);press(phase,.4);},
 'bench-press'(phase){const top=.44;supine(top,.1);for(const side of sides)leg(side,V(sign(side)*.25,BALL,.63),{yaw:12,pole:V(sign(side)*.2,1,.6)});press(phase,top+.33);box('bench-pad',[0,top-.04,-.38],[.3,.08,1.16],'#26363c');rod('bench-spine',V(0,top-.11,-.85),V(0,top-.11,.1),.03);for(const z of [-.82,.06]){rod('bench-leg'+z,V(0,.03,z),V(0,top-.09,z),.028);rod('bench-foot'+z,V(-.24,.028,z),V(.24,.028,z),.028);}},
 'push-up'(phase){bodyLine(mix(.555,.2,phase));for(const side of sides){const s=sign(side),arm=solve('arm',side,V(s*.27,.03,.29),V(s*.75,.35,-1));hand(side,arm,V(s*.04,0,1),V(0,-1,0));flatten(side);}},
 plank(){bodyLine(.314);for(const side of sides){const s=sign(side),sh=wp('upperarm01'+side),arm=solve('arm',side,V(s*.15,.03,sh.z+.27),V(s*.1,-1,-.05));hand(side,arm,V(-s*.12,0,1),V(0,-1,0));flatten(side);}},
 'prone-pull'(phase){trunk(V(0,.17,.02),90-7*phase);neck(-10);for(const side of sides){const s=sign(side);leg(side,V(s*.12,.03,-.96),{heel:158,pole:V(0,-1,0),flatToes:false});blade(side,-6*phase,-24*phase);const sh=wp('upperarm01'+side),lift=mix(-.2,.38,phase),elbow=V(s*.8,lift,-.52).normalize().multiplyScalar(.251).add(sh),wrist=V(s*.3,mix(-.02,.12,phase),1).normalize().multiplyScalar(.266);reach(side,elbow.clone().sub(sh),wrist,V(s*.22,mix(-.03,.12,phase),1),V(-s*.55,-1,0));}},
 curl(phase){upright();stand();for(const side of sides){dumbbell(side,curlArm(side,phase));}},
 'band-curl'(phase){upright();stand(.14);const under=[];for(const side of sides){const a=V(sign(side)*.17,.012,.12);handle(side,curlArm(side,phase),a);under.push(a);}underFeet(under);},
 'shoulder-press'(phase){upright();stand(.15);for(const side of sides){const s=sign(side);blade(side,mix(4,22,phase));const sh=wp('upperarm01'+side);dumbbell(side,hold(side,V(s*mix(.37,.2,phase),mix(1.7,2.075,phase),mix(.06,.02,phase)),V(-s*.03,1,0),V(0,0,1),V(s,-.7,.35)));}},
 'band-press'(phase){trunk(V(0,hipRest.y-.03,.0),4);for(const side of sides){const s=sign(side);leg(side,V(s*.13,BALL,s>0?.3:-.06),{yaw:6});}
  for(const side of sides){const s=sign(side),sh=wp('upperarm01'+side),g=hold(side,V(s*mix(.3,.13,phase),mix(sh.y-.1,sh.y-.02,phase),sh.z+mix(.16,.585,phase)),V(0,mix(.1,0,phase),1),V(0,-1,.05),V(s,-.45,-.45));handle(side,g,V(s*.3,1.12,-1.15));}
  for(const s of [-1,1]){rod('post'+s,V(s*.42,0,-1.15),V(s*.42,1.6,-1.15),.03);rod('post-foot'+s,V(s*.42,.03,-1.4),V(s*.42,.03,-.9),.03);}for(const y of [1.12,1.6])rod('cross'+y,V(-.42,y,-1.15),V(.42,y,-1.15),.022);},
 'band-row'(phase){trunk(V(0,hipRest.y-.05,-.05),5);stand(.15,8);for(const side of sides){const s=sign(side);blade(side,0,mix(10,-16,phase));const sh=wp('upperarm01'+side),g=hold(side,V(s*mix(.15,.21,phase),mix(1.2,1.1,phase),sh.z+mix(.57,.1,phase)),V(0,0,1),V(-s,0,0),V(s*.3,-1,-.4));handle(side,g,V(s*.12,1.1,1.4));}
  for(const s of [-1,1]){rod('post'+s,V(s*.42,0,1.4),V(s*.42,1.6,1.4),.03);rod('post-foot'+s,V(s*.42,.03,1.15),V(s*.42,.03,1.65),.03);}for(const y of [1.1,1.6])rod('cross'+y,V(-.42,y,1.4),V(.42,y,1.4),.022);},
 'pull-up'(phase){const bar=2.28,back=Math.sin(Math.min(1,phase*1.6)*Math.PI/2),pitch=-12*back,sy=mix(bar-.62,bar-.085,phase),sz=mix(-.03,-.215,back),h=V(0,shoulderY,.025).applyAxisAngle(X,rad(pitch));trunk(V(0,sy-h.y,sz-h.z),pitch);neck(-pitch*.5);
  for(const side of sides){const s=sign(side);blade(side,mix(20,2,phase),-8*phase);hold(side,V(s*.31,bar,0),V(0,1,0),V(0,0,1),V(s*.75,-1,mix(.1,-.05,phase)));const a=rad(4-pitch*.2),b=rad(-32);freeLeg(side,V(s*.0,-Math.cos(a),Math.sin(a)),V(0,-Math.cos(b),Math.sin(b)),52);}
  rod('bar',V(-.66,bar,0),V(.66,bar,0),.016,'#8d999d');for(const s of [-1,1]){rod('post'+s,V(s*.66,0,0),V(s*.66,bar+.05,0),.034);rod('post-foot'+s,V(s*.66,.035,-.45),V(s*.66,.035,.45),.034);}}
};
function curlArm(side,phase){const s=sign(side),a=rad(mix(8,138,phase)),u=rad(mix(-2,9,phase)),sh=wp('upperarm01'+side),r=rest['arm'+side],elbow=V(s*.13,-Math.cos(u),Math.sin(u)).normalize().multiplyScalar(r.u.length()).add(sh),l=V(s*mix(.1,.02,phase),-Math.cos(a),Math.sin(a)).normalize(),palm=V(0,Math.sin(a),Math.cos(a)),f=l.clone(),p=palm.addScaledVector(f,-palm.dot(f)).normalize();
 return hold(side,elbow.clone().addScaledVector(l,r.l.length()).addScaledVector(f,GRIP.along).addScaledVector(p,GRIP.out),f,p,V(s*.1,-.2,-1));}

// ---------- Cameras: [position, target] ----------
const standing=[[2.75,1.55,3.35],[0,.9,.02]],floorView=[[3.0,1.7,2.35],[0,.2,-.02]];
const views={'push-up':[[3.05,1.25,1.95],[0,.25,-.2]],plank:[[3.05,1.25,1.95],[0,.2,-.15]],'prone-pull':[[2.35,2.05,2.35],[0,.1,-.1]],bridge:[[3.25,1.25,1.35],[0,.22,.15]],crunch:[[3.05,1.35,1.7],[0,.22,-.05]],'leg-raise':[[3.4,1.35,1.9],[0,.42,.1]],'dead-bug':[[3.3,1.45,1.9],[0,.35,.0]],
 'floor-press':[[2.95,1.45,2.35],[0,.32,-.05]],'bench-press':[[3.05,1.65,2.9],[0,.58,-.1]],'barbell-squat':[[2.7,1.6,4.3],[0,.85,0]],'pull-up':[[3.0,1.75,4.6],[0,1.18,0]],'shoulder-press':[[2.9,1.7,3.9],[0,1.05,0]],'band-press':[[4.1,1.65,2.3],[0,.85,-.25]],'band-row':[[4.3,1.6,.1],[0,.85,.55]],bike:[[3.6,1.35,2.2],[0,.78,.2]],
 squat:[[3.2,1.4,2.8],[0,.86,.08]],'band-squat':[[2.95,1.45,3.05],[0,.86,.05]],rdl:[[3.6,1.4,2.2],[0,.86,.03]],lunge:[[3.75,1.35,1.9],[0,.85,-.17]],march:[[3.3,1.4,2.7],[0,.88,.05]]};
const zoom={'barbell-squat':.95,'pull-up':.98,'band-press':.95,'band-row':.95,'shoulder-press':.95,bike:.88,march:.95,curl:.84,'band-curl':.86,'calf-raise':.88,'push-up':.88,plank:.86,'prone-pull':.88,'leg-raise':.86,'dead-bug':.8,crunch:.78,bridge:.78,'floor-press':.84,'bench-press':.86};
const onMat=['push-up','plank','prone-pull','bridge','crunch','leg-raise','dead-bug','floor-press'];

window.pose=(id,phase=0,activeSide='L',time=0)=>{
 if(!poses[id])throw Error('No authored motion for '+id);
 for(const {b,p,q,s} of bind){b.position.copy(p);b.quaternion.copy(q);b.scale.copy(s);}actor.quaternion.identity();actor.position.set(0,0,0);actor.updateMatrixWorld(true);props.forEach(m=>m.visible=false);
 mat.visible=onMat.includes(id);floor.position.y=mat.visible?-.03:0;
 poses[id](phase,activeSide,time);actor.updateMatrixWorld(true);
 const [from,to]=views[id]||standing;window.target=V(...to);camera.position.copy(window.target).lerp(V(...from),zoom[id]||.86);camera.lookAt(window.target);render();
};
Object.assign(window,{actor,bones,THREE,camera,scene,render:()=>renderer.render(scene,camera),ready:true});
