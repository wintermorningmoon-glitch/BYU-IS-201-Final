(() => {
  'use strict';

  const canvas = document.querySelector('#game-canvas');
  const ctx = canvas.getContext('2d');
  const cells = { cols: 20, rows: 12 };
  const start = { x: 0, y: 6 };
  const goal = { x: 19, y: 6 };
  const pests = [
    { name: 'Boring beetles', detail: 'Hungry little wood-chewers', countLabel: 'BEETLES', icon: '◉', kind: 'beetle', trailColor: '#f0a447', count: 8, health: 28, speed: 2.15 },
    { name: 'Garden mold', detail: 'Seeks flowers and infects on contact', countLabel: 'MOLD BLOOMS', icon: '✺', kind: 'mold', trailColor: '#cc8bd0', count: 8, health: 32, speed: 1.3 },
    { name: 'Moths', detail: 'Fly over flowers, not trees', countLabel: 'MOTHS', icon: '❋', kind: 'moth', trailColor: '#ded4ff', count: 7, health: 20, speed: 3.1 },
    { name: 'Aphid swarm', detail: 'Eats flowers to heal; hunts ladybugs first', countLabel: 'APHIDS', icon: '•', kind: 'aphid', trailColor: '#a6d96a', count: 16, health: 8, speed: 2.8 },
    { name: 'Caterpillars', detail: 'Slow crawlers with a big appetite', countLabel: 'CATERPILLARS', icon: '●', kind: 'caterpillar', trailColor: '#70d8aa', count: 5, health: 62, speed: 1.05 },
    { name: 'Termites', detail: 'Tiny nibblers with big appetites', countLabel: 'TERMITES', icon: '▦', kind: 'termite', trailColor: '#e58b65', count: 9, health: 36, speed: 1.65 }
  ];
  const plants = [
    { id: 'marigold', name: 'Marigold', cost: 50, damage: 12, range: 3.1, cooldown: .72, form: 'round', petals: 10, color: '#f0a447', center: '#f6d46e', leaf: '#6eaa5b', shot: '#ffdc73', sound: 570, attractsLadybugs: true, wormAffinity: .35 },
    { id: 'bluebell', name: 'Bluebell', cost: 65, damage: 7, range: 3.8, cooldown: .36, form: 'bell', petals: 6, color: '#91abe8', center: '#f0df9e', leaf: '#729758', shot: '#afd1ff', sound: 740, wormAffinity: -.25 },
    { id: 'rose', name: 'Rosebush', cost: 80, damage: 24, range: 2.7, cooldown: 1.15, form: 'rose', petals: 8, color: '#e77b88', center: '#f5cb70', leaf: '#638a4a', shot: '#ff9b9b', sound: 390, attractsLadybugs: true, wormAffinity: .25 },
    { id: 'lavender', name: 'Lavender', cost: 75, damage: 17, range: 4.7, cooldown: 1.1, form: 'spike', petals: 8, color: '#ad8ad0', center: '#f3d982', leaf: '#76985e', shot: '#d8aaff', sound: 630, wormAffinity: -.4 },
    { id: 'apple-tree', name: 'Apple Tree', cost: 95, damage: 9, range: 3.6, cooldown: .8, form: 'tree', petals: 0, color: '#83ad63', center: '#d77b56', leaf: '#719c52', shot: '#f1b85e', sound: 440, blocksFlyers: true, wormAffinity: .15 }
  ];
  const towers = [];
  const enemies = [];
  const waveGroups = [];
  const projectiles = [];
  const birds = [];
  const wasps = [];
  const worms = [];
  const ladybugs = [];
  const fertileSoil = new Map();
  let credits = 150;
  let health = 10;
  let wave = 0;
  let waveActive = false;
  let autoStartEnabled = false;
  let nextManualWaveAt = 0;
  let nextAutoWaveAt = 0;
  let selected = true;
  let gameOver = false;
  let lastFrame = 0;
  let animationTime = 0;
  let audioContext = null;
  let soundOn = false;
  let activePlant = plants[0];
  let gardenEventTimer = 0;
  let weather = null;
  let seedlingRegenTimer = 0;

  const $ = (selector) => document.querySelector(selector);
  const el = {
    credits: $('#credits'),
    health: $('#health'),
    integrity: $('#integrity-bar'),
    integrityLabel: $('#integrity-label'),
    waveLabel: $('#wave-label'),
    waveButton: $('#wave-button'),
    waveButtonLabel: $('#wave-button-label'),
    autoStartToggle: $('#auto-start-toggle'),
    nextWave: $('#next-wave'),
    threatCount: $('#threat-count'),
    threatIcon: $('#threat-icon'),
    threatName: $('#threat-name'),
    threatDetail: $('#threat-detail'),
    overlay: $('#game-overlay'),
    buildNote: $('#build-note'),
    boardHint: $('#board-hint'),
    eventTitle: $('#event-title'),
    eventMessage: $('#event-message'),
    overlayBuild: $('#overlay-build'),
    buildButton: $('#build-button'),
    buildButtonLabel: $('#build-button-label'),
    towerOptions: [...document.querySelectorAll('.tower-option')],
    soundButton: $('#sound-toggle'),
    helpButton: $('#help-button'),
    helpDialog: $('#help-dialog'),
    helpClose: $('#help-close')
  };

  function key(x, y) {
    return `${x},${y}`;
  }

  function blocksPest(tower, kind) {
    if (kind === 'moth') return Boolean(tower.plant.blocksFlyers);
    if (kind === 'beetle' || kind === 'termite') return tower.plant.form !== 'tree';
    if (kind === 'aphid' || kind === 'mold') return tower.plant.form === 'tree';
    return true;
  }

  function findPathTo(from, destination, kind = 'beetle', lane = 0) {
    const blocked = new Set(towers
      .filter((tower) => blocksPest(tower, kind))
      .map((tower) => key(tower.x, tower.y)));
    const origin = key(from.x, from.y);
    const destinationKey = key(destination.x, destination.y);
    const queue = [{ x: from.x, y: from.y }];
    const previous = new Map([[origin, null]]);
    const directions = kind === 'mold'
      ? (lane < 0 ? [[0, -1], [1, 0], [-1, 0], [0, 1]] : [[0, 1], [1, 0], [-1, 0], [0, -1]])
      : [[1, 0], [0, -1], [0, 1], [-1, 0]];

    for (let cursor = 0; cursor < queue.length; cursor += 1) {
      const current = queue[cursor];
      const currentKey = key(current.x, current.y);
      if (currentKey === destinationKey) break;

      for (const [dx, dy] of directions) {
        const x = current.x + dx;
        const y = current.y + dy;
        const nextKey = key(x, y);
        if (x < 0 || x >= cells.cols || y < 0 || y >= cells.rows ||
            blocked.has(nextKey) || previous.has(nextKey)) continue;
        previous.set(nextKey, currentKey);
        queue.push({ x, y });
      }
    }

    if (!previous.has(destinationKey)) return null;
    const route = [];
    for (let step = destinationKey; step; step = previous.get(step)) {
      const [x, y] = step.split(',').map(Number);
      route.unshift({ x, y });
    }
    return route;
  }

  function findPath(from = start, kind = 'beetle', lane = 0) {
    return findPathTo(from, goal, kind, lane);
  }

  function findNearestFlower(enemy, excludedTowers = new Set()) {
    let nearest = null;
    let nearestRoute = null;
    for (const tower of towers) {
      if (tower.plant.form === 'tree' || tower === enemy.sourceFlower ||
          excludedTowers.has(tower) ||
          (enemy.kind === 'mold' && tower.infected)) continue;
      const route = findPathTo({ x: enemy.cellX, y: enemy.cellY },
        { x: tower.x, y: tower.y }, enemy.kind, enemy.lane);
      if (route && (!nearestRoute || route.length < nearestRoute.length)) {
        nearest = tower;
        nearestRoute = route;
      }
    }
    return nearest ? { tower: nearest, route: nearestRoute } : null;
  }

  function appendTrailSegment(trail, segment) {
    if (!segment) return;
    for (let index = 1; index < segment.length; index += 1) {
      trail.push(segment[index]);
    }
  }

  function getPestTrail(kind) {
    if (kind !== 'aphid' && kind !== 'mold') return findPath(start, kind);

    const trail = [start];
    const visitedFlowers = new Set();
    let current = start;
    const trailEnemy = { kind, lane: 0, cellX: current.x, cellY: current.y };

    if (kind === 'aphid' && ladybugs.length) {
      const target = findNearestLadybug(trailEnemy);
      if (target) {
        appendTrailSegment(trail, target.route);
        current = target.cell;
      }
    }

    while (true) {
      trailEnemy.cellX = current.x;
      trailEnemy.cellY = current.y;
      const target = findNearestFlower(trailEnemy, visitedFlowers);
      if (!target) break;
      appendTrailSegment(trail, target.route);
      current = { x: target.tower.x, y: target.tower.y };
      visitedFlowers.add(target.tower);
      if (kind === 'mold') return trail;
    }

    appendTrailSegment(trail, findPathTo(current, goal, kind, 0));
    return trail;
  }

  function findNearestLadybug(enemy) {
    let nearest = null;
    let nearestRoute = null;
    let nearestCell = null;
    let nearestLadybugCell = null;
    let nearestScore = Infinity;
    for (const ladybug of ladybugs) {
      const x = Math.max(0, Math.min(cells.cols - 1, Math.round(ladybug.x)));
      const y = Math.max(0, Math.min(cells.rows - 1, Math.round(ladybug.y)));
      const destinations = [
        { x, y }, { x: x + 1, y }, { x, y: y - 1 },
        { x, y: y + 1 }, { x: x - 1, y }
      ].filter((cell) => cell.x >= 0 && cell.x < cells.cols &&
        cell.y >= 0 && cell.y < cells.rows);
      for (const cell of destinations) {
        const route = findPathTo({ x: enemy.cellX, y: enemy.cellY },
          cell, 'aphid', enemy.lane);
        if (!route) continue;
        const score = route.length - 1 + Math.hypot(cell.x - ladybug.x, cell.y - ladybug.y);
        if (score < nearestScore) {
          nearest = ladybug;
          nearestRoute = route;
          nearestCell = cell;
          nearestLadybugCell = { x, y };
          nearestScore = score;
        }
      }
    }
    return nearest ? {
      ladybug: nearest, route: nearestRoute, cell: nearestCell, ladybugCell: nearestLadybugCell
    } : null;
  }

  function setMessage(title, message) {
    el.eventTitle.textContent = title;
    el.eventMessage.textContent = message;
  }

  function updateHud() {
    const pest = pests[Math.max(0, wave - 1) % pests.length];
    const nextPest = pests[wave % pests.length];
    el.credits.textContent = credits;
    el.health.textContent = health;
    el.integrity.style.width = `${health * 10}%`;
    el.integrity.style.background = health <= 3 ? '#db7780' : '';
    el.integrityLabel.textContent = `${health * 10}%`;
    el.threatCount.textContent = enemies.length ? String(enemies.length).padStart(2, '0') : '—';
    el.threatName.textContent = pest.name;
    el.threatDetail.textContent = pest.detail;
    el.threatIcon.textContent = pest.icon;
    el.nextWave.textContent = `${nextPest.count + Math.max(0, wave)} ${nextPest.countLabel}`;
    const nextWaveAt = autoStartEnabled ? nextManualWaveAt : nextAutoWaveAt;
    const autoWait = Math.max(0, Math.ceil(nextWaveAt - animationTime));
    const manualWait = Math.max(0, Math.ceil(nextManualWaveAt - animationTime));
    el.waveLabel.textContent = wave === 0 ? 'GARDEN AT REST' :
      (waveActive ? `WAVE ${String(wave).padStart(2, '0')} · NEXT IN ${autoWait}s` : `GARDEN SAFE · NEXT IN ${autoWait}s`);
    el.waveButton.disabled = gameOver || (wave > 0 && manualWait > 0);

    if (gameOver) {
      el.waveButtonLabel.textContent = 'REPLANT GARDEN';
      el.waveButton.disabled = false;
    } else if (wave === 0) {
      el.waveButtonLabel.textContent = 'START WAVE 01';
    } else if (manualWait > 0) {
      el.waveButtonLabel.textContent = `EARLY START IN ${manualWait}s`;
    } else {
      el.waveButtonLabel.textContent = 'START NEXT WAVE';
    }

    const canAfford = credits >= activePlant.cost;
    el.buildButton.disabled = !canAfford;
    el.buildButton.style.opacity = canAfford ? '' : '.45';
    el.buildButtonLabel.textContent = `PLANT ${activePlant.name.toUpperCase()}`;
  }

  function resizeCanvas() {
    const rect = canvas.getBoundingClientRect();
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.round(rect.width * ratio);
    canvas.height = Math.round(rect.width * (cells.rows / cells.cols) * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    draw();
  }

  function draw() {
    const width = canvas.clientWidth;
    if (!width) return;
    const cell = width / cells.cols;
    const height = cell * cells.rows;
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = '#3b4a31';
    ctx.fillRect(0, 0, width, height);
    for (let speck = 0; speck < 110; speck += 1) {
      const x = ((speck * 97 + 31) % 997) / 997 * width;
      const y = ((speck * 193 + 17) % 991) / 991 * height;
      ctx.fillStyle = speck % 3 === 0 ? 'rgba(217, 198, 139, .1)' : 'rgba(174, 193, 122, .07)';
      ctx.beginPath();
      ctx.ellipse(x, y, cell * .045, cell * .025, speck % 2, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const [soilKey, expires] of fertileSoil) {
      if (expires <= animationTime) continue;
      const [x, y] = soilKey.split(',').map(Number);
      ctx.fillStyle = 'rgba(190, 207, 104, .2)';
      ctx.beginPath();
      ctx.ellipse((x + .5) * cell, (y + .5) * cell, cell * .42, cell * .28, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    pests.forEach((pest, pestIndex) => {
      const trail = getPestTrail(pest.kind);
      if (!trail || trail.length < 2) return;
      const offset = (pestIndex - (pests.length - 1) / 2) * cell * .055;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      trail.forEach((point, index) => {
        const x = (point.x + .5) * cell + offset * .65;
        const y = (point.y + .5) * cell + offset * .65;
        if (index === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.globalAlpha = .9;
      ctx.setLineDash([cell * .15, cell * .12]);
      ctx.strokeStyle = pest.trailColor;
      ctx.lineWidth = Math.max(1.5, cell * .045);
      ctx.stroke();
      ctx.restore();
    });

    ctx.strokeStyle = 'rgba(232, 224, 187, .13)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= cells.cols; x += 1) {
      ctx.beginPath();
      ctx.moveTo(x * cell + .5, 0);
      ctx.lineTo(x * cell + .5, height);
      ctx.stroke();
    }
    for (let y = 0; y <= cells.rows; y += 1) {
      ctx.beginPath();
      ctx.moveTo(0, y * cell + .5);
      ctx.lineTo(width, y * cell + .5);
      ctx.stroke();
    }

    drawGate(start.x, start.y, cell, 'PESTS', '#e89b83');
    drawGate(goal.x, goal.y, cell, 'SEED', '#f3d37e');

    for (const tower of towers) drawTower(tower, cell);
    for (const projectile of projectiles) {
      const px = (projectile.x + .5) * cell;
      const py = (projectile.y + .5) * cell;
      ctx.beginPath();
      ctx.arc(px, py, cell * .075, 0, Math.PI * 2);
      ctx.fillStyle = projectile.plant.shot;
      ctx.shadowColor = projectile.plant.color;
      ctx.shadowBlur = 10;
      ctx.fill();
      ctx.shadowBlur = 0;
    }
    for (const enemy of enemies) drawEnemy(enemy, cell);
    for (const worm of worms) drawWorm(worm, cell);
    for (const ladybug of ladybugs) drawLadybug(ladybug, cell);
    for (const wasp of wasps) drawWasp(wasp, cell);
    for (const bird of birds) drawBird(bird, cell);

    if (selected && !gameOver) {
      ctx.fillStyle = 'rgba(190, 226, 145, .055)';
      for (let y = 0; y < cells.rows; y += 1) {
        for (let x = 0; x < cells.cols; x += 1) {
          if (isBuildable(x, y)) ctx.fillRect(x * cell + 1, y * cell + 1, cell - 2, cell - 2);
        }
      }
    }
  }

  function drawGate(x, y, cell, label, color) {
    const centerX = (x + .5) * cell;
    const centerY = (y + .5) * cell;
    ctx.save();
    ctx.shadowColor = color;
    ctx.shadowBlur = 14;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(centerX, centerY, cell * .27, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    if (label === 'SEED') {
      ctx.strokeStyle = '#739d52';
      ctx.lineWidth = Math.max(2, cell * .055);
      ctx.beginPath();
      ctx.moveTo(centerX, centerY + cell * .12);
      ctx.lineTo(centerX, centerY - cell * .12);
      ctx.stroke();
      ctx.fillStyle = '#91c966';
      ctx.beginPath();
      ctx.ellipse(centerX - cell * .09, centerY - cell * .1, cell * .12, cell * .065, -.45, 0, Math.PI * 2);
      ctx.ellipse(centerX + cell * .09, centerY - cell * .17, cell * .12, cell * .065, .45, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#a7774d';
      ctx.beginPath();
      ctx.ellipse(centerX, centerY + cell * .17, cell * .17, cell * .055, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(centerX, centerY, cell * .07, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = color;
    ctx.font = `500 ${Math.max(6, cell * .16)}px "DM Mono", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, centerX, centerY + cell * .4);
  }

  function drawTower(tower, cell) {
    const centerX = (tower.x + .5) * cell;
    const centerY = (tower.y + .5) * cell;
    const plant = tower.plant;
    const radius = cell * .29;
    ctx.save();
    ctx.beginPath();
    ctx.arc(centerX, centerY, plant.range * cell, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(171, 209, 125, .04)';
    ctx.fill();
    ctx.strokeStyle = `${plant.color}88`;
    ctx.setLineDash([3, 5]);
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.shadowColor = 'rgba(64, 42, 26, .45)';
    ctx.shadowBlur = 8;
    ctx.fillStyle = '#715039';
    ctx.beginPath();
    ctx.ellipse(centerX, centerY + radius * .57, radius * .8, radius * .26, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.translate(centerX, centerY);
    ctx.strokeStyle = plant.leaf;
    ctx.lineWidth = Math.max(2, cell * .065);
    ctx.beginPath();
    ctx.moveTo(0, radius * .55);
    ctx.quadraticCurveTo(-radius * .05, 0, 0, -radius * .3);
    ctx.stroke();
    ctx.fillStyle = plant.leaf;
    ctx.beginPath();
    ctx.ellipse(-radius * .35, radius * .18, radius * .38, radius * .15, -.5, 0, Math.PI * 2);
    ctx.ellipse(radius * .34, radius * .35, radius * .34, radius * .14, .45, 0, Math.PI * 2);
    ctx.fill();
    if (plant.form === 'tree') {
      ctx.strokeStyle = '#79523a';
      ctx.lineWidth = Math.max(2, cell * .09);
      ctx.beginPath();
      ctx.moveTo(0, radius * .5);
      ctx.lineTo(0, -radius * .4);
      ctx.stroke();
      ctx.fillStyle = plant.leaf;
      for (const [leafX, leafY, size] of [[0, -radius * .53, .42], [-radius * .28, -radius * .34, .34], [radius * .28, -radius * .35, .34]]) {
        ctx.beginPath();
        ctx.arc(leafX, leafY, radius * size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = plant.center;
      ctx.beginPath();
      ctx.arc(-radius * .25, -radius * .3, radius * .095, 0, Math.PI * 2);
      ctx.arc(radius * .22, -radius * .52, radius * .095, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      drawPlantStatus(tower, cell, centerX, centerY, radius);
      return;
    }
    const flowerY = -radius * .31;
    ctx.rotate(animationTime * .04);

    if (plant.form === 'spike') {
      ctx.strokeStyle = plant.leaf;
      ctx.lineWidth = Math.max(1.5, cell * .045);
      ctx.beginPath();
      ctx.moveTo(0, radius * .25);
      ctx.lineTo(0, -radius * .65);
      ctx.stroke();
      for (let bud = 0; bud < 4; bud += 1) {
        const budY = radius * .12 - bud * radius * .2;
        const budX = bud % 2 === 0 ? -radius * .12 : radius * .12;
        ctx.beginPath();
        ctx.ellipse(budX, budY, radius * .16, radius * .21, budX < 0 ? -.45 : .45, 0, Math.PI * 2);
        ctx.fillStyle = plant.color;
        ctx.fill();
      }
    } else {
      for (let petal = 0; petal < plant.petals; petal += 1) {
        const angle = petal * Math.PI * 2 / plant.petals;
        const petalSize = plant.form === 'bell' ? radius * .3 : radius * .25;
        const distance = radius * .29;
        const petalY = flowerY + Math.sin(angle) * distance + (plant.form === 'bell' ? radius * .08 : 0);
        ctx.beginPath();
        ctx.ellipse(Math.cos(angle) * distance, petalY, petalSize,
          plant.form === 'bell' ? petalSize * 1.05 : petalSize * .72,
          angle, 0, Math.PI * 2);
        ctx.fillStyle = plant.color;
        ctx.fill();
      }
      if (plant.form === 'rose') {
        for (let petal = 0; petal < 5; petal += 1) {
          const angle = petal * Math.PI * 2 / 5;
          ctx.beginPath();
          ctx.ellipse(Math.cos(angle) * radius * .13, flowerY + Math.sin(angle) * radius * .13,
            radius * .18, radius * .14, angle, 0, Math.PI * 2);
          ctx.fillStyle = plant.color;
          ctx.fill();
        }
      }
    }
    ctx.beginPath();
    ctx.arc(0, flowerY, radius * (plant.form === 'spike' ? .12 : .17), 0, Math.PI * 2);
    ctx.fillStyle = plant.center;
    ctx.fill();
    ctx.restore();
    drawPlantStatus(tower, cell, centerX, centerY, radius);
  }

  function drawPlantStatus(tower, cell, centerX, centerY, radius) {
    if (tower.moldLevel > 0) {
      ctx.fillStyle = tower.infected ? '#d48ac2' : '#bd90c7';
      for (let level = 0; level < tower.moldLevel; level += 1) {
        ctx.beginPath();
        ctx.arc(centerX + radius * .68, centerY - radius * (.66 - level * .27),
          cell * .035, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (tower.infected) {
      ctx.strokeStyle = 'rgba(207, 123, 194, .9)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(centerX, centerY - radius * .3, radius * 1.18, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (tower.hp < tower.maxHp) {
      const barWidth = cell * .46;
      const barY = centerY + radius * .82;
      ctx.fillStyle = 'rgba(38, 31, 24, .9)';
      ctx.fillRect(centerX - barWidth / 2, barY, barWidth, cell * .035);
      ctx.fillStyle = tower.hp / tower.maxHp < .35 ? '#dd7780' : '#b4df82';
      ctx.fillRect(centerX - barWidth / 2, barY,
        barWidth * Math.max(0, tower.hp / tower.maxHp), cell * .035);
    }
  }

  function drawEnemy(enemy, cell) {
    const x = (enemy.x + .5) * cell;
    const y = (enemy.y + .5) * cell;
    const radius = cell * .18;
    ctx.save();
    const pestColors = {
      beetle: '#789b4f', mold: '#b67dbb', moth: '#ded4be',
      aphid: '#9ac86a', caterpillar: '#78a75b', termite: '#cf9262'
    };
    ctx.shadowColor = pestColors[enemy.kind];
    ctx.shadowBlur = 8;
    if (enemy.kind === 'mold') {
      ctx.fillStyle = pestColors.mold;
      for (let puff = 0; puff < 7; puff += 1) {
        const angle = puff * Math.PI * 2 / 7;
        ctx.beginPath();
        ctx.arc(x + Math.cos(angle) * radius * .58, y + Math.sin(angle) * radius * .58,
          radius * .55, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.beginPath();
      ctx.arc(x, y, radius * .62, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f6d2e8';
      ctx.beginPath();
      ctx.arc(x - radius * .2, y - radius * .12, radius * .1, 0, Math.PI * 2);
      ctx.arc(x + radius * .2, y - radius * .12, radius * .1, 0, Math.PI * 2);
      ctx.fill();
    } else if (enemy.kind === 'moth') {
      ctx.fillStyle = '#d9c8eb';
      ctx.beginPath();
      ctx.ellipse(x - radius * .55, y, radius * .7, radius * .42, -.5, 0, Math.PI * 2);
      ctx.ellipse(x + radius * .55, y, radius * .7, radius * .42, .5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = pestColors.moth;
      ctx.beginPath();
      ctx.ellipse(x, y, radius * .17, radius * .8, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (enemy.kind === 'aphid') {
      ctx.fillStyle = pestColors.aphid;
      ctx.beginPath();
      ctx.arc(x, y, radius * .48, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#d5ef9e';
      ctx.beginPath();
      ctx.arc(x - radius * .13, y - radius * .08, radius * .1, 0, Math.PI * 2);
      ctx.arc(x + radius * .13, y - radius * .08, radius * .1, 0, Math.PI * 2);
      ctx.fill();
    } else if (enemy.kind === 'caterpillar') {
      for (let segment = -2; segment <= 2; segment += 1) {
        ctx.beginPath();
        ctx.arc(x + segment * radius * .34, y + Math.sin(segment) * radius * .16,
          radius * .36, 0, Math.PI * 2);
        ctx.fillStyle = segment === 2 ? '#9bc96d' : '#6e9e4f';
        ctx.fill();
      }
      ctx.fillStyle = '#f1dfaa';
      ctx.beginPath();
      ctx.arc(x + radius * .62, y - radius * .08, radius * .06, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = pestColors[enemy.kind];
      ctx.beginPath();
      ctx.ellipse(x, y, radius * (enemy.kind === 'termite' ? 1.15 : 1), radius * .67, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = enemy.kind === 'beetle' ? '#dce7a4' : '#f0d0a6';
      ctx.lineWidth = 1;
      ctx.stroke();
      if (enemy.kind === 'beetle') {
        ctx.beginPath();
        ctx.moveTo(x, y - radius * .55);
        ctx.lineTo(x, y + radius * .55);
        ctx.stroke();
      } else {
        for (let segment = -1; segment <= 1; segment += 1) {
          ctx.beginPath();
          ctx.arc(x + segment * radius * .42, y, radius * .29, 0, Math.PI * 2);
          ctx.fillStyle = segment === 0 ? '#dda575' : '#c58358';
          ctx.fill();
        }
      }
      ctx.strokeStyle = '#574331';
      ctx.beginPath();
      ctx.moveTo(x - radius * .35, y - radius * .38);
      ctx.lineTo(x - radius * .58, y - radius * .78);
      ctx.moveTo(x + radius * .35, y - radius * .38);
      ctx.lineTo(x + radius * .58, y - radius * .78);
      ctx.stroke();
    }
    ctx.shadowBlur = 0;
    ctx.restore();
    const barWidth = cell * .42;
    ctx.fillStyle = 'rgba(40, 34, 25, .85)';
    ctx.fillRect(x - barWidth / 2, y - radius - 5, barWidth, 2);
    ctx.fillStyle = '#f0a2a3';
    ctx.fillRect(x - barWidth / 2, y - radius - 5, barWidth * Math.max(0, enemy.hp / enemy.maxHp), 2);
    if (enemy.parasiteTimer) {
      ctx.fillStyle = '#fff5a6';
      ctx.beginPath();
      ctx.arc(x + radius * .55, y - radius * .55, cell * .045, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawWorm(worm, cell) {
    const x = (worm.x + .5) * cell;
    const y = (worm.y + .5) * cell;
    ctx.fillStyle = '#bd8d5d';
    for (let segment = -2; segment <= 2; segment += 1) {
      ctx.beginPath();
      ctx.ellipse(x + segment * cell * .055, y, cell * .045, cell * .06, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#efd1a0';
    ctx.beginPath();
    ctx.arc(x + cell * .11, y - cell * .015, cell * .018, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawLadybug(ladybug, cell) {
    const x = (ladybug.x + .5) * cell;
    const y = (ladybug.y + .5) * cell;
    ctx.fillStyle = '#e85e52';
    ctx.strokeStyle = '#fff0d4';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(x, y, cell * .13, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#55352e';
    ctx.beginPath();
    ctx.moveTo(x, y - cell * .12);
    ctx.lineTo(x, y + cell * .12);
    ctx.stroke();
    ctx.fillStyle = '#53382e';
    for (const [dx, dy] of [[-.055, -.04], [.055, -.04], [-.055, .045], [.055, .045]]) {
      ctx.beginPath();
      ctx.arc(x + cell * dx, y + cell * dy, cell * .022, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawWasp(wasp, cell) {
    const x = (wasp.x + .5) * cell;
    const y = (wasp.y + .5) * cell;
    ctx.strokeStyle = '#f5d875';
    ctx.lineWidth = Math.max(1.5, cell * .05);
    ctx.beginPath();
    ctx.moveTo(x - cell * .11, y);
    ctx.lineTo(x + cell * .11, y);
    ctx.stroke();
    ctx.fillStyle = 'rgba(225, 238, 222, .8)';
    ctx.beginPath();
    ctx.ellipse(x - cell * .025, y - cell * .07, cell * .065, cell * .03, -.4, 0, Math.PI * 2);
    ctx.ellipse(x + cell * .025, y + cell * .07, cell * .065, cell * .03, .4, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawBird(bird, cell) {
    const x = (bird.x + .5) * cell;
    const y = (bird.y + .5) * cell;
    ctx.strokeStyle = '#f5efdf';
    ctx.lineWidth = Math.max(2, cell * .08);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x - cell * .2, y);
    ctx.quadraticCurveTo(x - cell * .06, y - cell * (.08 + bird.wing), x, y);
    ctx.quadraticCurveTo(x + cell * .06, y - cell * (.08 + bird.wing), x + cell * .2, y);
    ctx.stroke();
  }

  function isBuildable(x, y) {
    if (x === start.x && y === start.y || x === goal.x && y === goal.y) return false;
    if (towers.some((tower) => tower.x === x && tower.y === y)) return false;
    if (enemies.some((enemy) => enemy.cellX === x && enemy.cellY === y ||
      (enemy.next && enemy.next.x === x && enemy.next.y === y) ||
      (Math.round(enemy.x) === x && Math.round(enemy.y) === y))) return false;
    return true;
  }

  function hasRoutesForAllPests() {
    if (pests.some((pest) => !findPath(start, pest.kind))) return false;
    return enemies.every((enemy) =>
      findPath({ x: enemy.cellX, y: enemy.cellY }, enemy.kind, enemy.lane));
  }

  function deployTower(x, y) {
    if (!isBuildable(x, y)) {
      setMessage('NOT A PLANTING SPOT', 'Choose an empty patch of soil away from the seedling and garden pests.');
      return;
    }
    if (credits < activePlant.cost) {
      setMessage('NOT ENOUGH SUNSHINE', `Send pests packing to earn ${activePlant.cost - credits} more sunshine for a ${activePlant.name.toLowerCase()}.`);
      return;
    }
    const maxHp = activePlant.form === 'tree' ? 180 : 75;
    towers.push({
      x, y, cooldown: .2, plant: activePlant, hp: maxHp, maxHp,
      moldLevel: 0, lastMoldTouch: 0, infected: false
    });
    if (!hasRoutesForAllPests()) {
      towers.pop();
      setMessage('GARDEN PATH BLOCKED', 'That planting would seal the trail to your seedling. Try another patch.');
      return;
    }
    credits -= activePlant.cost;
    for (const enemy of enemies) {
      if (enemy.kind === 'aphid' || enemy.kind === 'mold') rerouteEnemy(enemy);
    }
    selected = false;
    el.overlay.classList.add('hidden');
    el.buildNote.textContent = 'Planted! Select another defense or invite the pests.';
    el.boardHint.textContent = 'DEFENSE PLANTED · PEST TRAIL UPDATED';
    setMessage(`${activePlant.name.toUpperCase()} PLANTED`, `The pest trail has changed. Your ${activePlant.name.toLowerCase()} is ready to defend the patch.`);
    playTone(activePlant.sound, .08, 'sine');
    updateHud();
    draw();
  }

  function selectTower() {
    if (gameOver) return;
    selected = true;
    el.overlay.classList.add('hidden');
    el.buildNote.textContent = 'Click an empty patch of soil to plant.';
    el.boardHint.textContent = 'PLANTING MODE · CHOOSE A PATCH';
    setMessage(`${activePlant.name.toUpperCase()} SELECTED`, 'Choose a patch. Each plant blocks different pests and reshapes their trail.');
    canvas.style.cursor = 'crosshair';
    draw();
  }

  function selectPlant(id) {
    const plant = plants.find((item) => item.id === id);
    if (!plant || gameOver) return;
    activePlant = plant;
    for (const option of el.towerOptions) {
      const isSelected = option.dataset.tower === plant.id;
      option.classList.toggle('selected', isSelected);
      option.setAttribute('aria-pressed', String(isSelected));
    }
    updateHud();
    selectTower();
  }

  function startWave() {
    if (gameOver) {
      resetGame();
      return;
    }
    if (wave > 0 && animationTime < nextManualWaveAt) return;
    wave += 1;
    waveActive = true;
    const pest = pests[(wave - 1) % pests.length];
    waveGroups.push({
      id: wave,
      wave,
      pestIndex: (wave - 1) % pests.length,
      remaining: pest.count + wave - 1,
      spawnTimer: 0
    });
    nextManualWaveAt = animationTime + 10;
    nextAutoWaveAt = animationTime + 25;
    if (gardenEventTimer <= 0) gardenEventTimer = 8 + Math.random() * 4;
    el.overlay.classList.add('hidden');
    selected = false;
    el.boardHint.textContent = `WAVE ${String(wave).padStart(2, '0')} · INCOMING`;
    const nextWaveMessage = autoStartEnabled
      ? 'Auto-start is on; the next wave begins as soon as the 10-second minimum passes.'
      : 'The next wave arrives in 25 seconds, or you can start it after 10 seconds.';
    setMessage('PESTS ON THE MOVE', `Incoming: ${pest.name.toLowerCase()}! ${nextWaveMessage}`);
    updateHud();
  }

  function spawnEnemy(group, from = null) {
    const pest = pests[group.pestIndex];
    const lane = from ? 0 : group.remaining % 2 === 0 ? -1 : 1;
    let spawn = from || (pest.kind === 'mold' ? { x: 0, y: start.y + lane } : start);
    if (!from && towers.some((tower) => tower.x === spawn.x && tower.y === spawn.y)) spawn = start;
    let route = findPath(spawn, pest.kind, lane);
    if ((!route || route.length < 2) && spawn !== start) {
      spawn = start;
      route = findPath(spawn, pest.kind, lane);
    }
    if (!route || route.length < 2) return;
    const maxHp = pest.health + Math.floor((group.wave - 1) * 2);
    const enemy = {
      x: spawn.x, y: spawn.y, cellX: spawn.x, cellY: spawn.y,
      next: route[1], hp: maxHp, maxHp, kind: pest.kind, lane,
      speed: pest.speed + Math.min((group.wave - 1) * .025, .4),
      waveId: from ? null : group.id,
      sourceFlower: from && spawn.x === from.x && spawn.y === from.y ?
        towers.find((tower) => tower.x === from.x && tower.y === from.y) : null
    };
    enemies.push(enemy);
    rerouteEnemy(enemy);
    if (!from) group.remaining -= 1;
  }

  function updateWaves(dt) {
    const nextWaveAt = autoStartEnabled ? nextManualWaveAt : nextAutoWaveAt;
    if (wave > 0 && animationTime >= nextWaveAt) startWave();
    for (const group of waveGroups) {
      if (group.remaining > 0) {
        group.spawnTimer -= dt;
        while (group.spawnTimer <= 0 && group.remaining > 0) {
          spawnEnemy(group);
          group.spawnTimer += .8;
        }
      }
    }
    for (let i = waveGroups.length - 1; i >= 0; i -= 1) {
      const group = waveGroups[i];
      if (group.remaining > 0 || enemies.some((enemy) => enemy.waveId === group.id)) continue;
      waveGroups.splice(i, 1);
      credits += 25;
      el.boardHint.textContent = `WAVE ${String(group.wave).padStart(2, '0')} SHOOED AWAY · +25 SUNSHINE`;
      setMessage('WAVE SHOOED AWAY', `Wave ${group.wave} cleared. +25 sunshine bonus. Other garden visitors may still be on the trail.`);
    }
    waveActive = waveGroups.length > 0 || enemies.length > 0;
  }

  function rerouteEnemy(enemy) {
    let route;
    if (enemy.kind === 'aphid') {
      const ladybug = findNearestLadybug(enemy);
      enemy.targetLadybug = ladybug ? ladybug.ladybug : null;
      enemy.targetLadybugCellX = ladybug ? ladybug.cell.x : null;
      enemy.targetLadybugCellY = ladybug ? ladybug.cell.y : null;
      enemy.targetLadybugPositionX = ladybug ? ladybug.ladybugCell.x : null;
      enemy.targetLadybugPositionY = ladybug ? ladybug.ladybugCell.y : null;
      if (ladybug) {
        enemy.targetFlower = null;
        route = ladybug.route;
      } else {
        const flower = findNearestFlower(enemy);
        enemy.targetFlower = flower ? flower.tower : null;
        route = flower ? flower.route : findPath({ x: enemy.cellX, y: enemy.cellY }, enemy.kind, enemy.lane);
      }
    } else if (enemy.kind === 'mold') {
      const target = findNearestFlower(enemy);
      enemy.targetFlower = target ? target.tower : null;
      route = target ? target.route : findPath({ x: enemy.cellX, y: enemy.cellY }, enemy.kind, enemy.lane);
      enemy.targetLadybug = null;
    } else {
      enemy.targetFlower = null;
      enemy.targetLadybug = null;
      route = findPath({ x: enemy.cellX, y: enemy.cellY }, enemy.kind, enemy.lane);
    }
    enemy.next = route && route.length > 1 ? route[1] : null;
  }

  function damageTower(tower, amount) {
    tower.hp -= amount;
    if (tower.hp > 0) return;
    const index = towers.indexOf(tower);
    if (index !== -1) towers.splice(index, 1);
    setMessage(`${tower.plant.name.toUpperCase()} DESTROYED`, 'A garden pest destroyed a plant. Its old patch is open for replanting.');
  }

  function infectFlower(tower) {
    if (tower.plant.form === 'tree' || tower.infected) return;
    tower.infected = true;
    tower.moldLevel = 3;
    tower.spreadTimer = 8;
    tower.moldSpawnTimer = 9;
  }

  function touchFlowerWithMold(tower) {
    if (tower.plant.form === 'tree' || tower.infected) return false;
    let newlyInfected = false;
    if (!tower.infected) {
      tower.moldLevel = Math.min(3, tower.moldLevel + 1);
      tower.lastMoldTouch = animationTime;
      if (tower.moldLevel === 3) {
        infectFlower(tower);
        newlyInfected = true;
      } else {
        setMessage('MOLD ON A FLOWER', `Mold level ${tower.moldLevel}/3. If left untouched, one level fades every 10 seconds.`);
      }
    }
    damageTower(tower, 5);
    return newlyInfected;
  }

  function consumeMoldAtFlower(enemy, tower) {
    const newlyInfected = touchFlowerWithMold(tower);
    removePest(enemy, 0,
      newlyInfected ? 'FLOWER INFECTED' : 'MOLD SPORE SPENT',
      newlyInfected
        ? 'Mold touched this flower three times. Remove it for 50% salvage before it spreads.'
        : "A mold spore raised a flower's infection by one level, then was destroyed on contact.");
  }

  function removePest(enemy, reward, title, message) {
    const index = enemies.indexOf(enemy);
    if (index === -1) return;
    enemies.splice(index, 1);
    credits += reward;
    setMessage(title, message);
  }

  function updateEnemies(dt) {
    for (let i = enemies.length - 1; i >= 0; i -= 1) {
      const enemy = enemies[i];
      if (enemy.parasiteTimer) {
        enemy.parasiteTimer -= dt;
        if (enemy.parasiteTimer <= 0) {
          wasps.push({ x: enemy.x, y: enemy.y, phase: 'flyaway', speed: 4.5 });
          removePest(enemy, 10, 'WASP HATCHED', 'A tiny wasp hatched and flew off. +10 sunshine!');
          continue;
        }
      }
      if (enemy.kind === 'aphid' && enemy.targetLadybug &&
          (!ladybugs.includes(enemy.targetLadybug) ||
            Math.round(enemy.targetLadybug.x) !== enemy.targetLadybugPositionX ||
            Math.round(enemy.targetLadybug.y) !== enemy.targetLadybugPositionY)) {
        rerouteEnemy(enemy);
      } else if (enemy.kind === 'aphid' && !enemy.targetLadybug &&
          enemy.targetFlower && !towers.includes(enemy.targetFlower)) {
        rerouteEnemy(enemy);
      } else if (enemy.kind === 'mold' && enemy.targetFlower &&
          (!towers.includes(enemy.targetFlower) || enemy.targetFlower.infected)) {
        rerouteEnemy(enemy);
      }
      if (enemy.kind === 'aphid' && enemy.targetLadybug &&
          enemy.cellX === enemy.targetLadybugCellX && enemy.cellY === enemy.targetLadybugCellY) {
        const ladybug = enemy.targetLadybug;
        const distance = Math.hypot(ladybug.x - enemy.x, ladybug.y - enemy.y);
        if (distance > 1.5) {
          moveToward(enemy, ladybug, dt, enemy.speed);
        } else {
          enemy.attackTimer = (enemy.attackTimer || 0) - dt;
          if (enemy.attackTimer <= 0) {
            ladybug.pressure += .85;
            enemy.hp = Math.min(enemy.maxHp, enemy.hp + 2);
            enemy.attackTimer = .7;
          }
        }
        continue;
      }
      if (enemy.kind === 'aphid' && enemy.targetFlower &&
          enemy.cellX === enemy.targetFlower.x && enemy.cellY === enemy.targetFlower.y) {
        const flower = enemy.targetFlower;
        enemy.x = flower.x;
        enemy.y = flower.y;
        enemy.attackTimer = (enemy.attackTimer || 0) - dt;
        if (enemy.attackTimer <= 0) {
          const damage = flower.plant.id === 'marigold' || flower.plant.id === 'rose' ? 12 : 5;
          damageTower(flower, damage);
          enemy.hp = Math.min(enemy.maxHp, enemy.hp + 2);
          enemy.attackTimer = .7;
          if (!towers.includes(flower)) rerouteEnemy(enemy);
        }
        continue;
      }
      if (enemy.kind === 'mold' && enemy.targetFlower &&
          enemy.cellX === enemy.targetFlower.x && enemy.cellY === enemy.targetFlower.y) {
        consumeMoldAtFlower(enemy, enemy.targetFlower);
        continue;
      }
      if (!enemy.next) rerouteEnemy(enemy);
      if (!enemy.next) continue;

      const dx = enemy.next.x - enemy.x;
      const dy = enemy.next.y - enemy.y;
      const distance = Math.hypot(dx, dy);
      const windBoost = weather && weather.kind === 'wind' ? 1.4 : 1;
      const step = enemy.speed * windBoost * dt;
      const plant = towers.find((tower) => tower.x === enemy.next.x && tower.y === enemy.next.y);
      const attacksTree = plant && (enemy.kind === 'beetle' || enemy.kind === 'termite') &&
        plant.plant.form === 'tree';
      if (attacksTree) {
        if (distance > step) {
          enemy.x += dx / distance * step;
          enemy.y += dy / distance * step;
          continue;
        }
        enemy.x = enemy.next.x;
        enemy.y = enemy.next.y;
        enemy.attackTimer = (enemy.attackTimer || 0) - dt;
        if (enemy.attackTimer <= 0) {
          const damage = attacksTree ? (enemy.kind === 'termite' ? 14 : 11) :
            (plant.plant.id === 'marigold' || plant.plant.id === 'rose' ? 12 : 5);
          damageTower(plant, damage);
          enemy.attackTimer = attacksTree ? .85 : .7;
        }
        continue;
      }
      if (distance <= step) {
        enemy.x = enemy.next.x;
        enemy.y = enemy.next.y;
        enemy.cellX = enemy.next.x;
        enemy.cellY = enemy.next.y;
        if (enemy.kind === 'mold') {
          const touchedFlower = towers.find((tower) =>
            tower.x === enemy.cellX && tower.y === enemy.cellY &&
            tower.plant.form !== 'tree' && !tower.infected);
          if (touchedFlower) {
            consumeMoldAtFlower(enemy, touchedFlower);
            continue;
          }
        }
        if (enemy.cellX === goal.x && enemy.cellY === goal.y) {
          enemies.splice(i, 1);
          health = Math.max(0, health - 1);
          setMessage('SEEDLING NIBBLED', 'A garden pest reached your plant. Reinforce the garden trail.');
          if (health === 0) endGame();
        } else {
          enemy.next = null;
          rerouteEnemy(enemy);
        }
      } else {
        enemy.x += dx / distance * step;
        enemy.y += dy / distance * step;
      }
    }
  }

  function updateTowers(dt) {
    for (const tower of towers) {
      const plant = tower.plant;
      const soilExpiry = fertileSoil.get(key(tower.x, tower.y)) || 0;
      const soilBoost = soilExpiry > animationTime ? plant.wormAffinity : 0;
      let fireRateBoost = 1 + soilBoost;
      if (weather && weather.kind === 'rain') fireRateBoost *= 1.35;
      if (weather && weather.kind === 'blight') fireRateBoost *= .68;
      tower.cooldown -= dt * fireRateBoost;
      if (tower.cooldown > 0) continue;
      let target = null;
      let nearest = Infinity;
      for (const enemy of enemies) {
        const distance = Math.hypot(enemy.x - tower.x, enemy.y - tower.y);
        if (distance <= plant.range && distance < nearest) {
          target = enemy;
          nearest = distance;
        }
      }
      if (!target) continue;
      const damage = Math.max(1, Math.round(plant.damage * (1 + soilBoost * .5)));
      projectiles.push({ x: tower.x, y: tower.y, target, speed: 8.5, plant, damage });
      tower.cooldown = plant.cooldown;
      if (soundOn) playTone(plant.sound * .65, .035, 'triangle');
    }
  }

  function updateProjectiles(dt) {
    for (let i = projectiles.length - 1; i >= 0; i -= 1) {
      const projectile = projectiles[i];
      if (!enemies.includes(projectile.target)) {
        projectiles.splice(i, 1);
        continue;
      }
      const dx = projectile.target.x - projectile.x;
      const dy = projectile.target.y - projectile.y;
      const distance = Math.hypot(dx, dy);
      const step = projectile.speed * dt;
      if (distance <= step) {
        projectile.target.hp -= projectile.damage;
        projectiles.splice(i, 1);
        if (projectile.target.hp <= 0)
          removePest(projectile.target, 10, 'PEST SHOOED AWAY', 'Another garden pest sent packing. +10 sunshine added!');
      } else {
        projectile.x += dx / distance * step;
        projectile.y += dy / distance * step;
      }
    }
  }

  function moveToward(unit, target, dt, speed) {
    const dx = target.x - unit.x;
    const dy = target.y - unit.y;
    const distance = Math.hypot(dx, dy);
    const step = speed * dt;
    if (distance <= step || distance === 0) {
      unit.x = target.x;
      unit.y = target.y;
      return true;
    }
    unit.x += dx / distance * step;
    unit.y += dy / distance * step;
    return false;
  }

  function releaseBird() {
    const candidates = enemies.filter((enemy) => enemy.kind !== 'mold');
    if (!candidates.length) {
      setMessage('ROBIN ON PATROL', enemies.length
        ? 'No non-mold pests are in reach. The robin will keep watch.'
        : 'A garden bird is scouting for the next pest.');
      return;
    }
    const caterpillars = candidates.filter((enemy) => enemy.kind === 'caterpillar');
    const prey = caterpillars.length ? caterpillars : candidates;
    const target = prey.reduce((healthiest, enemy) =>
      enemy.hp / enemy.maxHp > healthiest.hp / healthiest.maxHp ? enemy : healthiest);
    birds.push({ x: -1, y: target.y, target, phase: 'swoop', speed: 5.2, wing: 0 });
    setMessage('A BIRD DROPS BY', target.kind === 'caterpillar'
      ? 'A robin spotted a healthy caterpillar and is swooping in to carry it away!'
      : 'A robin picked the juiciest non-mold pest and is swooping in to carry it away!');
  }

  function releaseWasp() {
    const targets = enemies.filter((enemy) => !enemy.parasiteTimer);
    if (!targets.length) {
      setMessage('TINY WASPS PATROL', 'Parasitic wasps are scouting for a garden pest.');
      return;
    }
    const target = targets[Math.floor(Math.random() * targets.length)];
    wasps.push({ x: -1, y: target.y, target, phase: 'hunt', speed: 5.8 });
    setMessage('WASP PARASITES', 'A tiny wasp is laying an egg in a pest. It will hatch in a moment!');
  }

  function startWorm() {
    const worm = {
      x: 2 + Math.floor(Math.random() * (cells.cols - 4)),
      y: 1 + Math.floor(Math.random() * (cells.rows - 2)),
      timer: 0, age: 0
    };
    worms.push(worm);
    fertileSoil.set(key(worm.x, worm.y), animationTime + 8);
    setMessage('WORMS AT WORK', 'An earthworm is aerating the soil. Its trail feeds nearby roots for a little while.');
  }

  function triggerGardenEvent() {
    const events = [
      releaseBird,
      releaseWasp,
      startWorm,
      () => {
        credits += 20;
        setMessage('SUNSHOWER', 'A bright little sunshower brings +20 sunshine to the garden!');
      },
      () => {
        weather = { kind: 'rain', remaining: 9 };
        setMessage('GENTLE RAIN', 'Rain boosts flower fire rate and restores 1 seedling HP every 3 seconds.');
      },
      () => {
        weather = { kind: 'wind', remaining: 8 };
        setMessage('GUSTY BREEZE', 'A gust pushes the pests along faster for a few seconds!');
      },
      () => {
        weather = { kind: 'blight', remaining: 9 };
        setMessage('GRAY SKIES', 'A gloomy spell slows flower attacks for a few seconds.');
      }
    ];
    events[Math.floor(Math.random() * events.length)]();
    gardenEventTimer = 12 + Math.random() * 7;
  }

  function updateBirds(dt) {
    for (let i = birds.length - 1; i >= 0; i -= 1) {
      const bird = birds[i];
      bird.wing = Math.sin(animationTime * 14) * .12;
      if (bird.phase === 'swoop') {
        if (!enemies.includes(bird.target)) {
          bird.phase = 'flyaway';
        } else if (moveToward(bird, bird.target, dt, bird.speed)) {
          removePest(bird.target, 0, 'BUG SNATCHED', 'A bird grabbed a pest and flew off with it!');
          bird.phase = 'flyaway';
        }
      }
      if (bird.phase === 'flyaway') {
        bird.x += dt * 3.8;
        bird.y -= dt * .4;
        if (bird.x > cells.cols + 1) birds.splice(i, 1);
      }
    }
  }

  function updateWasps(dt) {
    for (let i = wasps.length - 1; i >= 0; i -= 1) {
      const wasp = wasps[i];
      if (wasp.phase === 'hunt') {
        if (!enemies.includes(wasp.target) || wasp.target.parasiteTimer) {
          wasp.phase = 'flyaway';
        } else if (moveToward(wasp, wasp.target, dt, wasp.speed)) {
          wasp.target.parasiteTimer = 3;
          wasp.phase = 'flyaway';
        }
      }
      if (wasp.phase === 'flyaway') {
        wasp.x += dt * 4.5;
        wasp.y -= dt * .35;
        if (wasp.x > cells.cols + 1) wasps.splice(i, 1);
      }
    }
  }

  function updateWorms(dt) {
    const directions = [[1, 0], [0, 1], [-1, 0], [0, -1]];
    for (let i = worms.length - 1; i >= 0; i -= 1) {
      const worm = worms[i];
      worm.age += dt;
      worm.timer -= dt;
      if (worm.timer <= 0) {
        const [dx, dy] = directions[Math.floor(Math.random() * directions.length)];
        worm.x = Math.max(0, Math.min(cells.cols - 1, worm.x + dx));
        worm.y = Math.max(0, Math.min(cells.rows - 1, worm.y + dy));
        fertileSoil.set(key(worm.x, worm.y), animationTime + 8);
        worm.timer = .6;
      }
      if (worm.age >= 11) worms.splice(i, 1);
    }
  }

  function updateLadybugs(dt) {
    for (const tower of towers) {
      if (!tower.plant.attractsLadybugs) continue;
      if (tower.ladybugCooldown === undefined) tower.ladybugCooldown = 2;
      tower.ladybugCooldown = Math.max(0, tower.ladybugCooldown - dt);
      const alreadyHere = ladybugs.some((ladybug) => ladybug.owner === tower);
      const hasAphids = enemies.some((enemy) => enemy.kind === 'aphid' &&
        Math.hypot(enemy.x - tower.x, enemy.y - tower.y) <= Math.min(3, tower.plant.range));
      if (!alreadyHere && tower.ladybugCooldown === 0 && hasAphids) {
        ladybugs.push({ x: tower.x, y: tower.y, owner: tower, pressure: 0, attackTimer: .2, life: 12, lonely: 0 });
        for (const enemy of enemies) {
          if (enemy.kind === 'aphid') rerouteEnemy(enemy);
        }
        setMessage('LADYBUG ALLY', 'Ladybugs are drawn to marigolds and roses. This one is hunting aphids!');
      }
    }

    for (let i = ladybugs.length - 1; i >= 0; i -= 1) {
      const ladybug = ladybugs[i];
      ladybug.life -= dt;
      const nearbyAphids = enemies.filter((enemy) => enemy.kind === 'aphid' &&
        Math.hypot(enemy.x - ladybug.x, enemy.y - ladybug.y) <= .8);
      if (!nearbyAphids.length) {
        ladybug.lonely += dt;
        if (ladybug.lonely > 1.5) {
          ladybugs.splice(i, 1);
          ladybug.owner.ladybugCooldown = 14;
          continue;
        }
      } else {
        ladybug.lonely = 0;
        ladybug.pressure += nearbyAphids.length * dt * .7;
        const target = nearbyAphids.reduce((nearest, aphid) =>
          Math.hypot(aphid.x - ladybug.x, aphid.y - ladybug.y) <
          Math.hypot(nearest.x - ladybug.x, nearest.y - ladybug.y) ? aphid : nearest);
        if (moveToward(ladybug, target, dt, 2.2)) {
          ladybug.attackTimer -= dt;
          if (ladybug.attackTimer <= 0) {
            target.hp -= 4;
            ladybug.attackTimer = .65;
            if (target.hp <= 0) removePest(target, 10, 'LADYBUG SNACK', 'A ladybug picked off an aphid. +10 sunshine!');
          }
        }
      }
      if (ladybug.pressure >= 3.2 || ladybug.life <= 0) {
        ladybugs.splice(i, 1);
        ladybug.owner.ladybugCooldown = 20;
        setMessage('LADYBUG SCARED OFF', 'Too many aphids fought back. The ladybug will need a breather.');
      }
    }
  }

  function updateGardenEvents(dt) {
    if (waveActive) {
      gardenEventTimer -= dt;
      if (gardenEventTimer <= 0) triggerGardenEvent();
    }
    if (weather && weather.kind === 'rain' && health < 10) {
      seedlingRegenTimer += dt;
      if (seedlingRegenTimer >= 3) {
        seedlingRegenTimer %= 3;
        health = Math.min(10, health + 1);
        setMessage('RAIN NOURISHES SEEDLING', 'Gentle rain restored 1 seedling HP.');
        if (health === 10) seedlingRegenTimer = 0;
      }
    } else {
      seedlingRegenTimer = 0;
    }
    if (weather) {
      weather.remaining -= dt;
      if (weather.remaining <= 0) weather = null;
    }
    for (const [soilKey, expires] of fertileSoil) {
      if (expires <= animationTime) fertileSoil.delete(soilKey);
    }
    updateWorms(dt);
    updateLadybugs(dt);
    updateBirds(dt);
    updateWasps(dt);
  }

  function updateMold(dt) {
    for (const tower of [...towers]) {
      if (!tower.infected) {
        const decaySteps = Math.floor((animationTime - tower.lastMoldTouch) / 10);
        if (decaySteps > 0 && tower.moldLevel > 0) {
          tower.moldLevel = Math.max(0, tower.moldLevel - decaySteps);
          tower.lastMoldTouch += decaySteps * 10;
        }
        continue;
      }

      tower.undermineTimer = (tower.undermineTimer || 0) + dt;
      while (tower.undermineTimer >= 1) {
        tower.undermineTimer -= 1;
        damageTower(tower, 2);
        if (!towers.includes(tower)) break;
      }
      if (!towers.includes(tower)) continue;

      tower.spreadTimer -= dt;
      if (tower.spreadTimer <= 0) {
        tower.spreadTimer = 8;
        for (const neighbor of towers) {
          const adjacent = Math.abs(neighbor.x - tower.x) + Math.abs(neighbor.y - tower.y) === 1;
          if (adjacent && neighbor.plant.form !== 'tree' && !neighbor.infected) {
            infectFlower(neighbor);
            setMessage('MOLD SPREAD', `Mold spread from one flower to its neighbor. Remove infected flowers by clicking them.`);
          }
        }
      }

      tower.moldSpawnTimer -= dt;
      if (tower.moldSpawnTimer <= 0) {
        tower.moldSpawnTimer = 9;
        const moldIndex = pests.findIndex((pest) => pest.kind === 'mold');
        spawnEnemy({ pestIndex: moldIndex, wave: Math.max(1, wave), remaining: 1 }, { x: tower.x, y: tower.y });
      }
    }
  }

  function endGame() {
    gameOver = true;
    waveActive = false;
    selected = false;
    el.overlay.classList.remove('hidden');
    el.overlay.querySelector('.eyebrow').textContent = 'SEEDLING WILTED';
    el.overlay.querySelector('h2').textContent = 'The garden was overrun.';
    el.overlay.querySelector('p:not(.eyebrow)').textContent = 'The pests got to your plant. Start a fresh garden and try a new planting plan.';
    el.overlayBuild.textContent = 'REPLANT GARDEN';
    el.overlayBuild.onclick = resetGame;
    setMessage('GARDEN OVERWHELMED', 'The pests reached your seedling. Plant a fresh garden and try again.');
    updateHud();
  }

  function resetGame() {
    towers.length = 0;
    enemies.length = 0;
    projectiles.length = 0;
    birds.length = 0;
    wasps.length = 0;
    worms.length = 0;
    ladybugs.length = 0;
    waveGroups.length = 0;
    fertileSoil.clear();
    credits = 150;
    health = 10;
    wave = 0;
    waveActive = false;
    nextManualWaveAt = 0;
    nextAutoWaveAt = 0;
    gardenEventTimer = 0;
    weather = null;
    seedlingRegenTimer = 0;
    gameOver = false;
    selected = true;
    el.overlay.classList.remove('hidden');
    el.overlay.querySelector('.eyebrow').textContent = 'YOUR GARDEN NEEDS A GUARD';
    el.overlay.querySelector('h2').textContent = 'Grow your defenses.';
    el.overlay.querySelector('p:not(.eyebrow)').textContent = 'Choose from a patch of flowers and trees, each with a different way to defend your garden.';
    el.overlayBuild.textContent = 'CHOOSE A DEFENSE ↗';
    el.overlayBuild.onclick = selectTower;
    activePlant = plants[0];
    for (const option of el.towerOptions) {
      const isSelected = option.dataset.tower === activePlant.id;
      option.classList.toggle('selected', isSelected);
      option.setAttribute('aria-pressed', String(isSelected));
    }
    el.buildNote.textContent = 'Select a patch of soil to plant.';
    el.boardHint.textContent = 'CHOOSE A GARDEN DEFENSE';
    setMessage('GARDEN TIP', 'Plant sentries to redirect pests. Keep a clear trail through the garden.');
    updateHud();
    draw();
  }

  function playTone(frequency, duration, type) {
    if (!soundOn) return;
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    audioContext = audioContext || new AudioContextClass();
    if (audioContext.state === 'suspended') audioContext.resume();
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    oscillator.type = type;
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(.035, audioContext.currentTime);
    gain.gain.exponentialRampToValueAtTime(.001, audioContext.currentTime + duration);
    oscillator.connect(gain);
    gain.connect(audioContext.destination);
    oscillator.start();
    oscillator.stop(audioContext.currentTime + duration);
  }

  function frame(timestamp) {
    const dt = Math.min((timestamp - (lastFrame || timestamp)) / 1000, .05);
    lastFrame = timestamp;
    animationTime += dt;
    if (!gameOver) {
      updateWaves(dt);
      updateMold(dt);
      updateGardenEvents(dt);
      updateEnemies(dt);
      updateTowers(dt);
      updateProjectiles(dt);
      updateHud();
    }
    draw();
    requestAnimationFrame(frame);
  }

  canvas.addEventListener('click', (event) => {
    const rect = canvas.getBoundingClientRect();
    const x = Math.floor((event.clientX - rect.left) / rect.width * cells.cols);
    const y = Math.floor((event.clientY - rect.top) / rect.height * cells.rows);
    if (x < 0 || x >= cells.cols || y < 0 || y >= cells.rows) return;
    const tower = towers.find((plant) => plant.x === x && plant.y === y);
    if (tower && tower.infected && !gameOver) {
      towers.splice(towers.indexOf(tower), 1);
      const salvage = Math.floor(tower.plant.cost / 2);
      credits += salvage;
      for (const enemy of enemies) {
        if (enemy.kind === 'aphid' || enemy.kind === 'mold') rerouteEnemy(enemy);
      }
      setMessage('INFECTED FLOWER REMOVED', `The plant is gone. +${salvage} sunshine salvage; choose a plant and replant the empty patch.`);
      el.boardHint.textContent = 'INFECTED PLANT REMOVED · PATCH IS EMPTY';
      updateHud();
      draw();
      return;
    }
    if (!selected || gameOver) return;
    deployTower(x, y);
  });
  el.buildButton.addEventListener('click', selectTower);
  for (const option of el.towerOptions) {
    option.addEventListener('click', () => selectPlant(option.dataset.tower));
  }
  el.overlayBuild.addEventListener('click', selectTower);
  el.waveButton.addEventListener('click', startWave);
  el.autoStartToggle.addEventListener('change', () => {
    autoStartEnabled = el.autoStartToggle.checked;
    updateHud();
  });
  el.helpButton.addEventListener('click', () => el.helpDialog.showModal());
  el.helpClose.addEventListener('click', () => el.helpDialog.close());
  el.helpDialog.addEventListener('click', (event) => {
    if (event.target === el.helpDialog) el.helpDialog.close();
  });
  el.soundButton.addEventListener('click', () => {
    soundOn = !soundOn;
    el.soundButton.setAttribute('aria-pressed', String(soundOn));
    el.soundButton.innerHTML = `SOUND <span>${soundOn ? 'ON' : 'OFF'}</span>`;
    if (soundOn) playTone(520, .08, 'sine');
  });
  window.addEventListener('resize', resizeCanvas);
  resizeCanvas();
  updateHud();
  requestAnimationFrame(frame);
})();