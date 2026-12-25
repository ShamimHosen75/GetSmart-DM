// The 3D background on every page: scattered file chunks are pulled into 16
// lanes, meet in the download core (ring and arrow) and leave as one finished
// progress bar. Scrolling drives it. From the owner's design (2026-12-25).
// Loaded by site.js after the page is ready, with vendor/three.min.js. If
// anything fails, the page keeps its plain gradient background.
/* global THREE */
(function () {
"use strict";
try{
  var canvas=document.getElementById('bg3d');
  var renderer=new THREE.WebGLRenderer({canvas:canvas,alpha:true,antialias:true,powerPreference:'low-power'});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.6));
  var scene=new THREE.Scene();
  scene.fog=new THREE.FogExp2(0x07060f,0.011);
  var camera=new THREE.PerspectiveCamera(55,1,0.1,140);
  var mobile=window.innerWidth<700;
  var LANES=16;
  var VIO=new THREE.Color(0x8b7cff),LAV=new THREE.Color(0xb8adff),
      PINK=new THREE.Color(0xff7ac6),ORG=new THREE.Color(0xff9a5c),
      MINT=new THREE.Color(0x3ddc97);
  function laneColor(i,out){
    var k=i/(LANES-1);
    if(k<0.45)out.copy(VIO).lerp(LAV,k/0.45);
    else if(k<0.8)out.copy(LAV).lerp(PINK,(k-0.45)/0.35);
    else out.copy(PINK).lerp(ORG,(k-0.8)/0.2);
    return out;
  }
  function clamp01(v){return Math.max(0,Math.min(1,v));}
  function smooth(a,b,v){var k=clamp01((v-a)/(b-a));return k*k*(3-2*k);}
  function lerp(a,b,k){return a+(b-a)*k;}
  /* deterministic pseudo-random so the composition is stable */
  function rnd(seed){var x=Math.sin(seed*127.1+311.7)*43758.5453;return x-Math.floor(x);}

  /* ---- shared journey state (updated every frame) ---- */
  var view={halfW:24,halfH:19};
  var core={x:12,y:-6.5};
  var journey={prog:0,align:0.25,converge:0.3,barFill:0.14,coreR:2.4,barOff:6.1,viewScale:1,coreScale:0.92};
  function barCenterX(){var barW=Math.min(21,view.halfW*1.08);return Math.max(-view.halfW+barW/2,Math.min(view.halfW-barW/2,core.x));}

  /* Path of lane `lane` at parameter s (0 = scattered chunk at the top,
     ~0.8 = inside the core, 1 = settled into the completed bar).
     jitter is a per-packet lateral offset that fades as order takes over. */
  var _p=new THREE.Vector3();
  function lanePoint(lane,s,jitter,out){
    var spread=Math.min(17.5,view.halfW*0.94);
    var base=(lane/(LANES-1)-0.5)*2*spread;              /* parallel lane x */
    var scatter=base*1.28+(rnd(lane*3+1)-0.5)*7;          /* messy start x */
    var topY=view.halfH+4, coreTopY=core.y+journey.coreR+0.5;
    if(s<0.8){
      var k=s/0.8;                                        /* 0 top -> 1 core */
      var y=lerp(topY,coreTopY,Math.pow(k,1.12));
      var ordered=lerp(scatter,base,smooth(0,0.45,k)*journey.align+ (1-journey.align)*0.35*smooth(0,0.45,k));
      var pull=smooth(0.52,1,k)*(0.35+0.65*journey.converge);
      var x=lerp(ordered,core.x,pull);
      x+=jitter*(1-smooth(0,0.6,k))*(1-pull);
      /* gentle S-curve so lanes feel like flowing streams, not rails */
      x+=Math.sin(k*5.2+lane*0.9)*0.55*(1-k)*(0.4+0.6*journey.align);
      out.set(x,y,0);
    }else{
      var k2=(s-0.8)/0.2;                                 /* core -> bar */
      var barW=Math.min(21,view.halfW*1.08);
      var segX=barCenterX()+(lane/(LANES-1)-0.5)*barW;
      var ang=(lane/LANES)*Math.PI*2+k2*2.4;              /* swirl through ring */
      var r=journey.coreR*(1-k2);
      var sx=core.x+Math.cos(ang)*r, sy=core.y+Math.sin(ang)*r*0.82;
      var settle=smooth(0.25,1,k2);
      out.set(lerp(sx,segX,settle),lerp(sy,core.y-journey.barOff,settle),0);
    }
    return out;
  }

  /* ---- 16 lane guide lines ---- */
  var SEG=mobile?34:48;
  var lanePos=new Float32Array(LANES*(SEG-1)*6);
  var laneCol=new Float32Array(LANES*(SEG-1)*6);
  (function(){
    var c=new THREE.Color();
    for(var i=0;i<LANES;i++){
      laneColor(i,c);
      for(var j=0;j<SEG-1;j++){
        var k=j/(SEG-1),o=(i*(SEG-1)+j)*6;
        var head=0.10+0.5*Math.pow(k,1.6);                /* brighter near core */
        laneCol[o]=c.r*head;laneCol[o+1]=c.g*head;laneCol[o+2]=c.b*head;
        var tail=0.10+0.5*Math.pow((j+1)/(SEG-1),1.6);
        laneCol[o+3]=c.r*tail;laneCol[o+4]=c.g*tail;laneCol[o+5]=c.b*tail;
      }
    }
  })();
  var laneGeo=new THREE.BufferGeometry();
  laneGeo.setAttribute('position',new THREE.BufferAttribute(lanePos,3));
  laneGeo.setAttribute('color',new THREE.BufferAttribute(laneCol,3));
  var laneMat=new THREE.LineBasicMaterial({vertexColors:true,transparent:true,opacity:0.5,blending:THREE.AdditiveBlending,depthWrite:false});
  var lanes=new THREE.LineSegments(laneGeo,laneMat);
  lanes.frustumCulled=false;scene.add(lanes);
  function updateLanes(){
    var a=new THREE.Vector3(),b=new THREE.Vector3();
    for(var i=0;i<LANES;i++){
      for(var j=0;j<SEG-1;j++){
        lanePoint(i,(j/(SEG-1))*0.82,0,a);
        lanePoint(i,((j+1)/(SEG-1))*0.82,0,b);
        var z=-3.5-Math.abs(i-(LANES-1)/2)*0.35;          /* outer lanes deeper */
        var o=(i*(SEG-1)+j)*6;
        lanePos[o]=a.x;lanePos[o+1]=a.y;lanePos[o+2]=z;
        lanePos[o+3]=b.x;lanePos[o+4]=b.y;lanePos[o+5]=z;
      }
    }
    laneGeo.attributes.position.needsUpdate=true;
  }

  /* ---- file-chunk packets (instanced rounded blocks) ---- */
  function roundedBlock(w,h,r,depth){
    var s=new THREE.Shape(),x=-w/2,y=-h/2;
    s.moveTo(x+r,y);s.lineTo(x+w-r,y);s.quadraticCurveTo(x+w,y,x+w,y+r);
    s.lineTo(x+w,y+h-r);s.quadraticCurveTo(x+w,y+h,x+w-r,y+h);
    s.lineTo(x+r,y+h);s.quadraticCurveTo(x,y+h,x,y+h-r);
    s.lineTo(x,y+r);s.quadraticCurveTo(x,y,x+r,y);
    var g=new THREE.ExtrudeGeometry(s,{depth:depth,bevelEnabled:true,bevelThickness:0.03,bevelSize:0.03,bevelSegments:1,curveSegments:5});
    g.translate(0,0,-depth/2);return g;
  }
  var N=mobile?84:190;
  var packets=new THREE.InstancedMesh(
    roundedBlock(1.05,0.44,0.16,0.16),
    new THREE.MeshBasicMaterial({transparent:true,opacity:0.78,depthWrite:false}),
    N);
  packets.frustumCulled=false;packets.renderOrder=2;scene.add(packets);
  var drops=[],tmpC=new THREE.Color();
  for(var i=0;i<N;i++){
    var lane=i%LANES;
    drops.push({
      lane:lane,
      s:rnd(i*7+2),                                       /* phase along path */
      speed:0.030+rnd(i*13+5)*0.034,                      /* idle flow rate */
      jitter:(rnd(i*17+3)-0.5)*5.2,
      z:-16+rnd(i*19+7)*15,                               /* tunnel depth */
      scale:0.38+rnd(i*23+11)*0.55,
      spin:(rnd(i*29+13)-0.5)*2.4,
      wob:rnd(i*31+17)*Math.PI*2
    });
    laneColor(lane,tmpC);
    if(i%9===4)tmpC.copy(MINT);                           /* saved-piece accents */
    var depthFade=0.30+0.58*clamp01((drops[i].z+16)/15);
    packets.setColorAt(i,tmpC.multiplyScalar(depthFade));
  }
  if(packets.instanceColor)packets.instanceColor.needsUpdate=true;

  /* soft glow sprite texture (shared) */
  function glowTexture(inner,outer){
    var c=document.createElement('canvas');c.width=c.height=128;
    var ctx=c.getContext('2d'),g=ctx.createRadialGradient(64,64,0,64,64,64);
    g.addColorStop(0,inner);g.addColorStop(0.38,outer);g.addColorStop(1,'rgba(0,0,0,0)');
    ctx.fillStyle=g;ctx.fillRect(0,0,128,128);
    return new THREE.CanvasTexture(c);
  }
  /* packet head glows travelling the lanes */
  var GN=mobile?90:180,gPos=new Float32Array(GN*3),gCol=new Float32Array(GN*3),glows=[];
  for(var gi=0;gi<GN;gi++){
    glows.push({lane:gi%LANES,s:rnd(gi*37+3),speed:0.05+rnd(gi*41+9)*0.07,z:-9+rnd(gi*43+4)*10});
    laneColor(gi%LANES,tmpC);
    if(gi%11===5)tmpC.copy(MINT);
    gCol.set([tmpC.r,tmpC.g,tmpC.b],gi*3);
  }
  var gGeo=new THREE.BufferGeometry();
  gGeo.setAttribute('position',new THREE.BufferAttribute(gPos,3));
  gGeo.setAttribute('color',new THREE.BufferAttribute(gCol,3));
  var glowPts=new THREE.Points(gGeo,new THREE.PointsMaterial({size:0.85,map:glowTexture('rgba(255,255,255,1)','rgba(190,175,255,.45)'),vertexColors:true,transparent:true,opacity:0.75,blending:THREE.AdditiveBlending,depthWrite:false,sizeAttenuation:true}));
  glowPts.frustumCulled=false;glowPts.renderOrder=3;scene.add(glowPts);

  /* far dust for tunnel depth */
  var DN=mobile?140:300,dPos=new Float32Array(DN*3);
  for(var di=0;di<DN;di++)dPos.set([(rnd(di*47+1)-0.5)*95,(rnd(di*53+2)-0.5)*62,-26+rnd(di*59+3)*24],di*3);
  var dGeo=new THREE.BufferGeometry();
  dGeo.setAttribute('position',new THREE.BufferAttribute(dPos,3));
  var dust=new THREE.Points(dGeo,new THREE.PointsMaterial({size:0.42,map:glowTexture('rgba(255,255,255,.9)','rgba(184,173,255,.35)'),transparent:true,opacity:0.4,color:0xb8adff,blending:THREE.AdditiveBlending,depthWrite:false}));
  dust.frustumCulled=false;scene.add(dust);

  /* faint tunnel rings the camera drifts through */
  var rings=[];
  for(var ri=0;ri<5;ri++){
    var ring=new THREE.Mesh(
      new THREE.TorusGeometry(14.5+ri*2.6,0.035,8,90),
      new THREE.MeshBasicMaterial({color:ri%2?0xff7ac6:0x8b7cff,transparent:true,opacity:0.10-ri*0.014,blending:THREE.AdditiveBlending,depthWrite:false}));
    ring.position.set(0,1.5,-6-ri*5.5);
    ring.scale.y=0.72;
    scene.add(ring);rings.push(ring);
  }

  /* ---- download core: ring + arrow + halo (echoes the SIDM logo) ---- */
  var coreGroup=new THREE.Group();scene.add(coreGroup);
  var halo=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTexture('rgba(214,198,255,.95)','rgba(139,124,255,.32)'),transparent:true,opacity:0.5,blending:THREE.AdditiveBlending,depthWrite:false}));
  halo.scale.set(13,13,1);coreGroup.add(halo);
  var mintHalo=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTexture('rgba(190,255,228,.95)','rgba(61,220,151,.30)'),transparent:true,opacity:0,blending:THREE.AdditiveBlending,depthWrite:false}));
  mintHalo.scale.set(15,15,1);coreGroup.add(mintHalo);
  var baseRing=new THREE.Mesh(new THREE.TorusGeometry(2.6,0.055,10,72),
    new THREE.MeshBasicMaterial({color:0xb8adff,transparent:true,opacity:0.34,blending:THREE.AdditiveBlending,depthWrite:false}));
  coreGroup.add(baseRing);
  /* progress arc: 48 segments lit in step with scroll progress */
  var ARC=48,arcMesh=new THREE.InstancedMesh(roundedBlock(0.34,0.13,0.06,0.08),
    new THREE.MeshBasicMaterial({transparent:true,opacity:0.95,depthWrite:false}),ARC);
  arcMesh.frustumCulled=false;coreGroup.add(arcMesh);
  for(var ai=0;ai<ARC;ai++){laneColor(Math.round(ai/(ARC-1)*(LANES-1)),tmpC);arcMesh.setColorAt(ai,tmpC);}
  if(arcMesh.instanceColor)arcMesh.instanceColor.needsUpdate=true;
  /* arrow */
  var arrowMat=new THREE.MeshBasicMaterial({color:0xa78bff,transparent:true,opacity:0.85,blending:THREE.AdditiveBlending,depthWrite:false});
  var arrow=new THREE.Group();
  var shaft=new THREE.Mesh(new THREE.CylinderGeometry(0.34,0.34,1.9,18),arrowMat);shaft.position.y=0.62;
  var head=new THREE.Mesh(new THREE.ConeGeometry(0.95,1.55,22),arrowMat);head.rotation.x=Math.PI;head.position.y=-0.85;
  var tray=new THREE.Mesh(new THREE.TorusGeometry(1.35,0.09,8,40,Math.PI),arrowMat);
  tray.rotation.z=Math.PI;tray.position.y=-1.62;
  arrow.add(shaft);arrow.add(head);arrow.add(tray);coreGroup.add(arrow);
  /* saved pulse ring (footer) */
  var pulse=new THREE.Mesh(new THREE.TorusGeometry(2.6,0.05,8,72),
    new THREE.MeshBasicMaterial({color:0x3ddc97,transparent:true,opacity:0,blending:THREE.AdditiveBlending,depthWrite:false}));
  coreGroup.add(pulse);

  /* ---- completed segmented progress bar below the core ---- */
  var BARSEG=32;
  var barMesh=new THREE.InstancedMesh(roundedBlock(0.52,0.34,0.12,0.12),
    new THREE.MeshBasicMaterial({transparent:true,opacity:0.92,depthWrite:false}),BARSEG);
  barMesh.frustumCulled=false;barMesh.renderOrder=2;scene.add(barMesh);
  var barTrack=new THREE.Mesh(roundedBlock(1,0.5,0.24,0.05),
    new THREE.MeshBasicMaterial({color:0x8b7cff,transparent:true,opacity:0.13,depthWrite:false}));
  barTrack.renderOrder=1;scene.add(barTrack);

  /* ---- sparse file-type chips drifting far behind ---- */
  function chipTexture(label,accent){
    var c=document.createElement('canvas');c.width=256;c.height=112;
    var ctx=c.getContext('2d');
    ctx.beginPath();
    var r=34;ctx.moveTo(6+r,6);ctx.lineTo(250-r,6);ctx.quadraticCurveTo(250,6,250,6+r);
    ctx.lineTo(250,106-r);ctx.quadraticCurveTo(250,106,250-r,106);ctx.lineTo(6+r,106);
    ctx.quadraticCurveTo(6,106,6,106-r);ctx.lineTo(6,6+r);ctx.quadraticCurveTo(6,6,6+r,6);
    ctx.closePath();
    ctx.fillStyle='rgba(18,15,38,.82)';ctx.fill();
    ctx.strokeStyle=accent;ctx.lineWidth=4;ctx.stroke();
    ctx.fillStyle='#e9e4ff';ctx.font='700 44px Manrope,system-ui,sans-serif';
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(label,128,58);
    return new THREE.CanvasTexture(c);
  }
  var chipDefs=[['MP4','rgba(255,122,198,.85)'],['MP3','rgba(61,220,151,.85)'],['ZIP','rgba(139,124,255,.9)']];
  var chips=[],chipCount=mobile?5:9;
  for(var ci=0;ci<chipCount;ci++){
    var def=chipDefs[ci%3];
    var sp=new THREE.Sprite(new THREE.SpriteMaterial({map:chipTexture(def[0],def[1]),transparent:true,opacity:0.24+rnd(ci*61+2)*0.16,depthWrite:false}));
    var sc=(2.5+rnd(ci*67+4)*1.3)*(mobile?0.62:1);
    sp.scale.set(sc,sc*0.44,1);
    sp.userData={x:(rnd(ci*71+5)-0.5)*2,phase:rnd(ci*73+6),speed:0.008+rnd(ci*79+7)*0.012,z:-15-rnd(ci*83+8)*8,sway:rnd(ci*89+9)*6.28};
    scene.add(sp);chips.push(sp);
  }

  /* ---- sizing ---- */
  function resize(){
    var w=window.innerWidth,h=window.innerHeight;
    renderer.setSize(w,h,false);
    camera.aspect=w/h;camera.updateProjectionMatrix();
    var dist=37;
    view.halfH=Math.tan(THREE.MathUtils.degToRad(camera.fov/2))*dist;
    view.halfW=view.halfH*camera.aspect;
    journey.viewScale=Math.max(0.36,Math.min(1,view.halfW/30));
    journey.coreScale=Math.max(0.42,Math.min(0.92,view.halfW/28));
    journey.coreR=2.6*journey.coreScale;
    journey.barOff=3.1+3.3*journey.coreScale;
  }
  window.addEventListener('resize',resize);resize();

  /* mouse parallax (desktop, fine pointer only) */
  var mouse={x:0,y:0,tx:0,ty:0};
  if(window.matchMedia&&window.matchMedia('(pointer: fine)').matches){
    window.addEventListener('pointermove',function(e){
      mouse.tx=(e.clientX/window.innerWidth-0.5)*2;
      mouse.ty=(e.clientY/window.innerHeight-0.5)*2;
    },{passive:true});
  }

  var dummy=new THREE.Object3D(),pA=new THREE.Vector3(),pB=new THREE.Vector3();
  var smoothProg=0,smoothVel=0,lastY=window.scrollY||0,running=true,last=performance.now(),flow=0;
  document.addEventListener('visibilitychange',function(){running=!document.hidden;last=performance.now();lastY=window.scrollY||0;});

  function coreAt(prog){
    /* keyframed journey: right in the hero, left mid-page, centred at footer */
    var hw=view.halfW;
    var x;
    if(prog<0.5)x=lerp(hw*0.68,-hw*0.68,smooth(0.08,0.5,prog));
    else x=lerp(-hw*0.68,0,smooth(0.62,1,prog));
    var y=lerp(-view.halfH*0.48,-view.halfH*0.20,smooth(0.1,0.5,prog));
    y=lerp(y,-view.halfH*0.40,smooth(0.7,1,prog));
    core.x=x;core.y=y;
  }

  function frame(now){
    requestAnimationFrame(frame);
    var dt=Math.min(0.05,(now-last)/1000);last=now;
    if(!running||dt<=0)return;
    var t=now/1000;
    var y=window.scrollY||0;
    var doc=Math.max(1,document.documentElement.scrollHeight-window.innerHeight);
    var prog=clamp01(y/doc);
    var vel=(y-lastY)/Math.max(1,dt*60);lastY=y;
    /* critically-damped style smoothing: buttery, no jumps on reversal */
    smoothProg+=(prog-smoothProg)*(1-Math.exp(-dt*3.4));
    smoothVel+=(Math.max(-30,Math.min(30,vel))-smoothVel)*(1-Math.exp(-dt*4.5));
    mouse.x+=(mouse.tx-mouse.x)*(1-Math.exp(-dt*2.6));
    mouse.y+=(mouse.ty-mouse.y)*(1-Math.exp(-dt*2.6));
    var speedBoost=1+Math.min(2.4,Math.abs(smoothVel)*0.075);
    var stretch=1+Math.min(1.7,Math.abs(smoothVel)*0.055);
    flow+=dt*speedBoost;

    journey.prog=smoothProg;
    journey.align=0.25+0.75*smooth(0.02,0.45,smoothProg);
    journey.converge=0.3+0.7*smooth(0.05,0.8,smoothProg);
    journey.barFill=0.12+0.88*smoothProg;
    coreAt(smoothProg);
    /* stronger in hero/footer, calmer behind mid-page text */
    canvas.style.opacity=(0.88+0.12*Math.abs(smoothProg-0.5)*2).toFixed(3);

    /* camera pushes through the tunnel as you scroll */
    camera.position.set(
      Math.sin(smoothProg*Math.PI*1.6)*2.6+mouse.x*1.7,
      -smoothProg*2.2+Math.sin(t*0.22)*0.45-mouse.y*1.1,
      37-smoothProg*6.5-Math.min(2.2,Math.abs(smoothVel)*0.05));
    camera.lookAt(core.x*0.16,core.y*0.22-0.6,0);

    updateLanes();
    laneMat.opacity=0.42+0.32*journey.align+Math.min(0.18,Math.abs(smoothVel)*0.006);

    /* packets */
    for(var i=0;i<N;i++){
      var d=drops[i];
      d.s+=dt*d.speed*speedBoost*(0.75+0.6*smoothProg);
      if(d.s>1){d.s-=1;d.jitter=(rnd(i*97+Math.floor(t*10)%997)-0.5)*5.2;}
      lanePoint(d.lane,d.s,d.jitter,pA);
      lanePoint(d.lane,Math.min(1,d.s+0.012),d.jitter,pB);
      var settle=smooth(0.05,0.55,d.s);
      var shrink=1-smooth(0.93,1,d.s)*0.55;
      var bob=Math.sin(t*1.3+d.wob)*0.16*(1-settle);
      dummy.position.set(pA.x,pA.y+bob,d.z*(1-smooth(0.7,1,d.s)*0.85));
      dummy.rotation.set(
        Math.sin(t*0.7+d.wob)*0.5*(1-settle),
        d.spin*(1-settle)+Math.sin(t*0.5+d.wob)*0.25*(1-settle),
        Math.atan2(pB.y-pA.y,pB.x-pA.x));
      var sc=d.scale*shrink*journey.viewScale*(0.8+0.35*clamp01((d.z+16)/15));
      dummy.scale.set(sc,sc*stretch,sc);
      dummy.updateMatrix();
      packets.setMatrixAt(i,dummy.matrix);
    }
    packets.instanceMatrix.needsUpdate=true;

    /* lane glow heads */
    for(var gi=0;gi<GN;gi++){
      var g=glows[gi];
      g.s+=dt*g.speed*speedBoost*(0.8+0.7*smoothProg);
      if(g.s>0.84)g.s-=0.84;
      lanePoint(g.lane,g.s,0,pA);
      gPos[gi*3]=pA.x;gPos[gi*3+1]=pA.y;gPos[gi*3+2]=g.z*0.45;
    }
    gGeo.attributes.position.needsUpdate=true;
    glowPts.material.opacity=0.55+0.3*journey.align;

    dust.rotation.z=smoothProg*0.16+flow*0.004;
    dust.position.y=Math.sin(t*0.16)*0.7+smoothProg*3;
    for(var ri=0;ri<rings.length;ri++){
      var ring=rings[ri];
      ring.rotation.z=flow*0.02*(ri%2?1:-1)+smoothProg*0.5;
      ring.position.x=core.x*0.22;
      ring.position.y=1.5+core.y*0.18;
      var rs=1+Math.sin(t*0.5+ri*1.3)*0.012+Math.min(0.05,Math.abs(smoothVel)*0.0016);
      ring.scale.set(rs,rs*0.72,1);
    }

    /* core */
    coreGroup.position.set(core.x,core.y+Math.sin(t*0.85)*0.22,0);
    var corePulse=journey.coreScale*(1+Math.sin(t*1.7)*0.03+Math.min(0.07,Math.abs(smoothVel)*0.0022));
    coreGroup.scale.set(corePulse,corePulse,1);
    baseRing.rotation.z=flow*0.14;
    arrow.position.y=Math.sin(t*1.5)*0.16;
    arrowMat.opacity=0.68+0.24*Math.sin(t*1.9)+Math.min(0.12,Math.abs(smoothVel)*0.004);
    halo.material.opacity=0.38+0.16*Math.sin(t*1.25)+0.18*smoothProg;
    var saved=smooth(0.88,1,smoothProg);
    mintHalo.material.opacity=saved*(0.42+0.20*Math.sin(t*2.1));
    var pulseK=(t%2.6)/2.6;
    pulse.scale.setScalar(1+pulseK*1.5);
    pulse.material.opacity=saved*(1-pulseK)*0.5;
    /* progress arc segments */
    var lit=Math.round(journey.barFill*ARC);
    for(var ai=0;ai<ARC;ai++){
      var ang=Math.PI/2-(ai/ARC)*Math.PI*2;
      dummy.position.set(Math.cos(ang)*2.6,Math.sin(ang)*2.6,0.06);
      dummy.rotation.set(0,0,ang-Math.PI/2);
      var on=ai<lit?1:0.001;
      dummy.scale.set(on,on,on);
      dummy.updateMatrix();
      arcMesh.setMatrixAt(ai,dummy.matrix);
    }
    arcMesh.instanceMatrix.needsUpdate=true;

    /* completed bar: fills with scroll, turns mint when saved */
    var barW=Math.min(21,view.halfW*1.08),barY=core.y-journey.barOff,barCx=barCenterX();
    barTrack.position.set(barCx,barY,-0.4);
    barTrack.scale.set(barW+1.1,1,1);
    var filled=journey.barFill*BARSEG;
    for(var bi=0;bi<BARSEG;bi++){
      var bx=barCx+(bi/(BARSEG-1)-0.5)*barW;
      var fillK=clamp01(filled-bi);
      dummy.position.set(bx,barY+Math.sin(t*2+bi*0.55)*0.03*saved,0);
      dummy.rotation.set(0,0,0);
      var bs=0.35+0.65*fillK;
      dummy.scale.set(bs*(barW/BARSEG)/0.52*0.82,bs*(0.55+0.45*journey.viewScale),1);
      dummy.updateMatrix();
      barMesh.setMatrixAt(bi,dummy.matrix);
      laneColor(Math.round(bi/(BARSEG-1)*(LANES-1)),tmpC);
      if(fillK<=0)tmpC.multiplyScalar(0.16);
      else tmpC.lerp(MINT,saved*0.75);
      barMesh.setColorAt(bi,tmpC);
    }
    barMesh.instanceMatrix.needsUpdate=true;
    if(barMesh.instanceColor)barMesh.instanceColor.needsUpdate=true;

    /* file chips drift down far behind, wrap around */
    for(var ci=0;ci<chips.length;ci++){
      var chip=chips[ci],u=chip.userData;
      u.phase+=dt*u.speed*speedBoost;
      if(u.phase>1)u.phase-=1;
      chip.position.set(
        u.x*view.halfW*0.92+Math.sin(t*0.4+u.sway)*0.9,
        lerp(view.halfH+3,-view.halfH-3,u.phase),
        u.z);
      chip.material.rotation=Math.sin(t*0.35+u.sway)*0.07;
    }

    renderer.render(scene,camera);
  }
  requestAnimationFrame(frame);
}catch(e){/* the plain gradient stays */}
})();
