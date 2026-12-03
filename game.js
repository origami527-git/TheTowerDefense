const landscapePath = [[0,2],[1,2],[2,2],[3,2],[3,3],[3,4],[3,5],[4,5],[5,5],[6,5],[7,5],[7,4],[7,3],[7,2],[8,2],[9,2],[10,2],[11,2]];
const courses = {
  landscape: {columns:12, rows:8, path:landscapePath, entrance:"西門", base:"東門"},
  portrait: {columns:8, rows:12, path:landscapePath.map(([x, y]) => [y, x]), entrance:"北門", base:"南門"}
};
let {columns, rows, path} = courses.landscape;
let cells = [];

function drawTerrain() {
  const terrain = document.getElementById("terrain");
  const size = 16;
  terrain.width = columns * size;
  terrain.height = rows * size;
  const context = terrain.getContext("2d");
  const road = new Set(path.map(([x, y]) => x + "," + y));
  const fill = (color, x, y, width, height) => {
    context.fillStyle = color;
    context.fillRect(x, y, width, height);
  };

  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < columns; x++) {
      const left = x * size;
      const top = y * size;
      fill((x + y) % 2 ? "#2e5140" : "#2a4b3b", left, top, size, size);
      for (let tuft = 0; tuft < 4; tuft++) {
        const px = left + 1 + (x * 7 + y * 3 + tuft * 11) % 13;
        const py = top + 2 + (x * 5 + y * 11 + tuft * 7) % 12;
        fill("#3c6349", px, py, 2, 1);
        fill("#487453", px + 1, py - 1, 1, 1);
      }
    }
  }

  for (const [color, inset] of [["#594638", 2], ["#b18a5d", 3]]) {
    for (const [x, y] of path) {
      const left = x * size;
      const top = y * size;
      const startX = x === 0 || road.has((x - 1) + "," + y) ? 0 : inset;
      const endX = x === columns - 1 || road.has((x + 1) + "," + y) ? size : size - inset;
      const startY = y === 0 || road.has(x + "," + (y - 1)) ? 0 : inset;
      const endY = y === rows - 1 || road.has(x + "," + (y + 1)) ? size : size - inset;
      const lane = size - 2 * inset;
      fill(color, left + startX, top + inset, endX - startX, lane);
      fill(color, left + inset, top + startY, lane, endY - startY);
    }
  }
  for (const [x, y] of path) {
    fill("#d0a776", x * size + 4 + (x * 3 + y) % 6, y * size + 5, 2, 1);
    fill("#99734f", x * size + 6 + (x + y) % 4, y * size + 10, 1, 1);
  }
}
const types = [
  { name:"連射塔", price:65, range:2.6, damage:11, delay:.43, color:"#a8e9b2", detail:"近距離・高連射" },
  { name:"狙撃塔", price:100, range:4.3, damage:53, delay:1.5, color:"#f9c982", detail:"長射程・高威力" },
  { name:"氷結塔", price:85, range:2.8, damage:8, delay:.72, color:"#90def4", detail:"合成で減速が強化", damageGrowth:1.45, slow:{percent:20, percentPerLevel:4, duration:.5, durationPerLevel:.08} },
  { name:"雷撃塔", price:110, range:2, damage:18, delay:.9, color:"#d5acff", detail:"最大3体に連鎖", chainRange:1.6 },
  { name:"毒塔", price:95, range:3.2, damage:3, delay:1, color:"#bde86d", detail:"3秒間、毒でHPを削る", poison:{damagePerSecond:8, duration:3} },
  { name:"大砲塔", price:200, range:2.4, damage:19, delay:2.1, color:"#edaa7b", detail:"敵を押し戻し、1秒停止", projectileSpeed:4, knockback:{normal:.65, heavy:.4, boss:.2, stopDuration:1, cooldown:.5} },
  { name:"破甲塔", price:120, range:3.1, damage:7, delay:1.5, color:"#f08b77", detail:"被ダメージ増加・3秒", sunder:{percent:20, percentPerLevel:2, duration:3} }
];
const startingGold = 180;
const maxTowerLevel = 10;
const mergeDamageMultiplier = 1.75;
const towerSpriteTypes = ["rapid", "sniper", "frost", "lightning", "poison", "cannon", "sunder"];
const towerSpriteLevels = [1, 1, 3, 3, 5, 5, 7, 7, 7, 10];
const waveReward = 14;
const saveKey = "suirei-defense-progress-v1";
const initialProgress = {crystals:0, power:0, armor:0, crystalRemainder:0, bestWave:0};
const progress = {...initialProgress};
const powerBonusPercent = 5;
const upgrades = [
  {id:"power", label:"基礎攻撃力", effect:"+" + powerBonusPercent + "% / Lv"},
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

function permanentCost(level) { return 12 + 6 * level; }
let mergeSource = null;
let draggedCell = null;
const get = id => document.getElementById(id);
const resourceDisplays = ["gold", "crystals"].map(id => {
  const original = get(id);
  const floating = get("floating-" + id);
  return {original, floating, value: floating.lastElementChild};
});
const floatingByStat = new Map(resourceDisplays.map(({original, floating}) => [original.parentElement, floating]));
const resourceVisibility = new IntersectionObserver(entries => {
  for (const entry of entries) {
    floatingByStat.get(entry.target).hidden = entry.isIntersecting;
  }
});
for (const stat of floatingByStat.keys()) resourceVisibility.observe(stat);

const boardZoom = get("board-zoom");
const boardViewport = get("board-viewport");

function setBoardZoom(enabled) {
  document.body.classList.toggle("board-zoomed", enabled);
  boardZoom.setAttribute("aria-pressed", enabled);
  boardZoom.setAttribute("aria-label", enabled ? "盤面の拡大を終了" : "盤面を拡大");
  boardZoom.firstElementChild.textContent = enabled ? "×" : "⛶";
  boardViewport.tabIndex = enabled ? 0 : -1;
  if (!enabled) boardViewport.scrollLeft = 0;
}

boardZoom.onclick = () => setBoardZoom(!document.body.classList.contains("board-zoomed"));
document.addEventListener("keydown", event => {
  if (event.key !== "Escape" || get("defeat").open || !document.body.classList.contains("board-zoomed")) return;
  setBoardZoom(false);
  boardZoom.focus();
});

const tiles = get("tiles");
const effects = get("effects");
const towerRange = get("tower-range");
const start = get("start");
const defeat = get("defeat");
const autoWaveButton = get("auto-wave");
const fastForwardButton = get("fast-forward");
let gameSpeed = 1;
fastForwardButton.onclick = () => {
  gameSpeed = gameSpeed === 1 ? 2 : 1;
  fastForwardButton.setAttribute("aria-pressed", gameSpeed === 2);
  fastForwardButton.firstElementChild.textContent = gameSpeed + "×";
};
let autoWave = false;
let nextWaveTimer;
let gold, life, wave, selected, phase, remaining, spawnIn, towers, enemies, shots;
let cannonballs = [];
let maxLife;
let defenseIncomeTime;

function note(message) { get("status").textContent = message; }

const damageRanking = get("damage-ranking");
const damageByType = new Map(types.map(type => {
  const row = document.createElement("li");
  const name = document.createElement("span");
  name.textContent = type.name;
  const value = document.createElement("strong");
  const gauge = document.createElement("div");
  gauge.className = "damage-gauge";
  gauge.setAttribute("aria-hidden", "true");
  const fill = document.createElement("span");
  fill.style.backgroundColor = type.color;
  gauge.append(fill);
  row.append(name, value, gauge);
  return [type, {total: 0, row, value, fill}];
}));
let damageRankingDirty = true;
const choices = types.map((type, index) => {
  const button = document.createElement("button");
  button.className = "pick";
  button.textContent = type.name;
  const detail = document.createElement("span");
  detail.textContent = type.price + " G";
  const description = document.createElement("span");
  description.className = "shop-description";
  description.textContent = " · " + type.detail;
  detail.append(description);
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

function resetDamageTotals() {
  for (const stats of damageByType.values()) {
    stats.total = 0;
  }
  damageRankingDirty = true;
}

function renderDamageRanking() {
  const placedTypes = new Set(towers.map(tower => tower.type));
  const ranked = [...damageByType]
    .filter(([type]) => placedTypes.has(type))
    .map(([, stats]) => stats)
    .sort((a, b) => b.total - a.total);
  const highest = ranked[0]?.total ?? 0;
  for (const [index, stats] of ranked.entries()) {
    stats.value.textContent = Math.round(stats.total).toLocaleString("ja-JP");
    stats.fill.style.width = (highest ? stats.total / highest * 100 : 0) + "%";
    const current = damageRanking.children[index];
    if (current !== stats.row) damageRanking.insertBefore(stats.row, current ?? null);
  }
  while (damageRanking.children.length > ranked.length) damageRanking.lastElementChild.remove();
  damageRanking.parentElement.hidden = ranked.length === 0;
  damageRankingDirty = false;
}

function dealDamage(enemy, type, damage) {
  if (enemy.sunder) damage *= 1 + enemy.sunder.percent / 100;
  const stats = damageByType.get(type);
  stats.total += Math.min(enemy.hp, damage);
  enemy.hp -= damage;
  damageRankingDirty = true;
}

function createCell(_, index) {
  const x = index % columns;
  const y = Math.floor(index / columns);
  const road = path.some(([px,py]) => px === x && py === y);
  const button = document.createElement("button");
  button.className = road ? "tile road" : "tile";
  button.setAttribute("aria-label", (y + 1) + "行 " + (x + 1) + "列" + (road ? " 道" : ""));
  const label = button.getAttribute("aria-label");
  const cell = {button, road, label, tower:null};
  function showTower(merged = false) {
    const tower = cell.tower;
    const sprite = document.createElement("img");
    sprite.className = "tower-sprite";
    if (merged) sprite.classList.add("merge-flash");
    sprite.alt = "";
    sprite.draggable = false;
    sprite.width = 36;
    sprite.height = 36;
    const spriteType = towerSpriteTypes[types.indexOf(tower.type)];
    sprite.dataset.type = spriteType;
    const spriteLevel = towerSpriteLevels[tower.level - 1];
    sprite.src = "towers/" + spriteType + "-lv" + spriteLevel + ".png";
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
        if (mergeSource) selectMergeSource(cell);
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
    damageRankingDirty = true;
    button.classList.add("built");
    button.draggable = true;
    button.style.setProperty("--tower", type.color);
    showTower();
    refresh();
    note(type.name + "を建設しました。");
  };
  tiles.append(button);
  return cell;
}

const courseSelect = get("course");
let currentCourse = "landscape";

function loadCourse(id) {
  const course = courses[id];
  ({columns, rows, path} = course);
  currentCourse = id;
  courseSelect.value = id;
  const board = get("board");
  board.dataset.course = id;
  board.style.setProperty("--columns", columns);
  board.style.setProperty("--rows", rows);
  get("entrance-label").textContent = course.entrance + " · 敵の入口";
  get("base-label").textContent = course.base + " · 防衛基地";
  boardViewport.scrollLeft = 0;
  boardViewport.scrollTop = 0;
  tiles.replaceChildren();
  cells = Array.from({length:columns * rows}, createCell);
  drawTerrain();
  reset();
}

courseSelect.onchange = () => {
  const id = courseSelect.value;
  if (id === currentCourse) return;
  if ((wave > 0 || towers.length > 0) && !window.confirm("コースを変更すると、現在の挑戦は終了します。変更しますか？")) {
    courseSelect.value = currentCourse;
    return;
  }
  loadCourse(id);
};

function selectMergeSource(cell) {
  mergeSource?.button.classList.remove("merge-source");
  mergeSource = cell;
  cell?.button.classList.add("merge-source");
  const tower = cell?.tower;
  towerRange.hidden = !tower;
  if (!tower) return;
  const diameter = tower.type.range * 2;
  towerRange.style.left = ((tower.x + .5) / columns * 100) + "%";
  towerRange.style.top = ((tower.y + .5) / rows * 100) + "%";
  towerRange.style.width = (diameter / columns * 100) + "%";
  towerRange.style.height = (diameter / rows * 100) + "%";
  towerRange.style.setProperty("--range-color", tower.type.color);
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
  target.showTower(true);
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
  const balances = [gold + " G", progress.crystals + " C"];
  for (const [index, {original, value}] of resourceDisplays.entries()) {
    original.textContent = balances[index];
    value.textContent = balances[index];
  }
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
  get("life").textContent = life;
  get("best-wave").textContent = progress.bestWave || "—";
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
  resetDamageTotals();
  if (defeat.open) defeat.close();
  clearTimeout(nextWaveTimer);
  nextWaveTimer = undefined;
  selectMergeSource(null);
  draggedCell = null;
  gold = startingGold;
  defenseIncomeTime = 0;
  maxLife = 15 + progress.armor * 2;
  life = maxLife;
  attackMultiplier = 1 + progress.power * powerBonusPercent / 100;
  wave = 0;
  selected = 0;
  phase = "ready";
  towers = [];
  enemies = [];
  shots = [];
  cannonballs = [];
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
get("retry").onclick = reset;
get("reset-all").onclick = () => {
  if (!window.confirm("最高ウェーブ、クリスタル、永続強化をすべて消去します。元に戻せません。初期化しますか？")) return;
  try {
    localStorage.removeItem(saveKey);
  } catch {
    note("保存データを削除できなかったため、初期化を中止しました。");
    return;
  }
  storageAvailable = true;
  Object.assign(progress, initialProgress);
  if (autoWave) autoWaveButton.onclick();
  reset();
  note("全データを初期化しました。");
};

function spawn() {
  const boss = remaining === 1;
  const heavy = wave >= 3 && remaining % 4 === 0;
  const fast = !heavy && wave >= 2 && remaining % 3 === 0;
  const baseHp = 45 + 11.6 * (wave - 1) + Math.max(0, wave - 10) ** 1.65;
  const hp = baseHp * (boss ? 6 : heavy ? 2.2 : fast ? .72 : 1);
  const el = document.createElement("div");
  el.className = boss ? "actor boss" : heavy ? "actor heavy" : fast ? "actor fast" : "actor";
  const sprite = document.createElement("img");
  const variant = boss ? "boss" : heavy ? "heavy" : fast ? "fast" : "normal";
  sprite.className = "enemy-sprite";
  sprite.src = "enemies/" + variant + "-idle.png";
  sprite.alt = "";
  const body = document.createElement("div");
  body.className = "enemy-body";
  body.style.setProperty("--walk-sheet", 'url("enemies/' + variant + '-walk.png")');
  body.append(sprite);
  el.append(body);
  el.append(document.createElement("i"));
  effects.append(el);
  const [x, y] = path[0];
  enemies.push({el, boss, heavy, hp, maxHp:hp, speed:boss ? .72 : heavy ? .85 : fast ? 2.45 : 1.48, slow:0, progress:0, x, y, reward:heavy ? 7 : 4});
  if (boss) note("第" + wave + "ウェーブのボスが出現しました。");
}

function beam(source, enemy, type) {
  const el = document.createElement("div");
  el.className = type.chainRange ? "shot lightning-shot" : "shot";
  const dx = enemy.x - source.x;
  const dy = enemy.y - source.y;
  el.style.left = ((source.x + .5) / columns * 100) + "%";
  el.style.top = ((source.y + .5) / rows * 100) + "%";
  el.style.width = (Math.hypot(dx,dy) / columns * 100) + "%";
  el.style.transform = "rotate(" + Math.atan2(dy,dx) + "rad)";
  el.style.setProperty("--beam", type.color);
  effects.append(el);
  shots.push({el, time:type.chainRange ? .2 : .11});
}

function positionCannonEffect(el, x, y) {
  el.style.left = ((x + .5) / columns * 100) + "%";
  el.style.top = ((y + .5) / rows * 100) + "%";
}

function fireCannon(tower, target, damage) {
  const el = document.createElement("div");
  el.className = "cannonball";
  positionCannonEffect(el, tower.x, tower.y);
  effects.append(el);
  cannonballs.push({el, x:tower.x, y:tower.y, type:tower.type, target, damage});
}

function updateCannonballs(dt) {
  cannonballs = cannonballs.filter(ball => {
    const {el, target, type, damage} = ball;
    if (phase !== "running" || target.hp <= 0) {
      el.remove();
      return false;
    }
    const dx = target.x - ball.x;
    const dy = target.y - ball.y;
    const distance = Math.hypot(dx, dy);
    const travel = type.projectileSpeed * dt;
    if (distance > travel) {
      ball.x += dx * travel / distance;
      ball.y += dy * travel / distance;
      positionCannonEffect(el, ball.x, ball.y);
      return true;
    }
    el.className = "cannon-impact";
    positionCannonEffect(el, target.x, target.y);
    shots.push({el, time:.15});
    dealDamage(target, type, damage);
    if (target.hp > 0) pushEnemy(target, type.knockback);
    return false;
  });
}

function burstBoss(enemy) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const burst = document.createElement("div");
  burst.className = "boss-burst";
  burst.style.left = enemy.el.style.left;
  burst.style.top = enemy.el.style.top;
  for (let index = 0; index < 10; index++) {
    const fragment = document.createElement("span");
    fragment.style.setProperty("--angle", index * 36 + "deg");
    burst.append(fragment);
  }
  burst.addEventListener("animationend", () => burst.remove(), {once: true});
  effects.append(burst);
}

function chainLightning(first, type, damage) {
  const hit = new Set([first]);
  let previous = first;
  let chainDamage = damage;
  while (hit.size < 3) {
    let nearest;
    let nearestDistance = Infinity;
    for (const enemy of enemies) {
      if (enemy.hp <= 0 || hit.has(enemy)) continue;
      const distance = Math.hypot(enemy.x - previous.x, enemy.y - previous.y);
      if (distance <= type.chainRange && distance < nearestDistance) {
        nearest = enemy;
        nearestDistance = distance;
      }
    }
    if (!nearest) break;
    chainDamage *= .6;
    dealDamage(nearest, type, chainDamage);
    beam(previous, nearest, type);
    hit.add(nearest);
    previous = nearest;
  }
}

function positionEnemy(enemy) {
  const step = Math.min(path.length - 2, Math.floor(enemy.progress));
  const fraction = enemy.progress - step;
  const [x, y] = path[step];
  const [nextX, nextY] = path[step + 1];
  enemy.x = x + (nextX - x) * fraction;
  enemy.y = y + (nextY - y) * fraction;
  enemy.el.style.setProperty("--facing", nextX < x ? -1 : 1);
  enemy.el.style.setProperty("--lean", (nextY - y) * 7 + "deg");
  const walking = enemy.baseAttackTime === undefined && !(enemy.stoppedFor > 0);
  const walkFrame = Math.floor(enemy.progress * (enemy.speed > 2 ? 10 : 8)) % 4;
  enemy.el.dataset.walk = walking ? walkFrame : "";
  enemy.el.style.left = ((enemy.x + .5) / columns * 100) + "%";
  enemy.el.style.top = ((enemy.y + .5) / rows * 100) + "%";
  enemy.el.classList.toggle("chilled", enemy.slow > 0 && walking);
}

function pushEnemy(enemy, knockback) {
  if (enemy.knockbackLockout > 0) return;
  const distance = enemy.boss ? knockback.boss : enemy.heavy ? knockback.heavy : knockback.normal;
  enemy.progress = Math.max(0, enemy.progress - distance);
  enemy.baseAttackTime = undefined;
  enemy.stoppedFor = enemy.boss ? 0 : knockback.stopDuration;
  enemy.knockbackLockout = enemy.stoppedFor + knockback.cooldown;
  positionEnemy(enemy);
}

function update(dt) {
  shots = shots.filter(shot => {
    shot.time -= dt;
    if (shot.time > 0) return true;
    shot.el.remove();
    return false;
  });
  updateCannonballs(dt);
  if (phase !== "running") return;
  let changed = false;
  defenseIncomeTime += dt;
  const defenseIncome = Math.floor(defenseIncomeTime + 1e-9);
  if (defenseIncome > 0) {
    defenseIncomeTime = Math.max(0, defenseIncomeTime - defenseIncome);
    gold += defenseIncome;
    changed = true;
  }
  spawnIn -= dt;
  if (remaining > 0 && spawnIn <= 0) {
    spawn();
    remaining--;
    spawnIn = .72;
  }
  for (const enemy of enemies) {
    if (enemy.hp <= 0) continue;
    if (enemy.poison) {
      const poison = enemy.poison;
      const elapsed = Math.min(dt, poison.remaining);
      dealDamage(enemy, poison.type, poison.damagePerSecond * elapsed);
      poison.remaining -= elapsed;
      if (poison.remaining <= 0) {
        enemy.poison = undefined;
        enemy.el.classList.remove("poisoned");
      }
      if (enemy.hp <= 0) continue;
    }
    if (enemy.sunder) {
      enemy.sunder.remaining -= dt;
      if (enemy.sunder.remaining <= 0) {
        enemy.sunder = undefined;
        enemy.el.classList.remove("sundered");
      }
    }
    if (enemy.knockbackLockout > 0) enemy.knockbackLockout = Math.max(0, enemy.knockbackLockout - dt);
    if (enemy.baseAttackTime !== undefined) {
      enemy.baseAttackTime += dt;
      enemy.slow = Math.max(0, enemy.slow - dt);
      continue;
    }
    const stoppedTime = Math.min(dt, enemy.stoppedFor ?? 0);
    enemy.stoppedFor = Math.max(0, (enemy.stoppedFor ?? 0) - stoppedTime);
    enemy.slow -= stoppedTime;
    const movingTime = dt - stoppedTime;
    const speed = enemy.speed * (enemy.slow > 0 ? 1 - enemy.slowPercent / 100 : 1);
    const lastStep = path.length - 1;
    const timeToBase = (lastStep - enemy.progress) / speed;
    enemy.slow -= movingTime;
    if (movingTime >= timeToBase) {
      enemy.progress = lastStep;
      enemy.baseAttackTime = movingTime - timeToBase;
    } else {
      enemy.progress += movingTime * speed;
    }
    positionEnemy(enemy);
  }
  for (const tower of towers) {
    tower.cooldown = Math.max(0, tower.cooldown - dt);
    if (tower.cooldown > 0) continue;
    const {type} = tower;
    let target;
    let freshTarget;
    for (const enemy of enemies) {
      if (enemy.hp <= 0 || Math.hypot(enemy.x-tower.x, enemy.y-tower.y) > type.range) continue;
      if (!target || enemy.progress > target.progress) target = enemy;
      const needsEffect = (type.poison && !enemy.poison) || (type.sunder && !enemy.sunder);
      if (needsEffect && (!freshTarget || enemy.progress > freshTarget.progress)) {
        freshTarget = enemy;
      }
    }
    target = freshTarget ?? target;
    if (!target) continue;
    tower.cooldown = type.delay;
    const levelsGained = tower.level - 1;
    const damageGrowth = type.damageGrowth ?? mergeDamageMultiplier;
    const damage = type.damage * attackMultiplier * damageGrowth ** levelsGained;
    if (type.projectileSpeed) {
      fireCannon(tower, target, damage);
      continue;
    }
    dealDamage(target, type, damage);
    if (type.slow && target.baseAttackTime === undefined) {
      const slowPercent = type.slow.percent + type.slow.percentPerLevel * levelsGained;
      if (target.slow <= 0 || slowPercent >= target.slowPercent) {
        target.slowPercent = slowPercent;
        target.slow = type.slow.duration + type.slow.durationPerLevel * levelsGained;
        target.el.classList.add("chilled");
      }
    }
    if (type.poison && target.hp > 0) {
      const damagePerSecond = type.poison.damagePerSecond * attackMultiplier * damageGrowth ** levelsGained;
      if (!target.poison || damagePerSecond >= target.poison.damagePerSecond) {
        target.poison = {type, damagePerSecond, remaining:type.poison.duration};
        target.el.classList.add("poisoned");
      }
    }
    if (type.sunder && target.hp > 0) {
      const percent = type.sunder.percent + type.sunder.percentPerLevel * levelsGained;
      if (!target.sunder || percent >= target.sunder.percent) {
        target.sunder = {percent, remaining:type.sunder.duration};
        target.el.classList.add("sundered");
      }
    }
    beam(tower, target, type);
    if (type.chainRange) chainLightning(target, type, damage);
  }
  let kills = 0;
  enemies = enemies.filter(enemy => {
    if (enemy.hp > 0) {
      const hits = Math.floor((enemy.baseAttackTime ?? 0) + 1e-9);
      if (hits > 0) {
        enemy.baseAttackTime = Math.max(0, enemy.baseAttackTime - hits);
        life = Math.max(0, life - hits * (enemy.boss ? 3 : 1));
        changed = true;
      }
      enemy.el.style.setProperty("--hp", (enemy.hp / enemy.maxHp * 100) + "%");
      return true;
    }
    gold += enemy.reward;
    kills++;
    if (enemy.boss) burstBoss(enemy);
    enemy.el.remove();
    changed = true;
    return false;
  });
  if (kills) {
    const credit = progress.crystalRemainder + kills;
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
    get("defeat-wave").textContent = wave;
    get("defeat-best").textContent = progress.bestWave || "—";
    defeat.showModal();
    changed = true;
  } else if (!remaining && !enemies.length) {
    phase = "ready";
    const recovered = life < maxLife;
    life = Math.min(maxLife, life + 1);
    gold += waveReward;
    if (wave > progress.bestWave) {
      progress.bestWave = wave;
      saveProgress();
    }
    const rewardMessage = "ウェーブ突破。防衛報酬 " + waveReward + " G を獲得しました。" +
      (recovered ? " 基地HPが1回復しました。" : "");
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

loadCourse(currentCourse);
let previous;
function frame(now) {
  if (previous !== undefined) {
    const dt = Math.min(.05, (now - previous) / 1000);
    for (let step = 0; step < gameSpeed; step++) update(dt);
  }
  previous = now;
  if (damageRankingDirty) renderDamageRanking();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
