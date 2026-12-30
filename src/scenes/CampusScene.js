import * as THREE from 'three';
import { places } from '../data/places.js';

const mat = (color, roughness = 0.85) => new THREE.MeshStandardMaterial({ color, roughness });

export class CampusScene {
  constructor(container) {
    this.container = container;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#a9c8c4');
    this.scene.fog = new THREE.Fog('#a9c8c4', 90, 260);
    this.camera = new THREE.PerspectiveCamera(65, 1, 0.1, 500);
    this.camera.position.set(0, 5.2, 12);
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    container.appendChild(this.renderer.domElement);
    this.clock = new THREE.Clock();
    this.keys = new Set();
    this.speed = 0;
    this.heading = Math.PI;
    this.distance = 0;
    this.stamina = 100;
    this.sprinting = false;
    this.braking = false;
    this.cameraMode = 0;
    this.waypoint = null;
    this.buildWorld();
    this.buildBike();
    this.resize();
    this.onResize = () => this.resize();
    window.addEventListener('resize', this.onResize);
    this.animate();
  }

  buildWorld() {
    const hemi = new THREE.HemisphereLight(0xe8f4ee, 0x53624a, 2.0);
    this.scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xfff0d7, 2.3);
    sun.position.set(-45, 70, 35); sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    this.scene.add(sun);

    const ground = new THREE.Mesh(new THREE.PlaneGeometry(500, 500), mat('#668b62'));
    ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; this.scene.add(ground);
    // Main campus loop and cross paths.
    const roadMat = mat('#b9b6a8');
    const addRoad = (x, z, w, d) => {
      const road = new THREE.Mesh(new THREE.BoxGeometry(w, 0.12, d), roadMat);
      road.position.set(x, 0.06, z); road.receiveShadow = true; this.scene.add(road);
      const line = new THREE.Mesh(new THREE.BoxGeometry(Math.max(0.12, w * 0.78), 0.015, 0.12), mat('#e8dfbd'));
      line.position.set(x, 0.13, z); this.scene.add(line);
    };
    addRoad(0, 0, 145, 7); addRoad(0, 0, 7, 115); addRoad(-28, 22, 7, 62); addRoad(31, -18, 7, 65);
    addRoad(0, 39, 88, 6); addRoad(0, -43, 100, 6);

    const buildingSpecs = [
      [-18, 12, 22, 11, 8, 'TAKSHASHILA'], [17, 4, 18, 13, 7, 'LIBRARY'],
      [34, -16, 19, 12, 8, 'AUDITORIUM'], [-32, -18, 15, 12, 5, 'CANTEEN'],
      [12, -42, 24, 13, 7, 'HOSTEL'], [-45, 25, 18, 12, 5, 'SPORTS'],
      [42, 28, 17, 12, 7, 'ADMIN BLOCK'], [-48, -42, 18, 12, 6, 'DEPARTMENT'],
      [53, -45, 20, 12, 6, 'ACADEMIC BLOCK']
    ];
    this.buildingSpecs = buildingSpecs;
    buildingSpecs.forEach(([x,z,w,d,h,label], i) => this.addBuilding(x,z,w,d,h,label,i));
    // Trees, lamps and low garden borders make the scene readable without external assets.
    const trunkMat = mat('#70513a'), leafMats = [mat('#2f6847'), mat('#3f7950'), mat('#527f4c')];
    for (let i = 0; i < 75; i++) {
      const x = (Math.sin(i * 91.7) * 0.5 + 0.5) * 190 - 95;
      const z = (Math.cos(i * 37.1) * 0.5 + 0.5) * 170 - 85;
      if (Math.abs(x) < 10 || Math.abs(z) < 5 || buildingSpecs.some(([bx,bz,w,d]) => Math.abs(x-bx)<w/2+4 && Math.abs(z-bz)<d/2+4)) continue;
      const tree = new THREE.Group();
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(.22,.34,2.2,7), trunkMat); trunk.position.y=1.1; trunk.castShadow=true; tree.add(trunk);
      const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(1.45 + (i%3)*.18, 1), leafMats[i%3]); crown.position.y=3; crown.castShadow=true; tree.add(crown);
      tree.position.set(x,0,z); this.scene.add(tree);
    }
    this.addLabel('DAVV · TAKSHASHILA CAMPUS', 0, 0, -62, 0.9);
    this.placeMarkers = new THREE.Group(); this.scene.add(this.placeMarkers);
    places.forEach(p => {
      const marker = new THREE.Mesh(new THREE.CylinderGeometry(.55,.55,.22,20), mat('#e4b64c'));
      marker.position.set(p.x,.22,p.z); marker.userData.place = p; marker.castShadow=true; this.placeMarkers.add(marker);
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(.055,.055,2.1,8), mat('#f4e6b9'));
      stem.position.set(p.x,1.3,p.z); this.placeMarkers.add(stem);
      const orb = new THREE.Mesh(new THREE.SphereGeometry(.34,12,10), mat('#fff2bc'));
      orb.position.set(p.x,2.55,p.z); this.placeMarkers.add(orb);
    });
  }

  addBuilding(x,z,w,d,h,label,index) {
    const group = new THREE.Group();
    const colors = ['#d9d0bb','#c9d4ce','#d8c5a7','#c7c9c0'];
    const body = new THREE.Mesh(new THREE.BoxGeometry(w,h,d), mat(colors[index%colors.length]));
    body.position.y=h/2; body.castShadow=true; body.receiveShadow=true; group.add(body);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(w+.7,.45,d+.7), mat('#8a7560'));
    roof.position.y=h+.2; roof.castShadow=true; group.add(roof);
    const windowMat = mat('#527c83',.35);
    for (let floor=1; floor<Math.max(2,Math.floor(h/2)); floor++) {
      for (let col=0; col<Math.max(2,Math.floor(w/3)); col++) {
        const win = new THREE.Mesh(new THREE.BoxGeometry(.85,.75,.08), windowMat);
        win.position.set(-w/2+1.5+col*2.5, floor*1.65, d/2+.045); group.add(win);
      }
    }
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.25,2.1,.12), mat('#5b493b'));
    door.position.set(0,1.05,d/2+.08); group.add(door);
    group.position.set(x,0,z); this.scene.add(group);
    this.addLabel(label,x,z+d/2+1.2,h+.9,.34);
  }

  addLabel(text,x,y,z,size=.45) {
    // Canvas labels are generated locally; no external font or image assets required.
    const canvas=document.createElement('canvas'); canvas.width=512; canvas.height=96;
    const ctx=canvas.getContext('2d'); ctx.fillStyle='rgba(18,31,27,.78)'; ctx.roundRect(4,4,504,88,18); ctx.fill();
    ctx.fillStyle='#fff4d8'; ctx.font='bold 34px Arial'; ctx.textAlign='center'; ctx.textBaseline='middle'; ctx.fillText(text,256,49,480);
    const tex=new THREE.CanvasTexture(canvas); tex.colorSpace=THREE.SRGBColorSpace;
    const sprite=new THREE.Sprite(new THREE.SpriteMaterial({map:tex,transparent:true,depthWrite:false}));
    sprite.position.set(x,y,z); sprite.scale.set(Math.max(5,text.length*size*.42),size*1.15,1); this.scene.add(sprite);
  }

  buildBike() {
    this.rider = new THREE.Group(); this.scene.add(this.rider);
    const frameMat=mat('#e0a63e',.42), rubber=mat('#202728'), metal=mat('#b8c4c0',.35), seatMat=mat('#27332f');
    const wheelGeo=new THREE.TorusGeometry(.72,.075,10,32);
    this.wheels=[];
    [-.82,.82].forEach(z=>{
      const wheel=new THREE.Mesh(wheelGeo,rubber); wheel.rotation.y=Math.PI/2; wheel.position.set(0,.82,z); wheel.castShadow=true; this.rider.add(wheel); this.wheels.push(wheel);
      const hub=new THREE.Mesh(new THREE.CylinderGeometry(.09,.09,.18,12),metal); hub.rotation.x=Math.PI/2; hub.position.copy(wheel.position); this.rider.add(hub);
      for(let i=0;i<12;i++){const spoke=new THREE.Mesh(new THREE.CylinderGeometry(.012,.012,.68,5),metal); spoke.position.copy(wheel.position); spoke.rotation.set(0,0,i*Math.PI/6); this.rider.add(spoke);}
    });
    const rod=(a,b,r=.055,m=frameMat)=>{const A=new THREE.Vector3(...a),B=new THREE.Vector3(...b),v=B.clone().sub(A);const o=new THREE.Mesh(new THREE.CylinderGeometry(r,r,v.length(),8),m);o.position.copy(A.add(B).multiplyScalar(.5));o.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),v.normalize());o.castShadow=true;this.rider.add(o);};
    rod([0,1.1,-.82],[0,1.65,0]); rod([0,1.65,0],[0,1.1,.82]); rod([0,1.1,-.82],[0,1.1,.82]);
    rod([0,1.65,0],[0,1.7,.82],.045,metal); rod([0,1.7,.82],[0,1.65,.82],.045,metal);
    rod([0,1.65,0],[0,2.05,0],.045,metal); rod([-.45,2.05,0],[.45,2.05,0],.055,seatMat);
    // Simplified rider silhouette.
    const body=new THREE.Mesh(new THREE.CapsuleGeometry(.24,.75,4,8),mat('#315f70')); body.position.set(0,2.25,-.05); body.rotation.x=-.35; body.castShadow=true; this.rider.add(body);
    const head=new THREE.Mesh(new THREE.SphereGeometry(.22,16,12),mat('#b97851')); head.position.set(0,2.85,.02); this.rider.add(head);
    const helmet=new THREE.Mesh(new THREE.SphereGeometry(.24,16,10,0,Math.PI*2,0,Math.PI/2),mat('#e2b64e')); helmet.position.set(0,2.94,.02); this.rider.add(helmet);
    this.rider.position.set(0,0,42); this.rider.rotation.y=this.heading;
  }

  resize(){const w=this.container.clientWidth||innerWidth,h=this.container.clientHeight||innerHeight;this.camera.aspect=w/h;this.camera.updateProjectionMatrix();this.renderer.setSize(w,h);}
  setKey(code,down){if(down)this.keys.add(code);else this.keys.delete(code);}
  setWaypoint(place){this.waypoint=place;}
  respawn(){this.rider.position.set(0,0,42);this.heading=Math.PI;this.speed=0;this.rider.rotation.y=this.heading;}
  toggleCamera(){this.cameraMode=(this.cameraMode+1)%2;}

  animate=()=>{requestAnimationFrame(this.animate);const dt=Math.min(this.clock.getDelta(),.04);this.update(dt);this.renderer.render(this.scene,this.camera);};
  update(dt){
    const forward=this.keys.has('KeyW')||this.keys.has('ArrowUp');
    const reverse=this.keys.has('KeyS')||this.keys.has('ArrowDown');
    const left=this.keys.has('KeyA')||this.keys.has('ArrowLeft');
    const right=this.keys.has('KeyD')||this.keys.has('ArrowRight');
    this.sprinting=(this.keys.has('ShiftLeft')||this.keys.has('ShiftRight'))&&forward&&this.stamina>1;
    this.braking=this.keys.has('Space');
    const max=this.sprinting?15:9;
    if(forward)this.speed=Math.min(max,this.speed+(this.sprinting?8:5)*dt);
    else if(reverse)this.speed=Math.max(-3,this.speed-4*dt);
    else this.speed*=Math.pow(.94,dt*60);
    if(this.braking)this.speed*=Math.pow(.72,dt*60);
    if(Math.abs(this.speed)<.025)this.speed=0;
    if(this.sprinting)this.stamina=Math.max(0,this.stamina-23*dt);else this.stamina=Math.min(100,this.stamina+11*dt);
    const steer=(left?1:0)-(right?1:0);
    this.heading+=steer*dt*(.8+Math.min(Math.abs(this.speed)/7,1.5))*Math.sign(this.speed||1);
    this.rider.rotation.y=this.heading;
    const old=this.rider.position.clone();
    this.rider.position.x+=Math.sin(this.heading)*this.speed*dt;
    this.rider.position.z+=Math.cos(this.heading)*this.speed*dt;
    // Keep the rider inside the playable campus bounds.
    this.rider.position.x=THREE.MathUtils.clamp(this.rider.position.x,-88,88);
    this.rider.position.z=THREE.MathUtils.clamp(this.rider.position.z,-75,75);
    this.distance+=old.distanceTo(this.rider.position);
    this.wheels.forEach(w=>w.rotation.x-=this.speed*dt/0.72);
    const desired=new THREE.Vector3(this.rider.position.x-Math.sin(this.heading)*9,4.8,this.rider.position.z-Math.cos(this.heading)*9);
    if(this.cameraMode===1){desired.set(this.rider.position.x+Math.sin(this.heading)*5,8,this.rider.position.z+Math.cos(this.heading)*5);}
    this.camera.position.lerp(desired,1-Math.pow(.001,dt));
    const look=new THREE.Vector3(this.rider.position.x,1.5,this.rider.position.z);this.camera.lookAt(look);
    if(this.waypoint){const target=new THREE.Vector3(this.waypoint.x,1,this.waypoint.z);this.scene.userData.waypointDistance=this.rider.position.distanceTo(target);}
    this.onStats?.({speed:Math.round(Math.abs(this.speed)*3.6),stamina:Math.round(this.stamina),distance:this.distance,position:this.rider.position,waypointDistance:this.scene.userData.waypointDistance});
  }
  dispose(){window.removeEventListener('resize',this.onResize);this.renderer.dispose();this.container.innerHTML='';}
}
