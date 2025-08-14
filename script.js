;(() => {
  // Define constants for mathematical operations and canvas
  const TAU = Math.PI * 2;
  const cvs = document.getElementById('scene');
  const ctx = cvs.getContext('2d');
  // Use device pixel ratio for high-resolution displays
  const DPR = Math.max(1, Math.min(2, devicePixelRatio || 1));

  // Define a color palette for easy access
  const C = {
    saffron: '#FF9933', white: '#FFFFFF', green: '#138808', navy: '#0b3c8c',
    sky1: '#9ad7ff', sky2: '#bfe7ff', sky3: '#eaf7ff', soil: '#5b3a1f', grass: '#2f8a3b',
    pole: '#7b5a3b', poleHi: '#a57b53', rope: '#d9cbb3',
    uniform: '#2a4d2b', uniformD: '#203c21', skin: '#f2c7a0', boot: '#141414'
  };

  // Global variables for canvas dimensions and animation state
  let W = 0, H = 0, groundY = 0;
  let tNow = performance.now();
  let tPrev = tNow;
  let hoistStart = tNow;
  let saluteStart = null;
  let ropePhase = 0;

  // Ceremony variables
  let ceremonyStage = "idle"; // idle, marching, hoisting, salute, celebrate
  let marchStart = null;
  
  // Get audio elements
  const entrySong = document.getElementById('entrySong');
  const anthem = document.getElementById('anthem');

  // Define flag and pole properties
  const pole = { x: 0.18, top: 0.12 };
  const flag = {
    w: 0.30, h: 0.19,
    waveAmp: 10 * DPR,
    waveLen: 220 * DPR,
    waveSpeed: 1.15,
    hoistTime: 9000,
  };
  const sleeve = 10 * DPR;

  const formation = [];

  /**
   * Resizes the canvas and recalculates positions.
   * This function is now the single source of truth for all sizing logic.
   */
  function resize() {
    const { clientWidth: w, clientHeight: h } = cvs;
    W = Math.round(w * DPR);
    H = Math.round(h * DPR);
    cvs.width = W;
    cvs.height = H;
    groundY = Math.round(H * 0.83);
    buildFormation();
  }

  // Use a ResizeObserver to handle changes to the canvas size, which is more reliable.
  new ResizeObserver(resize).observe(cvs);
  resize();

  /**
   * Creates the formation of soldiers at their starting positions.
   */
  function buildFormation() {
    formation.length = 0;
    const rows = 3, cols = 10;
    const spacingX = (W * 0.6) / (cols - 1);
    
    const startX = W * 1.2; // Start off-screen to the right
    const targetBaseX = W * 0.30;
    const baseY = groundY - 6 * DPR;
    const rowGap = 34 * DPR;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        formation.push({
          x: startX + c * spacingX + (r % 2 ? spacingX * 0.05 : 0),
          targetX: targetBaseX + c * spacingX + (r % 2 ? spacingX * 0.05 : 0),
          y: baseY - r * rowGap,
          salute: 0,
          sway: Math.random() * TAU
        });
      }
    }
  }

  // Helper functions
  function easeOutCubic(x) { return 1 - Math.pow(1 - x, 3); }
  function clamp(v, min, max) { return v < min ? min : (v > max ? max : v); }

  /**
   * Calculates the hoisting progress of the flag using a cubic easing function.
   * @param {number} t - Current time
   * @returns {number} The progress from 0 to 1.
   */
  function hoistProgress(t) {
    const e = clamp((t - hoistStart) / flag.hoistTime, 0, 1);
    return easeOutCubic(e);
  }

  // Petal animation variables
  const petals = [], settled = [];
  const PETAL_COLS = [C.saffron, C.white, C.green];

  /**
   * Spawns a single petal at a given position.
   * @param {number} x - X coordinate.
   * @param {number} y - Y coordinate.
   */
  function spawnPetal(x, y) {
    const r = (6 + Math.random() * 6) * DPR;
    petals.push({
      x, y, r,
      vx: (-18 + Math.random() * 36) * DPR,
      vy: (20 + Math.random() * 30) * DPR,
      rot: Math.random() * TAU,
      vr: (-0.03 + Math.random() * 0.06),
      col: PETAL_COLS[(Math.random() * 3) | 0],
      t: 0
    });
  }

  /**
   * Triggers a burst of petals from the top of the screen.
   * @param {number} n - The number of petals to spawn.
   */
  function burst(n) {
    for (let i = 0; i < n; i++) {
      spawnPetal(W * (0.08 + Math.random() * 0.84), -20 * DPR);
    }
  }
  let lastPetalSpawn = 0;

  /**
   * Draws the animated background elements like the sky, ground, and clouds.
   * @param {number} time - Current animation time.
   */
  function drawBackground(time) {
    // Sky gradient
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, C.sky1); g.addColorStop(0.6, C.sky2); g.addColorStop(1, C.sky3);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    
    // Clouds
    ctx.globalAlpha = 0.22; ctx.fillStyle = '#fff';
    const cy = H * 0.18;
    for (let i = 0; i < 8; i++) {
      const cx = (i / 8) * W + Math.sin(time / 2600 + i * 0.9) * W * 0.03;
      const r = (46 + i * 5) * DPR;
      ctx.beginPath(); ctx.ellipse(cx, cy + (i % 2 ? 12 : -8) * DPR, r, r * 0.6, 0, 0, TAU); ctx.fill();
    }
    
    // Ground and grass
    ctx.globalAlpha = 1;
    ctx.fillStyle = C.soil; ctx.fillRect(0, groundY, W, H - groundY);
    ctx.fillStyle = C.grass;
    for (let i = 0; i < 26; i++) {
      const x = (i / 26) * W;
      ctx.fillRect(x, groundY - 8 * DPR, 3 * DPR, 8 * DPR);
    }
  }

  /**
   * Draws the flag pole and the hoisting rope.
   * @param {number} p - Hoisting progress from 0 to 1.
   */
  function drawPoleAndRope(p) {
    const x = pole.x * W;
    const top = pole.top * H;
    
    // Draw pole
    ctx.lineCap = 'round';
    ctx.lineWidth = 8 * DPR;
    ctx.strokeStyle = C.pole;
    ctx.beginPath(); ctx.moveTo(x, top - 18 * DPR); ctx.lineTo(x, groundY); ctx.stroke();
    
    // Draw pole top
    ctx.fillStyle = C.poleHi;
    ctx.beginPath();
    ctx.moveTo(x, top - 28 * DPR);
    ctx.lineTo(x + 8 * DPR, top - 12 * DPR);
    ctx.lineTo(x, top - 16 * DPR);
    ctx.lineTo(x - 8 * DPR, top - 12 * DPR);
    ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.arc(x, top - 10 * DPR, 5 * DPR, 0, TAU); ctx.fill();
    
    // Draw rope
    const yFlagTop = top + (1 - p) * (groundY - top - flag.h);
    ctx.strokeStyle = C.rope; ctx.lineWidth = 2 * DPR;
    const sway = Math.sin(tNow / 700 + ropePhase) * 3 * DPR;
    ctx.beginPath();
    ctx.moveTo(x + 5 * DPR, top);
    const midY = (top + yFlagTop) * 0.5;
    ctx.bezierCurveTo(x + 16 * DPR + sway, midY - 8 * DPR, x + 10 * DPR + sway, yFlagTop + 4 * DPR, x + 6 * DPR, yFlagTop);
    ctx.stroke();
  }

  /**
   * Draws the waving Indian flag.
   * @param {number} p - Hoisting progress from 0 to 1.
   * @param {number} time - Current animation time.
   */
  function drawFlagCloth(p, time) {
    const x0 = pole.x * W + 4 * DPR;
    const yTop = pole.top * H;
    const fW = flag.w * W;
    const fH = flag.h * H;
    const yAttach = yTop + (1 - p) * (groundY - yTop - fH);
    const cols = 22;
    const stepX = fW / cols;
    const t = time / 1000 * flag.waveSpeed;
    const wave = (i, phase = 0) =>
      Math.sin((i / cols) * TAU + t + phase) * flag.waveAmp * (0.9 + 0.1 * Math.sin(t * 0.7));

    // Draw flag sleeve
    ctx.fillStyle = '#e8e8e8';
    ctx.fillRect(x0 - sleeve, yAttach, sleeve, fH);

    // Draw the three color bands
    const bands = [
      { col: C.saffron, y0: 0 },
      { col: C.white, y0: fH / 3 },
      { col: C.green, y0: (2 * fH) / 3 }
    ];
    bands.forEach(b => {
      ctx.fillStyle = b.col;
      ctx.beginPath();
      for (let i = 0; i <= cols; i++) {
        const x = x0 + i * stepX;
        const y = yAttach + b.y0 + wave(i, 0);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      for (let i = cols; i >= 0; i--) {
        const x = x0 + i * stepX;
        const y = yAttach + b.y0 + fH / 3 + wave(i, 0.55);
        ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fill();
    });

    // Draw the Ashoka Chakra (wheel)
    const cx = x0 + fW * 0.36;
    const iAtCx = clamp(Math.round((cx - x0) / stepX), 0, cols);
    const localYOffset = (wave(iAtCx, 0) + wave(iAtCx, 0.55)) * 0.5;
    const cy = yAttach + fH / 2 + localYOffset * 0.85;
    const rOuter = Math.min(fH / 3.2, fW / 6);
    ctx.save();
    const d = (wave(iAtCx + 1) - wave(iAtCx - 1)) / (2 * stepX);
    ctx.translate(cx, cy);
    ctx.transform(1, 0, d * 0.6, 1, 0, 0);
    ctx.lineWidth = 2 * DPR;
    ctx.strokeStyle = C.navy;
    ctx.beginPath(); ctx.arc(0, 0, rOuter, 0, TAU); ctx.stroke();
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * TAU + t * 0.05;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * rOuter, Math.sin(a) * rOuter);
      ctx.stroke();
    }
    ctx.fillStyle = C.navy;
    ctx.beginPath(); ctx.arc(0, 0, rOuter * 0.22, 0, TAU); ctx.fill();
    ctx.restore();
    
    // Draw the rope knot
    ctx.fillStyle = C.rope;
    ctx.beginPath(); ctx.arc(x0 - 2 * DPR, yAttach + 2 * DPR, 3 * DPR, 0, TAU); ctx.fill();
  }

  /**
   * Draws a single soldier, handling marching and saluting animations.
   * @param {object} s - Soldier object with position and animation data.
   * @param {number} salutePhase - Salute animation progress from 0 to 1.
   * @param {number} time - Current animation time.
   */
  function drawSoldier(s, salutePhase, time) {
    const scale = 0.7 * DPR;
    const bodyH = 40 * scale, bodyW = 16 * scale;
    const headR = 6.5 * scale;
    const y = s.y;
    const x = s.x + Math.sin(s.sway + tNow / 1400) * 1.0 * DPR;

    let marchOffset = 0;
    let legBendOffset = 0;
    if (ceremonyStage === 'marching') {
      marchOffset = Math.sin((time * 0.007) + s.x) * 4 * scale;
      legBendOffset = Math.abs(marchOffset) * 0.4;
    }
    
    // Draw boots
    ctx.fillStyle = C.boot;
    ctx.fillRect(x - 5 * scale - marchOffset * 0.6, y - bodyH - headR * 2 + 48 * scale + legBendOffset, 6 * scale, 4 * scale);
    ctx.fillRect(x + 1 * scale + marchOffset * 0.6, y - bodyH - headR * 2 + 48 * scale - legBendOffset, 6 * scale, 4 * scale);

    // Draw legs
    ctx.fillStyle = C.uniformD;
    ctx.fillRect(x - 3.5 * scale - marchOffset, y - bodyH - headR * 2 + 24 * scale + legBendOffset, 3 * scale, 24 * scale);
    ctx.fillRect(x + 0.5 * scale + marchOffset, y - bodyH - headR * 2 + 24 * scale - legBendOffset, 3 * scale, 24 * scale);

    // Draw torso
    const torsoY = y - bodyH - headR * 2 + 20 * scale;
    const torsoH = 24 * scale;
    ctx.fillStyle = C.uniform;
    ctx.fillRect(x - bodyW / 2, torsoY, bodyW, torsoH);

    // Draw belt
    ctx.fillStyle = '#111';
    ctx.fillRect(x - bodyW / 2, torsoY + torsoH - 6 * scale, bodyW, 2 * scale);

    // Draw left arm (stationary)
    ctx.save();
    ctx.translate(x - bodyW / 2, torsoY + 6 * scale);
    ctx.fillStyle = C.uniform;
    ctx.fillRect(-3 * scale, 0, 3 * scale, 16 * scale);
    ctx.restore();
    
    // Draw right arm (saluting)
    ctx.save();
    const a = salutePhase;
    const shoulderX = x + bodyW / 2;
    const shoulderY = torsoY + 6 * scale;
    ctx.translate(shoulderX, shoulderY);

    const raise = -Math.PI / 2 * a;
    ctx.rotate(raise);
    ctx.fillStyle = C.uniform;
    ctx.fillRect(0, 0, 3 * scale, 16 * scale);

    ctx.translate(0, 16 * scale);
    ctx.rotate(-Math.PI / 1.6 * a);
    ctx.fillRect(-1 * scale, 0, 3 * scale, 12 * scale);

    ctx.fillStyle = C.skin;
    ctx.fillRect(-2 * scale, 10 * scale, 4 * scale, 3 * scale);
    ctx.restore();

    // Draw neck and head
    const headY = y - bodyH - headR * 2 + 10 * scale;
    ctx.fillStyle = C.skin;
    ctx.fillRect(x - 2 * scale, headY + headR * 2 - 2 * scale, 4 * scale, 3 * scale);
    ctx.beginPath(); ctx.arc(x, headY + headR, headR, 0, TAU); ctx.fill();
    
    // Draw helmet
    ctx.fillStyle = C.uniformD;
    ctx.beginPath(); ctx.ellipse(x, headY + headR * 0.9, headR * 1.15, headR * 0.9, 0, 0, TAU); ctx.fill();
    ctx.fillRect(x - headR * 1.1, headY + headR * 0.9, headR * 2.2, 2 * scale);
    ctx.fillStyle = '#0e2211';
    ctx.fillRect(x - headR * 1.1, headY + headR * 0.9, headR * 2.2, 1 * scale);
  }

  /**
   * Draws the entire formation of soldiers.
   * @param {number} p - Hoisting progress. Not currently used, but kept for context.
   */
  function drawFormation(p) {
    const salute = (ceremonyStage === 'salute' || ceremonyStage === 'celebrate');
    // Set salute start time only once
    if (salute && !saluteStart) {
      saluteStart = tNow;
    }
    let salutePhase = 0;
    if (saluteStart) {
      salutePhase = clamp((tNow - saluteStart) / 900, 0, 1);
    }
    for (const s of formation) {
      drawSoldier(s, salutePhase, tNow);
    }
  }

  /**
   * Updates and draws the falling petals.
   * @param {number} dt - Delta time since last frame.
   */
  function drawPetals(dt) {
    const g = 480; // Gravity
    for (let i = petals.length - 1; i >= 0; i--) {
      const p = petals[i];
      p.t += dt;
      p.vy += g * (dt / 1000);
      const breeze = Math.sin((tNow + p.x) * 0.0015) * 10 * DPR;
      p.vx += breeze * (dt / 1000);
      p.x += p.vx * (dt / 1000);
      p.y += p.vy * (dt / 1000);
      p.rot += p.vr;

      if (p.y >= groundY - 2 * DPR) {
        p.y = groundY - 2 * DPR;
        settled.push(p);
        petals.splice(i, 1);
      }
    }

    // Draw falling petals
    for (const p of petals) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      petalShape(p.r, p.col);
      ctx.restore();
    }
    
    // Draw settled petals on the ground
    ctx.save();
    ctx.globalAlpha = 0.95;
    for (const p of settled) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot * 0.2);
      petalShape(p.r * 0.92, p.col);
      ctx.restore();
    }
    ctx.restore();
  }

  /**
   * Draws a five-petaled flower shape.
   * @param {number} r - Radius of the flower.
   * @param {string} col - Color of the petals.
   */
  function petalShape(r, col) {
    ctx.fillStyle = col;
    ctx.beginPath();
    const petalR = r * 0.6; // Petal radius relative to total radius r
    const numPetals = 5;
    const angleStep = TAU / numPetals;

    // Draw the petals
    for (let i = 0; i < numPetals; i++) {
      const angle = i * angleStep - Math.PI / 2; // Offset to make one petal point up
      const x = Math.cos(angle) * (r * 0.6);
      const y = Math.sin(angle) * (r * 0.6);
      ctx.moveTo(x, y);
      ctx.arc(x, y, petalR, 0, TAU);
    }
    ctx.fill();

    // Draw the flower center
    ctx.fillStyle = C.saffron;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.3, 0, TAU);
    ctx.fill();
  }

  /**
   * Updates the position of the soldiers during the marching phase.
   * @param {number} dt - Delta time.
   */
  function updateMarching(dt) {
    let arrived = true;
    for (const s of formation) {
      if (s.x > s.targetX + 0.5) {
        s.x -= (60 * DPR) * (dt / 1500);
        arrived = false;
      }
    }
    
    // If soldiers have arrived, stop the marching song and start hoisting
    if (arrived && ceremonyStage === "marching") {
      ceremonyStage = "hoisting";
      hoistStart = performance.now();

      // Stop the entry song
      try { entrySong.pause(); entrySong.currentTime = 0; } catch (e) {}

      // Play the anthem when hoisting begins
      try { anthem.currentTime = 0; } catch (e) {}
      anthem.play().catch(() => {});

      // Start the salute and petal burst after the flag is hoisted.
      setTimeout(() => {
          ceremonyStage = 'salute';
          saluteStart = performance.now();
          burst(220); // A big burst of petals
      }, flag.hoistTime);
    }
  }

  /**
   * The main animation loop.
   * @param {number} now - The current timestamp.
   */
  function frame(now) {
    tPrev = tNow;
    tNow = now;
    const dt = Math.min(32, tNow - tPrev);

    if (ceremonyStage === 'marching') {
      updateMarching(dt);
    } else if (ceremonyStage === 'hoisting') {
      const p = hoistProgress(tNow);
      if (p >= 1 && ceremonyStage === 'hoisting') {
        ceremonyStage = 'salute';
        saluteStart = tNow;
        // Make the buttons visible when the ceremony starts
        document.getElementById('rehoist').style.display = 'inline-block';
        document.getElementById('burst').style.display = 'inline-block';
        document.getElementById('clear').style.display = 'inline-block';
        document.getElementById('startCeremony').style.display = 'none';
      }
    }

    drawBackground(tNow);
    const p = hoistProgress(tNow);
    drawPoleAndRope(p);
    drawFlagCloth(p, tNow);
    drawFormation(p);

    // Spawn petals during the hoisting animation
    if (tNow - lastPetalSpawn > 160 && (hoistStart && tNow > hoistStart)) {
      spawnPetal(W * Math.random(), -20 * DPR);
      if (Math.random() < 0.35) spawnPetal(W * Math.random(), -20 * DPR);
      lastPetalSpawn = tNow;
    }
    drawPetals(dt);

    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  // Event listeners for UI buttons
  document.getElementById('rehoist').addEventListener('click', () => {
    hoistStart = performance.now();
    saluteStart = null;
    ropePhase += Math.random() * 2;
    setTimeout(() => burst(140), flag.hoistTime + 200);
  });
  document.getElementById('burst').addEventListener('click', () => burst(120));
  document.getElementById('clear').addEventListener('click', () => { petals.length = 0; settled.length = 0; });

  document.getElementById('startCeremony').addEventListener('click', (e) => {
    e.currentTarget.style.display = 'none';
    buildFormation();
    ceremonyStage = 'marching';
    marchStart = performance.now();
    
    // Play the entry song when the ceremony starts
    try { entrySong.currentTime = 0; } catch(e){}
    entrySong.play().catch(()=>{});
  });

  // Event listener to reset the ceremony on canvas click
  cvs.addEventListener('click', () => {
    if (ceremonyStage === 'idle') {
      const btn = document.getElementById('startCeremony');
      btn.style.display = 'block';
      document.getElementById('rehoist').style.display = 'none';
      document.getElementById('burst').style.display = 'none';
      document.getElementById('clear').style.display = 'none';
    }
  });

  // Initial burst of petals after the first hoist
  setTimeout(() => burst(160), flag.hoistTime + 280);

})();
