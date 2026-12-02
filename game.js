const path = [[0,2],[1,2],[2,2],[3,2],[3,3],[3,4],[3,5],[4,5],[5,5],[6,5],[7,5],[7,4],[7,3],[7,2],[8,2],[9,2],[10,2],[11,2]];
const types = [
  { name:"連射塔", price:65, range:2.6, damage:14, delay:.43, color:"#a8e9b2", detail:"近距離・高連射" },
  { name:"狙撃塔", price:100, range:4.3, damage:58, delay:1.25, color:"#f9c982", detail:"長射程・高威力" },
  { name:"氷結塔", price:85, range:2.8, damage:9, delay:.72, color:"#90def4", detail:"敵を一時減速" }
];
const startingGold = 180;
const maxTowerLevel = 10;
const towerSpriteColumns = [0, 0, 1, 1, 2, 2, 3, 3, 3, 4];
const waveReward = 18;
const saveKey = "suirei-defense-progress-v1";
const progress = {crystals:0, power:0, armor:0, crystalRemainder:0};
const upgrades = [
  {id:"power", label:"基礎攻撃力", effect:"+10% / Lv"},
  {id:"armor", label:"基地耐久", effect:"+2 / Lv"}
];
let storageAvailable = true;
let attackMultiplier;
try {
  const saved = JSON.parse(localStorage.getItem(saveKey));
  for (const key of Object.keys(progress)) {
    if (Number.isSafeInteger(saved?.[key]) && saved[key] >= 0) progress[key] = saved[key];
  }
  progress.crystalRemainder %= 5;
} catch (error) {
  storageAvailable = error instanceof SyntaxError;
}

function saveProgress() {
  try {
    localStorage.setItem(saveKey, JSON.stringify(progress));
    storageAvailable = true;
  } catch {
    storageAvailable = false;
  }
}

function permanentCost(level) { return 10 + 5 * level; }
let mergeSource = null;
let draggedCell = null;
const get = id => document.getElementById(id);
const tiles = get("tiles");
const effects = get("effects");
const start = get("start");
const autoWaveButton = get("auto-wave");
let autoWave = false;
let nextWaveTimer;
let gold, life, wave, selected, phase, remaining, spawnIn, towers, enemies, shots;

function note(message) { get("status").textContent = message; }

const choices = types.map((type, index) => {
  const button = document.createElement("button");
  button.className = "pick";
  button.textContent = type.name;
  const detail = document.createElement("span");
  detail.textContent = type.price + " G · " + type.detail;
  button.append(detail);
  button.onclick = () => {
    selected = index;
    selectMergeSource(null);
    refresh();
    note(type.name + "を配置するマスを選んでください。");
  };
  get("shop").append(button);
  return button;
});

const cells = Array.from({length:96}, (_, index) => {
  const x = index % 12;
  const y = Math.floor(index / 12);
  const road = path.some(([px,py]) => px === x && py === y);
  const button = document.createElement("button");
  button.className = "tile" + ((x + y) % 2 ? " shade" : "") + (road ? " road" : "");
  button.setAttribute("aria-label", (y + 1) + "行 " + (x + 1) + "列" + (road ? " 道" : ""));
  const label = button.getAttribute("aria-label");
  const cell = {button, road, label, tower:null};
  function showTower() {
    const tower = cell.tower;
    const sprite = document.createElement("span");
    sprite.className = "tower-sprite";
    sprite.setAttribute("aria-hidden", "true");
    // CSS background positions step across 5 columns and 3 rows.
    sprite.style.backgroundPosition = (towerSpriteColumns[tower.level - 1] * 25) + "% " +
      (types.indexOf(tower.type) * 50) + "%";
    const level = document.createElement("span");
    level.className = "tower-level";
    level.textContent = tower.level;
    button.dataset.level = tower.level;
    button.replaceChildren(sprite, level);
    button.title = tower.type.name + " Lv." + tower.level;
    button.setAttribute("aria-label", label + " " + button.title);
  }
  cell.showTower = showTower;
  button.ondragstart = event => {
    if (!cell.tower || phase === "lost") {
      event.preventDefault();
      return;
    }
    draggedCell = cell;
    selectMergeSource(cell);
    event.dataTransfer.setData("text/plain", label);
    event.dataTransfer.effectAllowed = "move";
  };
  button.ondragover = event => {
    if (!draggedCell || draggedCell === cell) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = canMerge(draggedCell, cell) ? "move" : "none";
  };
  button.ondrop = event => {
    event.preventDefault();
    if (draggedCell) mergeTowers(draggedCell, cell);
  };
  button.ondragend = () => {
    draggedCell = null;
    selectMergeSource(null);
  };
  button.onclick = () => {
    if (cell.tower) {
      if (mergeSource && mergeSource !== cell) {
        mergeTowers(mergeSource, cell);
      } else if (mergeSource === cell) {
        selectMergeSource(null);
        note("合成の選択を解除しました。");
      } else {
        selectMergeSource(cell);
        note("同じ種類・同じレベルのタワーを選んでください。");
      }
      return;
    }
    selectMergeSource(null);
    const type = types[selected];
    if (gold < type.price) {
      note("資金が足りません。");
      return;
    }
    gold -= type.price;
    cell.tower = {x,y,type,cooldown:0,level:1};
    towers.push(cell.tower);
    button.classList.add("built");
    button.draggable = true;
    button.style.setProperty("--tower", type.color);
    showTower();
    refresh();
    note(type.name + "を建設しました。");
  };
  tiles.append(button);
  return cell;
});

function selectMergeSource(cell) {
  mergeSource?.button.classList.remove("merge-source");
  mergeSource = cell;
  cell?.button.classList.add("merge-source");
}

function canMerge(source, target) {
  return phase !== "lost" && source !== target && source.tower && target.tower &&
    source.tower.type === target.tower.type && source.tower.level === target.tower.level &&
    target.tower.level < maxTowerLevel;
}

function clearTower(cell) {
  cell.tower = null;
  const {button, label} = cell;
  button.draggable = false;
  button.classList.remove("built");
  delete button.dataset.level;
  button.style.removeProperty("--tower");
  button.removeAttribute("title");
  button.textContent = "";
  button.setAttribute("aria-label", label);
}

function mergeTowers(source, target) {
  if (source.tower?.level === maxTowerLevel && target.tower?.level === maxTowerLevel &&
      source.tower.type === target.tower.type) {
    note("Lv." + maxTowerLevel + " がタワーの最大レベルです。");
    selectMergeSource(null);
    return;
  }
  if (!canMerge(source, target)) {
    note("同じ種類・同じレベルのタワーを合成できます。");
    return;
  }
  towers = towers.filter(tower => tower !== source.tower);
  clearTower(source);
  target.tower.level++;
  target.showTower();
  selectMergeSource(null);
  note(target.tower.type.name + "を Lv." + target.tower.level + " に強化しました。");
}

for (const {id, label} of upgrades) {
  get(id).onclick = () => {
    const cost = permanentCost(progress[id]);
    if (progress.crystals < cost) return;
    progress.crystals -= cost;
    progress[id]++;
    saveProgress();
    refresh();
    note(label + "を強化しました。次の挑戦から有効です。");
  };
}

function refresh() {
  get("crystals").textContent = progress.crystals + " C";
  get("save-warning").hidden = storageAvailable;
  for (const {id, label, effect} of upgrades) {
    const button = get(id);
    const cost = permanentCost(progress[id]);
    button.textContent = label + " Lv." + progress[id];
    const description = document.createElement("span");
    description.textContent = effect + " · " + cost + " C";
    button.append(description);
    button.disabled = progress.crystals < cost;
  }
  get("gold").textContent = gold + " G";
  get("life").textContent = life;
  get("wave").textContent = wave + " / ∞";
  start.disabled = phase !== "ready";
  start.textContent = phase === "running" ? "防衛中" : "ウェーブ開始";
  for (const [index, choice] of choices.entries()) {
    choice.setAttribute("aria-pressed", index === selected);
    choice.disabled = phase === "lost";
  }
  for (const {button, road} of cells) {
    button.disabled = road || phase === "lost";
  }
}

function reset() {
  clearTimeout(nextWaveTimer);
  nextWaveTimer = undefined;
  selectMergeSource(null);
  draggedCell = null;
  gold = startingGold;
  life = 15 + progress.armor * 2;
  attackMultiplier = 1 + progress.power * .1;
  wave = 0;
  selected = 0;
  phase = "ready";
  towers = [];
  enemies = [];
  shots = [];
  effects.replaceChildren();
  for (const cell of cells) clearTower(cell);
  refresh();
  note("タワーを配置して、第1ウェーブを始めましょう。");
}

function startWave() {
  if (phase !== "ready") return;
  clearTimeout(nextWaveTimer);
  nextWaveTimer = undefined;
  wave++;
  remaining = Math.min(28, 5 + wave);
  spawnIn = 0;
  phase = "running";
  refresh();
  note("第" + wave + "ウェーブの敵が接近中。");
}
start.onclick = startWave;
autoWaveButton.onclick = () => {
  autoWave = !autoWave;
  autoWaveButton.setAttribute("aria-pressed", autoWave);
  autoWaveButton.firstElementChild.textContent = autoWave ? "オン" : "オフ";
  if (!autoWave && nextWaveTimer !== undefined) {
    clearTimeout(nextWaveTimer);
    nextWaveTimer = undefined;
    note("自動開始をキャンセルしました。");
  }
};
get("reset").onclick = reset;

function spawn() {
  const heavy = wave >= 3 && remaining % 4 === 0;
  const fast = !heavy && wave >= 2 && remaining % 3 === 0;
  const hp = (34 + 11 * wave + Math.max(0, wave - 10) ** 1.65) * (heavy ? 2.2 : fast ? .72 : 1);
  const el = document.createElement("div");
  el.className = "actor";
  el.style.setProperty("--enemy", heavy ? "#c693ec" : fast ? "#ffc970" : "#f48271");
  el.append(document.createElement("i"));
  effects.append(el);
  enemies.push({el, hp, maxHp:hp, speed:heavy ? .85 : fast ? 2.45 : 1.48, slow:0, progress:0, x:0, y:2, reward:heavy ? 9 : 6});
}

function beam(tower, enemy) {
  const el = document.createElement("div");
  el.className = "shot";
  const dx = enemy.x - tower.x;
  const dy = enemy.y - tower.y;
  el.style.left = ((tower.x + .5) / 12 * 100) + "%";
  el.style.top = ((tower.y + .5) / 8 * 100) + "%";
  el.style.width = (Math.hypot(dx,dy) / 12 * 100) + "%";
  el.style.transform = "rotate(" + Math.atan2(dy,dx) + "rad)";
  el.style.setProperty("--beam", tower.type.color);
  effects.append(el);
  shots.push({el, time:.11});
}

function update(dt) {
  shots = shots.filter(shot => {
    shot.time -= dt;
    if (shot.time > 0) return true;
    shot.el.remove();
    return false;
  });
  if (phase !== "running") return;
  spawnIn -= dt;
  if (remaining > 0 && spawnIn <= 0) {
    spawn();
    remaining--;
    spawnIn = .72;
  }
  let changed = false;
  for (const enemy of enemies) {
    enemy.progress += dt * enemy.speed * (enemy.slow > 0 ? .52 : 1);
    enemy.slow -= dt;
    const step = Math.floor(enemy.progress);
    if (step >= path.length - 1) {
      enemy.escaped = true;
      life = Math.max(0, life - 1);
      changed = true;
      continue;
    }
    const [x,y] = path[step];
    const [nx,ny] = path[step + 1];
    const fraction = enemy.progress - step;
    enemy.x = x + (nx-x) * fraction;
    enemy.y = y + (ny-y) * fraction;
    enemy.el.style.left = ((enemy.x + .5) / 12 * 100) + "%";
    enemy.el.style.top = ((enemy.y + .5) / 8 * 100) + "%";
  }
  for (const tower of towers) {
    tower.cooldown = Math.max(0, tower.cooldown - dt);
    if (tower.cooldown > 0) continue;
    const {type} = tower;
    let target;
    for (const enemy of enemies) {
      if (enemy.escaped || enemy.hp <= 0 || Math.hypot(enemy.x-tower.x, enemy.y-tower.y) > type.range) continue;
      if (!target || enemy.progress > target.progress) target = enemy;
    }
    if (!target) continue;
    tower.cooldown = type.delay;
    target.hp -= type.damage * attackMultiplier * (1 + .35 * (tower.level - 1));
    if (type === types[2]) target.slow = 1.05;
    beam(tower, target);
  }
  let kills = 0;
  enemies = enemies.filter(enemy => {
    if (!enemy.escaped && enemy.hp > 0) {
      enemy.el.style.setProperty("--hp", (enemy.hp / enemy.maxHp * 100) + "%");
      return true;
    }
    if (!enemy.escaped) {
      gold += enemy.reward;
      kills++;
    }
    enemy.el.remove();
    changed = true;
    return false;
  });
  if (kills) {
    const credit = progress.crystalRemainder + kills * 4;
    progress.crystals += Math.floor(credit / 5);
    progress.crystalRemainder = credit % 5;
    saveProgress();
  }
  if (life === 0) {
    selectMergeSource(null);
    gold = startingGold;
    for (const enemy of enemies) enemy.el.remove();
    enemies = [];
    phase = "lost";
    note("基地が陥落しました。ゴールドが初期値に戻りました。リセットで再挑戦できます。");
    changed = true;
  } else if (!remaining && !enemies.length) {
    phase = "ready";
    gold += waveReward;
    const rewardMessage = "ウェーブ突破。防衛報酬 " + waveReward + " G を獲得しました。";
    if (autoWave) {
      note(rewardMessage + " 2秒後に次のウェーブを開始します。");
      nextWaveTimer = setTimeout(startWave, 2000);
    } else {
      note(rewardMessage);
    }
    changed = true;
  }
  if (changed) refresh();
}

reset();
let previous;
function frame(now) {
  if (previous !== undefined) update(Math.min(.05, (now - previous) / 1000));
  previous = now;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
