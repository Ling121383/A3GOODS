// =======================
// Google Sheet JSON
// =======================
// 第 1 個分頁：商品資料
const url = "https://opensheet.elk.sh/15jS8UB4upC_BCItFGRnozbDJepu_3NDi6L-E6df7KqM/1";

// 沒有圖片時的備用圖（內嵌 SVG，不依賴外部網站）
const PLACEHOLDER =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300" viewBox="0 0 300 300">
      <rect width="300" height="300" fill="#ebe9f5"/>
      <text x="150" y="158" font-size="22" text-anchor="middle" fill="#8a87a8"
            font-family="sans-serif">NO IMAGE</text>
    </svg>`
  );

let allItems = [];

let currentSeries = "all";
let currentTroupe = "all"; // "all" 或組別名稱（春組…）
let currentCharacter = "all";
let currentType = "all";
let currentSubtype = "all";
let currentFilters = [];
let currentKeyword = "";

// =======================
// 內建組別與角色名單
// 每位角色：[顯示名稱, 其他寫法...]。Sheet 裡寫哪一種寫法都認得，網頁統一顯示第一個名稱。
// 要新增角色或改名，直接改這裡。不在名單裡的角色會自動歸到「其他」。
// =======================
const TROUPES = {
  "春組": [
    ["佐久間咲也", "咲也"],
    ["碓冰真澄", "碓氷真澄", "真澄"],
    ["皆木綴", "綴"],
    ["茅崎至", "茅ヶ崎至", "茅ケ崎至", "至"],
    ["希特隆", "シトロン"],
    ["卯木千景", "千景"]
  ],
  "夏組": [
    ["皇天馬", "天馬"],
    ["瑠璃川幸", "琉璃川幸", "幸"],
    ["向坂椋", "椋"],
    ["斑鳩三角", "三角"],
    ["三好一成", "一成"],
    ["兵頭九門", "九門"]
  ],
  "秋組": [
    ["攝津萬里", "摂津万里", "攝津万里", "萬里", "万里"],
    ["兵頭十座", "十座"],
    ["七尾太一", "太一"],
    ["伏見臣", "臣"],
    ["古市左京", "左京"],
    ["泉田莇", "莇"]
  ],
  "冬組": [
    ["月岡紬", "紬"],
    ["高遠丞", "丞"],
    ["御影密", "密"],
    ["有栖川譽", "有栖川誉", "譽", "誉"],
    ["雪白東", "東"],
    ["蓋伊", "盖伊", "ガイ"]
  ]
};

const TROUPE_NAMES = [...Object.keys(TROUPES), "其他"];

const canonOf = {};       // 任何寫法 → 顯示名稱
const troupeOfCanon = {}; // 顯示名稱 → 組別
const rosterOrder = {};   // 顯示名稱 → 在該組的順序
Object.entries(TROUPES).forEach(([troupe, list]) => {
  list.forEach(([main, ...aliases], i) => {
    [main, ...aliases].forEach(n => (canonOf[n] = main));
    troupeOfCanon[main] = troupe;
    rosterOrder[main] = i;
  });
});

let charTroupes = {};       // 角色 → 所屬組別陣列
let orderedCharacters = []; // 角色下拉選單的順序
let troupeList = [];        // 組別下拉選單的選項

// 一個商品的角色與組別，完全依照 Sheet 的欄位（不會從商品名稱猜）：
// character 欄：填角色名字（簡稱也可以，例如 咲也），多位用逗號隔開
//   → 組別由內建名單自動判斷；不在名單裡的角色歸到「其他」
// troupe 欄（選用）：沒有特定角色時可直接填組別，例如 春夏秋冬
function itemInfo(item) {
  if (item._info) return item._info;

  const characters = new Set();
  const troupes = new Set();

  splitList(item.character).forEach(t => {
    if (TROUPES[t] || t === "其他") troupes.add(t); // character 欄直接寫「春組」也認得
    else if (/^[春夏秋冬]+$/.test(t)) [...t].forEach(ch => troupes.add(ch + "組"));
    else characters.add(canonOf[t] || t);
  });
  splitTroupes(item.troupe).forEach(t => troupes.add(TROUPES[t] ? t : "其他"));

  item._info = { characters: [...characters], troupes };
  return item._info;
}

// 商品的角色清單（顯示名稱）
function charList(item) {
  return itemInfo(item).characters;
}

// 一個商品屬於哪些組別：標示的組別 + 角色所屬組別；都沒有就是「其他」
function itemTroupeSet(item) {
  const info = itemInfo(item);
  const set = new Set(info.troupes);
  info.characters.forEach(c => set.add(troupeOfCanon[c] || "其他"));
  if (!set.size) set.add("其他");
  return set;
}

// 把「A,B」「A，B」「A、B」（或儲存格內換行）都拆成陣列
function splitList(str) {
  return String(str || "")
    .split(/[,，、\n]/)
    .map(s => s.trim())
    .filter(Boolean);
}

// 組別欄專用：同一格可以用逗號、頓號、斜線、空格、換行隔開，
// 也可以直接連著寫「春夏秋冬」，會自動拆成 春組、夏組、秋組、冬組
function splitTroupes(str) {
  const out = [];
  String(str || "")
    .split(/[,，、;；\/／|｜・\s]+/)
    .map(t => t.trim())
    .filter(Boolean)
    .forEach(t => {
      if (/^[春夏秋冬]+$/.test(t)) {
        [...t].forEach(ch => out.push(ch + "組"));
      } else {
        out.push(t);
      }
    });
  return [...new Set(out)];
}

// 把資料表內容放進 HTML 前先轉義，避免特殊符號弄壞版面
function esc(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// 欄名容錯：前後空格、大小寫不同都可以，「角色」「組別」也認得
const HEADER_ALIAS = { "角色": "character", "組別": "troupe" };

function normalizeRow(row) {
  const out = {};
  Object.keys(row).forEach(k => {
    const key = k.trim();
    out[HEADER_ALIAS[key] || key.toLowerCase()] = row[k];
  });
  return out;
}

// ===== 載入資料 =====
fetch(url)
  .then(res => {
    if (!res.ok) throw new Error("HTTP " + res.status);
    return res.json();
  })
  .then(data => {
    allItems = data.map(normalizeRow);

    // 還原狀態
    loadState();

    populateSeries();
    buildCharacterGroups();
    populateTroupes();
    populateCharacters();
    generateTypeButtons();

    closeAllSubmenus();
    displayItems();

    // 還原下拉選單 & 搜尋框
    document.getElementById("seriesSelect").value = currentSeries;
    document.getElementById("troupeSelect").value = currentTroupe;
    document.getElementById("characterSelect").value = currentCharacter;
    document.getElementById("tagSearch").value = currentKeyword;

    // 還原滾動位置
    setTimeout(() => {
      window.scrollTo(0, Number(localStorage.getItem("scrollY")) || 0);
    }, 100);
  })
  .catch(err => {
    console.error(err);
    document.getElementById("item-list").innerHTML =
      `<p style="grid-column:1/-1;text-align:center;">資料載入失敗，請重新整理頁面。</p>`;
  });

// =======================
// 儲存狀態
// =======================
function saveState() {
  localStorage.setItem("series", currentSeries || "all");
  localStorage.setItem("troupe", currentTroupe || "all");
  localStorage.setItem("character", currentCharacter || "all");
  localStorage.setItem("type", currentType || "all");
  localStorage.setItem("subtype", currentSubtype || "all");

  localStorage.setItem(
    "filters",
    JSON.stringify(Array.isArray(currentFilters) ? currentFilters : [])
  );

  localStorage.setItem("keyword", currentKeyword || "");
  localStorage.setItem("scrollY", window.scrollY || 0);
}

// =======================
// 還原狀態
// =======================
function loadState() {
  currentSeries = localStorage.getItem("series") || "all";
  currentTroupe = localStorage.getItem("troupe") || "all";
  currentCharacter = localStorage.getItem("character") || "all";
  currentType = localStorage.getItem("type") || "all";
  currentSubtype = localStorage.getItem("subtype") || "all";

  try {
    const f = JSON.parse(localStorage.getItem("filters"));
    currentFilters = Array.isArray(f) ? f : [];
  } catch {
    currentFilters = [];
  }

  currentKeyword = localStorage.getItem("keyword") || "";
}

// =======================
// 商品顯示
// =======================
function displayItems() {
  const container = document.getElementById("item-list");
  container.innerHTML = "";

  const keyword = currentKeyword.toLowerCase();

  const filtered = allItems.filter(item => {
    // 種類、子分類、系列都可以在同一格填多個（逗號、頓號或換行隔開）
    const types = splitList(item.type);
    const filters = splitList(item.filter);
    const subtypes = splitList(item.subtype);
    const seriesList = splitList(item.series);
    const characters = charList(item);

    const passFilters =
      !currentFilters.length ||
      currentFilters.every(f => filters.includes(f));

    const keywordMatch =
      !currentKeyword ||
      (item.name || "").toLowerCase().includes(keyword) ||
      (item.tags || "").toLowerCase().includes(keyword);

    // 組別
    const troupeMatch =
      currentTroupe === "all" || itemTroupeSet(item).has(currentTroupe);

    // 角色
    const characterMatch =
      currentCharacter === "all" || characters.includes(currentCharacter);

    return (
      (currentSeries === "all" || seriesList.includes(currentSeries)) &&
      troupeMatch &&
      characterMatch &&
      (currentType === "all" || types.includes(currentType)) &&
      (currentSubtype === "all" || subtypes.includes(currentSubtype)) &&
      passFilters &&
      keywordMatch
    );
  });

  if (!filtered.length) {
    container.innerHTML =
      `<p style="grid-column:1/-1;text-align:center;color:#5d5b78;">
        沒有符合條件的周邊，試試調整篩選或關鍵字。
      </p>`;
  }

  filtered.forEach(item => {
    const card = document.createElement("div");
    card.className = "card";

    card.innerHTML = `
      <img src="${esc(item.image) || PLACEHOLDER}" alt="${esc(item.name)}" loading="lazy">
      <p>${esc(item.name) || "未命名"}</p>
    `;

    // 圖片載入失敗時換成備用圖
    card.querySelector("img").onerror = function () {
      this.onerror = null;
      this.src = PLACEHOLDER;
    };

    card.onclick = () => showDetail(item);
    container.appendChild(card);
  });

  updateActiveButtons();
}

// =======================
// 種類按鈕的選取狀態
// =======================
function updateActiveButtons() {
  document
    .querySelectorAll("#typeButtons > button, #typeButtons .type-group > button")
    .forEach(b => {
      const t = b.innerText;
      b.classList.toggle(
        "is-active",
        currentType === "all" ? t === "全部" : t === currentType
      );
    });

  document.querySelectorAll(".submenu button").forEach(b => {
    b.classList.toggle("is-active", b.innerText === currentSubtype);
  });
}

// =======================
// 系列
// =======================
function populateSeries() {
  const select = document.getElementById("seriesSelect");
  select.innerHTML = `<option value="all">全部</option>`;

  // 同一格填多個系列時會先拆開，下拉選單只會出現單一系列，不會多出「A,B」這種組合
  const set = new Set(allItems.flatMap(i => splitList(i.series)));

  set.forEach(s => {
    const op = document.createElement("option");
    op.value = s;
    op.innerText = s;
    select.appendChild(op);
  });

  select.value = currentSeries;
}

function filterSeries(s) {
  currentSeries = s || "all";
  saveState();
  displayItems();
}

// =======================
// 組別 / 角色
// 組別與角色名單內建在上方的 TROUPES。
// 商品的 character 欄決定它屬於哪些組別；troupe 欄可額外補充（例如全員周邊填「春夏秋冬」）。
// =======================
function buildCharacterGroups() {
  // 商品資料裡實際出現的角色（統一成顯示名稱，依出現順序）
  const used = [];
  allItems.forEach(item => {
    charList(item).forEach(c => {
      if (!used.includes(c)) used.push(c);
    });
  });

  charTroupes = {};
  used.forEach(c => (charTroupes[c] = [troupeOfCanon[c] || "其他"]));

  // 角色順序：春→夏→秋→冬（各組照名單順序），不在名單裡的接在後面
  orderedCharacters = [
    ...TROUPE_NAMES.flatMap(t =>
      used
        .filter(c => troupeOfCanon[c] === t)
        .sort((a, b) => rosterOrder[a] - rosterOrder[b])
    ),
    ...used.filter(c => !troupeOfCanon[c])
  ];

  // 組別清單固定：春、夏、秋、冬、其他
  troupeList = [...TROUPE_NAMES];
}

// 組別下拉（沒有任何組別資料時整個欄位隱藏）
function populateTroupes() {
  const select = document.getElementById("troupeSelect");
  const field = document.getElementById("troupeField");
  select.innerHTML = `<option value="all">全部</option>`;

  field.style.display = troupeList.length ? "" : "none";

  troupeList.forEach(t => {
    const op = document.createElement("option");
    op.value = t;
    op.innerText = t;
    select.appendChild(op);
  });

  if (currentTroupe !== "all" && !troupeList.includes(currentTroupe)) {
    currentTroupe = "all";
  }
  select.value = currentTroupe;
}

// 角色下拉：選了組別就只列該組成員；組別「全部」時依組別分群
function populateCharacters() {
  const select = document.getElementById("characterSelect");
  select.innerHTML = `<option value="all">全部</option>`;

  const makeOption = c => {
    const op = document.createElement("option");
    op.value = c;
    op.innerText = c;
    return op;
  };

  const valid = ["all"];

  if (currentTroupe === "all") {
    // 每位角色只出現一次，放在它的第一個組別底下
    const groups = {};
    orderedCharacters.forEach(c => {
      const t = charTroupes[c][0];
      (groups[t] = groups[t] || []).push(c);
    });

    // 沒有組別的角色直接列在最前面
    (groups[""] || []).forEach(c => {
      select.appendChild(makeOption(c));
      valid.push(c);
    });

    troupeList.forEach(t => {
      if (!groups[t]) return;
      const og = document.createElement("optgroup");
      og.label = t;
      groups[t].forEach(c => {
        og.appendChild(makeOption(c));
        valid.push(c);
      });
      select.appendChild(og);
    });
  } else {
    orderedCharacters
      .filter(c => charTroupes[c].includes(currentTroupe))
      .forEach(c => {
        select.appendChild(makeOption(c));
        valid.push(c);
      });
  }

  // 目前選的角色不在清單裡（例如換了組別）就退回「全部」
  if (!valid.includes(currentCharacter)) currentCharacter = "all";
  select.value = currentCharacter;
}

function filterTroupe(t) {
  currentTroupe = t || "all";
  populateCharacters(); // 角色清單跟著換
  saveState();
  displayItems();
}

function filterCharacter(c) {
  currentCharacter = c || "all";
  saveState();
  displayItems();
}

// =======================
// 種類按鈕
// =======================
function generateTypeButtons() {
  const container = document.getElementById("typeButtons");
  container.innerHTML = `<span class="filter-title">種類</span>`;

  const map = {};
  const orderMap = {
    "徽章": ["小徽章", "大徽章", "其他"],
    "吊飾": ["短吊飾", "長吊飾"]
  };

  allItems.forEach(i => {
    const types = splitList(i.type);
    if (!types.length) return;

    const subtypes = splitList(i.subtype);

    // 每個種類都先建立（種類按鈕只會是單一種類，不會出現「A,B」）
    types.forEach(type => {
      if (!map[type]) map[type] = new Set();
    });

    // 子分類掛到哪個種類底下：
    // 該種類的固定名單有這個子分類就掛過去；都不在名單裡，就掛在第一個種類
    subtypes.forEach(sub => {
      let targets = types.filter(t => (orderMap[t] || []).includes(sub));
      if (!targets.length) targets = [types[0]];
      targets.forEach(t => map[t].add(sub));
    });
  });

  // 全部
  const allBtn = document.createElement("button");
  allBtn.innerText = "全部";

  allBtn.onclick = () => {
    currentType = "all";
    currentSubtype = "all";
    saveState();
    displayItems();
    closeAllSubmenus();
  };

  container.appendChild(allBtn);

  Object.keys(map).sort().forEach(type => {
    const group = document.createElement("div");
    group.className = "type-group";

    const btn = document.createElement("button");
    btn.innerText = type;

    const submenu = document.createElement("div");
    submenu.className = "submenu";

    btn.onclick = (e) => {
      e.stopPropagation();

      currentType = type;
      currentSubtype = "all";

      saveState();
      displayItems();

      closeAllSubmenus();
      submenu.style.display =
        submenu.style.display === "block" ? "none" : "block";
    };

    const existing = Array.from(map[type]);

    const orderedSubtypes = orderMap[type]
      ? [
          ...orderMap[type].filter(s => existing.includes(s)),
          ...existing.filter(s => !orderMap[type].includes(s))
        ]
      : existing.sort();

    orderedSubtypes.forEach(sub => {
      const subBtn = document.createElement("button");
      subBtn.innerText = sub;

      subBtn.onclick = (e) => {
        e.stopPropagation();

        currentType = type;
        currentSubtype = sub;

        saveState();
        displayItems();
        closeAllSubmenus();
      };

      submenu.appendChild(subBtn);
    });

    group.appendChild(btn);
    group.appendChild(submenu);
    container.appendChild(group);
  });
}

// =======================
// 關閉 submenu
// =======================
function closeAllSubmenus() {
  document.querySelectorAll(".submenu").forEach(m => {
    m.style.display = "none";
  });
}

document.addEventListener("click", closeAllSubmenus);

// =======================
// 搜尋（名稱 / 標籤）
// =======================
function searchTagKeyword(k) {
  currentKeyword = (k || "").trim();
  saveState();
  displayItems();
}

// =======================
// scroll
// =======================
window.addEventListener("scroll", () => {
  localStorage.setItem("scrollY", window.scrollY);
});

// =======================
// Modal（詳細頁不顯示角色）
// =======================
function showDetail(item) {
  const detail = document.getElementById("detail");
  const overlay = document.getElementById("detailOverlay");

  detail.innerHTML = `
    <span class="close-btn" onclick="closeDetail()" role="button" aria-label="關閉">✕</span>
    <h2>${esc(item.name)}</h2>
    ${item.image ? `<img src="${esc(item.image)}" alt="${esc(item.name)}">` : ""}
    <p>系列：${esc(splitList(item.series).join("、"))}</p>
    <p>種類：${esc(splitList(item.type).join("、"))}</p>
    <p>子分類：${esc(splitList(item.subtype).join("、"))}</p>
    <p>標籤：${esc(item.tags)}</p>
    <a href="${esc(item.link) || "#"}" target="_blank" rel="noopener">原網址</a>
  `;

  // 點圖放大（用事件綁定，網址含特殊符號也不會出錯）
  const img = detail.querySelector("img");
  if (img) img.onclick = () => showLightbox(item.image);

  detail.scrollTop = 0;
  detail.style.display = "block";
  overlay.style.display = "block";
}

function closeDetail() {
  document.getElementById("detail").style.display = "none";
  document.getElementById("detailOverlay").style.display = "none";
}

// =======================
// intro
// =======================
function showIntro() {
  const detail = document.getElementById("detail");
  const overlay = document.getElementById("detailOverlay");

  detail.innerHTML = `
    <span class="close-btn" onclick="closeDetail()" role="button" aria-label="關閉">✕</span>
    <h2>一些免責聲明(?)</h2>
    <p>
      單人施工，進度極慢，純方便查找用。<br>
      部分周邊缺少新人組，請見諒。<br>
      會以全員皆有的周邊為主，其餘非全員系列有空才會補。<br><br>

      網址跳轉不到代表網路上查無圖源。<br>
      部分網站圖片無法鑲嵌所以會沒有附圖。<br>
      網站目前以方便為主，有空才會進行美化。<br>
    </p>
  `;

  detail.scrollTop = 0;
  detail.style.display = "block";
  overlay.style.display = "block";
}

// =======================
// lightbox
// =======================
function showLightbox(src) {
  if (!src) return;
  document.getElementById("lightboxImage").src = src;
  document.getElementById("lightboxOverlay").style.display = "flex";
}

function closeLightbox() {
  document.getElementById("lightboxOverlay").style.display = "none";
}

// 按 Esc 依序關閉：放大圖 → 詳細頁
document.addEventListener("keydown", e => {
  if (e.key !== "Escape") return;

  const lb = document.getElementById("lightboxOverlay");
  if (lb.style.display === "flex") {
    closeLightbox();
  } else {
    closeDetail();
  }
});
