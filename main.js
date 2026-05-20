import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

// --- Obstacle Class ---
// A block that moves left and right in the middle.
// Sliders in the page set how fast and how far it moves.
class Obstacle {
  constructor(scene) {
    // frequency: speed of back-and-forth movement
    // amplitude: distance from center on the X axis
    this.frequency = 0.7;
    this.amplitude = 5.0;

    // create the 3D box shape
    const geometry = new THREE.BoxGeometry(4.0, 0.45, 0.45);
    const material = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xffffff,
      emissiveIntensity: 0.6,
      roughness: 0.5,
    });

    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.castShadow = true;
    this.mesh.position.set(0, 0, 0); // start at center
    scene.add(this.mesh);

    // sizes used for simple collision checks
    this.halfWidth = 2.0;
    this.halfDepth = 0.225;
  }

  // move the obstacle along X using sin(elapsed)
  // elapsed is time in seconds
  move(elapsed) {
    // sin returns -1..1, multiply to get X position
    this.mesh.position.x = Math.sin(elapsed * this.frequency * Math.PI * 2) * this.amplitude;
  }

  // check for overlap with the ball and bounce it
  resolveCollision(ballPos, ballVel) {
    // distance between ball center and obstacle on X and Z
    const distX = Math.abs(ballPos.x - this.mesh.position.x);
    const distZ = Math.abs(ballPos.z - this.mesh.position.z);

    // overlap amount on each axis (positive = overlapping)
    const overlapX = this.halfWidth + BALL_R - distX;
    const overlapZ = this.halfDepth + BALL_R - distZ;

    // no overlap means no collision
    if (overlapX <= 0 || overlapZ <= 0) {
      return false;
    }

    // figure out which face the ball hit by seeing which overlap is smaller
    if (overlapZ <= overlapX) {
      // hit on Z axis: reverse Z velocity and move ball outside
      ballVel.z = ballVel.z * -1;
      if (ballPos.z < this.mesh.position.z) {
        ballPos.z = this.mesh.position.z - (this.halfDepth + BALL_R);
      } else {
        ballPos.z = this.mesh.position.z + (this.halfDepth + BALL_R);
      }
    } else {
      // hit on X axis: reverse X velocity and move ball outside
      ballVel.x = ballVel.x * -1;
      if (ballPos.x < this.mesh.position.x) {
        ballPos.x = this.mesh.position.x - (this.halfWidth + BALL_R);
      } else {
        ballPos.x = this.mesh.position.x + (this.halfWidth + BALL_R);
      }
    }

    return true;
  }
}


// --- Game settings ---
// Simple numbers that control sizes and speeds
const FIELD_W = 22;         // field width
const FIELD_D = 30;         // field depth
const PADDLE_W = 5.0;       // paddle width
const PADDLE_H = 0.45;      // paddle height
const PADDLE_D = 0.45;      // paddle thickness
const PADDLE_SPEED = 18;    // paddle move speed
const BALL_R = 0.42;        // ball radius
const BALL_SPEED_INIT = 13; // initial ball speed
const BALL_SPEED_MAX = 26;  // max ball speed
const WIN_SCORE = 7;        // points to win


// --- Renderer setup ---
// Draws the 3D scene to the page
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
document.body.appendChild(renderer.domElement);


// --- Scene and camera ---
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x000000); // black

// camera sits above and looks down at the field
const camera = new THREE.PerspectiveCamera(52, innerWidth / innerHeight, 0.1, 200);
camera.position.set(0, 26, 22);
camera.lookAt(0, 0, -1);


// --- Bloom post-processing (adds a simple glow) ---
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));

const bloom = new UnrealBloomPass(
  new THREE.Vector2(innerWidth, innerHeight),
  0.8,   // bloom strength
  0.55,  // bloom radius
  0.08   // threshold - lower value means more things glow
);
composer.addPass(bloom);
composer.addPass(new OutputPass());

// update sizes when the window is resized
window.addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  composer.setSize(innerWidth, innerHeight);
  bloom.resolution.set(innerWidth, innerHeight);
});


// --- Lighting ---
// small ambient light so scenes are not fully dark
scene.add(new THREE.AmbientLight(0xffffff, 0.08));

// main light from above, casts shadows
const topLight = new THREE.DirectionalLight(0xffffff, 0.6);
topLight.position.set(0, 20, 0);
topLight.castShadow = true;
topLight.shadow.mapSize.set(1024, 1024);
scene.add(topLight);

// small light that follows the ball
const ballLight = new THREE.PointLight(0xffffff, 4, 10);
scene.add(ballLight);


// --- Materials ---
// simple materials for glow, walls and floor
const glowWhite = new THREE.MeshStandardMaterial({
  color: 0xffffff,
  emissive: 0xffffff,
  emissiveIntensity: 1.0,
  roughness: 0.5,
});

const dimGray = new THREE.MeshStandardMaterial({
  color: 0x1a1a1a,
  emissive: 0x111111,
  emissiveIntensity: 0.4,
  roughness: 1.0,
});

const fieldMat = new THREE.MeshStandardMaterial({
  color: 0x060606,
  roughness: 1.0,
  metalness: 0.0,
});


// --- Field (floor and lines) ---
const fieldMesh = new THREE.Mesh(new THREE.BoxGeometry(FIELD_W, 0.12, FIELD_D), fieldMat);
fieldMesh.receiveShadow = true;
fieldMesh.position.y = -0.45;
scene.add(fieldMesh);

// grid lines on the floor
const gridMat = new THREE.LineBasicMaterial({ color: 0x1c1c1c });
for (let x = -FIELD_W / 2; x <= FIELD_W / 2; x += 2) {
  const points = [
    new THREE.Vector3(x, -0.38, -FIELD_D / 2),
    new THREE.Vector3(x, -0.38, FIELD_D / 2),
  ];
  const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), gridMat);
  scene.add(line);
}
for (let z = -FIELD_D / 2; z <= FIELD_D / 2; z += 2) {
  const points = [
    new THREE.Vector3(-FIELD_W / 2, -0.38, z),
    new THREE.Vector3(FIELD_W / 2, -0.38, z),
  ];
  const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), gridMat);
  scene.add(line);
}

// dashed center line
const dashLineMat = new THREE.LineBasicMaterial({ color: 0x2a2a2a });
const dashCount = 18;
const dashStep = FIELD_W / dashCount;
for (let i = 0; i < dashCount; i++) {
  const x = -FIELD_W / 2 + (i + 0.5) * dashStep;
  const points = [
    new THREE.Vector3(x, 0, 0),
    new THREE.Vector3(x + dashStep * 0.48, 0, 0),
  ];
  const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), dashLineMat);
  scene.add(line);
}

// side wall lines (visual)
const wallLineMat = new THREE.LineBasicMaterial({ color: 0xffffff });
const leftWallPoints = [
  new THREE.Vector3(-FIELD_W / 2, 0, -FIELD_D / 2),
  new THREE.Vector3(-FIELD_W / 2, 0, FIELD_D / 2),
];
scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(leftWallPoints), wallLineMat));
const rightWallPoints = [
  new THREE.Vector3(FIELD_W / 2, 0, -FIELD_D / 2),
  new THREE.Vector3(FIELD_W / 2, 0, FIELD_D / 2),
];
scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(rightWallPoints), wallLineMat));

// thin wall meshes for looks (ball bounces handled in code)
const wallGeo = new THREE.BoxGeometry(0.15, 0.5, FIELD_D);
const wallL = new THREE.Mesh(wallGeo, dimGray);
wallL.position.set(-FIELD_W / 2 - 0.07, 0, 0);
scene.add(wallL);
const wallR = new THREE.Mesh(wallGeo, dimGray);
wallR.position.set(FIELD_W / 2 + 0.07, 0, 0);
scene.add(wallR);


// --- Paddles ---
// Player 1: top (use A / D). Player 2: bottom (use arrow keys).
const paddleGeo = new THREE.BoxGeometry(PADDLE_W, PADDLE_H, PADDLE_D);

const paddleP1 = new THREE.Mesh(paddleGeo, glowWhite.clone());
paddleP1.castShadow = true;
paddleP1.position.set(0, 0, -FIELD_D / 2 + 1.4);
scene.add(paddleP1);

const paddleP2 = new THREE.Mesh(paddleGeo, glowWhite.clone());
paddleP2.castShadow = true;
paddleP2.position.set(0, 0, FIELD_D / 2 - 1.4);
scene.add(paddleP2);


// --- Ball ---
const ball = new THREE.Mesh(
  new THREE.SphereGeometry(BALL_R, 18, 18),
  glowWhite.clone()
);
ball.castShadow = true;
scene.add(ball);

// small dark circle under the ball to act like a shadow
const ballBlob = new THREE.Mesh(
  new THREE.CircleGeometry(BALL_R * 0.9, 16),
  new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.55 })
);
ballBlob.rotation.x = -Math.PI / 2;
ballBlob.position.y = -0.38;
scene.add(ballBlob);


// --- Ball trail ---
// Keep a list of recent ball positions and draw them as points
const TRAIL_COUNT = 24;
const trailPositions = new Float32Array(TRAIL_COUNT * 3); // x,y,z for each point
const trailGeo = new THREE.BufferGeometry();
trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPositions, 3));
const trailMat = new THREE.PointsMaterial({ color: 0xffffff, size: 0.22, transparent: true, opacity: 0.35 });
scene.add(new THREE.Points(trailGeo, trailMat));

const trailHistory = Array.from({ length: TRAIL_COUNT }, () => new THREE.Vector3());


// --- Game state ---
let scoreP1 = 0;
let scoreP2 = 0;
let ballVel = new THREE.Vector3(); // the ball's velocity (direction + speed)
let gameState = 'idle'; // can be: idle, playing, paused, goal, won


// --- Keyboard input ---
// track keys that are pressed
const keys = {};

window.addEventListener('keydown', e => {
  keys[e.code] = true;

  if (e.code === 'Space') {
    e.preventDefault();

    if (gameState === 'idle' || gameState === 'goal') {
      launchBall();
    } else if (gameState === 'playing') {
      pauseGame();
    } else if (gameState === 'paused') {
      resumeGame();
    } else if (gameState === 'won') {
      resetGame();
    }
  }
});

window.addEventListener('keyup', e => {
  keys[e.code] = false;
});


// --- UI element references ---
const msgEl = document.getElementById('message');
const scoreElP1 = document.getElementById('score-p1');
const scoreElP2 = document.getElementById('score-p2');

function setMessage(html) {
  msgEl.innerHTML = html;
  msgEl.style.display = html ? '' : 'none';
}


// --- Game functions ---

function launchBall() {
  gameState = 'playing';
  setMessage('');

  ball.position.set(0, 0, 0);

  // small random angle so serve is not straight
  const sway = (Math.random() - 0.5) * Math.PI * 0.28;
  const direction = Math.random() < 0.5 ? -1 : 1; // start up or down

  ballVel.set(
    Math.sin(sway) * BALL_SPEED_INIT,
    0,
    Math.cos(sway) * BALL_SPEED_INIT * direction
  );
}

function pauseGame() {
  gameState = 'paused';
  setMessage('PAUSED<span class="sub">SPACE TO RESUME</span>');
}

function resumeGame() {
  gameState = 'playing';
  setMessage('');
}

function resetGame() {
  scoreP1 = 0;
  scoreP2 = 0;
  scoreElP1.textContent = '0';
  scoreElP2.textContent = '0';
  paddleP1.position.x = 0;
  paddleP2.position.x = 0;
  ball.position.set(0, 0, 0);
  gameState = 'idle';
  setMessage('PONG<span class="sub">SPACE TO START</span>');
}

function scored(scorer) {
  if (scorer === 'p1') {
    scoreP1++;
    scoreElP1.textContent = scoreP1;
  } else {
    scoreP2++;
    scoreElP2.textContent = scoreP2;
  }

  // check if someone has won
  if (scoreP1 >= WIN_SCORE || scoreP2 >= WIN_SCORE) {
    gameState = 'won';
    const winner = scoreP1 >= WIN_SCORE ? 'PLAYER 1' : 'PLAYER 2';
    setMessage(`<span class="winner">${winner}</span><br>WINS<span class="sub">SPACE TO RESTART</span>`);
  } else {
    // no winner yet, reset for the next serve
    gameState = 'goal';
    ball.position.set(0, 0, 0);
    ballVel.set(0, 0, 0);
    setMessage('<span class="sub">SPACE TO SERVE</span>');
  }
}


// --- Create the obstacle ---
const obstacle = new Obstacle(scene);

// link sliders to obstacle settings
document.getElementById('freq-slider').addEventListener('input', e => {
  obstacle.frequency = parseFloat(e.target.value);
  document.getElementById('freq-val').textContent = parseFloat(e.target.value).toFixed(1);
});
document.getElementById('amp-slider').addEventListener('input', e => {
  obstacle.amplitude = parseFloat(e.target.value);
  document.getElementById('amp-val').textContent = parseFloat(e.target.value).toFixed(1);
});


// --- Main update function ---
// Runs each frame. dt is seconds since last frame.
const clock = new THREE.Clock();
let elapsed = 0; // total time the game has been playing (used for the obstacle sine wave)

function update(dt) {
  if (gameState !== 'playing') return;

  elapsed += dt;

  // move paddles from keys
  const moveLimit = FIELD_W / 2 - PADDLE_W / 2 - 0.08; // max X for paddles

  if (keys['KeyA']) paddleP1.position.x -= PADDLE_SPEED * dt;
  if (keys['KeyD']) paddleP1.position.x += PADDLE_SPEED * dt;
  if (keys['ArrowLeft']) paddleP2.position.x -= PADDLE_SPEED * dt;
  if (keys['ArrowRight']) paddleP2.position.x += PADDLE_SPEED * dt;

  // keep paddles inside the field
  paddleP1.position.x = Math.max(-moveLimit, Math.min(moveLimit, paddleP1.position.x));
  paddleP2.position.x = Math.max(-moveLimit, Math.min(moveLimit, paddleP2.position.x));

  // move the ball forward based on its velocity
  ball.position.addScaledVector(ballVel, dt);

  // bounce the ball off the left and right walls
  const wallBoundary = FIELD_W / 2 - BALL_R;

  if (ball.position.x <= -wallBoundary) {
    ball.position.x = -wallBoundary;
    ballVel.x = Math.abs(ballVel.x); // make X velocity positive (move right)
  }
  if (ball.position.x >= wallBoundary) {
    ball.position.x = wallBoundary;
    ballVel.x = -Math.abs(ballVel.x); // make X velocity negative (move left)
  }

  // check if ball overlaps a paddle
  function isTouchingPaddle(paddle) {
    const closeEnoughX = Math.abs(ball.position.x - paddle.position.x) < PADDLE_W / 2 + BALL_R;
    const closeEnoughZ = Math.abs(ball.position.z - paddle.position.z) < PADDLE_D / 2 + BALL_R;
    return closeEnoughX && closeEnoughZ;
  }

  // ball hitting P1's paddle (top side, ball moving in -Z direction)
  if (ball.position.z < 0 && isTouchingPaddle(paddleP1)) {
    // push the ball out from the paddle surface
    ball.position.z = paddleP1.position.z + PADDLE_D / 2 + BALL_R;

    // where on the paddle the ball hit (-1 = left edge, 0 = centre, 1 = right edge)
    const hitPosition = (ball.position.x - paddleP1.position.x) / (PADDLE_W / 2);

    // increase speed slightly each hit, up to the max
    const newSpeed = Math.min(ballVel.length() * 1.06, BALL_SPEED_MAX);
    const bounceAngle = hitPosition * (Math.PI / 3.5);

    ballVel.x = Math.sin(bounceAngle) * newSpeed;
    ballVel.z = Math.abs(Math.cos(bounceAngle) * newSpeed); // positive Z = heading toward P2
  }

  // ball hitting P2's paddle (bottom side, ball moving in +Z direction)
  if (ball.position.z > 0 && isTouchingPaddle(paddleP2)) {
    ball.position.z = paddleP2.position.z - PADDLE_D / 2 - BALL_R;

    const hitPosition = (ball.position.x - paddleP2.position.x) / (PADDLE_W / 2);
    const newSpeed = Math.min(ballVel.length() * 1.06, BALL_SPEED_MAX);
    const bounceAngle = hitPosition * (Math.PI / 3.5);

    ballVel.x = Math.sin(bounceAngle) * newSpeed;
    ballVel.z = -Math.abs(Math.cos(bounceAngle) * newSpeed); // negative Z = heading toward P1
  }

  // move the obstacle and test collision with ball
  obstacle.move(elapsed);
  obstacle.resolveCollision(ball.position, ballVel);

  // check if the ball went past a paddle (someone scored)
  if (ball.position.z < -FIELD_D / 2) {
    scored('p2'); // ball went past P1's paddle, so P2 gets the point
  }
  if (ball.position.z > FIELD_D / 2) {
    scored('p1'); // ball went past P2's paddle, so P1 gets the point
  }

  // update the trail: keep recent positions
  trailHistory.pop();
  trailHistory.unshift(ball.position.clone());

  for (let i = 0; i < TRAIL_COUNT; i++) {
    trailPositions[i * 3] = trailHistory[i].x;
    trailPositions[i * 3 + 1] = trailHistory[i].y;
    trailPositions[i * 3 + 2] = trailHistory[i].z;
  }
  trailGeo.attributes.position.needsUpdate = true;

  // move the ball light and shadow to follow the ball
  ballLight.position.copy(ball.position);
  ballBlob.position.x = ball.position.x;
  ballBlob.position.z = ball.position.z;
}


// --- Render loop ---
// called each frame: update + draw
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05); // cap dt so the game doesn't break if the tab is backgrounded
  update(dt);
  composer.render();
});


// show title screen on load
setMessage('PONG<span class="sub">SPACE TO START</span>');
