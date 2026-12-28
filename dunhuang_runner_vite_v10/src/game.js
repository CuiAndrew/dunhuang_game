import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { DESIGN, COMPOSITION } from "./composition.js";
import { DunhuangBridge } from "./bridge.js";
import { SpriteSequence, RibbonTrail, CameraImpulse } from "./animation.js";
import { createFlameTexture, attachBrazierFlames, updateBrazierFlames, disposeBrazierFlames, FootstepFX } from "./effects.js";
import { PlayerPresentationFX, MotionStreakField } from "./playerfx.js";
import { resolveInitialQuality, PerformanceGovernor, qualityFromTier } from "./quality.js";
import { updatePerfHUD } from "./perf.js";
import { loadProfile, saveProfile } from "./storage.js";
import { AudioManager } from "./audio.js";
import { TutorialController } from "./onboarding.js";
import { GameLifecycle } from "./lifecycle.js";
import { createBeast, placeGuardian } from "./beast.js";
import { ActionBuffer, swipeDirection, ObstacleBag, rowSpacing, clearLane, chaseGap, stepSpeed, PauseReasons, frameTiming, crossesPlayer, sameLaneAtContact, canEvade } from "./runtime.js";

export async function initGame(onProgress=()=>{}) {
  const QUERY = new URLSearchParams(location.search);
  const SHOT = QUERY.has("shot");
  const SHOT_SCENE = QUERY.get("scene") || "hero";
  const qualityChoice = resolveInitialQuality();
  let qualityTier = SHOT ? "high" : qualityChoice.tier;
  let quality = qualityFromTier(qualityTier);
  let profile = loadProfile();
  const audio = new AudioManager(profile.settings);
  let tutorial = null;
  let lifecycle = null;
  const pauseReasons = new PauseReasons();
  let loaded = false;
  let renderDirty = true;
  let dashCooldown = 0;

  if (SHOT) document.documentElement.classList.add("screenshot-mode");

  const $ = (id) => document.getElementById(id);
  const gameEl = $("game");
  const canvas = $("stage");

  window.__GAME_READY__ = false;
  window.__SHOT_SCENE__ = SHOT_SCENE;

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: false,
    alpha: false,
    powerPreference: "high-performance"
  });
  renderer.setSize(SHOT?DESIGN.width:gameEl.clientWidth, SHOT?DESIGN.height:gameEl.clientHeight, false);
  renderer.setPixelRatio(SHOT ? 1 : Math.min(window.devicePixelRatio || 1, quality.pixelRatioCap));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  let shaderFailure = null;
  renderer.debug.onShaderError = (gl, program, vertex, fragment) => {
    shaderFailure = new Error(`图形着色器编译失败：${gl.getProgramInfoLog(program) || gl.getShaderInfoLog(vertex) || gl.getShaderInfoLog(fragment)}`);
    console.error(shaderFailure);
  };

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b1020);
  scene.fog = new THREE.FogExp2(0x806b60, COMPOSITION.fogDensity * .78);

  const camera = new THREE.PerspectiveCamera(
    COMPOSITION.camera.fov,
    DESIGN.aspect,
    0.1,
    320
  );
  camera.position.fromArray(COMPOSITION.camera.position);
  camera.lookAt(...COMPOSITION.camera.lookAt);

  const renderPass = new RenderPass(scene, camera);
  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(DESIGN.width, DESIGN.height),
    quality.bloomStrength,
    quality.bloomRadius,
    quality.bloomThreshold
  );
  bloomPass.enabled = quality.bloom;
  const outputPass = new OutputPass();

  const composer = new EffectComposer(renderer);
  composer.addPass(renderPass);
  composer.addPass(bloomPass);
  composer.addPass(outputPass);

  const world = new THREE.Group();
  const roadGroup = new THREE.Group();
  const objectGroup = new THREE.Group();
  const fxGroup = new THREE.Group();
  const ribbonGroup = new THREE.Group();
  world.add(roadGroup, objectGroup, fxGroup, ribbonGroup);
  scene.add(world);

  const loadingManager = new THREE.LoadingManager();
  loadingManager.onError = url => { window.__LOAD_ERROR__ = `资源加载失败：${url}`; };
  const loader = new THREE.TextureLoader(loadingManager);
  const maxAnisotropy = Math.min(4,renderer.capabilities.getMaxAnisotropy());

  const runUrls = Array.from({ length: 8 }, (_, i) =>
    `./assets/art1/character/run/run_${String(i).padStart(2, "0")}.png`
  );

  const urls = {
    distant: COMPOSITION.background.source,
    guardian: "./assets/art1/character/guardian.png",
    jump: "./assets/art1/character/jump.png",
    slide: "./assets/art1/character/slide.png",

    coin: "./assets/art1/coins/coin.png",
    crate: "./assets/art1/obstacles/crate.png",
    rubble: "./assets/art1/obstacles/rubble.png",
    gate: "./assets/art1/obstacles/gate.png",
    brazier: "./assets/art1/obstacles/brazier.png",

    lotus: "./assets/art1/props/lotus_orb.png",
    magnet: "./assets/art1/props/magnet.png",
    shield: "./assets/art1/props/shield.png"
  };

  const textures = {};
  const runTextures = [];
  const materials = {};
  const entities = [];
  const hazards = new Set(["crate","rubble","brazier","gate"]);
  function nextHazard(lane) {
    let next=null;
    for(const entity of entities){
      const {userData:d,position:p}=entity;
      if (!hazards.has(d.kind) || p.z>=PLAYER_Z || (lane!==undefined && d.lane!==lane)) continue;
      if (!next || p.z>next.position.z) next=entity;
    }
    return next && {kind:next.userData.kind,lane:next.userData.lane,eta:(PLAYER_Z-next.position.z)/speed};
  }
  const buffer=new ActionBuffer();
  const bag=new ObstacleBag();
  const reducedMotion=window.matchMedia("(prefers-reduced-motion: reduce)");
  const formatter=new Intl.NumberFormat("en-US");
  let cameraRoll=0;
  const roadLights = [];
  let dustPoints = null;
  let player = null;
  let playerGlow = null;
  let roadTexture = null;
  let bridge = null;
  let runSequence = null;
  let ribbonTeal = null;
  let ribbonCoral = null;
  let footstepFX = null;
  let playerPresentation = null;
  let motionStreaks = null;
  let lastRunFrame = -1;
  const cameraImpulse = new CameraImpulse();
  const flameTexture = createFlameTexture();

  let running = false;
  let paused = false;
  let gameOver = false;
  let lastTime = performance.now();
  let time = 0;
  let speed = 15.7;
  let score = 0;
  let distance = 0;
  let coins = 0;
  let combo = 0;
  let lives = 3;
  let laneIndex = 1;
  let targetLaneX = 0;
  let playerState = "run";
  let playerStateTimer = 0;
  let shieldActive = false;
  let magnetActive = false;
  let magnetTimer = 0;
  let rowRemaining = 0;
  let coinTimer = 0.35;
  let powerTimer = 6.5;
  let touchStart = null;
  let dustActiveCount = quality.dustCount;

  const governor = new PerformanceGovernor({
    initialTier: qualityTier,
    forced: SHOT || qualityChoice.forced,
    onChange: (tier, reason) => applyQualityTier(tier, reason)
  });

  // Measured head centres in the eight 685px frames. Ribbon bounds vary
  // by almost 100px, so registering the entire canvas causes sideways jitter.
  const runAnchors = [492,497,434,434,500,455,403,439].map(x=>x/685);
  const LANES = [-2.65, 0, 2.65];
  let beast;
  let gap=9, stumble=0;
  function updateChase(dt) {
    gap=chaseGap(lives,gap,dt,dashCooldown>7);
    placeGuardian(beast,camera,gap,player.position.x/LANES[2],time*8,dt);
    gameEl.classList.toggle("pursued",beast.visible);
  }
  const PLAYER_Z = COMPOSITION.player.z;

  function mulberry32(seed){
    return function(){
      let t=seed+=0x6D2B79F5;
      t=Math.imul(t^t>>>15,t|1);
      t^=t+Math.imul(t^t>>>7,t|61);
      return ((t^t>>>14)>>>0)/4294967296;
    };
  }
  const visualRandom=mulberry32(20260922);

  function setTextureDefaults(tex) {
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAnisotropy;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
    return tex;
  }

  async function loadTexture(name, url) {
    const tex = await loader.loadAsync(url);
    textures[name] = setTextureDefaults(tex);
    return tex;
  }

  function aspectOf(tex) {
    const img = tex?.image;
    return img && img.width && img.height ? img.width / img.height : 1;
  }

  function spriteMaterial(tex, { opacity=1, blending=THREE.NormalBlending } = {}) {
    return new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      opacity,
      depthWrite: false,
      depthTest: true,
      blending,
      toneMapped: true
    });
  }

  function radialTexture() {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const g = c.getContext("2d");
    const grad = g.createRadialGradient(64,64,0,64,64,64);
    grad.addColorStop(0,"rgba(255,248,207,1)");
    grad.addColorStop(.18,"rgba(255,223,136,.78)");
    grad.addColorStop(.52,"rgba(255,169,49,.22)");
    grad.addColorStop(1,"rgba(255,169,49,0)");
    g.fillStyle=grad; g.fillRect(0,0,128,128);
    const tex=new THREE.CanvasTexture(c);
    tex.colorSpace=THREE.SRGBColorSpace;
    return tex;
  }

  function dustTexture() {
    const c=document.createElement("canvas");
    c.width=c.height=64;
    const g=c.getContext("2d");
    const grad=g.createRadialGradient(32,32,0,32,32,32);
    grad.addColorStop(0,"rgba(255,251,220,1)");
    grad.addColorStop(.2,"rgba(255,220,121,.9)");
    grad.addColorStop(.55,"rgba(255,165,48,.28)");
    grad.addColorStop(1,"rgba(255,165,48,0)");
    g.fillStyle=grad;g.fillRect(0,0,64,64);
    return new THREE.CanvasTexture(c);
  }

  function stoneRoadTexture() {
    const c=document.createElement("canvas");
    c.width=512;c.height=1024;
    const g=c.getContext("2d");
    const grad=g.createLinearGradient(0,0,0,1024);
    grad.addColorStop(0,"#cfad83");
    grad.addColorStop(.5,"#bf936b");
    grad.addColorStop(1,"#a77a58");
    g.fillStyle=grad;g.fillRect(0,0,512,1024);

    // Center slabs stay quiet; the side bands carry the jade and coral lotus
    // motifs, so their detail narrows naturally as the road recedes.
    for(let y=0;y<1024;y+=112){
      const stagger=(Math.floor(y/112)%2)*44;
      g.fillStyle=`rgba(79,49,35,${.025+visualRandom()*.025})`;
      g.fillRect(124,y,264,112);
      g.strokeStyle="rgba(74,48,34,.30)";
      g.lineWidth=2;
      g.beginPath();g.moveTo(0,y);g.lineTo(512,y);g.stroke();
      for(let x=-stagger;x<512;x+=132){
        g.strokeStyle="rgba(86,56,40,.21)";
        g.lineWidth=1.5;
        g.beginPath();g.moveTo(x,y);g.lineTo(x,y+112);g.stroke();
      }

      for(const [x,mirror] of [[62,false],[450,true]]){
        g.save();
        g.translate(x,y+56);
        if(mirror)g.scale(-1,1);
        g.strokeStyle="rgba(52,125,112,.78)";
        g.lineWidth=3;
        g.strokeRect(-44,-46,88,92);
        g.strokeStyle="rgba(222,178,105,.88)";
        g.lineWidth=1.6;
        g.strokeRect(-37,-39,74,78);
        g.strokeStyle="rgba(48,114,103,.9)";
        g.fillStyle="rgba(184,104,78,.54)";
        g.lineWidth=2;
        for(let petal=0;petal<8;petal++){
          g.save();g.rotate(petal*Math.PI/4);
          g.beginPath();g.ellipse(0,-18,7,14,0,0,Math.PI*2);g.fill();g.stroke();
          g.restore();
        }
        g.beginPath();g.arc(0,0,6,0,Math.PI*2);
        g.fillStyle="rgba(239,198,118,.86)";g.fill();g.stroke();
        g.restore();
      }
    }

    for(const x of [205,307]){
      g.strokeStyle="rgba(237,201,143,.4)";g.lineWidth=2;
      g.beginPath();g.moveTo(x,0);g.lineTo(x,1024);g.stroke();
    }
    g.strokeStyle="rgba(218,171,99,.82)";g.lineWidth=5;
    for(const x of [116,396]){
      g.beginPath();g.moveTo(x,0);g.lineTo(x,1024);g.stroke();
    }

    // subtle grain
    for(let i=0;i<8000;i++){
      const a=visualRandom()*.045;
      g.fillStyle=`rgba(70,45,31,${a})`;
      g.fillRect(visualRandom()*512,visualRandom()*1024,1,1);
    }

    const tex=new THREE.CanvasTexture(c);
    tex.colorSpace=THREE.SRGBColorSpace;
    tex.wrapS=tex.wrapT=THREE.RepeatWrapping;
    tex.repeat.set(1,8);
    tex.anisotropy=maxAnisotropy;
    return tex;
  }

  const glowTex = radialTexture();
  const dustTex = dustTexture();

  function applyQualityTier(tier, reason="manual") {
    gameEl.dataset.quality=tier;
    qualityTier = tier;
    quality = qualityFromTier(tier);
    dustActiveCount = quality.dustCount;

    renderer.setPixelRatio(
      SHOT ? 1 : Math.min(window.devicePixelRatio || 1, quality.pixelRatioCap)
    );
    composer.setPixelRatio(renderer.getPixelRatio());
    renderDirty = true;
    bloomPass.enabled = quality.bloom;
    bloomPass.strength = quality.bloomStrength;
    bloomPass.radius = quality.bloomRadius;
    bloomPass.threshold = quality.bloomThreshold;

    if (dustPoints) {
      dustPoints.geometry.setDrawRange(0, dustActiveCount);
      dustPoints.material.opacity = tier==="high" ? .46 : tier==="medium" ? .34 : .22;
      dustPoints.material.size = tier==="high" ? .15 : tier==="medium" ? .13 : .11;
    }

    roadLights.forEach((s,i)=>s.visible=i<quality.roadLights);

    if (motionStreaks) {
      motionStreaks.setActiveCount(quality.streaks ? quality.streakCount : 0);
    }

    updatePerfHUD({
      tier,
      note: reason==="sustained-low-fps" ? "auto ↓" : (qualityChoice.forced ? "locked" : "auto")
    });
  }

  function createBackground() {
    scene.background = textures.distant;
    textures.distant.repeat.set(.976,.976);
    textures.distant.offset.set(.012,.012);
    for(let i=0;i<12;i++){
      const mat=new THREE.SpriteMaterial({
        map:glowTex,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,opacity:.20
      });
      const s=new THREE.Sprite(mat);
      s.scale.set(2.5,2.5,1);
      s.position.set(i%2===0?-6.2:6.2,.55,-5.5-i*8.4);
      s.userData.phase=i*.7;
      s.userData.initialZ=s.position.z;
      roadLights.push(s);
      fxGroup.add(s);
    }
  }

  function createRoad() {
    roadTexture=stoneRoadTexture();

    const floorMat=new THREE.MeshStandardMaterial({
      map:roadTexture,
      color:0xffedd3,
      roughness:.92,
      metalness:.02
    });
    const floor=new THREE.Mesh(
      new THREE.PlaneGeometry(COMPOSITION.road.width,COMPOSITION.road.length),
      floorMat
    );
    floor.rotation.x=-Math.PI/2;
    floor.position.set(0,COMPOSITION.road.y,-66);
    floor.receiveShadow=false;
    roadGroup.add(floor);

    // Narrow darker outer strips enhance the three-lane perspective.
    const sideMat=new THREE.MeshBasicMaterial({color:0x4b2d23,transparent:true,opacity:.58});
    for(const x of [-7.35,7.35]){
      const m=new THREE.Mesh(new THREE.PlaneGeometry(1.55,COMPOSITION.road.length),sideMat);
      m.rotation.x=-Math.PI/2;
      m.position.set(x,COMPOSITION.road.y-.02,-66);
      roadGroup.add(m);
    }

    bridge=new DunhuangBridge();
    roadGroup.add(bridge.group);
  }

  function setSpriteScale(sprite,width,height) {
    const aspect=aspectOf(sprite.material.map);
    sprite.scale.set(width,height??width/aspect,1);
  }

  function createPlayer() {
    materials.run=spriteMaterial(runTextures[0]);
    materials.jump=spriteMaterial(textures.jump);
    materials.slide=spriteMaterial(textures.slide);
    runSequence=new SpriteSequence(runTextures,COMPOSITION.player.runFps);

    player=new THREE.Sprite(materials.run);
    setSpriteScale(player,COMPOSITION.player.width,COMPOSITION.player.height);
    player.position.set(0,COMPOSITION.player.y,PLAYER_Z);
    player.center.x=runAnchors[0];
    player.renderOrder=15;
    scene.add(player);

    const gm=new THREE.SpriteMaterial({
      map:glowTex,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,opacity:.30
    });
    playerGlow=new THREE.Sprite(gm);
    playerGlow.scale.set(2.4,1.2,1);
    playerGlow.position.set(0,.00,PLAYER_Z+.12);
    scene.add(playerGlow);

    ribbonTeal=new RibbonTrail({
      color:0x66dfd2,opacity:COMPOSITION.motion.ribbonOpacity,
      segments:COMPOSITION.motion.ribbonSegments,length:COMPOSITION.motion.ribbonLength,
      side:-1,zOffset:.10
    });
    ribbonCoral=new RibbonTrail({
      color:0xf08061,opacity:COMPOSITION.motion.ribbonOpacity*.92,
      segments:COMPOSITION.motion.ribbonSegments,length:COMPOSITION.motion.ribbonLength*.94,
      side:1,zOffset:.12
    });
    ribbonGroup.add(ribbonTeal.mesh,ribbonCoral.mesh);

    footstepFX = new FootstepFX(fxGroup);
    playerPresentation = new PlayerPresentationFX({
      scene,
      camera,
      roadY: COMPOSITION.road.y,
      playerZ: PLAYER_Z
    });
    motionStreaks = new MotionStreakField({
      group: fxGroup,
      count: 44,
      seed: 20260923
    });
    motionStreaks.setActiveCount(quality.streaks ? quality.streakCount : 0);
  }

  function createDust() {
    const count=190;
    const positions=new Float32Array(count*3);
    for(let i=0;i<count;i++){
      positions[i*3]=(visualRandom()-.5)*15;
      positions[i*3+1]=visualRandom()*6.6;
      positions[i*3+2]=-visualRandom()*120+9;
    }
    const geo=new THREE.BufferGeometry();
    geo.setAttribute("position",new THREE.BufferAttribute(positions,3));
    const mat=new THREE.PointsMaterial({
      map:dustTex,transparent:true,opacity:.46,size:.15,sizeAttenuation:true,
      blending:THREE.AdditiveBlending,depthWrite:false,color:0xffc96b
    });
    dustPoints=new THREE.Points(geo,mat);
    dustPoints.geometry.setDrawRange(0,dustActiveCount);
    fxGroup.add(dustPoints);
  }

  function addLightRig() {
    const hemi=new THREE.HemisphereLight(0xb5bfe2,0xa7683a,1.72);
    scene.add(hemi);

    const moon=new THREE.DirectionalLight(0xa9c0ff,1.35);
    moon.position.set(8,15,-20);
    scene.add(moon);

    const warm=new THREE.PointLight(0xffa84d,14,42,2);
    warm.position.set(-4,3,-7);
    scene.add(warm);

    const warm2=new THREE.PointLight(0xffc66c,9,34,2);
    warm2.position.set(4,2,-24);
    scene.add(warm2);
  }

  function makeEntity(kind,lane,z,fixed=false) {
    const tex=textures[kind];
    const blending=THREE.NormalBlending;
    const s=new THREE.Sprite(spriteMaterial(tex,{blending}));

    const widths={
      coin:1.38,crate:2.45,rubble:2.65,gate:3.42,brazier:2.08,
      lotus:2.16,magnet:2.30,shield:2.20
    };
    setSpriteScale(s,widths[kind]||2.2);

    const y={
      coin:.68,
      lotus:1.72,magnet:1.70,shield:1.70
    }[kind] ?? COMPOSITION.road.y+s.scale.y*.48;

    s.position.set(LANES[lane],y,z);
    s.userData={
      kind,lane,fixed,checked:false,
      baseY:y,baseW:s.scale.x,baseH:s.scale.y,
      phase:visualRandom()*Math.PI*2
    };
    if(hazards.has(kind)){
      const shadow=playerPresentation.shadow.clone();
      shadow.position.set(s.position.x,COMPOSITION.road.y+.02,z);
      shadow.scale.set(s.scale.x/3,1,1);
      shadow.renderOrder=-1;
      objectGroup.add(shadow);
      s.userData.shadow=shadow;
    }
    objectGroup.add(s);
    entities.push(s);

    if(["coin","lotus","magnet","shield","brazier"].includes(kind)){
      const gm=new THREE.SpriteMaterial({
        map:glowTex,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,
        opacity:kind==="coin"?.22:kind==="brazier"?.32:.34
      });
      const glow=new THREE.Sprite(gm);
      glow.scale.set(kind==="coin"?1.55:kind==="brazier"?3.7:3.15,kind==="coin"?1.55:kind==="brazier"?3.7:3.15,1);
      glow.position.copy(s.position);
      glow.position.z-=.06;
      objectGroup.add(glow);
      s.userData.glow=glow;
    }
    if(kind==="brazier"){
      attachBrazierFlames(s,fxGroup,flameTexture);
      updateBrazierFlames(s,time);
    }
    return s;
  }

  function destroyEntity(s) {
    s.userData.shadow?.removeFromParent();
    if (s.userData.glow) { s.userData.glow.removeFromParent(); s.userData.glow.material.dispose(); }
    if(s.userData.kind==="brazier") disposeBrazierFlames(s);
    s.removeFromParent();
    s.material.dispose();
    const i=entities.indexOf(s);
    if(i>=0) entities.splice(i,1);
  }

  function clearEntities() {
    while(entities.length) destroyEntity(entities[0]);
  }

  function vibrate(pattern=18) {
    if (!profile.settings.vibration || !navigator.vibrate) return;
    try { navigator.vibrate(pattern); } catch {}
  }

  function syncSettingButtons() {
    const defs=[["musicToggle","music","音乐"],["sfxToggle","sfx","音效"],["vibrationToggle","vibration","震动"]];
    for(const [id,key,label] of defs){
      const el=$(id); if(!el) continue;
      const on=!!profile.settings[key];
      el.textContent=`${label} ${on?"✓":"✕"}`;
      el.classList.toggle("off",!on);
      el.setAttribute("aria-pressed",String(on));
    }
  }

  function persistSettings() {
    saveProfile(profile);
    syncSettingButtons();
    audio.applySettings(profile.settings);
  }

  function label(id,value) {
    const el=$(id);
    if(el.textContent!==value) el.textContent=value;
  }

  function updateHUD() {
    const danger=SHOT ? null : nextHazard(laneIndex);
    const cue=$("cue");
    const warn=danger && danger.eta<1.05;
    if(warn){
      cue.style.left=(50+(laneIndex-1)*24)+"%";
      cue.style.setProperty("--approach",Math.min(1,danger.eta/1.05).toFixed(2));
    }
    gameEl.classList.toggle("boosting",dashCooldown>7 && running && !paused);
    label("cue",warn ? (danger.kind==="gate" ? "↓ 滑铲" : "↑ 跳跃") : "");
    cue.classList.toggle("urgent",!!warn && danger.eta<.49);
    label("score",formatter.format(Math.floor(score)));
    label("distance",`${formatter.format(Math.floor(distance))} m`);
    label("coinCount",formatter.format(Math.floor(coins)));
    label('comboValue',`连击 ×${combo}`);
    $('actionButton').disabled = !running || paused || tutorial?.active || dashCooldown > 0;
    label('dashLabel',dashCooldown > 0 ? `${Math.ceil(dashCooldown)}s` : '神行');
    label("gap","石兽距你 "+Math.ceil(gap)+" 米");
    const heartDisplay = $('heartDisplay');
    if (heartDisplay.dataset.lives!==String(lives)) {
      heartDisplay.dataset.lives=String(lives);
      heartDisplay.style.clipPath = `inset(0 ${100 - lives / 3 * 100}% 0 0)`;
      heartDisplay.alt = `剩余 ${lives} 颗生命心`;
    }
    label('skillCooldown',dashCooldown > 0 ? `${dashCooldown.toFixed(1)}s` : '就绪');
    label('powerStatus',[shieldActive && '护盾',magnetActive && `磁引 ${Math.ceil(magnetTimer)}s`].filter(Boolean).join(' · '));
  }

  function showMessage(text) {
    if(SHOT)return;
    const el=$("message");
    el.textContent=text;
    el.classList.add("show");
    for(const animation of el.getAnimations()) animation.currentTime=0;
  }

  function setPlayerState(next) {
    playerState=next;
    player.center.x=next==="run"?runAnchors[runSequence.frame]:.5;
    if(next==="run"){
      player.material=materials.run;
      setSpriteScale(player,COMPOSITION.player.width,COMPOSITION.player.height);
    }else if(next==="jump"){
      player.material=materials.jump;
      setSpriteScale(player,COMPOSITION.player.jumpWidth,COMPOSITION.player.jumpHeight);
    }else{
      player.material=materials.slide;
      setSpriteScale(player,COMPOSITION.player.slideWidth,COMPOSITION.player.slideHeight);
    }
  }

  function moveLane(delta) {
    if(!running||paused)return;
    laneIndex=THREE.MathUtils.clamp(laneIndex+delta,0,2);
    targetLaneX=LANES[laneIndex];
    tutorial?.satisfy("lane");
  }

  function doAction(next) {
    if(!running||paused)return;
    if(playerState!=="run"){
      if(!tutorial?.active) buffer.put(next,playerStateTimer);
      return;
    }
    setPlayerState(next);
    playerStateTimer=next==="jump"?.72:.56;
    if(next==="jump") cameraImpulse.kick(COMPOSITION.camera.jumpKick);
    audio.sfx(next==="jump"?"jump":"slide");
    tutorial?.satisfy(next);

  }

  function dash() {
    if (!running || paused || tutorial?.active || dashCooldown > 0) return;
    dashCooldown = 8.6;
    stumble=0;
    score += 800;
    combo += 2;
    cameraImpulse.kick(.10);
    audio.sfx('power');
    vibrate(12);
    showMessage('神行飞天 +800');
    updateHUD();
  }

  function burst(position,color=0xffd379) {
    footstepFX.burst(position,color);
  }

  function resetGame() {
    tutorial?.hide();
    buffer.take(); bag.reset(); cameraRoll=0;
    gameEl.classList.remove("boosting");
    gap=9; stumble=0; beast.visible=false; beast.userData.lane=0;
    gameEl.classList.remove("pursued");
    textures.distant.offset.set(.012,.012);
    touchStart=null;
    footstepFX?.clear();
    motionStreaks?.reset();
    time = 0;
    lastRunFrame = -1;
    dashCooldown = 0;
    cameraImpulse.value = 0;
    cameraImpulse.velocity = 0;
    if (roadTexture) roadTexture.offset.y = 0;
    for (const layer of roadLights) {
      if (layer.userData.initialZ !== undefined) layer.position.z = layer.userData.initialZ;
    }
    bridge?.reset();
    clearEntities();
    score=0;distance=0;coins=0;combo=0;lives=3;
    laneIndex=1;targetLaneX=0;
    shieldActive=false;magnetActive=false;magnetTimer=0;
    rowRemaining=0;coinTimer=.25;powerTimer=6.5;
    playerStateTimer=0;setPlayerState("run");
    runSequence?.reset(materials.run);
    player.center.x=runAnchors[0];
    player.position.set(0,COMPOSITION.player.y,PLAYER_Z);
    playerGlow.position.x=0;
    playerPresentation?.reset(player);
    $("message").classList.remove("show");
    $("feedback").getAnimations().forEach(a=>a.cancel());
    speed=15.7;
    running=false;paused=pauseReasons.paused;gameOver=false;
    renderDirty=true;
    camera.position.fromArray(COMPOSITION.camera.position);
    camera.rotation.z=0;
    camera.fov=COMPOSITION.camera.fov;
    camera.updateProjectionMatrix();
    camera.lookAt(...COMPOSITION.camera.lookAt);
    updateHUD();
  }

  function spawnCoinLine(lane,count=5) {
    lane=clearLane(lane,-61,-61-(count-1)*5,entities);
    if(lane!==null) for(let i=0;i<count;i++)makeEntity("coin",lane,-61-i*5);
  }
  function spawnObstacle() {
    const lane=clearLane(Math.floor(Math.random()*3),-72,-72,entities);
    if(lane===null) return false;
    makeEntity(bag.draw(),lane,-72);
    return true;
  }
  function spawnPowerup() {
    const kinds=["lotus","magnet","shield"];
    const lane=clearLane(Math.floor(Math.random()*3),-74,-74,entities);
    if(lane!==null) makeEntity(kinds[Math.floor(Math.random()*kinds.length)],lane,-74);
  }

  function startGame({ restart = false } = {}) {
    if (!loaded || SHOT || (running && !restart)) return;
    resetGame();
    running = true;
    pauseReasons.clearManual();
    profile.runs = (profile.runs || 0) + 1;
    saveProfile(profile);
    gameEl.classList.add('running');
    $('startOverlay').classList.add('hidden');
    $('resultModal').classList.remove('show');
    lastTime = performance.now();
    if (!profile.tutorialSeen) tutorial?.show();
    else beginRoute();
    updateHUD();
    syncPause();
    // Audio policy/permissions must never keep the start button waiting.
    void audio.unlock().then(ok => {
      if (ok && running && !paused) void audio.resumeAll();
    }).catch(() => {});
  }

  function beginRoute() {
    // Same opening for new and returning players, immediately visible.
    [-9,-14,-19,-24].forEach(z=>makeEntity("coin",1,z));
    makeEntity("crate",1,-36);
    makeEntity("shield",2,-48);
    rowRemaining=6; coinTimer=.8;
  }

  function endGame() {
    if (!running || gameOver) return;
    if(shieldActive){
      shieldActive=false;
      audio.sfx("shield");
      vibrate(24);
      showMessage("飞天护佑抵挡一次碰撞");
      return;
    }
    running=false;gameOver=true;
    renderDirty = true;
    tutorial?.hide();
    gameEl.classList.remove("running");
    gameEl.classList.add('is-paused');
    audio.sfx("hit");
    audio.pauseMusic();
    vibrate([60,35,90]);

    const finalScore=Math.floor(score);
    const finalDistance=Math.floor(distance);
    const wasBest=finalScore>(profile.bestScore||0);
    profile.bestScore=Math.max(profile.bestScore||0,finalScore);
    profile.bestDistance=Math.max(profile.bestDistance||0,finalDistance);
    profile.totalCoins=(profile.totalCoins||0)+Math.floor(coins);
    saveProfile(profile);

    $("resultScore").textContent=finalScore.toLocaleString("en-US");
    $("resultCoins").textContent=Math.floor(coins).toLocaleString("en-US");
    $("resultDistance").textContent=finalDistance.toLocaleString("en-US")+" 米";
    for(const value of $("resultStats").querySelectorAll("b")){
      value.classList.toggle("long",value.textContent.length>9);
    }
    $("resultBest").textContent=
      `最高 ${profile.bestScore.toLocaleString("en-US")} · 最远 ${profile.bestDistance.toLocaleString("en-US")} 米`;
    $("resultTitle").textContent=wasBest?"新的旅程纪录":"石兽追上了你";
    $("resultModal").classList.add("show");
  }

  function flash(kind) {
    if (reducedMotion.matches) return;
    const node=kind==="coin"?$("coinCount"):$("feedback");
    node.getAnimations().forEach(a=>a.cancel());
    if(kind==="coin"){
      node.animate([{scale:1,color:"#fff"},{scale:1.24,color:"#ffc458"},{scale:1}],{duration:210});
    } else {
      const tint=kind==="hit"?"#ee422d99":"#56ffe18a";
      node.animate([{boxShadow:"inset 0 0 65px "+tint},{boxShadow:"inset 0 0 0 transparent"}],{duration:430});
    }
  }

  function takeHit() {
    if (shieldActive) {
      shieldActive = false;
      flash('guard');
      audio.sfx('shield');
      vibrate(24);
      showMessage('飞天护佑抵挡一次碰撞');
      updateHUD();
      return;
    }
    flash("hit");
    lives = Math.max(0, lives - 1);
    gap=Math.max(0,lives*3-1.4);
    stumble=1;
    cameraImpulse.kick(-.18);
    combo = 0;
    updateHUD();
    if (lives === 0) {
      endGame();
      return;
    }
    audio.sfx('hit');
    vibrate(24);
    showMessage(`受伤 · 剩余 ${lives} 心`);
  }

  function syncPause() {
    const wasPaused = paused;
    paused = pauseReasons.paused;
    gameEl.classList.toggle('is-paused', paused || !running);
    $('pauseModal').classList.toggle('show', paused && running && !gameOver);
    tutorial?.setSuspended(paused);
    const environmental = pauseReasons.reasons.filter(r => r !== 'manual');
    $('resumeButton').disabled = environmental.length > 0;
    const reasonLabel = $('pauseReason');
    if (reasonLabel) reasonLabel.textContent = environmental.length
      ? '等待窗口恢复前台或设备转回竖屏。' : '丝路长风仍在等待。';
    if (paused) { touchStart=null; buffer.take(); }
    if (paused && !wasPaused) void audio.pauseAll();
    else if (!paused && wasPaused && running) void audio.resumeAll();
    lastTime = performance.now();
    renderDirty = true;
  }

  function togglePause(force, { automatic = false, reason = 'background' } = {}) {
    if (SHOT || (!automatic && (!running || gameOver))) return;
    const key = automatic ? reason : 'manual';
    const active = typeof force === 'boolean' ? force : !pauseReasons.reasons.includes(key);
    pauseReasons.set(key, active);
    syncPause();
  }

  function updateRoad(dt) {
    if(roadTexture) roadTexture.offset.y += dt*speed*roadTexture.repeat.y/COMPOSITION.road.length;
    bridge?.update(dt,speed);

    for(const s of roadLights){
      s.position.z+=dt*speed*.78;
      if(s.position.z>10)s.position.z-=100;
      s.material.opacity=.16+.12*(.5+.5*Math.sin(time*2+s.userData.phase));
    }
  }

  function updateDust(dt) {
    if(!dustPoints)return;
    const pos=dustPoints.geometry.attributes.position;
    for(let i=0;i<dustActiveCount;i++){
      let z=pos.getZ(i)+speed*dt*COMPOSITION.motion.dustSpeed;
      if(z>11)z=-112-Math.random()*24;
      pos.setZ(i,z);
    }
    pos.needsUpdate=true;
  }

  function updatePlayer(dt) {
    player.position.x=THREE.MathUtils.damp(player.position.x,targetLaneX,17,dt);
    playerGlow.position.x=THREE.MathUtils.damp(playerGlow.position.x,targetLaneX,17,dt);

    if(playerState!=="run"){
      const previousState=playerState;
      playerStateTimer-=dt;
      if(playerStateTimer<=0){
        playerStateTimer=0;
        setPlayerState("run");
        if(previousState==="jump"){
          footstepFX?.land(player.position);
          cameraImpulse.kick(-.075);
        }
        const queued=buffer.take();
        if(queued) doAction(queued);
      }
    }

    let runFrame=0;
    if(playerState==="jump"){
      const p=1-playerStateTimer/.72;
      player.position.y=COMPOSITION.player.y+Math.sin(p*Math.PI)*3.25;
    }else if(playerState==="slide"){
      player.position.y=.53;
    }else{
      runFrame=runSequence.update(dt*speed/15.7,materials.run);
      player.center.x=runAnchors[runFrame];
      const phase=runFrame/8*Math.PI*2;
      player.position.y=COMPOSITION.player.y+Math.sin(phase*2)*.055;
      player.material.rotation=Math.sin(phase)*.006;

      if(runFrame!==lastRunFrame){
        if(runFrame===0||runFrame===4){
          footstepFX?.emit(player.position,{
            count:4,
            size:.31,
            color:0xffc875,
            vertical:.34
          });
        }
        lastRunFrame=runFrame;
      }
    }

    const ribbonIntensity=playerState==="slide"?.72:playerState==="jump"?1.18:1;
    const phaseNorm=runFrame/8;
    ribbonTeal.update(player.position,time,phaseNorm,ribbonIntensity);
    ribbonCoral.update(player.position,time,phaseNorm+.18,ribbonIntensity*.93);

    playerGlow.material.opacity=(shieldActive?.61:.27)+Math.sin(time*4)*.05;
    playerGlow.scale.set(shieldActive?3.4:2.4,shieldActive?1.8:1.2,1);

    playerPresentation?.update({
      player,
      state: playerState,
      shieldActive,
      time,
      baseY: COMPOSITION.player.y
    });
  }

  function hitSafe(kind) {
    return canEvade(kind, playerState, player.position.y - COMPOSITION.player.y);
  }

  function updateEntities(dt) {
    for(let i=entities.length-1;i>=0;i--){
      const e=entities[i],d=e.userData;
      const previousZ = e.position.z;
      if(!d.fixed)e.position.z+=speed*dt;
      if(d.shadow) d.shadow.position.z=e.position.z;
      const nearPlayer = crossesPlayer(previousZ, e.position.z, PLAYER_Z);

      if(d.kind==="coin"){
        const spin=Math.max(.60,Math.abs(Math.cos(time*COMPOSITION.motion.coinSpin+d.phase)));
        e.scale.x=d.baseW*spin;
        e.position.y=d.baseY+Math.sin(time*4+d.phase)*.11;
        e.material.rotation=Math.sin(time*3+d.phase)*.08;
        if(magnetActive && e.position.z > -14 && e.position.z < PLAYER_Z){
          e.position.x=THREE.MathUtils.damp(e.position.x,player.position.x,8,dt);
        }
      }else if(["lotus","magnet","shield"].includes(d.kind)){
        const pulse=1+Math.sin(time*COMPOSITION.motion.lotusPulse+d.phase)*.065;
        e.position.y=d.baseY+Math.sin(time*3+d.phase)*.18;
        e.scale.set(d.baseW*pulse,d.baseH*pulse,1);
        e.material.rotation=Math.sin(time*1.7+d.phase)*.05;
      }else if(d.kind==="brazier"){
        updateBrazierFlames(e,time);
      }

      if(d.glow){
        d.glow.position.copy(e.position);
        d.glow.position.z-=.06;
        d.glow.material.opacity=(d.kind==="coin"?.18:d.kind==="brazier"?.29:.29)+Math.sin(time*4+d.phase)*.05;
      }

      const sameLane = sameLaneAtContact(player.position.x, e.position.x,1.31);
      if(nearPlayer&&sameLane&&!d.checked){
        d.checked=true;
        if(d.kind==="coin"){
          coins++;combo++;score+=120;flash("coin");burst(e.position,0xffcf66);audio.sfx("coin");destroyEntity(e);continue
        }
        if(["lotus","magnet","shield"].includes(d.kind)){
          if(d.kind==="lotus"){score+=1600;combo+=3;audio.sfx("power");showMessage("莲华神行 +1600")}
          if(d.kind==="magnet"){magnetActive=true;magnetTimer=5.5;audio.sfx("power");showMessage("磁引铜钱")}
          if(d.kind==="shield"){shieldActive=true;audio.sfx("shield");showMessage("飞天护佑")}
          burst(e.position,0x76eadc);destroyEntity(e);continue
        }
        if(hitSafe(d.kind)){flash("guard");combo+=2;score+=260;audio.sfx("perfect");showMessage("完美闪避")}
        else { takeHit(); if (!running) return; }
      }

      if(e.position.z>PLAYER_Z+3&&!d.fixed)destroyEntity(e);
    }
  }

  function updateCamera(dt) {
    const laneInfluence=(targetLaneX/2.65)*COMPOSITION.camera.laneFollow;
    const motion=reducedMotion.matches?0:1;
    const impulse=cameraImpulse.update(dt);
    camera.position.x=THREE.MathUtils.damp(camera.position.x,laneInfluence,4.7,dt);
    camera.position.y=THREE.MathUtils.damp(
      camera.position.y,
      COMPOSITION.camera.position[1]+motion*(Math.sin(time*8)*COMPOSITION.camera.runBob+impulse),
      7,dt
    );
    textures.distant.offset.x=.012+camera.position.x*.008;
    const targetRoll=-motion*(targetLaneX-player.position.x)*COMPOSITION.camera.laneRoll;
    const targetFov=COMPOSITION.camera.fov+motion*Math.max(0,Math.min(3.6,(speed-15.7)*.42));
    camera.fov=THREE.MathUtils.damp(camera.fov,targetFov,4,dt);
    camera.updateProjectionMatrix();
    camera.lookAt(
      player.position.x*.08,
      COMPOSITION.camera.lookAt[1],
      COMPOSITION.camera.lookAt[2]
    );
    cameraRoll=THREE.MathUtils.damp(cameraRoll,targetRoll,9,dt);
    camera.rotation.z=cameraRoll;
  }

  function update(dt) {
    if(!paused&&running){
      time+=dt;
      renderDirty = true;
      const tutorialMode=!!tutorial?.active;

      if(!tutorialMode){
        dashCooldown = Math.max(0, dashCooldown - dt);
        distance+=speed*dt*.93;
        score+=dt*(96+combo*2.1);
        coinTimer-=dt;rowRemaining-=speed*dt;powerTimer-=dt;
        if(magnetActive&&(magnetTimer-=dt)<=0)magnetActive=false;

        if(coinTimer<=0){
          spawnCoinLine(Math.floor(Math.random()*3),4+Math.floor(Math.random()*3));
          coinTimer=1.82
        }
        if(rowRemaining<=0){
          rowRemaining+=spawnObstacle() ? rowSpacing(distance,Math.random()) : 4;
        }
        if(powerTimer<=0){
          spawnPowerup();
          powerTimer=8+Math.random()*5
        }

        stumble=Math.max(0,stumble-dt);
        speed=stepSpeed(distance,dashCooldown,stumble);
      }

      updatePlayer(dt);
      if(!tutorialMode) updateEntities(dt);
      if (!running) { updateHUD(); return; }
      footstepFX?.update(dt);
      updateRoad(dt);
      updateDust(dt);
      motionStreaks?.update(dt,speed,quality.streaks);
      updateCamera(dt);
      if(!tutorialMode) updateChase(dt);
      updateHUD();

    }
  }

  function render() {
    if(quality.bloom) composer.render();
    else renderer.render(scene,camera);
    if (shaderFailure) throw shaderFailure;
  }

  function frame(now) {
    const { wall, simulation } = frameTiming(lastTime, now);
    lastTime = now;
    if (!SHOT && running && !paused) {
      update(simulation);
      const perf = governor.update(wall);
      // Only reduce WebGL resolution after auto-low has proved insufficient.
      // DOM artwork, typography, manual presets and captures stay at native size.
      if(perf && !perf.changed && !governor.forced && qualityTier==="low"
          && perf.fps<30 && renderer.getPixelRatio()>.8){
        renderer.setPixelRatio(.8);
        composer.setPixelRatio(.8);
      }
      if (perf) updatePerfHUD({ fps: perf.fps, frameMs: 1000 / Math.max(1, perf.fps),
        tier: governor.tier, note: governor.forced ? 'locked' : 'auto' });
    }
    if (renderDirty) { render(); renderDirty = false; }
    requestAnimationFrame(frame);
  }

  function setupHeroScene(sceneName=SHOT_SCENE) {
    resetGame();
    time=3.15;
    score=COMPOSITION.heroShot.score;
    distance=COMPOSITION.heroShot.distance;
    coins=COMPOSITION.heroShot.coins;
    combo=12;
    lives=3;
    dashCooldown=8.6;
    laneIndex=1;targetLaneX=0;

    const desiredState=sceneName==="jump"?"jump":sceneName==="slide"?"slide":"run";
    setPlayerState(desiredState);
    playerStateTimer=desiredState==="jump"?.35:desiredState==="slide"?.30:0;
    if(desiredState==="run") { runSequence.setFrame(3,materials.run); player.center.x=runAnchors[3]; }
    player.position.x=0;
    if(desiredState==="jump")player.position.y=COMPOSITION.player.y+2.65;
    if(desiredState==="slide")player.position.y=.53;
    if(sceneName==="powerup")shieldActive=true;

    for(const [kind,lane,z] of COMPOSITION.heroShot.entities){
      const object = makeEntity(kind,lane,z,true);
      if (kind === 'brazier') updateBrazierFlames(object,time);
    }
    ribbonTeal.update(player.position,time,.375,1);
    ribbonCoral.update(player.position,time,.55,.93);
    motionStreaks?.setActiveCount(0);
    motionStreaks?.update(0,speed,false);
    playerPresentation?.update({
      player,
      state: playerState,
      shieldActive,
      time,
      baseY: COMPOSITION.player.y
    });

    updateHUD();
    if(sceneName==="hero") $("powerStatus").textContent="天衣妙舞 +200";
    camera.position.fromArray(COMPOSITION.camera.position);
    camera.rotation.z=0;
    camera.fov=COMPOSITION.camera.fov;
    camera.updateProjectionMatrix();
    camera.lookAt(...COMPOSITION.camera.lookAt);

    $("startOverlay").classList.add("hidden");
    $("pauseModal").classList.remove("show");
    $("resultModal").classList.remove("show");
    gameEl.classList.add("running");
    render();
  }

  function resize() {
    if(SHOT)return;
    const w=gameEl.clientWidth,h=gameEl.clientHeight;
    renderer.setSize(w,h,false);
    composer.setSize(w,h);
    camera.aspect=w/h;
    camera.updateProjectionMatrix();
    renderDirty = true;
  }

  async function waitDOMImages() {
    await document.fonts.ready;
    await Promise.all([...document.images].map(async image => {
      try { await image.decode(); }
      catch { throw new Error(`界面资源加载失败：${image.getAttribute('src')}`); }
      if (!image.naturalWidth) throw new Error(`图片为空：${image.getAttribute('src')}`);
    }));
  }

  async function boot() {
    onProgress({progress:.06,text:"载入场景与道具…"});
    await Promise.all(Object.entries(urls).map(([name,url])=>loadTexture(name,url)));
    onProgress({progress:.42,text:"载入飞天角色动画…"});
    runTextures.push(...await Promise.all(runUrls.map(async url=>setTextureDefaults(await loader.loadAsync(url)))));
    onProgress({progress:.60,text:"构建莫高窟远近景…"});
    beast=createBeast(textures.guardian);
    scene.add(beast);
    createBackground();
    onProgress({progress:.76,text:"生成道路、雾效与光影…"});
    createRoad();
    createPlayer();
    createDust();
    addLightRig();
    applyQualityTier(qualityTier, qualityChoice.forced ? "manual" : "auto");
    onProgress({progress:.90,text:"同步 HUD 与界面…"});
    await waitDOMImages();
    onProgress({progress:1,text:"准备完成"});

    loaded = true;
    $("startButton").disabled = false;
    if(SHOT){
      renderer.setPixelRatio(1);
      renderer.setSize(DESIGN.width,DESIGN.height,false);
      composer.setSize(DESIGN.width,DESIGN.height);
      camera.aspect=DESIGN.aspect;
      camera.updateProjectionMatrix();
      setupHeroScene();
      render();
    }else{
      resetGame();
      playerPresentation?.update({player, state:playerState, shieldActive, time, baseY:COMPOSITION.player.y});
      resize();
      window.addEventListener("resize",resize);
      requestAnimationFrame(frame);
      render();
    }
  }

  $('startButton').addEventListener('click', () => startGame());
  $('pauseButton').addEventListener('click', () => togglePause());
  $('resumeButton').addEventListener('click', () => togglePause(false));
  $('returnButton').addEventListener('click', () => {
    if (!gameOver) return;
    resetGame();
    $('resultModal').classList.remove('show');
    $('startOverlay').classList.remove('hidden');
    $('startButton').focus();
  });
  $('restartButton').addEventListener('click', () => startGame());
  $('restartFromPause').addEventListener('click', () => startGame({restart:true}));
  $('actionButton').addEventListener('click', dash);

  window.addEventListener('keydown', event => {
    if (event.target.closest?.('input, select, textarea, [contenteditable="true"]')) return;
    const key = event.code;
    const mapped = ['KeyP','KeyF','Escape','ArrowLeft','KeyA','ArrowRight','KeyD','Space','ArrowUp','ArrowDown','KeyS'];
    if (!mapped.includes(key)) return;
    event.preventDefault();
    if (event.repeat) return;
    if (key === 'KeyP' || key === 'Escape') { togglePause(); return; }
    if (!running || paused) return;
    if (key === 'KeyF') dash();
    if (key === 'ArrowLeft' || key === 'KeyA') moveLane(-1);
    if (key === 'ArrowRight' || key === 'KeyD') moveLane(1);
    if (key === 'Space' || key === 'ArrowUp') doAction('jump');
    if (key === 'ArrowDown' || key === 'KeyS') doAction('slide');
  }, {passive:false});

  gameEl.addEventListener('pointerdown', event => {
    if (!running || paused || event.isPrimary === false || event.target.closest('button,input,select,a,.compare-controls,.quality-panel')) return;
    touchStart={x:event.clientX,y:event.clientY,id:event.pointerId};
    if(event.isTrusted) gameEl.setPointerCapture?.(event.pointerId);
  });
  function resolveSwipe(event) {
    if(!touchStart || touchStart.id!==event.pointerId)return;
    const action=swipeDirection(event.clientX-touchStart.x,event.clientY-touchStart.y,gameEl.clientWidth);
    if(!action)return;
    touchStart=null;
    if(action==="left" || action==="right") moveLane(action==="left"?-1:1);
    else doAction(action);
  }
  function endSwipe(event) {
    if(touchStart?.id===event.pointerId) touchStart=null;
  }
  gameEl.addEventListener('pointermove',resolveSwipe);
  gameEl.addEventListener('pointerup',event=>{resolveSwipe(event);endSwipe(event);});
  gameEl.addEventListener('pointercancel',endSwipe);
  gameEl.addEventListener('lostpointercapture',endSwipe);

  tutorial = new TutorialController({root:gameEl,onDone:()=>{
    profile.tutorialSeen = true;
    beginRoute();
    saveProfile(profile);
    syncPause();
    lastTime = performance.now();
    updateHUD();
  }});
  lifecycle = new GameLifecycle({
    onHidden: () => togglePause(true,{automatic:true,reason:'background'}),
    onVisible: () => togglePause(false,{automatic:true,reason:'background'}),
    onLandscape: () => {
      if (SHOT) return;
      $('orientationGuard').classList.add('show');
      togglePause(true,{automatic:true,reason:'orientation'});
    },
    onPortrait: () => {
      $('orientationGuard').classList.remove('show');
      togglePause(false,{automatic:true,reason:'orientation'});
    }
  });
  syncSettingButtons();
  for (const [id,key] of [['musicToggle','music'],['sfxToggle','sfx'],['vibrationToggle','vibration']]) {
    $(id).addEventListener('click', () => {
      profile.settings[key] = !profile.settings[key];
      persistSettings();
    });
  }
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    togglePause(true,{automatic:true,reason:'webgl'});
    window.dispatchEvent(new CustomEvent('game-fatal',{detail:'图形上下文已丢失，请重新载入。存档不会被清除。'}));
  });
  window.addEventListener('pagehide', () => { void audio.pauseAll(); });

  try{
    await boot();
  }catch(err){
    console.error(err);
    window.__GAME_READY__="error";
    const el=$("message");
    el.style.opacity=1;
    el.textContent="资源或 Three.js 初始化失败，请查看控制台。";
    throw err;
  }

  return {
    pause: () => togglePause(true),
    resume: () => togglePause(false),
    profile: () => structuredClone(profile),
    settings: () => ({...profile.settings}),
    quality: () => governor.tier,
    status: () => ({version:'0.10.0',running,paused,gameOver,time,score,distance,coins,
      nextHazard:nextHazard(),lives,gap,speed,shieldActive,magnetActive,lane:laneIndex,playerState,tutorialStep:tutorial?.step,tutorialActive:tutorial?.active,
      pauseReasons:pauseReasons.reasons,dashCooldown,quality:governor.tier,
      audioState:audio.ctx?.state || 'unavailable',entityCount:entities.length}),
    setQuality: tier => {
      if (SHOT) return;
      if (tier === 'auto') { governor.forced=false; governor.lowWindows=0; return; }
      if (!['high','medium','low'].includes(tier)) return;
      governor.forced=true;
      if(tier===qualityTier) applyQualityTier(tier);
      else governor.setTier(tier,'manual');
    }
  };
}
