const landscapePath = [[0,2],[1,2],[2,2],[3,2],[3,3],[3,4],[3,5],[4,5],[5,5],[6,5],[7,5],[7,4],[7,3],[7,2],[8,2],[9,2],[10,2],[11,2]];
const ravinePath = [
  [0,2],[1,2],[2,2],[3,2],[4,2],[5,2],
  [5,3],[5,4],[5,5],[5,6],[6,6],[7,6],[8,6],[9,6],[10,6],
  [10,5],[10,4],[10,3],[9,3],[8,3],[8,2],[8,1],
  [9,1],[10,1],[11,1],[12,1],[13,1]
];
const courses = {
  volcano: {
    columns:14, rows:8, entrance:"火口", base:"東の砦",
    path:[
      [0,1],[1,1],[2,1],[2,2],[2,3],[2,4],[2,5],[2,6],
      [3,6],[4,6],[5,6],[5,5],[5,4],[5,3],[5,2],[5,1],
      [6,1],[7,1],[8,1],[8,2],[8,3],[8,4],[8,5],[8,6],
      [9,6],[10,6],[11,6],[11,5],[11,4],[11,3],[12,3],[13,3]
    ],
    vents:[4,16,25], hpMultiplier:9, clearCrystalMultiplier:2, recordKey:"bestWaveVolcano",
    terrain:["#392832","#322231","#683634","#e97438","#471d25","#a55a42","#ed9854","#743c39"]
  },
  landscape: {columns:12, rows:8, path:landscapePath, entrance:"西門", base:"東門"},
  portrait: {columns:8, rows:12, path:landscapePath.map(([x, y]) => [y, x]), entrance:"北門", base:"南門"},
  ravine: {
    columns:14, rows:8, path:ravinePath, entrance:"西の坑口", base:"東の砦",
    hpMultiplier:3, recordKey:"bestWaveRavine",
    terrain:["#343753", "#2c3048", "#454c70", "#6d7094", "#343047", "#797288", "#a39ab6", "#575371"]
  }
};
// Only choose a default on page load, so rotating never resets a run.
const phoneLayout = window.matchMedia("(pointer: coarse)").matches &&
  Math.min(window.innerWidth, window.innerHeight) <= 600;
const lastMapKey = "tower-defense-last-map";
function initialCourse() {
  try {
    const saved = localStorage.getItem(lastMapKey);
    if (saved === "ravine" || saved === "volcano") return saved;
  } catch {
    // Use the device default when browser storage is unavailable.
  }
  return phoneLayout ? "portrait" : "landscape";
}
let currentCourse = initialCourse();
let {columns, rows, path} = courses[currentCourse];
let cells = [];

function drawTerrain(colors = ["#2e5140", "#2a4b3b", "#3c6349", "#487453", "#594638", "#b18a5d", "#d0a776", "#99734f"]) {
  const [groundLight, groundDark, fleck, fleckLight, roadEdge, roadFill, roadLight, roadDark] = colors;
  const terrain = document.getElementById("terrain");
  const size = 32;
  terrain.width = columns * size;
  terrain.height = rows * size;
  const ctx = terrain.getContext("2d");
  function fill(color, x, y, w, h) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  }

  let seed = columns * 137 + rows;
  function randomInt(limit) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return Math.floor(seed / 4294967296 * limit);
  }
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < columns; x++) {
      const left = x * size, top = y * size;
      fill((x + y) % 2 ? groundLight : groundDark, left, top, size, size);
      for (let i = 0; i < 6; i++) {
        const px = left + 2 + randomInt(26), py = top + 3 + randomInt(27);
        fill(fleck, px, py, 2 + randomInt(2), 1);
        if (i >= 2) continue;
        if (currentCourse === "ravine") {
          fill(fleck, px, py - 1, 4, 2);
          fill(fleckLight, px + 1, py - 2, 2, 1);
        } else {
          fill(fleckLight, px + 1, py - 2, 1, 2);
          fill(fleck, px + 3, py - 1, 1, 1);
        }
      }
    }
  }

  // Stamp overlapping squares along each segment for crisp, connected corners.
  const vertical = currentCourse === "portrait";
  const route = path.map(([x, y]) => [(x + .5) * size, (y + .5) * size]);
  route.unshift(vertical ? [route[0][0], 0] : [0, route[0][1]]);
  const last = route[route.length - 1];
  route.push(vertical ? [last[0], terrain.height] : [terrain.width, last[1]]);
  for (const [radius, color] of [[12, roadEdge], [11, roadDark], [10, roadFill]]) {
    for (let i = 1; i < route.length; i++) {
      const [x, y] = route[i - 1], [u, v] = route[i];
      fill(color, Math.min(x, u) - radius, Math.min(y, v) - radius,
        Math.abs(u - x) + radius * 2, Math.abs(v - y) + radius * 2);
    }
  }
  // Scattered stone edges leave most of the road quiet behind enemies.
  for (const [x, y] of path) {
    for (let i = 0; i < 3; i++) {
      const px = x * size + 7 + randomInt(13), py = y * size + 8 + i * 6;
      const w = 3 + randomInt(4);
      fill(roadLight, px, py, w - 1, 1);
      fill(roadDark, px + 1, py + 3, w, 1);
      fill(roadDark, px + w, py + 1, 1, 2);
    }
  }
  for (const step of courses[currentCourse].vents ?? []) {
    const [x, y] = path[step];
    drawVent(fill, x * size + 5, y * size + 8);
  }
}

function drawVent(fill, left, top) {
  const palette = {
    X:"#211823", s:"#473040", r:"#76505a", h:"#bd8172",
    R:"#bd241e", o:"#ff5919", y:"#ffb624", w:"#fff5a1"
  };
  const pixels = [
    "........XXXXX.........",
    ".....XXXhhrrsXXXX.....",
    "...XXhrrssXXsrhrrX....",
    "..XhrsXXXRRRXXsssrXX..",
    ".XrsXXRRoooooRRXXshrX.",
    ".XsXRoooyyyooooRRXsrsX",
    "XrXRoyyywwwyyooyooRXsX",
    "XsXRoywwyyyyywwyyoRXsX",
    "XsXRooyyooooyyyooRXsrX",
    ".XrsXRoooRRooooRXshrsX",
    ".XshrXXRRooRRXXrssssX.",
    "..XssrrXXRXXshhrsXXsX.",
    "...XXsssrXosrrssXsXX..",
    ".....XXXssRXssXXX.....",
    "........XXXXX........."
  ];
  pixels.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      if (row[x] !== ".") fill(palette[row[x]], left + x, top + y, 1, 1);
    }
  });
}
const types = [
  { name:"連射塔", price:65, range:2.5, damage:11, delay:.42, color:"#a8e9b2", detail:"近距離・高連射" },
  { name:"狙撃塔", price:100, range:4.3, damage:53, delay:1.9, color:"#f9c982", detail:"長射程・高威力" },
  { name:"氷結塔", price:85, range:2.8, damage:8, delay:.72, color:"#90def4", detail:"減速", damageGrowth:1.45, slow:{percent:20, percentPerLevel:4, duration:.5, durationPerLevel:.08} },
  { name:"雷撃塔", price:110, range:2.1, damage:21, delay:.9, color:"#d5acff", detail:"連鎖", chainRange:1.6 },
  { name:"火炎塔", price:70, range:2.3, damage:10, delay:.7, color:"#ff9c55", unlockWave:5, detail:"範囲攻撃", blast:{range:1, additionalTargets:4, damageRatio:.6} },
  { name:"毒塔", price:95, range:3.2, damage:3, delay:1, color:"#bde86d", unlockWave:10, detail:"継続DMG、回復阻害", poison:{damagePerSecond:9, duration:3} },
  { name:"大砲塔", price:105, range:2.4, damage:19, damageGrowth:2.2, delay:2.1, color:"#edaa7b", unlockWave:20, detail:"ノックバック", projectileSpeed:4, knockback:{normal:.65, heavy:.4, boss:.2, stopDuration:1, cooldown:1} },
  { name:"破甲塔", price:120, range:3.1, damage:7, delay:1.2, color:"#f08b77", unlockWave:30, detail:"防御力低下", sunder:{percent:20, percentPerLevel:2, duration:3} },
  { name:"金貨塔", price:115, range:2.7, damage:13, delay:.8, color:"#ffd66d", unlockWave:40, detail:"とどめで獲得ゴールド増加", killGoldMultiplier:2 },
  { name:"支援塔", price:120, color:"#f5a7ed", unlockWave:50, detail:"攻撃力を強化", support:{percent:20, percentPerLevel:2} }
];
const startingGold = 180;
const maxTowerLevel = 10;
const mergeDamageMultiplier = 1.75;
const towerSpriteTypes = ["rapid", "sniper", "frost", "lightning", "fire", "poison", "cannon", "sunder", "gold", "support"];
const towerSpriteLevels = [1, 1, 3, 3, 5, 5, 7, 7, 7, 10];
const enemyHealWindup = .5;
const enemyHealDuration = .5;
const enemyHealCooldown = 2;
const waveReward = 14;
const killsPerCrystal = 10;
const treasureReward = 300;
const saveKey = "suirei-defense-progress-v1";
const powerBonusPercent = 5;
const towerUpgradeBonusPercent = 2;
const towerUpgrades = types.flatMap((type, index) => type.support ? [] : [{
  type,
  id:"tower-power-" + towerSpriteTypes[index],
  stat:type.slow ? "鈍足時間" : type.knockback ? "ノックバック距離" :
    type.sunder ? "破甲効果" : "攻撃力"
}]).map(upgrade => ({
  ...upgrade,
  effect:"+" + towerUpgradeBonusPercent + "% / Lv"
}));
const upgrades = [
  {id:"power", label:"基礎攻撃力", effect:"+" + powerBonusPercent + "% / Lv"},
  {id:"armor", label:"基地耐久", effect:"+2 / Lv"},
  {id:"starting-funds", label:"初期資金", effect:"+1 G / Lv"},
  ...towerUpgrades
];
const initialProgress = {crystals:0, crystalRemainder:0, bestWave:0, bestWaveRavine:0, bestWaveVolcano:0, freeUpgradeCost:0};
Object.assign(initialProgress, {totalKills:0, bossKills:0, totalMerges:0, highestTower:0, flawlessWave:0});
for (const {id} of upgrades) initialProgress[id] = 0;
const progress = {...initialProgress};
let storageAvailable = true;
let attackMultiplier;
const towerAttackMultipliers = new Map();
const towerEffectMultipliers = new Map();
function loadProgress(saved) {
  for (const key of Object.keys(initialProgress)) {
    progress[key] = Number.isSafeInteger(saved?.[key]) && saved[key] >= 0 ? saved[key] : initialProgress[key];
  }
  progress.crystalRemainder %= killsPerCrystal;
}

function loadLocalProgress() {
  try {
    loadProgress(JSON.parse(localStorage.getItem(saveKey)));
    storageAvailable = true;
  } catch (error) {
    loadProgress(null);
    storageAvailable = error instanceof SyntaxError;
  }
}
loadLocalProgress();

function saveProgress() {
  if (account.isSignedIn()) return;
  try {
    localStorage.setItem(saveKey, JSON.stringify(progress));
    storageAvailable = true;
  } catch {
    storageAvailable = false;
  }
}

function permanentCost(level) { return 12 + 6 * level; }
function isTowerUnlocked(type) { return (debugBestWaves ?? progress).bestWave >= (type?.unlockWave ?? 0); }
const unlockRequirement = "ウェーブを進めてアンロック";
let mergeSource = null;
let draggedCell = null;
let debugBestWaves = null;
function isDebugMode() { return debugBestWaves !== null; }
const get = id => document.getElementById(id);
let baseDamaged = false;
const achievements = [
  ["bestWave", 10, "駆け出しの指揮官", "翠嶺の最高ウェーブ"],
  ["bestWave", 50, "翠の守護者", "翠嶺の最高ウェーブ"],
  ["bestWave", 100, "百戦錬磨", "翠嶺の最高ウェーブ"],
  ["bestWaveRavine", 10, "峡谷の探索者", "晶石峡谷の最高ウェーブ"],
  ["bestWaveRavine", 100, "峡谷の覇者", "晶石峡谷の最高ウェーブ"],
  ["bestWaveVolcano", 10, "炎の試練", "熔岩回廊の最高ウェーブ"],
  ["bestWaveVolcano", 100, "灼熱の帝王", "熔岩回廊の最高ウェーブ"],
  ["totalKills", 1000, "千体撃破", "敵の累計討伐数"],
  ["bossKills", 1, "初めての大物", "ボスの累計討伐数"],
  ["bossKills", 100, "竜殺し", "ボスの累計討伐数"],
  ["totalMerges", 100, "合成職人", "累計合成回数"],
  ["highestTower", 10, "限界突破", "タワーの最高レベル"],
  ["flawlessWave", 30, "鉄壁の守護者", "第1ウェーブから基地を無傷で守り抜いたウェーブ数"]
];
const achievementDialog = get("achievements");
const achievementNotice = get("achievement-notice");
let noticeTimer;

function renderAchievements() {
  let completed = 0;
  const rows = achievements.map(([key, goal, name, condition]) => {
    const value = Math.min(progress[key], goal);
    const row = document.createElement("li");
    const title = document.createElement("strong");
    const detail = document.createElement("span");
    const count = document.createElement("span");
    const meter = document.createElement("progress");
    title.textContent = t(name);
    detail.textContent = t(condition);
    count.textContent = value + " / " + goal;
    meter.max = goal;
    meter.value = value;
    meter.setAttribute("aria-label", t(name));
    if (value === goal) {
      completed++;
      row.className = "earned";
      count.textContent = "✓ " + t("達成済み") + " · " + count.textContent;
    }
    row.append(title, count, detail, meter);
    return row;
  });
  get("achievement-count").textContent = completed + " / " + achievements.length;
  get("achievement-list").replaceChildren(...rows);
}

get("open-achievements").onclick = () => {
  renderAchievements();
  achievementDialog.showModal();
};

function recordStat(key, value) {
  if (isDebugMode() || value <= progress[key]) return;
  const previous = progress[key];
  progress[key] = value;
  if (achievementDialog.open) renderAchievements();
  for (const [stat, goal, name] of achievements) {
    if (stat !== key || previous >= goal || value < goal) continue;
    const message = t("実績達成！ {0}", t(name));
    achievementNotice.textContent = achievementNotice.hidden ? message : achievementNotice.textContent + " · " + message;
    achievementNotice.hidden = false;
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => { achievementNotice.hidden = true; }, 3500);
  }
}
let hoveredCell = null;
let focusedCell = null;
let supportPreview = [];
const towerAudio = createTowerAudio(get("tower-sound"), t, get("tower-music"));
const placementLevel = get("placement-level");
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

const tiles = get("tiles");
const effects = get("effects");
const towerRange = get("tower-range");
const start = get("start");
const defeat = get("defeat");
const unlockDialog = get("tower-unlock");
const autoWaveButton = get("auto-wave");
const fastForwardButton = get("fast-forward");
const gameSpeeds = [1, 2, 5, 10];
let gameSpeed = 1;
fastForwardButton.onclick = () => {
  const next = gameSpeeds[gameSpeeds.indexOf(gameSpeed) + 1];
  gameSpeed = next <= maxGameSpeed() ? next : 1;
  updateSpeedButton();
};

function maxGameSpeed() {
  const best = getBestWave();
  const targetWave = phase === "ready" ? wave + 1 : wave;
  if (targetWave <= Math.floor(best / 100) * 100) return 10;
  if (targetWave <= Math.floor(best / 50) * 50) return 5;
  return 2;
}

function updateSpeedButton() {
  const limit = maxGameSpeed();
  gameSpeed = Math.min(gameSpeed, limit);
  const speedLimit = get("speed-limit");
  speedLimit.hidden = limit === 10;
  speedLimit.textContent = t(limit === 5
    ? "10×はクリア済みの100ウェーブ区切りまで"
    : "5×はクリア済みの50ウェーブ区切りまで");
  fastForwardButton.setAttribute("aria-pressed", gameSpeed > 1);
  fastForwardButton.firstElementChild.textContent = gameSpeed + "×";
}
let autoWave = false;
let nextWaveTimer;
let healerPending = false;
let healerSlots = new Set();
let slimeRush = false;
let gold, life, wave, selected, phase, spawnIn, towers, enemies, shots;
let spawnOrder = [];
let runStartingGold;
let cannonballs = [];
let maxLife;
let defenseIncomeCredit;
let combatTime;
const openWaveRewards = get("open-wave-rewards");
const waveRewardsDialog = get("wave-rewards");
const rewardWaveLabel = get("reward-wave");
const rewardOptions = get("reward-options");
const waveRewardStatus = get("wave-reward-status");
const selectedRewards = get("selected-rewards");
const selectedRewardList = get("selected-reward-list");
const rewardHistory = [];
const unclaimedRewards = new Map();
const reservedRewards = new Set();
const activeRewards = new Set();
const pendingRewards = [];
let waveAttackBonus = 0;
let runAttackBonus = 0;
const embers = new Map();
const towerRewards = [
  ["rapid", "追い撃ち", "同じ敵に5回連続で命中すると追加弾を1発撃つ", 0, "追加弾のダメージが100%から110%に"],
  ["sniper", "貫通弾", "標的の奥にいる敵1体にもダメージを与える", 0, "貫通先へのダメージが50%から55%に"],
  ["slow", "氷の破片", "減速中の敵が倒れると周囲の敵を短時間減速させる", 1, "周囲に広がる減速が0.5秒から0.6秒に"],
  ["lightning", "蓄電", "次の連鎖先を短時間停止させる。連鎖できなかった攻撃で蓄電する", 0, "停止時間が0.4秒から0.45秒に"],
  ["fire", "残り火", "着弾地点に残る火で通過する敵にダメージを与える", 0, "残り火の毎秒ダメージが直撃の50%から55%に"],
  ["poison", "毒の伝染", "毒状態の敵が倒れると近くの敵1体に残り時間ごと毒が移る", 0, "伝染範囲が1.25マスから1.4マスに"],
  ["knockback", "衝突", "押し戻した敵が後続にぶつかると後続の敵1体が短時間停止する", 1, "後続の停止時間が0.45秒から0.5秒に"],
  ["sunder", "装甲破砕", "破甲状態の敵に命中するとガードを追加で1枚削る", 1, "破甲の持続時間が3秒から3.3秒に"],
  ["gold-mark", "賞金首", "命中した敵に30%の確率で金色の印を付け、別の塔が倒すと追加ゴールドを得る", 2, "印の持続時間が3秒から3.4秒に"],
  ["relay", "中継", "隣接する攻撃塔のさらに1マス先に半分の支援効果が届く", 0, "中継先に届く支援効果が50%から55%に"]
].map(([id, name, description, group, upgradeDescription], index) =>
  ({id, name, description, group, upgradeDescription, type:types[index]}));
const towerRewardByType = new Map(towerRewards.map(reward => [reward.type, reward]));
const rareTowerRewards = [
  ["rapid-switch", "標的切替", "攻撃中の敵が倒れると、残りの攻撃待ち時間が半分になる"],
  ["sniper-range", "遠距離狙撃", "射程の外側3分の1にいる敵へのダメージ＋15%"],
  ["frost-freeze", "凍結", "同じ敵に3回続けて命中すると0.25秒停止。同じ敵には3秒に1回まで"],
  ["lightning-rod", "避雷針", "最初の標的に2秒間印を付ける。別の雷撃塔は連鎖時に印のある敵を優先し、その一撃のダメージ＋20%"],
  ["fire-guard", "燃え移り", "爆風で周囲の敵のガードを追加で1枚削る。同じ敵には3秒に1回まで"],
  ["poison-erosion", "侵食", "毒とは別に3秒間、毎秒最大HPの1%のダメージを与える"],
  ["cannon-shrapnel", "散弾", "着弾地点から1マス以内の敵1体に直撃の30%のダメージ"],
  ["sunder-fracture", "亀裂", "破甲中に最後のガードが割れると、2秒間、被ダメージがさらに5%増える"],
  ["gold-levy", "臨時徴収", "金貨塔がとどめを5回刺すごとに、追加で5ゴールドを得る"],
  ["support-reload", "装填支援", "上下左右の攻撃塔の攻撃間隔を5%短縮。効果は重複しない"]
].map(([id, name, description], index) => {
  const {type, group} = towerRewards[index];
  return {id, name, description, group, type, rare:true, unlockWave:type.unlockWave ?? 5};
});
const rareTowerRewardByType = new Map(rareTowerRewards.map(reward => [reward.type, reward]));
const placedTowerRewardChance = .25;
const unplacedTowerRewardChance = .10;
const placedRareRewardChance = .08;
const unplacedRareRewardChance = .03;
const runAttackRewardChance = .20;
const rewardGroups = [
  [
    {id:"boss-hunter", label:"竜狩り：ボスへのダメージ＋15%（この挑戦中）", unlockWave:10},
    {id:"finisher", label:"とどめの一撃：残りHPが25%以下の敵へのダメージ＋20%（この挑戦中）", unlockWave:15},
    {id:"attack", label:"この挑戦中、全攻撃塔のダメージ＋1%（重複可）", unlockWave:5, repeatable:true},
    {id:"wave-attack", label:"次の1ウェーブだけ全攻撃塔のダメージ＋15%"}
  ],
  [
    {id:"fortify", label:"城壁増築：基地の最大HPと現在HPを5増やす（この挑戦中）", unlockWave:5},
    {id:"boss-shield", label:"重装城門：ボスから受ける基地ダメージを3から2に軽減（この挑戦中）", unlockWave:20},
    {id:"heal", label:"次のウェーブ開始時に基地HPを3回復"}
  ],
  [
    {id:"boss-purse", label:"討伐金：ボス撃破ごとに追加で5ゴールド獲得（この挑戦中）", unlockWave:15},
    {id:"interest", label:"利息：ウェーブ開始時に所持金20ゴールドごとに1ゴールド獲得（上限10・この挑戦中）", unlockWave:20},
    {id:"clear-gold", label:"この挑戦中、ウェーブ突破報酬＋3ゴールド", unlockWave:10},
    {id:"passive-gold", label:"この挑戦中、戦闘中の時間経過で得るゴールド＋10%", unlockWave:10},
    {id:"gold", label:"次のウェーブ開始時に30ゴールド獲得"}
  ]
].map((group, index) => [
  ...towerRewards.filter(reward => reward.group === index).flatMap(reward => {
    const unlockWave = reward.type.unlockWave ?? 5;
    return [
      {...reward, unlockWave},
      {id:reward.id + "-upgrade", type:reward.type, requires:reward.id, unlockWave,
        name:reward.name, description:reward.upgradeDescription}
    ];
  }),
  ...rareTowerRewards.filter(reward => reward.group === index),
  ...group
]);

function rewardLabel(reward) {
  if (!reward.type) return t(reward.label);
  const template = reward.requires ? "{0}「{1}」強化 — {2}（この挑戦中）" : "{0}「{1}」 — {2}（この挑戦中）";
  return t(template, t(reward.type.name), t(reward.name), t(reward.description));
}

function upgradeLabel(upgrade) {
  return upgrade.type ? t("{0}の{1}", t(upgrade.type.name), t(upgrade.stat)) : t(upgrade.label);
}

function refreshRewardButton() {
  openWaveRewards.hidden = phase === "lost" || !unclaimedRewards.size;
  openWaveRewards.textContent = t("報酬を選ぶ（{0}件）", unclaimedRewards.size);
  waveRewardStatus.textContent = t("選択した報酬 {0}件はウェーブ{1}から有効です。", pendingRewards.length, wave + 1);
}

function renderSelectedRewards() {
  selectedRewards.hidden = !rewardHistory.length;
  selectedRewards.querySelector("summary").textContent = t("選択した報酬（{0}件）", rewardHistory.length);
  selectedRewardList.replaceChildren();
  for (const {reward, earnedWave, effectiveWave} of rewardHistory) {
    let status = "適用済み";
    if (effectiveWave > wave) status = phase === "lost" ? t("未適用") : t("ウェーブ{0}から有効", effectiveWave);
    else if (reward.unlockWave) status = t(phase === "lost" ? "終了" : "有効");
    else if (reward.id === "wave-attack") status = t(effectiveWave === wave && phase === "running" ? "有効" : "終了");
    const entry = document.createElement("li");
    entry.textContent = t("ウェーブ{0}報酬 · {1}（{2}）", earnedWave, rewardLabel(reward), t(status));
    selectedRewardList.append(entry);
  }
}

function awardWaveReward() {
  const placedTypes = new Set(towers.map(tower => tower.type));
  const options = rewardGroups.map(group => {
    const available = group.filter(reward => reward.unlockWave &&
      wave >= reward.unlockWave && isTowerUnlocked(reward.type) &&
      (reward.repeatable || !reservedRewards.has(reward.id)) &&
      (!reward.requires || activeRewards.has(reward.requires)));
    const regular = available.filter(reward => reward.type && !reward.rare);
    const placedRegular = regular.filter(reward => placedTypes.has(reward.type));
    const chance = placedRegular.length ? placedTowerRewardChance : unplacedTowerRewardChance;
    if (regular.length && Math.random() < chance) {
      const abilities = placedRegular.length ? placedRegular : regular;
      return abilities[Math.floor(Math.random() * abilities.length)];
    }
    const rare = available.filter(reward => reward.rare);
    const placedRare = rare.filter(reward => placedTypes.has(reward.type));
    const rareChance = placedRare.length ? placedRareRewardChance : unplacedRareRewardChance;
    if (rare.length && Math.random() < rareChance) {
      const abilities = placedRare.length ? placedRare : rare;
      return abilities[Math.floor(Math.random() * abilities.length)];
    }
    const generalRewards = available.filter(reward => !reward.type);
    const generalReward = generalRewards.length > 1
      ? generalRewards[Math.floor(Math.random() * generalRewards.length)] : generalRewards[0];
    if (generalReward && (generalReward.id !== "attack" || Math.random() < runAttackRewardChance)) return generalReward;
    return group.find(reward => !reward.unlockWave);
  });
  for (const reward of options) {
    if (reward.unlockWave && !reward.repeatable) reservedRewards.add(reward.id);
  }
  unclaimedRewards.set(wave, options);
  showRewardToast(t("ウェーブ{0}突破！ 報酬を選べます", wave));
}

const rewardToast = get("reward-toast");
let rewardToastTimer;

function showRewardToast(title, detail) {
  clearTimeout(rewardToastTimer);
  const card = document.createElement("div");
  const heading = document.createElement("strong");
  heading.textContent = "★ " + title;
  card.append(heading);
  if (detail) card.append(detail);
  rewardToast.replaceChildren(card);
  rewardToastTimer = setTimeout(() => rewardToast.replaceChildren(), 4000);
}

function renderWaveRewards() {
  const earnedWave = unclaimedRewards.keys().next().value;
  const options = unclaimedRewards.get(earnedWave);
  rewardOptions.replaceChildren();
  if (!options) return;
  rewardWaveLabel.textContent = t("ウェーブ{0}で獲得", earnedWave);
  for (const reward of options) {
    const button = document.createElement("button");
    button.className = "pick";
    button.type = "button";
    button.textContent = rewardLabel(reward);
    button.onclick = () => {
      if (phase === "lost" || unclaimedRewards.get(earnedWave) !== options) return;
      unclaimedRewards.delete(earnedWave);
      for (const other of options) {
        if (other !== reward) reservedRewards.delete(other.id);
      }
      pendingRewards.push(reward.id);
      rewardHistory.unshift({reward, earnedWave, effectiveWave:wave + 1});
      renderSelectedRewards();
      waveRewardsDialog.close();
      showRewardToast(t("ウェーブ{0}の報酬を獲得！", earnedWave), rewardLabel(reward));
      refreshRewardButton();
      waveRewardStatus.hidden = false;
    };
    rewardOptions.append(button);
  }
}

openWaveRewards.onclick = () => {
  renderWaveRewards();
  waveRewardsDialog.showModal();
};

function applyWaveRewards() {
  waveAttackBonus = 0;
  const startingBalance = gold;
  for (const id of pendingRewards) {
    if (id === "gold") gold += 30;
    else if (id === "heal") life = Math.min(maxLife, life + 3);
    else if (id === "wave-attack") waveAttackBonus += 15;
    else if (id === "attack") runAttackBonus++;
    else {
      if (id === "fortify") {
        maxLife += 5;
        life += 5;
      }
      activeRewards.add(id);
    }
  }
  if (activeRewards.has("interest")) gold += Math.min(10, Math.floor(startingBalance / 20));
  pendingRewards.length = 0;
  waveRewardStatus.hidden = true;
}

function note(message) {
  const history = get("message-history");
  const entry = document.createElement("li");
  if (Object.hasOwn(englishText, message)) entry.dataset.messageKey = message;
  entry.textContent = t(message);
  get("status").textContent = entry.textContent;
  history.prepend(entry);
  if (history.children.length > 20) history.lastElementChild.remove();
}

const damageRanking = get("damage-ranking");
const purchaseRanking = get("purchase-ranking");

function createRankingStats(type) {
  const row = document.createElement("li");
  const name = document.createElement("span");
  name.textContent = t(type.name);
  const value = document.createElement("strong");
  const gauge = document.createElement("div");
  gauge.className = "ranking-gauge";
  gauge.setAttribute("aria-hidden", "true");
  const fill = document.createElement("span");
  fill.style.backgroundColor = type.color;
  gauge.append(fill);
  row.append(name, value, gauge);
  return [type, {total: 0, row, name, value, fill}];
}

const damageByType = new Map(types.filter(type => !type.support).map(createRankingStats));
const purchasesByType = new Map(types.map(createRankingStats));
let damageRankingDirty = true;
function towerPlacementCost(type, level) {
  return type.price * 2 ** (level - 1);
}

const choices = types.map((type, index) => {
  const button = document.createElement("button");
  button.className = "pick";
  button.style.setProperty("--accent", type.color);
  button.style.setProperty("--preview", `url("towers/${towerSpriteTypes[index]}-lv1.png")`);
  button.textContent = t(type.name);
  const detail = document.createElement("span");
  const price = document.createTextNode("");
  detail.append(price);
  const description = document.createElement("span");
  description.className = "shop-description";
  description.textContent = " · " + t(type.detail);
  detail.append(description);
  button.append(detail);
  if (type.unlockWave) {
    const requirement = document.createElement("span");
    requirement.className = "tower-unlock-requirement";
    requirement.textContent = t(unlockRequirement);
    button.append(requirement);
  }
  button.onclick = () => {
    if (!isTowerUnlocked(type)) return;
    selected = index;
    selectMergeSource(null);
    refresh();
    note(t("{0}を配置するマスを選んでください。", t(type.name)));
  };
  get("shop").append(button);
  return {button, price};
});

placementLevel.addEventListener("change", refresh);

function resetDamageTotals() {
  for (const stats of damageByType.values()) {
    stats.total = 0;
  }
  damageRankingDirty = true;
}

function renderDamageRanking() {
  const placedTypes = new Set(towers.map(tower => tower.type));
  const stats = [...damageByType]
    .filter(([type]) => placedTypes.has(type))
    .map(([, entry]) => entry);
  renderTowerRanking(damageRanking, stats);
  damageRankingDirty = false;
}

function renderPurchaseRanking() {
  renderTowerRanking(purchaseRanking, [...purchasesByType.values()].filter(stats => stats.total > 0), " G");
}

function renderTowerRanking(list, stats, suffix = "") {
  const ranked = stats.sort((a, b) => b.total - a.total);
  const highest = ranked[0]?.total ?? 0;
  for (const [index, stats] of ranked.entries()) {
    stats.value.textContent = Math.round(stats.total).toLocaleString(gameLanguage) + suffix;
    stats.fill.style.width = (highest ? stats.total / highest * 100 : 0) + "%";
    const current = list.children[index];
    if (current !== stats.row) list.insertBefore(stats.row, current ?? null);
  }
  while (list.children.length > ranked.length) list.lastElementChild.remove();
  list.parentElement.hidden = ranked.length === 0;
}

function dealDamage(enemy, type, damage, hitsGuard = true, metalDamage = 1, attacker) {
  if (enemy.recovery) return false;
  if (hitsGuard && enemy.guard > 0) {
    const guardDamage = type.sunder && enemy.sunder && activeRewards.has("sunder") ? 2 : 1;
    setEnemyGuard(enemy, Math.max(0, enemy.guard - guardDamage));
    return false;
  }
  if (enemy.sunder) damage *= 1 + enemy.sunder.percent / 100;
  else if (enemy.metal) damage = metalDamage;
  if (enemy.fractureUntil > combatTime) damage *= 1.05;
  if (enemy.boss && activeRewards.has("boss-hunter")) damage *= 1.15;
  if (enemy.hp <= enemy.maxHp * .25 && activeRewards.has("finisher")) damage *= 1.2;
  applyDamage(enemy, type, damage, attacker);
  return true;
}

function applyDamage(enemy, type, damage, attacker) {
  const stats = damageByType.get(type);
  stats.total += Math.min(enemy.hp, damage);
  if (enemy.hp > 0 && damage >= enemy.hp) {
    const bounty = enemy.bountyTime > 0 && enemy.bountyTower !== attacker
      ? Math.max(1, Math.round(enemy.reward * .5)) : 0;
    if (type.killGoldMultiplier) enemy.reward = Math.round(enemy.reward * type.killGoldMultiplier);
    enemy.reward += bounty;
    if (attacker && type.killGoldMultiplier && activeRewards.has("gold-levy")) {
      attacker.levyKills = ((attacker.levyKills ?? 0) + 1) % 5;
      if (attacker.levyKills === 0) enemy.reward += 5;
    }
    if (type.killGoldMultiplier || bounty) dropBonusCoins(enemy);
  }
  enemy.hp -= damage;
  damageRankingDirty = true;
}

function adjacentCells({x, y}) {
  const index = y * columns + x;
  const neighbors = [];
  if (x > 0) neighbors.push(cells[index - 1]);
  if (x + 1 < columns) neighbors.push(cells[index + 1]);
  if (y > 0) neighbors.push(cells[index - columns]);
  if (y + 1 < rows) neighbors.push(cells[index + columns]);
  return neighbors;
}

function supportPower(tower) {
  return tower.type.support.percent + tower.type.support.percentPerLevel * (tower.level - 1);
}

function relayCells({x, y}) {
  return adjacentCells({x, y}).filter(cell => cell.tower && !cell.tower.type.support)
    .map(({tower}) => {
      const farX = 2 * tower.x - x;
      const farY = 2 * tower.y - y;
      if (farX >= 0 && farX < columns && farY >= 0 && farY < rows) return cells[farY * columns + farX];
      return null;
    }).filter(Boolean);
}

function receivingSupport(tower) {
  let strongest = 0;
  for (const {tower:neighbor} of adjacentCells(tower)) {
    if (neighbor?.type.support) strongest = Math.max(strongest, supportPower(neighbor));
  }
  if (activeRewards.has("relay")) {
    for (const {tower:source} of relayCells(tower)) {
      if (source?.type.support) {
        const ratio = activeRewards.has("relay-upgrade") ? .55 : .5;
        strongest = Math.max(strongest, supportPower(source) * ratio);
      }
    }
  }
  return strongest;
}

function attackDelay(tower) {
  const supported = activeRewards.has("support-reload") &&
    adjacentCells(tower).some(({tower:neighbor}) => neighbor?.type.support);
  return tower.type.delay * (supported ? .95 : 1);
}

function towerDamageMultiplier(tower, support = receivingSupport(tower)) {
  const growth = tower.type.damageGrowth ?? mergeDamageMultiplier;
  const rewardBonus = runAttackBonus + waveAttackBonus;
  return attackMultiplier * towerAttackMultipliers.get(tower.type) * growth ** (tower.level - 1) *
    (1 + support / 100) * (1 + rewardBonus / 100);
}

function slowDuration(type, levelsGained) {
  return (type.slow.duration + type.slow.durationPerLevel * levelsGained) * towerEffectMultipliers.get(type);
}

function sunderPercent(type, levelsGained) {
  return (type.sunder.percent + type.sunder.percentPerLevel * levelsGained) * towerEffectMultipliers.get(type);
}


function towerTooltip(tower, support) {
  const {type, level} = tower;
  const name = t(type.name) + " Lv." + level;
  const reward = towerRewardByType.get(type);
  const ability = activeRewards.has(reward?.id) ? [t(reward.name) + " · " + t(reward.description)] : [];
  if (reward && activeRewards.has(reward.id + "-upgrade")) ability.push(t("強化 · {0}", t(reward.upgradeDescription)));
  const rareReward = rareTowerRewardByType.get(type);
  if (activeRewards.has(rareReward?.id)) ability.push(t(rareReward.name) + " · " + t(rareReward.description));
  if (type.support) {
    return [name, t("上下左右の攻撃塔の攻撃力 +{0}%", supportPower(tower)), t("最も強い支援のみ適用"), ...ability].join("\n");
  }
  const levelsGained = level - 1;
  const damageMultiplier = towerDamageMultiplier(tower, support);
  const delay = attackDelay(tower);
  const format = value => value.toLocaleString(gameLanguage, {maximumFractionDigits:2});
  const lines = [
    name,
    t("攻撃力 {0}", format(type.damage * damageMultiplier)),
    t("攻撃間隔 {0}秒（毎秒 {1}回）", format(delay), format(1 / delay)),
    t("射程 {0}マス", format(type.range))
  ];
  if (support) lines.push(t("支援塔による攻撃力 +{0}%", support));
  if (type.slow) {
    const {percent, percentPerLevel} = type.slow;
    lines.push(t("減速 {0}%・{1}秒", format(percent + percentPerLevel * levelsGained), format(slowDuration(type, levelsGained))));
  }
  if (type.chainRange) lines.push(t("最大3体に連鎖（次の敵まで{0}マス・連鎖ごとに威力60%）", format(type.chainRange)));
  if (type.blast) lines.push(t("爆風 {0}マス以内の最大{1}体に{2}ダメージ", format(type.blast.range),
    type.blast.additionalTargets, format(type.damage * damageMultiplier * type.blast.damageRatio)));
  if (type.poison) lines.push(t("毒 毎秒{0}ダメージ・{1}秒間回復阻害",
    format(type.poison.damagePerSecond * damageMultiplier), format(type.poison.duration)));
  if (type.knockback) {
    lines.push(t("押し戻し {0}マス（重装 {1}・ボス {2}マス）", format(knockbackDistance(type, "normal")),
      format(knockbackDistance(type, "heavy")), format(knockbackDistance(type, "boss"))),
      t("{0}秒停止（ボスを除く）", format(type.knockback.stopDuration)));
  }
  if (type.sunder) lines.push(t("被ダメージ +{0}%・{1}秒", format(sunderPercent(type, levelsGained)), format(type.sunder.duration)));
  if (type.killGoldMultiplier) lines.push(t("とどめを刺すと、その敵の撃破ゴールドが約{0}倍（整数に丸める）", format(type.killGoldMultiplier)));
  return [...lines, ...ability].join("\n");
}

function updateSupportPreview() {
  for (const cell of supportPreview) cell.button.classList.remove("support-target", "support-target-built");
  const tower = (hoveredCell ?? focusedCell ?? mergeSource)?.tower;
  supportPreview = tower?.type.support ? adjacentCells(tower) : [];
  if (tower?.type.support && activeRewards.has("relay")) supportPreview.push(...relayCells(tower));
  supportPreview = supportPreview.filter(cell => !cell.road && !cell.tower?.type.support);
  for (const cell of supportPreview) {
    cell.button.classList.add(cell.tower ? "support-target-built" : "support-target");
  }
}

function updateTowerDetails() {
  for (const {button, label, tower} of cells) {
    if (!tower) {
      button.setAttribute("aria-label", label());
      continue;
    }
    const support = tower.type.support ? 0 : receivingSupport(tower);
    button.classList.toggle("supported-tile", support > 0);
    button.title = towerTooltip(tower, support);
    button.setAttribute("aria-label", label() + " " + button.title.replaceAll("\n", gameLanguage === "en" ? ", " : "、"));
  }
  updateSupportPreview();
}

function createCell(_, index) {
  const x = index % columns;
  const y = Math.floor(index / columns);
  const road = path.some(([px,py]) => px === x && py === y);
  const button = document.createElement("button");
  button.className = road ? "tile road" : "tile";
  const [baseX, baseY] = path[path.length - 1];
  const isBase = x === baseX && y === baseY;
  if (isBase) button.classList.add("defense-base");
  const [entryX, entryY] = path[0];
  const isEntrance = x === entryX && y === entryY;
  if (isEntrance) button.classList.add("enemy-gate");
  const label = () => {
    if (isEntrance) return t("{0} · 敵の入口", t(courses[currentCourse].entrance));
    if (isBase) return t("{0} · 防衛基地", t(courses[currentCourse].base));
    return t("{0}行 {1}列", y + 1, x + 1) + (road ? t(" 道") : "");
  };
  button.setAttribute("aria-label", label());
  const cell = {x, y, button, road, label, tower:null};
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
  }
  cell.showTower = showTower;
  button.onpointerenter = () => { hoveredCell = cell; updateSupportPreview(); };
  button.onpointerleave = () => { hoveredCell = null; updateSupportPreview(); };
  button.onfocus = () => { focusedCell = cell; updateSupportPreview(); };
  button.onblur = () => { focusedCell = null; updateSupportPreview(); };
  button.ondragstart = event => {
    if (!cell.tower || phase === "lost") {
      event.preventDefault();
      return;
    }
    draggedCell = cell;
    selectMergeSource(cell);
    event.dataTransfer.setData("text/plain", label());
    event.dataTransfer.effectAllowed = "move";
  };
  button.ondragover = event => {
    if (!draggedCell || draggedCell === cell) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = canMerge(draggedCell, cell) || canMoveTower(draggedCell, cell) ? "move" : "none";
  };
  button.ondrop = event => {
    event.preventDefault();
    if (!draggedCell || draggedCell === cell) return;
    if (cell.tower) mergeTowers(draggedCell, cell);
    else moveTower(draggedCell, cell);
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
        note(t("タワーの選択を解除しました。"));
      } else {
        selectMergeSource(cell);
        note(t(movementAllowed() ? "空きマスで移動、同じ種類・レベルの塔で合成できます。" : "同じ種類・同じレベルのタワーを選んでください。"));
      }
      return;
    }
    if (mergeSource) {
      moveTower(mergeSource, cell);
      return;
    }
    const type = types[selected];
    if (!isTowerUnlocked(type)) return;
    const level = Number(placementLevel.value);
    const cost = towerPlacementCost(type, level);
    if (!isDebugMode() && gold < cost) {
      note(t("資金が足りません。"));
      return;
    }
    if (!isDebugMode()) {
      gold -= cost;
      purchasesByType.get(type).total += cost;
      renderPurchaseRanking();
    }
    placeTower(cell, {type,cooldown:0,level});
    if (!isDebugMode() && level > progress.highestTower) {
      recordStat("highestTower", level);
      saveProgress();
    }
    towers.push(cell.tower);
    towerAudio.build();
    damageRankingDirty = true;
    updateTowerDetails();
    refresh();
    note(t("{0}を建設しました。", t(type.name)));
  };
  tiles.append(button);
  return cell;
}

const courseSelect = get("course");

function bestWaveKey() { return courses[currentCourse].recordKey ?? "bestWave"; }
function getBestWave() { return (debugBestWaves ?? progress)[bestWaveKey()]; }

function recordBestWave() {
  const previousBest = getBestWave();
  if (wave <= previousBest) return [];
  const key = bestWaveKey();
  if (isDebugMode()) debugBestWaves[key] = wave;
  else recordStat(key, wave);
  if (key !== "bestWave") return [];
  return types.filter(({unlockWave}) => unlockWave > previousBest && unlockWave <= wave);
}

function loadCourse(id) {
  const course = courses[id];
  ({columns, rows, path} = course);
  currentCourse = id;
  courseSelect.value = id;
  const board = get("board");
  board.dataset.course = id;
  board.style.setProperty("--columns", columns);
  board.style.setProperty("--rows", rows);
  updateGateLabels(course);
  tiles.replaceChildren();
  cells = Array.from({length:columns * rows}, createCell);
  for (const step of course.vents ?? []) {
    const [x, y] = path[step];
    cells[y * columns + x].button.classList.add("vent");
  }
  drawTerrain(course.terrain);
  reset();
}

function updateGateLabels(course) {
  get("entrance-label").textContent = t("{0} · 敵の入口", t(course.entrance));
  get("base-label").textContent = t("{0} · 防衛基地", t(course.base));
}

courseSelect.onchange = () => {
  const id = courseSelect.value;
  if (id === currentCourse) return;
  if ((wave > 0 || towers.length > 0) && !window.confirm(t("コースを変更すると、現在の挑戦は終了します。変更しますか？"))) {
    courseSelect.value = currentCourse;
    return;
  }
  loadCourse(id);
  try {
    localStorage.setItem(lastMapKey, courses[id].recordKey ? id : "suiryo");
  } catch {
    // Keep the selected map playable when storage is blocked.
  }
};

function selectMergeSource(cell) {
  mergeSource?.button.classList.remove("merge-source");
  mergeSource = cell;
  cell?.button.classList.add("merge-source");
  const tower = cell?.tower;
  updateSupportPreview();
  towerRange.hidden = !tower || Boolean(tower.type.support);
  if (towerRange.hidden) return;
  const diameter = tower.type.range * 2;
  towerRange.style.left = ((tower.x + .5) / columns * 100) + "%";
  towerRange.style.top = ((tower.y + .5) / rows * 100) + "%";
  towerRange.style.width = (diameter / columns * 100) + "%";
  towerRange.style.height = (diameter / rows * 100) + "%";
  towerRange.style.setProperty("--range-color", tower.type.color);
}

function movementAllowed() {
  return phase === "ready" && !autoWave;
}

function canMoveTower(source, target) {
  return movementAllowed() && source.tower && !target.road && !target.tower;
}

function placeTower(cell, tower) {
  tower.x = cell.x;
  tower.y = cell.y;
  cell.tower = tower;
  cell.button.classList.add("built");
  cell.button.draggable = true;
  cell.button.style.setProperty("--tower", tower.type.color);
  cell.showTower();
  cell.button.querySelector(".tower-sprite").classList.add("deployed");
}

function moveTower(source, target) {
  selectMergeSource(null);
  if (!movementAllowed()) {
    note(t("移動できるのは防衛前・ウェーブ間で「自動で次へ」がオフのときだけです。"));
    return;
  }
  if (!canMoveTower(source, target)) return;
  const tower = source.tower;
  clearTower(source);
  placeTower(target, tower);
  updateTowerDetails();
  note(t("{0}を移動しました。", t(tower.type.name)));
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
  button.classList.remove("built", "supported-tile");
  delete button.dataset.level;
  button.style.removeProperty("--tower");
  button.removeAttribute("title");
  button.textContent = "";
  button.setAttribute("aria-label", label());
}

function mergeTowers(source, target) {
  if (source.tower?.level === maxTowerLevel && target.tower?.level === maxTowerLevel &&
      source.tower.type === target.tower.type) {
    note(t("Lv.{0} がタワーの最大レベルです。", maxTowerLevel));
    selectMergeSource(null);
    return;
  }
  if (!canMerge(source, target)) {
    note(t("同じ種類・同じレベルのタワーを合成できます。"));
    return;
  }
  towers = towers.filter(tower => tower !== source.tower);
  clearTower(source);
  target.tower.level++;
  if (!isDebugMode()) {
    recordStat("totalMerges", progress.totalMerges + 1);
    recordStat("highestTower", target.tower.level);
    saveProgress();
  }
  towerAudio.merge();
  target.showTower(true);
  selectMergeSource(null);
  updateTowerDetails();
  note(t("{0}を Lv.{1} に強化しました。", t(target.tower.type.name), target.tower.level));
}

const towerUpgradeList = get("tower-upgrades");
for (const {id} of towerUpgrades) {
  const button = document.createElement("button");
  button.id = id;
  button.type = "button";
  button.className = "pick";
  towerUpgradeList.append(button);
}

for (const upgrade of upgrades) {
  const {id, type} = upgrade;
  get(id).onclick = () => {
    if (!isTowerUnlocked(type)) return;
    const cost = permanentCost(progress[id]);
    if (!isDebugMode() && progress.crystals < cost) return;
    if (isDebugMode()) progress.freeUpgradeCost += cost;
    else progress.crystals -= cost;
    progress[id]++;
    saveProgress();
    refreshUpgrades();
    note(t(wave === 0 ? "{0}を強化しました。すぐに反映されます。" : "{0}を強化しました。次の挑戦から有効です。", upgradeLabel(upgrade)));
  };
}

function refresh() {
  const debugMode = isDebugMode();
  const levelTwoAvailable = debugMode || wave >= 100;
  const levelThreeAvailable = debugMode || wave >= 200;
  const levelFourAvailable = debugMode || wave >= 300;
  const levelFiveAvailable = debugMode || wave >= 400;
  get("placement-level-control").hidden = !levelTwoAvailable;
  placementLevel.options[1].hidden = placementLevel.options[1].disabled = !levelTwoAvailable;
  placementLevel.options[2].hidden = placementLevel.options[2].disabled = !levelThreeAvailable;
  placementLevel.options[3].hidden = placementLevel.options[3].disabled = !levelFourAvailable;
  placementLevel.options[4].hidden = placementLevel.options[4].disabled = !levelFiveAvailable;
  if (placementLevel.selectedOptions[0].disabled) placementLevel.value = "1";
  refreshRewardButton();
  get("reset-upgrades").disabled = !upgrades.some(({id}) => progress[id] > 0);
  const balances = isDebugMode() ? ["∞ G", "∞ C"] : [gold + " G", progress.crystals + " C"];
  for (const [index, {original, value}] of resourceDisplays.entries()) {
    original.textContent = balances[index];
    value.textContent = balances[index];
  }
  get("save-warning").hidden = account.isSignedIn() || storageAvailable;
  get("reset-all").disabled = account.isSignedIn();
  get("debug-open").disabled = account.isSignedIn();
  for (const upgrade of upgrades) {
    const {id, effect, type} = upgrade;
    const button = get(id);
    const cost = permanentCost(progress[id]);
    const locked = !isTowerUnlocked(type);
    button.textContent = upgradeLabel(upgrade) + " Lv." + progress[id];
    const description = document.createElement("span");
    description.textContent = locked ? t(unlockRequirement) : effect + " · " + cost + " C";
    button.append(description);
    button.disabled = locked || (!isDebugMode() && progress.crystals < cost);
  }
  get("life").textContent = life;
  get("life").style.setProperty("--health", life / maxLife);
  get("life").classList.toggle("critical", life <= maxLife * .2);
  get("best-wave").textContent = getBestWave() || "—";
  get("wave").textContent = wave + " / ∞";
  updateSpeedButton();
  start.disabled = phase !== "ready";
  start.textContent = t(phase === "running" ? "防衛中" : "ウェーブ開始");
  for (const [index, {button: choice, price}] of choices.entries()) {
    price.data = towerPlacementCost(types[index], Number(placementLevel.value)) + " G";
    const type = types[index];
    const locked = !isTowerUnlocked(type);
    choice.setAttribute("aria-pressed", index === selected);
    choice.disabled = locked || phase === "lost";
    if (type.unlockWave) {
      choice.firstElementChild.hidden = locked;
      choice.lastElementChild.hidden = !locked;
    }
  }
  for (const {button, road} of cells) {
    button.disabled = road || phase === "lost";
  }
}

function applyPermanentUpgrades(spentGold) {
  runStartingGold = startingGold + progress["starting-funds"];
  gold = runStartingGold - spentGold;
  maxLife = 15 + progress.armor * 2;
  life = maxLife;
  attackMultiplier = 1 + progress.power * powerBonusPercent / 100;
  for (const {type, id} of towerUpgrades) {
    const multiplier = 1 + progress[id] * towerUpgradeBonusPercent / 100;
    const upgradesAttack = !type.slow && !type.knockback && !type.sunder;
    towerAttackMultipliers.set(type, upgradesAttack ? multiplier : 1);
    towerEffectMultipliers.set(type, upgradesAttack ? 1 : multiplier);
  }
}

function refreshUpgrades() {
  if (wave === 0) {
    applyPermanentUpgrades(runStartingGold - gold);
    updateTowerDetails();
  }
  refresh();
}

function reset() {
  baseDamaged = false;
  document.body.classList.remove("base-under-attack");
  embers.clear();
  if (waveRewardsDialog.open) waveRewardsDialog.close();
  unclaimedRewards.clear();
  reservedRewards.clear();
  activeRewards.clear();
  pendingRewards.length = 0;
  waveAttackBonus = 0;
  runAttackBonus = 0;
  waveRewardStatus.hidden = true;
  rewardHistory.length = 0;
  selectedRewards.open = false;
  renderSelectedRewards();
  resetDamageTotals();
  for (const stats of purchasesByType.values()) stats.total = 0;
  renderPurchaseRanking();
  if (defeat.open) defeat.close();
  clearTimeout(nextWaveTimer);
  nextWaveTimer = undefined;
  hoveredCell = null;
  focusedCell = null;
  selectMergeSource(null);
  draggedCell = null;
  applyPermanentUpgrades(0);
  defenseIncomeCredit = 0;
  combatTime = 0;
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

// Original slots determine enemy types. Pop from the end so slot 1 stays last.
function createSpawnOrder(wave) {
  const count = Math.min(wave >= 100 ? 32 : 28, 5 + wave);
  const order = Array.from({length:count}, (_, i) => i + 1);
  // Disjoint adjacent swaps keep enemies within one slot of their original timing.
  // Multiples of 4 and 3 reserve heavy and fast slots respectively.
  const nextToSame = (a, b) => (a % 4 === 0 && b % 4 === 0) ||
    (a % 3 === 0 && b % 3 === 0);
  for (let i = 1; i < count - 1; i++) {
    if (Math.random() < .5) continue;
    const left = order[i], right = order[i + 1];
    if (nextToSame(order[i - 1], right) || nextToSame(left, order[i + 2])) continue;
    order[i] = right;
    order[i + 1] = left;
    i++;
  }
  return order;
}

function isFastSlot(slot, course) {
  return slot % 3 === 0 && slot % 4 !== 0 && !(course === "volcano" && slot === 6);
}

function tryFastRush(order, course) {
  const fast = [];
  order.forEach((slot, index) => {
    if (isFastSlot(slot, course)) fast.push(index);
  });
  if (fast.length < 3) return false;
  // Try nearby runners without bringing heavy enemies together.
  const start = Math.floor(Math.random() * (fast.length - 2));
  for (let offset = 0; offset < fast.length - 2; offset++) {
    const i = (start + offset) % (fast.length - 2);
    const [first, middle, last] = fast.slice(i, i + 3);
    const candidate = order.slice();
    for (const index of [last, middle, first]) candidate.splice(index, 1);
    candidate.splice(middle - 1, 0, order[first], order[middle], order[last]);
    if (candidate.some((slot, j) => slot % 4 === 0 && candidate[j - 1] % 4 === 0)) continue;
    order.splice(0, order.length, ...candidate);
    return true;
  }
  return false;
}

function planRush(order, wave, course, healers) {
  if (wave < 10 || Math.random() >= .2) return "";
  const roll = Math.random();
  const slime = course !== "ravine" && roll < 1 / 3;
  const heavy = !slime && roll < (course === "ravine" ? .5 : 2 / 3);
  if (slime || heavy) {
    // Slots 10 and 13 are ordinary enemies. Keep treasure and map specials intact.
    const group = slime ? [5, 10, 13] : [8, 12];
    // The higher index spawns first. Keep the pair uninterrupted by healers.
    if (heavy && healers.has(12)) group.reverse();
    if (slime || !healers.has(group[1])) {
      const rest = order.filter(slot => !group.includes(slot));
      for (const index of [8, 7, 9, 6, 10]) {
        const candidate = rest.slice();
        candidate.splice(index, 0, ...group);
        const crowded = candidate.some((slot, i) => {
          const prev = candidate[i - 1];
          if (slot % 4 === 0 && prev % 4 === 0) return !heavy || i !== index + 1;
          return isFastSlot(slot, course) && isFastSlot(prev, course);
        });
        if (crowded) continue;
        order.splice(0, order.length, ...candidate);
        return slime ? "slime" : "heavy";
      }
    }
  }
  return tryFastRush(order, course) ? "fast" : "";
}

function startWave() {
  if (phase !== "ready") return;
  clearTimeout(nextWaveTimer);
  nextWaveTimer = undefined;
  wave++;
  if (window.matchMedia?.("(prefers-reduced-motion: no-preference)").matches) {
    get("wave").parentElement.animate?.([
      { boxShadow:"inset 0 0 28px #78dcff80", borderColor:"#abedff" },
      { boxShadow:"inset 0 0 0 transparent" }
    ], 850);
  }
  applyWaveRewards();
  spawnOrder = createSpawnOrder(wave);
  healerSlots = new Set(spawnOrder.filter(slot =>
    currentCourse !== "ravine" && wave >= 20 && slot % 4 === 0 && Math.random() < .5));
  const rush = planRush(spawnOrder, wave, currentCourse, healerSlots);
  slimeRush = rush === "slime";
  healerPending = false;
  spawnIn = 0;
  phase = "running";
  renderSelectedRewards();
  refresh();
  updateTowerDetails();
  const messages = {
    fast:"第{0}ウェーブ：高速敵ラッシュ！",
    heavy:"第{0}ウェーブ：重装兵ラッシュ！",
    slime:"第{0}ウェーブ：スライム大量発生！"
  };
  note(t(messages[rush] ?? "第{0}ウェーブの敵が接近中。", wave));
}
start.onclick = startWave;

function scheduleNextWave(message = "") {
  note(message + t("2秒後に次のウェーブを開始します。"));
  nextWaveTimer = setTimeout(startWave, 2000);
}

unlockDialog.addEventListener("close", () => {
  if (autoWave && phase === "ready" && wave > 0 && nextWaveTimer === undefined) {
    scheduleNextWave();
  }
});

autoWaveButton.onclick = () => {
  autoWave = !autoWave;
  autoWaveButton.setAttribute("aria-pressed", autoWave);
  autoWaveButton.firstElementChild.textContent = t(autoWave ? "オン" : "オフ");
  if (!autoWave && nextWaveTimer !== undefined) {
    clearTimeout(nextWaveTimer);
    nextWaveTimer = undefined;
    note(t("自動開始をキャンセルしました。"));
  }
};
function showTowerUnlock(unlocked) {
  get("tower-unlock-description").textContent = t("{0}を建設できるようになりました。",
    unlocked.map(type => t(type.name)).join(gameLanguage === "en" ? ", " : "、"));
  unlockDialog.showModal();
}

get("reset").onclick = () => {
  if (!window.confirm(t("現在の挑戦をリセットして、最初からやり直しますか？"))) return;
  const unlocked = recordBestWave();
  if (account.isSignedIn()) account.queueCloudSave();
  else saveProgress();
  reset();
  if (unlocked.length) showTowerUnlock(unlocked);
};
get("retry").onclick = reset;
const debugConfirm = get("debug-confirm");
get("debug-open").onclick = () => debugConfirm.showModal();
get("open-manual").onclick = () => get("game-manual").showModal();
const leaderboardDialog = get("leaderboard-dialog");
const leaderboardCourse = get("leaderboard-course");
let leaderboardRequest;

async function loadLeaderboard() {
  leaderboardRequest?.abort();
  const request = new AbortController();
  leaderboardRequest = request;
  const status = get("leaderboard-status");
  const table = get("leaderboard-table");
  const entries = get("leaderboard-entries");
  table.hidden = true;
  entries.replaceChildren();
  status.textContent = t("読み込み中…");
  try {
    const response = await fetch("/api/leaderboard?course=" + leaderboardCourse.value, {
      signal:request.signal, cache:"no-store"
    });
    if (!response.ok) throw new Error("Leaderboard unavailable");
    const data = await response.json();
    if (request.signal.aborted) return;
    for (const {rank, username, wave} of data.entries) {
      const row = entries.insertRow();
      for (const value of [rank, username, wave]) row.insertCell().textContent = value;
    }
    table.hidden = !data.entries.length;
    status.textContent = data.entries.length ? "" : t("保存された記録はまだありません。");
  } catch {
    if (!request.signal.aborted) status.textContent = t("ランキングを読み込めませんでした。");
  }
}

get("open-leaderboard").onclick = () => {
  leaderboardCourse.value = courses[currentCourse].recordKey ? currentCourse : "suiryo";
  leaderboardDialog.showModal();
  void loadLeaderboard();
};
leaderboardCourse.onchange = loadLeaderboard;
leaderboardDialog.addEventListener("close", () => {
  if (!leaderboardDialog.open) leaderboardRequest?.abort();
});
get("debug-enable").onclick = () => {
  if (account.isSignedIn()) return;
  debugBestWaves = {bestWave:50, bestWaveRavine:50, bestWaveVolcano:50};
  debugConfirm.close();
  refresh();
  note(t("デバッグモードを有効にしました。"));
};
get("reset-upgrades").onclick = () => {
  if (!upgrades.some(({id}) => progress[id] > 0)) return;
  const totalCost = upgrades.reduce((total, {id}) => {
    const level = progress[id];
    return total + level * (permanentCost(0) + permanentCost(level - 1)) / 2;
  }, 0);
  const refund = totalCost - progress.freeUpgradeCost;
  const resetBoard = wave === 0 && runStartingGold - gold > startingGold;
  const message = wave !== 0
    ? "永続強化をすべてLv.0に戻し、クリスタルを{0}個返却します。効果の変更は次の挑戦から有効です。リセットしますか？"
    : resetBoard
      ? "強化分の初期資金を使用済みです。配置をすべて解除して建設費を戻し、永続強化をすべてLv.0に戻してクリスタルを{0}個返却しますか？"
      : "永続強化を今すぐすべてLv.0に戻し、クリスタルを{0}個返却しますか？";
  if (!window.confirm(t(message, refund))) return;
  for (const {id} of upgrades) progress[id] = 0;
  progress.freeUpgradeCost = 0;
  progress.crystals += refund;
  saveProgress();
  if (resetBoard) reset();
  else refreshUpgrades();
  note(t("永続強化をリセットし、クリスタルを{0}個返却しました。", refund));
};
const settingsDialog = get("settings-dialog");
get("open-settings").onclick = () => {
  get("data-management").open = false;
  settingsDialog.showModal();
};
get("reset-all").onclick = () => {
  if (account.isSignedIn()) return;
  if (!window.confirm(t("最高ウェーブ、クリスタル、永続強化をすべて消去します。元に戻せません。初期化しますか？"))) return;
  if (!window.confirm(t("最終確認です。この端末のゲーム進行データを削除しますか？"))) return;
  settingsDialog.close();
  try {
    localStorage.removeItem(saveKey);
  } catch {
    note(t("保存データを削除できなかったため、初期化を中止しました。"));
    return;
  }
  storageAvailable = true;
  Object.assign(progress, initialProgress);
  if (autoWave) autoWaveButton.onclick();
  reset();
  note(t("全データを初期化しました。"));
};

const account = createAccountController({
  get,
  t,
  getProgress: () => progress,
  applyProgress(data) {
    debugBestWaves = null;
    if (data?.username) loadProgress(data.progress);
    else loadLocalProgress();
    reset();
  },
  hasActiveRun: () => wave > 0 || towers.length > 0
});

// Scale2x preserves the sprite palette. Clamp neighbours to each square frame.
function scaleBossPixels(src, width, frameSize) {
  const dst = new Uint32Array(src.length * 4);
  for (let i = 0; i < src.length; i++) {
    const x = i % frameSize, y = Math.floor(i / width) % frameSize;
    const center = src[i];
    const up = y ? src[i - width] : center;
    const down = y < frameSize - 1 ? src[i + width] : center;
    const left = x ? src[i - 1] : center;
    const right = x < frameSize - 1 ? src[i + 1] : center;
    const j = Math.floor(i / width) * width * 4 + (i % width) * 2;
    const corner = up !== down && left !== right;
    dst[j] = corner && left === up ? left : center;
    dst[j + 1] = corner && right === up ? right : center;
    dst[j + width * 2] = corner && left === down ? left : center;
    dst[j + width * 2 + 1] = corner && right === down ? right : center;
  }
  return dst;
}

let bossFrames;
function renderBossFrames() {
  return Promise.all(["idle", "walk"].map(async (pose, index) => {
    const image = new Image();
    image.src = "enemies/boss-" + pose + ".png";
    await image.decode();
    const canvas = document.createElement("canvas");
    const size = canvas.width = canvas.height = image.naturalWidth;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(image, 0, 0);
    const pixels = ctx.getImageData(0, 0, size, size);
    const scaled = scaleBossPixels(new Uint32Array(pixels.data.buffer), size, size / (index + 1));
    canvas.width = canvas.height = size * 2;
    ctx.putImageData(new ImageData(new Uint8ClampedArray(scaled.buffer), canvas.width), 0, 0);
    return canvas.toDataURL();
  })).catch(() => null); // Local file previews may block canvas reads.
}

// Pixel bounds in the 1254px volcanic enemy sprite sheet.
const volcanoSprites = {
  normal:["火角鬼", 10, 12, 346, 354],
  fast:["紅蓮コウモリ", 396, 56, 413, 288],
  heavy:["熔岩ゴーレム", 826, 14, 428, 358],
  healer:["灰の祈祷師", 18, 396, 388, 374],
  slime:["熔岩ウニ", 428, 430, 400, 298],
  mini:["火の粉", 940, 476, 226, 244],
  treasure:["黄金コガネ", 8, 858, 346, 350],
  boss:["熔竜王", 357, 774, 506, 448],
  cast:["灰の祈祷師", 866, 762, 388, 457]
};

function volcanoSprite(key) {
  const [name, x, y, w, h] = volcanoSprites[key];
  const sprite = document.createElement("span");
  sprite.className = "enemy-sprite volcano-sprite";
  sprite.setAttribute("role", "img");
  sprite.setAttribute("aria-label", t(name));
  const size = Math.max(w, h);
  sprite.style.width = 100 * w / size + "%";
  sprite.style.height = 100 * h / size + "%";
  sprite.style.backgroundSize = 125400 / w + "% " + 125400 / h + "%";
  sprite.style.backgroundPosition = 100 * x / (1254 - w) + "% " + 100 * y / (1254 - h) + "%";
  return sprite;
}

function spawn({slot, healer = false, splitFrom, splitProgress = 0}) {
  const volcano = currentCourse === "volcano";
  const ravine = currentCourse === "ravine";
  const scheduled = !healer && !splitFrom;
  const fireFox = volcano && scheduled && slot === 6;
  const boss = scheduled && slot === 1;
  const heavy = scheduled && wave >= 3 && slot % 4 === 0;
  const fast = scheduled && wave >= 2 && isFastSlot(slot, currentCourse);
  const specialSlot = scheduled && wave >= 10 && slot === 5;
  const splitter = !ravine && (specialSlot || (slimeRush && (slot === 10 || slot === 13)));
  const resonator = ravine && specialSlot;
  const metal = ravine && scheduled && wave >= 20 && slot === 11;
  const treasure = scheduled && wave >= 15 && slot === 7 && Math.random() < .03;
  const usesRavineSprite = ravine && !treasure;
  const baseHp = 45 + 11.8 * (wave - 1) + Math.max(0, wave - 10) ** 1.75;
  const hp = metal ? 100 : splitFrom ? splitFrom.maxHp * .25 :
    baseHp * (boss ? 6 : heavy ? 2.2 : fast ? .72 : 1) * (courses[currentCourse].hpMultiplier ?? 1);
  const el = document.createElement("div");
  const variant = boss ? "boss" : heavy ? "heavy" : healer ? "healer" : fast ? "fast" : (splitter || splitFrom) ? "slime" : treasure ? "treasure" : "normal";
  el.className = "actor " + (splitFrom ? "slime-mini" : variant);
  if (metal) el.classList.add("metal");
  const singleSprite = usesRavineSprite || volcano;
  if (singleSprite) el.classList.add("single-sprite");
  if (fireFox) el.classList.add("fire-fox");
  let sprite;
  if (volcano && !fireFox) {
    sprite = volcanoSprite(splitFrom ? "mini" : variant);
  } else {
    sprite = document.createElement("img");
    sprite.className = "enemy-sprite";
    const spriteVariant = usesRavineSprite ? "ravine-" + (metal ? "metal" : resonator ? "resonator" : variant) : variant;
    sprite.src = fireFox ? "enemies/firefox-idle.png" : "enemies/" + spriteVariant + "-idle.png";
    sprite.alt = fireFox ? t("火走り") : "";
  }
  const body = document.createElement("div");
  body.className = "enemy-body";
  if (!singleSprite) body.style.setProperty("--walk-sheet", 'url("enemies/' + variant + '-walk.png")');
  body.append(sprite);
  if (boss && !singleSprite) {
    bossFrames ??= renderBossFrames();
    bossFrames.then(frames => {
      if (!frames) return;
      sprite.src = frames[0];
      body.style.setProperty("--walk-sheet", 'url("' + frames[1] + '")');
    });
  }
  if (healer && volcano) {
    const castSprite = volcanoSprite("cast");
    castSprite.classList.add("enemy-cast-sprite");
    body.append(castSprite);
  } else if (healer) {
    const castSprite = document.createElement("img");
    castSprite.className = "enemy-sprite enemy-cast-sprite";
    castSprite.src = "enemies/healer-cast.png";
    castSprite.alt = "";
    body.append(castSprite);
  }
  el.append(body);
  el.append(document.createElement("i"));
  effects.append(el);
  const [x, y] = path[0];
  const enemy = {
    el, boss, heavy, splitter, treasure, resonator, metal, fireFox, hp, maxHp:hp,
    singleSplit:splitter && slimeRush,
    acceleratesWhenHurt:ravine && fast,
    speed:boss ? .72 : (heavy || healer) ? .85 : fast ? 2.45 : fireFox ? 1.85 : treasure ? 2.1 : splitFrom ? 1.7 : 1.48,
    slow:0, progress:splitProgress, x, y,
    reward:treasure ? treasureReward : heavy ? 7 : healer ? 6 : splitFrom ? 1 : 4,
    healCooldown:healer ? 0 : undefined
  };
  if (ravine && (boss || heavy)) setEnemyGuard(enemy, boss ? 2 + Math.floor(wave / 5) : 2);
  enemies.push(enemy);
  if (splitFrom) {
    positionEnemy(enemy);
    el.style.setProperty("--hp", "100%");
  }
  if (boss) note(t("第{0}ウェーブの{1}が出現しました。", wave, t(volcano ? "熔竜王" : ravine ? "巨晶核" : "ボス")));
  if (metal) {
    const hpBadge = document.createElement("span");
    hpBadge.className = "metal-hp";
    hpBadge.textContent = hp;
    el.append(hpBadge);
    enemy.hpBadge = hpBadge;
    note(t("メタル敵が出現しました。破甲が効いている間は通常どおりダメージが通ります。"));
  }
  if (treasure) {
    showSparklePulse(x, y, "treasure-flash");
    note(t(volcano ? "黄金コガネが出現しました。倒すと{0} Gを獲得できます。" : "宝運びが出現しました。倒すと{0} Gを獲得できます。", treasureReward));
  }
}

function setEnemyGuard(enemy, hits) {
  if (hits === 0 && enemy.guard > 0 && enemy.sunder && activeRewards.has("sunder-fracture")) {
    enemy.fractureUntil = combatTime + 2;
  }
  enemy.guard = hits;
  if (hits > 0) enemy.el.dataset.guard = hits;
  else delete enemy.el.dataset.guard;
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

function positionEffect(el, x, y) {
  el.style.left = ((x + .5) / columns * 100) + "%";
  el.style.top = ((y + .5) / rows * 100) + "%";
}

function fireBlast(target, type, damage) {
  const {range, additionalTargets, damageRatio} = type.blast;
  const nearby = [];
  for (const enemy of enemies) {
    if (enemy === target || enemy.hp <= 0) continue;
    const distance = Math.hypot(enemy.x - target.x, enemy.y - target.y);
    if (distance <= range) nearby.push({enemy, distance});
  }
  nearby.sort((a, b) => a.distance - b.distance);
  for (const {enemy} of nearby.slice(0, additionalTargets)) {
    if (activeRewards.has("fire-guard") && !enemy.recovery && enemy.guard >= 2 &&
        (enemy.fireGuardReadyAt ?? 0) <= combatTime) {
      setEnemyGuard(enemy, enemy.guard - 1);
      enemy.fireGuardReadyAt = combatTime + 3;
    }
    dealDamage(enemy, type, damage * damageRatio);
  }
  const impact = document.createElement("div");
  impact.className = "fire-impact";
  positionEffect(impact, target.x, target.y);
  impact.style.width = (range * 2 / columns * 100) + "%";
  impact.addEventListener("animationend", () => impact.remove(), {once:true});
  effects.append(impact);
  if (activeRewards.has("fire")) {
    const dps = damage * (activeRewards.has("fire-upgrade") ? .55 : .5);
    const x = Math.round(target.x * 2) / 2;
    const y = Math.round(target.y * 2) / 2;
    const key = x + "," + y;
    const existing = embers.get(key);
    if (existing) {
      existing.remaining = 1.5;
      existing.dps = Math.max(existing.dps, dps);
    } else {
      const el = document.createElement("div");
      el.className = "fire-embers";
      positionEffect(el, x, y);
      el.style.width = (1.2 / columns * 100) + "%";
      effects.prepend(el);
      embers.set(key, {x, y, el, type, dps, remaining:1.5});
    }
  }
}

function updateEmbers(dt) {
  if (!embers.size) return;
  for (const enemy of enemies) {
    if (enemy.hp <= 0) continue;
    let strongest;
    let damage = 0;
    for (const ember of embers.values()) {
      const amount = ember.dps * Math.min(dt, ember.remaining);
      if (amount <= damage || Math.hypot(enemy.x - ember.x, enemy.y - ember.y) > .6) continue;
      strongest = ember;
      damage = amount;
    }
    if (strongest) dealDamage(enemy, strongest.type, damage, false, Math.min(dt, strongest.remaining));
  }
  for (const [key, ember] of embers) {
    ember.remaining -= dt;
    if (ember.remaining > 0) continue;
    ember.el.remove();
    embers.delete(key);
  }
}

function firePiercingShot(tower, target, damage) {
  const dx = target.x - tower.x;
  const dy = target.y - tower.y;
  const length = Math.hypot(dx, dy);
  if (!length) return;
  let next;
  let nearest = 2;
  for (const enemy of enemies) {
    if (enemy === target || enemy.hp <= 0) continue;
    const x = enemy.x - target.x;
    const y = enemy.y - target.y;
    const ahead = (x * dx + y * dy) / length;
    if (ahead <= 0 || ahead >= nearest || Math.abs(x * dy - y * dx) / length > .35) continue;
    next = enemy;
    nearest = ahead;
  }
  if (next) {
    dealDamage(next, tower.type, damage * (activeRewards.has("sniper-upgrade") ? .55 : .5));
    beam(target, next, tower.type);
  }
}

function dropBonusCoins(enemy) {
  const drop = document.createElement("div");
  drop.className = "coin-drop";
  positionEffect(drop, enemy.x, enemy.y);
  for (let index = 0; index < 3; index++) drop.append(document.createElement("span"));
  drop.addEventListener("animationend", () => drop.remove(), {once:true});
  effects.append(drop);
}

function showSparklePulse(x, y, variant) {
  const pulse = document.createElement("div");
  pulse.className = "sparkle-pulse";
  if (variant) pulse.classList.add(variant);
  positionEffect(pulse, x, y);
  effects.append(pulse);
  shots.push({el:pulse, time:.6});
}

function healAlly(healer, dt) {
  healer.healCooldown = Math.max(0, healer.healCooldown - dt);
  if (healer.healCooldown > 0 || healer.stoppedFor) return;
  const preparing = healer.healWindup > 0;
  if (preparing) {
    healer.healWindup = Math.max(0, healer.healWindup - dt);
    if (healer.healWindup > 1e-9) return;
    healer.healWindup = 0;
  }
  let target;
  for (const enemy of enemies) {
    if (enemy.poison || enemy.recovery || enemy.hp <= 0 || enemy.hp >= enemy.maxHp) continue;
    if (Math.hypot(enemy.x - healer.x, enemy.y - healer.y) > 1.8) continue;
    if (!target || enemy.hp / enemy.maxHp < target.hp / target.maxHp) target = enemy;
  }
  if (!target) return;
  if (!preparing) {
    healer.healWindup = enemyHealWindup;
    return;
  }
  healer.healCooldown = enemyHealDuration + enemyHealCooldown;
  target.recovery = {healer, initialHp:target.hp, elapsed:0};
  healer.casting = true;
  healer.el.classList.add("casting");
  healer.el.dataset.walk = "";
  target.el.dataset.walk = "";
  target.el.classList.add("recovering");
  showSparklePulse(target.x, target.y);
}

function advanceRecovery(enemy, dt) {
  const recovery = enemy.recovery;
  recovery.elapsed += dt;
  if (recovery.elapsed >= enemyHealDuration - 1e-9) {
    enemy.hp = enemy.maxHp;
    enemy.recovery = undefined;
    enemy.el.classList.remove("recovering");
    recovery.healer.casting = false;
    recovery.healer.el.classList.remove("casting");
    return;
  }
  enemy.hp = recovery.initialHp + (enemy.maxHp - recovery.initialHp) * recovery.elapsed / enemyHealDuration;
}

function fireCannon(tower, target, damage) {
  const el = document.createElement("div");
  el.className = "cannonball";
  positionEffect(el, tower.x, tower.y);
  effects.append(el);
  cannonballs.push({el, x:tower.x, y:tower.y, type:tower.type, target, damage});
}

function updateCannonballs(dt) {
  cannonballs = cannonballs.filter(ball => {
    const {el, target, type, damage} = ball;
    if (phase !== "running" || target.hp <= 0 || target.escaped) {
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
      positionEffect(el, ball.x, ball.y);
      return true;
    }
    el.className = "cannon-impact";
    positionEffect(el, target.x, target.y);
    shots.push({el, time:.15});
    const damaged = dealDamage(target, type, damage);
    if (activeRewards.has("cannon-shrapnel")) {
      let victim;
      let nearestDistance = 1;
      for (const enemy of enemies) {
        if (enemy === target || enemy.hp <= 0 || enemy.escaped || enemy.recovery) continue;
        const distance = Math.hypot(enemy.x - target.x, enemy.y - target.y);
        if (distance > nearestDistance || (victim && distance === nearestDistance)) continue;
        victim = enemy;
        nearestDistance = distance;
      }
      if (victim) dealDamage(victim, type, damage * .3);
    }
    if (damaged && target.hp > 0) pushEnemy(target, type);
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

function chainLightning(first, tower, damage) {
  const {type} = tower;
  const hit = new Set([first]);
  let previous = first;
  let chainDamage = damage;
  while (hit.size < 3) {
    let nearest;
    let nearestDistance = Infinity;
    let nearestMarked = false;
    for (const enemy of enemies) {
      if (enemy.hp <= 0 || hit.has(enemy)) continue;
      const distance = Math.hypot(enemy.x - previous.x, enemy.y - previous.y);
      if (distance > type.chainRange) continue;
      const marked = enemy.lightningMarkUntil > combatTime && enemy.lightningMarkTower !== tower;
      if ((marked && !nearestMarked) || (marked === nearestMarked && distance < nearestDistance)) {
        nearest = enemy;
        nearestDistance = distance;
        nearestMarked = marked;
      }
    }
    if (!nearest) break;
    chainDamage *= .6;
    dealDamage(nearest, type, chainDamage * (nearestMarked ? 1.2 : 1));
    if (hit.size === 1 && tower.charged) {
      stopEnemy(nearest, activeRewards.has("lightning-upgrade") ? .45 : .4);
      tower.charged = false;
    }
    beam(previous, nearest, type);
    hit.add(nearest);
    previous = nearest;
  }
  if (hit.size === 1 && activeRewards.has("lightning")) tower.charged = true;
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
  const walking = enemy.baseAttackTime === undefined && !(enemy.stoppedFor > 0) && !enemy.casting && !enemy.recovery;
  const walkFrame = Math.floor(enemy.progress * (enemy.speed > 2 ? 10 : 8)) % 4;
  enemy.el.dataset.walk = walking ? walkFrame : "";
  // Keep the larger dragon inside the board at both gates.
  const centerX = enemy.boss && currentCourse === "volcano"
    ? Math.max(.7, Math.min(columns - .7, enemy.x + .5))
    : enemy.x + .5;
  enemy.el.style.left = (centerX / columns * 100) + "%";
  enemy.el.style.top = ((enemy.y + .5) / rows * 100) + "%";
  enemy.el.classList.toggle("chilled", enemy.slow > 0 && walking);
}

function knockbackDistance(type, enemyClass) {
  return type.knockback[enemyClass] * towerEffectMultipliers.get(type);
}

function stopEnemy(enemy, duration) {
  if (enemy.hp > 0 && !enemy.boss && !enemy.casting && !enemy.recovery) {
    enemy.stoppedFor = Math.max(enemy.stoppedFor ?? 0, duration);
  }
}

function pushEnemy(enemy, type) {
  if (enemy.knockbackLockout > 0 || enemy.casting) return;
  const {knockback} = type;
  const distance = knockbackDistance(type, enemy.boss ? "boss" : enemy.heavy ? "heavy" : "normal");
  const previousProgress = enemy.progress;
  enemy.progress = Math.max(0, enemy.progress - distance);
  enemy.baseAttackTime = undefined;
  enemy.hasHitBase = false;
  enemy.stoppedFor = Math.max(enemy.stoppedFor ?? 0, enemy.boss ? 0 : knockback.stopDuration);
  enemy.knockbackLockout = enemy.stoppedFor + knockback.cooldown;
  positionEnemy(enemy);
  if (activeRewards.has("knockback")) {
    let trailing;
    for (const other of enemies) {
      if (other === enemy || other.hp <= 0 || other.progress >= previousProgress || other.progress < enemy.progress) continue;
      if (!trailing || other.progress > trailing.progress) trailing = other;
    }
    if (trailing) stopEnemy(trailing, activeRewards.has("knockback-upgrade") ? .5 : .45);
  }
}

function applyPoison(enemy, poison) {
  enemy.poison = poison;
  enemy.el.classList.add("poisoned");
  if (activeRewards.has("poison-erosion")) enemy.erosion = {type:poison.type, remaining:3};
}

function spreadDefeatEffects(enemy) {
  const spreadSlow = activeRewards.has("slow") && enemy.slow > 0;
  const poison = activeRewards.has("poison") && enemy.poison;
  if (!spreadSlow && !poison) return;
  let poisonTarget;
  let poisonDistance = activeRewards.has("poison-upgrade") ? 1.4 : 1.25;
  for (const other of enemies) {
    if (other.hp <= 0 || other.recovery) continue;
    const distance = Math.hypot(other.x - enemy.x, other.y - enemy.y);
    if (spreadSlow && distance <= 1 && other.baseAttackTime === undefined &&
        (other.slow <= 0 || other.slowPercent <= enemy.slowPercent)) {
      other.slowPercent = enemy.slowPercent;
      other.slow = Math.max(other.slow, activeRewards.has("slow-upgrade") ? .6 : .5);
      other.el.classList.add("chilled");
    }
    if (poison && !other.poison && distance <= poisonDistance) {
      poisonTarget = other;
      poisonDistance = distance;
    }
  }
  if (poisonTarget) applyPoison(poisonTarget, {...poison});
}

const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

function leaveVentTrail(enemy) {
  if (reducedMotion.matches || Math.abs(enemy.progress - enemy.lastFlameStep) < .15) return;
  enemy.lastFlameStep = enemy.progress;
  const flame = document.createElement("span");
  flame.className = "vent-flame";
  flame.style.left = enemy.el.style.left;
  flame.style.top = enemy.el.style.top;
  flame.style.setProperty("--drift", (Math.random() * 90 - 45) + "%");
  flame.addEventListener("animationend", () => flame.remove(), {once:true});
  effects.prepend(flame);
}

function ventSpeed(enemy) {
  const vents = courses[currentCourse].vents;
  if (!vents) return 1;
  const boosted = vents.some(step => enemy.progress >= step && enemy.progress < step + 4);
  enemy.el.classList.toggle("vent-boost", boosted);
  return boosted ? (enemy.fireFox ? 2 : 1.5) : 1;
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
  combatTime += dt;
  updateEmbers(dt);
  let changed = false;
  defenseIncomeCredit += dt * (activeRewards.has("passive-gold") ? 1.1 : 1);
  const defenseIncome = Math.floor(defenseIncomeCredit + 1e-9);
  if (defenseIncome > 0) {
    defenseIncomeCredit = Math.max(0, defenseIncomeCredit - defenseIncome);
    gold += defenseIncome;
    changed = true;
  }
  spawnIn -= dt;
  if (spawnOrder.length && spawnIn <= 0) {
    if (healerPending) {
      spawn({healer:true});
      healerPending = false;
    } else {
      const slot = spawnOrder.pop();
      spawn({slot});
      healerPending = healerSlots.has(slot);
    }
    spawnIn = .72;
  }
  let treasureEscaped = false;
  for (const enemy of enemies) {
    if (enemy.hp <= 0) continue;
    if (enemy.bountyTime > 0) {
      enemy.bountyTime = Math.max(0, enemy.bountyTime - dt);
      if (enemy.bountyTime === 0) {
        enemy.bountyTower = undefined;
        enemy.el.classList.remove("bounty-marked");
      }
    }
    if (enemy.poison) {
      const poison = enemy.poison;
      const elapsed = Math.min(dt, poison.remaining);
      // 毒は経過時間で処理するため、メタル敵には1秒あたり1ダメージ。
      dealDamage(enemy, poison.type, poison.damagePerSecond * elapsed, false, elapsed);
      poison.remaining -= elapsed;
      if (poison.remaining <= 0) {
        enemy.poison = undefined;
        enemy.el.classList.remove("poisoned");
      }
      if (enemy.hp <= 0) continue;
    }
    if (enemy.erosion) {
      const erosion = enemy.erosion;
      const elapsed = Math.min(dt, erosion.remaining);
      if (!enemy.recovery) applyDamage(enemy, erosion.type, enemy.maxHp * .01 * elapsed);
      erosion.remaining -= elapsed;
      if (erosion.remaining <= 0) enemy.erosion = undefined;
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
    const stoppedTime = Math.min(dt, enemy.stoppedFor ?? 0);
    enemy.stoppedFor = Math.max(0, (enemy.stoppedFor ?? 0) - stoppedTime);
    if (enemy.baseAttackTime !== undefined) {
      enemy.baseAttackTime += dt - stoppedTime;
      enemy.slow = Math.max(0, enemy.slow - dt);
      continue;
    }
    enemy.slow -= stoppedTime;
    if (enemy.casting || enemy.recovery) {
      enemy.slow = Math.max(0, enemy.slow - (dt - stoppedTime));
      continue;
    }
    const movingTime = dt - stoppedTime;
    const acceleration = enemy.acceleratesWhenHurt && enemy.hp <= enemy.maxHp / 2 ? 1.3 : 1;
    const boost = ventSpeed(enemy);
    if (boost > 1 && movingTime > 0) leaveVentTrail(enemy);
    const speed = enemy.speed * acceleration * boost * (enemy.slow > 0 ? 1 - enemy.slowPercent / 100 : 1);
    const lastStep = path.length - 1;
    const timeToBase = (lastStep - enemy.progress) / speed;
    enemy.slow -= movingTime;
    if (movingTime >= timeToBase) {
      if (enemy.treasure) {
        enemy.escaped = true;
        enemy.el.remove();
        treasureEscaped = true;
        continue;
      }
      enemy.progress = lastStep;
      enemy.baseAttackTime = movingTime - timeToBase;
    } else {
      enemy.progress += movingTime * speed;
    }
    positionEnemy(enemy);
  }
  if (treasureEscaped) enemies = enemies.filter(enemy => !enemy.escaped);
  for (const tower of towers) {
    if (tower.type.support) continue;
    if (tower.switchTarget?.hp <= 0) {
      tower.cooldown *= .5;
      tower.switchTarget = undefined;
    }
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
    tower.cooldown = attackDelay(tower);
    towerAudio.fire(type);
    const levelsGained = tower.level - 1;
    const damageMultiplier = towerDamageMultiplier(tower);
    const distantShot = type === towerRewards[1].type && activeRewards.has("sniper-range") &&
      Math.hypot(target.x - tower.x, target.y - tower.y) >= type.range * 2 / 3;
    const damage = type.damage * damageMultiplier * (distantShot ? 1.15 : 1);
    if (type.projectileSpeed) {
      fireCannon(tower, target, damage);
      continue;
    }
    const guarded = target.guard > 0 && !target.recovery;
    const damaged = dealDamage(target, type, damage, true, 1, tower);
    if (type === towerRewards[0].type && activeRewards.has("rapid-switch")) tower.switchTarget = target;
    beam(tower, target, type);
    if (type.chainRange) {
      if (damaged && target.hp > 0 && activeRewards.has("lightning-rod")) {
        target.lightningMarkTower = tower;
        target.lightningMarkUntil = combatTime + 2;
      }
      chainLightning(target, tower, damage);
    }
    if (type.blast) fireBlast(target, type, damage);
    if (type === towerRewards[0].type && activeRewards.has("rapid")) {
      tower.hitStreak = damaged ? (tower.lastTarget === target ? tower.hitStreak : 0) + 1 : 0;
      tower.lastTarget = target;
      if (tower.hitStreak === 5) {
        tower.hitStreak = 0;
        if (target.hp > 0) dealDamage(target, type, damage * (activeRewards.has("rapid-upgrade") ? 1.1 : 1));
      }
    }
    if (type.sunder && target.hp > 0 && (damaged || (guarded &&
        (activeRewards.has("sunder") || activeRewards.has("sunder-fracture"))))) {
      const percent = sunderPercent(type, levelsGained);
      if (!target.sunder || percent >= target.sunder.percent) {
        const remaining = type.sunder.duration + (activeRewards.has("sunder-upgrade") ? .3 : 0);
        target.sunder = {percent, remaining};
        target.el.classList.add("sundered");
      }
    }
    if (type.slow && activeRewards.has("frost-freeze")) {
      tower.freezeHits = damaged ? (tower.freezeTarget === target ? tower.freezeHits : 0) + 1 : 0;
      tower.freezeTarget = target;
      if (tower.freezeHits === 3) {
        tower.freezeHits = 0;
        if (target.hp > 0 && !target.boss && (target.freezeReadyAt ?? 0) <= combatTime) {
          stopEnemy(target, .25);
          target.freezeReadyAt = combatTime + 3;
        }
      }
    }
    if (!damaged) continue;
    if (type === towerRewards[1].type && activeRewards.has("sniper")) firePiercingShot(tower, target, damage);
    if (type.killGoldMultiplier && activeRewards.has("gold-mark") && target.hp > 0 && Math.random() < .3) {
      target.bountyTime = activeRewards.has("gold-mark-upgrade") ? 3.4 : 3;
      target.bountyTower = tower;
      target.el.classList.add("bounty-marked");
    }
    if (type.slow && target.baseAttackTime === undefined) {
      const slowPercent = type.slow.percent + type.slow.percentPerLevel * levelsGained;
      if (target.slow <= 0 || slowPercent >= target.slowPercent) {
        target.slowPercent = slowPercent;
        target.slow = slowDuration(type, levelsGained);
        target.el.classList.add("chilled");
      }
    }
    if (type.poison && target.hp > 0) {
      const damagePerSecond = type.poison.damagePerSecond * damageMultiplier;
      if (!target.poison || damagePerSecond >= target.poison.damagePerSecond) {
        applyPoison(target, {type, damagePerSecond, remaining:type.poison.duration});
      }
    }
  }
  for (const enemy of enemies) {
    if (enemy.hp <= 0) spreadDefeatEffects(enemy);
    if (enemy.recovery) advanceRecovery(enemy, dt);
  }
  for (const enemy of enemies) {
    if (enemy.hp > 0 && enemy.healCooldown !== undefined) healAlly(enemy, dt);
  }
  let kills = 0;
  const defeatedSlimes = [];
  const lifeBeforeHits = life;
  let baseUnderAttack = false;
  let bossHit = false;
  enemies = enemies.filter(enemy => {
    if (enemy.hp > 0) {
      const hits = Math.floor((enemy.baseAttackTime ?? 0) + 1e-9);
      if (hits > 0) {
        enemy.baseAttackTime = Math.max(0, enemy.baseAttackTime - hits);
        const bossDamage = activeRewards.has("boss-shield") ? 2 : 3;
        life = Math.max(0, life - hits * (enemy.boss ? bossDamage : 1));
        enemy.hasHitBase = true;
        if (enemy.boss) bossHit = true;
        changed = true;
      }
      if (enemy.stoppedFor > 0) enemy.hasHitBase = false;
      if (enemy.hasHitBase) baseUnderAttack = true;
      enemy.el.style.setProperty("--hp", (enemy.hp / enemy.maxHp * 100) + "%");
      if (enemy.hpBadge) enemy.hpBadge.textContent = Math.ceil(enemy.hp);
      return true;
    }
    gold += enemy.reward;
    if (enemy.boss && activeRewards.has("boss-purse")) gold += 5;
    if (enemy.treasure) note(t("宝運びを撃破。 {0} Gを獲得しました。", enemy.reward));
    kills++;
    if (enemy.boss) recordStat("bossKills", progress.bossKills + 1);
    if (enemy.boss) burstBoss(enemy);
    if (enemy.splitter) defeatedSlimes.push(enemy);
    if (enemy.resonator) {
      for (const ally of enemies) {
        if (ally.hp > 0 && !ally.guard && Math.hypot(ally.x - enemy.x, ally.y - enemy.y) <= 1.6) {
          setEnemyGuard(ally, 1);
        }
      }
    }
    enemy.el.remove();
    changed = true;
    return false;
  });
  document.body.classList.toggle("base-under-attack", life > 0 && baseUnderAttack);
  if (life < lifeBeforeHits) {
    baseDamaged = true;
    const danger = maxLife * .2;
    towerAudio.baseHit(bossHit, life > 0 && life <= danger && lifeBeforeHits > danger);
  }
  for (const slime of defeatedSlimes) {
    const spacing = .4;
    const center = Math.max(spacing, Math.min(path.length - 1 - spacing, slime.progress));
    // Three parents each release one mini instead of one parent releasing three.
    for (const splitProgress of slime.singleSplit ? [center] : [center - spacing, center, center + spacing]) {
      spawn({splitFrom:slime, splitProgress});
    }
  }
  if (kills) {
    recordStat("totalKills", progress.totalKills + kills);
    const credit = progress.crystalRemainder + kills;
    progress.crystals += Math.floor(credit / killsPerCrystal);
    progress.crystalRemainder = credit % killsPerCrystal;
  }
  const cleared = life > 0 && !spawnOrder.length && !enemies.length;
  if (life === 0 || cleared) {
    for (const ember of embers.values()) ember.el.remove();
    embers.clear();
  }
  if (life === 0) {
    selectMergeSource(null);
    gold = runStartingGold;
    for (const enemy of enemies) enemy.el.remove();
    enemies = [];
    phase = "lost";
    towerAudio.defeat();
    renderSelectedRewards();
    if (waveRewardsDialog.open) waveRewardsDialog.close();
    waveRewardStatus.hidden = true;
    note(t("基地が陥落しました。ゴールドが初期値に戻りました。リセットで再挑戦できます。"));
    get("defeat-wave").textContent = wave;
    get("defeat-best").textContent = getBestWave() || "—";
    defeat.showModal();
    account.queueCloudSave();
    changed = true;
  } else if (cleared) {
    if (!baseDamaged) recordStat("flawlessWave", wave);
    phase = "ready";
    renderSelectedRewards();
    const recovered = life < maxLife;
    life = Math.min(maxLife, life + 1);
    const clearGold = waveReward + (activeRewards.has("clear-gold") ? 3 : 0);
    gold += clearGold;
    const crystalReward = Math.max(1, Math.floor(wave / 10)) * (courses[currentCourse].clearCrystalMultiplier ?? 1);
    progress.crystals += crystalReward;
    const unlocked = recordBestWave();
    if (wave % 10 === 0 && account.isSignedIn()) account.queueCloudSave();
    if (wave % 5 === 0) awardWaveReward();
    const rewardMessage = t("ウェーブ突破。防衛報酬 {0} G と {1} C を獲得しました。", clearGold, crystalReward) +
      (recovered ? t(" 基地HPが1回復しました。") : "");
    if (unlocked.length > 0) {
      note(rewardMessage);
      showTowerUnlock(unlocked);
    } else if (autoWave) {
      scheduleNextWave(rewardMessage + " ");
    } else {
      note(rewardMessage);
    }
    changed = true;
  }
  if (kills || cleared) saveProgress();
  if (changed) refresh();
}

loadCourse(currentCourse);
const headerMenu = get("header-menu");
document.addEventListener("click", event => {
  if (headerMenu.open && !headerMenu.contains(event.target)) headerMenu.open = false;
});
headerMenu.addEventListener("keydown", event => {
  if (event.key === "Escape" && headerMenu.open) {
    headerMenu.open = false;
    headerMenu.querySelector("summary").focus();
  }
});
headerMenu.addEventListener("click", event => {
  if (event.target.closest("button")) {
    headerMenu.open = false;
    headerMenu.querySelector("summary").focus();
  }
}, true);

get("game-language").onchange = event => {
  gameLanguage = event.target.value === "en" ? "en" : "ja";
  try {
    localStorage.setItem(languageKey, gameLanguage);
  } catch {
    // The selected language still applies to the current page.
  }
  applyLanguage();
  account.renderCloudStatus();
  towerAudio.render();
  const history = get("message-history");
  for (const entry of history.children) {
    if (entry.dataset.messageKey) entry.textContent = t(entry.dataset.messageKey);
  }
  if (history.firstElementChild) get("status").textContent = history.firstElementChild.textContent;
  updateGateLabels(courses[currentCourse]);
  autoWaveButton.firstElementChild.textContent = t(autoWave ? "オン" : "オフ");
  for (const [index, {button: choice}] of choices.entries()) {
    const type = types[index];
    choice.firstChild.data = t(type.name);
    choice.querySelector(".shop-description").textContent = " · " + t(type.detail);
    const requirement = choice.querySelector(".tower-unlock-requirement");
    if (requirement) requirement.textContent = t(unlockRequirement);
  }
  for (const ranking of [damageByType, purchasesByType]) {
    for (const [type, stats] of ranking) stats.name.textContent = t(type.name);
  }
  renderSelectedRewards();
  updateTowerDetails();
  account.updateAccountControls();
  refresh();
};
account.restoreCloudSession();
let previous;
function frame(now) {
  const paused = account.pausesGame() || achievementDialog.open;
  if (previous !== undefined && !paused) {
    const dt = Math.min(.05, (now - previous) / 1000);
    for (let step = 0; step < gameSpeed; step++) update(dt);
  }
  towerAudio.updateMusic(phase !== "lost", currentCourse);
  previous = now;
  if (damageRankingDirty) renderDamageRanking();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
