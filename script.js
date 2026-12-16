// =======================
// Google Sheet JSON
// =======================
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

// 各組成員名單
// ⚠️ 名字要和 Google Sheet「character」欄寫的一模一樣（日文或中文都可以，請自行改成你 Sheet 用的寫法）
// 沒列在這裡的角色會自動歸到「其他」；下拉選單的順序就是這裡的順序
const troupes = {
  "春組": ["佐久間咲也", "碓氷真澄", "皆木綴", "茅ヶ崎至", "シトロン", "卯木千景"],
  "夏組": ["皇天馬", "瑠璃川幸", "向坂椋", "斑鳩三角", "三好一成", "兵頭九門"],
  "秋組": ["摂津万里", "兵頭十座", "七尾太一", "伏見臣", "古市左京", "泉田莇"],
  "冬組": ["月岡紬", "高遠丞", "御影密", "有栖川誉", "雪白東", "ガイ"]
};

// 比對用：「ケ」「ヶ」視為同一個字，避免 茅ヶ崎／茅ケ崎 寫法不同而對不上
const normName = n => String(n || "").trim().replace(/ケ/g, "ヶ");

const troupeLookup = {}; // 角色 → { troupe, order }
Object.entries(troupes).forEach(([t, list]) => {
  list.forEach((name, i) => {
    troupeLookup[normName(name)] = { troupe: t, order: i };
  });
});

function troupeOf(name) {
  const hit = troupeLookup[normName(name)];
  return hit ? hit.troupe : "其他";
}

// 把「A,B」「A，B」「A、B」都拆成陣列
function splitList(str) {
  return String(str || "")
    .split(/[,，、]/)
    .map(s => s.trim())
    .filter(Boolean);
}

let currentSeries = "all";
let currentTroupe = "all";
let currentCharacter = "all";
let currentType = "all";
let currentSubtype = "all";
let currentFilters = [];
let currentKeyword = "";

// 把資料表內容放進 HTML 前先轉義，避免特殊符號弄壞版面
function esc(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// ===== 載入資料 =====
fetch(url)
  .then(res => {
    if (!res.ok) throw new Error("HTTP " + res.status);
    return res.json();
  })
  .then(data => {
    allItems = data;

    // 還原狀態
    loadState();

    populateSeries();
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
    const types = (item.type || "")
      .split(",")
      .map(t => t.trim())
      .filter(Boolean);

    const filters = (item.filter || "")
      .split(",")
      .map(f => f.trim())
      .filter(Boolean);

    const subtype = item.subtype || "";
    const characters = splitList(item.character);

    const passFilters =
      !currentFilters.length ||
      currentFilters.every(f => filters.includes(f));

    const keywordMatch =
      !currentKeyword ||
      (item.name || "").toLowerCase().includes(keyword) ||
      (item.tags || "").toLowerCase().includes(keyword);

    return (
      (currentSeries === "all" || item.series === currentSeries) &&
      (currentCharacter === "all"
        ? currentTroupe === "all" || characters.some(c => troupeOf(c) === currentTroupe)
        : characters.includes(currentCharacter)) &&
      (currentType === "all" || types.includes(currentType)) &&
      (currentSubtype === "all" || subtype.includes(currentSubtype)) &&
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

  const set = new Set(allItems.map(i => i.series).filter(Boolean));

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
// =======================

// 資料表裡出現過的所有角色（依出現順序）
function getAllCharacters() {
  const found = [];
  allItems.forEach(i => {
    splitList(i.character).forEach(c => {
      if (!found.includes(c)) found.push(c);
    });
  });
  return found;
}

function populateTroupes() {
  const select = document.getElementById("troupeSelect");
  select.innerHTML = `<option value="all">全部</option>`;

  const keys = Object.keys(troupes);
  if (getAllCharacters().some(c => troupeOf(c) === "其他")) keys.push("其他");

  keys.forEach(t => {
    const op = document.createElement("option");
    op.value = t;
    op.innerText = t;
    select.appendChild(op);
  });

  if (currentTroupe !== "all" && !keys.includes(currentTroupe)) {
    currentTroupe = "all";
  }
  select.value = currentTroupe;
}

function populateCharacters() {
  const select = document.getElementById("characterSelect");
  select.innerHTML = `<option value="all">全部</option>`;

  // 依組別分組；各組內照 troupes 裡的順序排
  const groups = {};
  getAllCharacters().forEach(c => {
    const t = troupeOf(c);
    (groups[t] = groups[t] || []).push(c);
  });

  Object.keys(groups).forEach(t => {
    if (t === "其他") return;
    groups[t].sort(
      (a, b) =>
        troupeLookup[normName(a)].order - troupeLookup[normName(b)].order
    );
  });

  const order = [...Object.keys(troupes), "其他"].filter(t => groups[t]);
  const visible = [];

  order.forEach(t => {
    if (currentTroupe !== "all" && currentTroupe !== t) return;

    // 選「全部」組別時，用組別分群顯示；選了某組就直接列出該組成員
    const parent =
      currentTroupe === "all"
        ? Object.assign(document.createElement("optgroup"), { label: t })
        : select;

    groups[t].forEach(c => {
      const op = document.createElement("option");
      op.value = c;
      op.innerText = c;
      parent.appendChild(op);
      visible.push(c);
    });

    if (parent !== select) select.appendChild(parent);
  });

  // 目前選的角色不在清單裡（例如換了組別）就退回「全部」
  if (currentCharacter !== "all" && !visible.includes(currentCharacter)) {
    currentCharacter = "all";
  }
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

  const set = new Set(allItems.map(i => i.series).filter(Boolean));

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
// 角色
// =======================
function populateCharacters() {
  const select = document.getElementById("characterSelect");
  select.innerHTML = `<option value="all">全部</option>`;

  // 依資料表出現順序收集所有角色
  const found = [];
  allItems.forEach(i => {
    splitList(i.character).forEach(c => {
      if (!found.includes(c)) found.push(c);
    });
  });

  const ordered = [
    ...characterOrder.filter(c => found.includes(c)),
    ...found.filter(c => !characterOrder.includes(c))
  ];

  ordered.forEach(c => {
    const op = document.createElement("option");
    op.value = c;
    op.innerText = c;
    select.appendChild(op);
  });

  // 記住的角色已不存在時，退回「全部」
  if (currentCharacter !== "all" && !ordered.includes(currentCharacter)) {
    currentCharacter = "all";
  }
  select.value = currentCharacter;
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
    if (!i.type) return;

    const types = (i.type || "")
      .split(",")
      .map(t => t.trim())
      .filter(Boolean);

    const subtype = (i.subtype || "").trim();

    types.forEach(type => {
      if (!map[type]) map[type] = new Set();
      if (subtype) map[type].add(subtype);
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
// Modal
// =======================
function showDetail(item) {
  const detail = document.getElementById("detail");
  const overlay = document.getElementById("detailOverlay");

  detail.innerHTML = `
    <span class="close-btn" onclick="closeDetail()" role="button" aria-label="關閉">✕</span>
    <h2>${esc(item.name)}</h2>
    ${item.image ? `<img src="${esc(item.image)}" alt="${esc(item.name)}">` : ""}
    <p>系列：${esc(item.series)}</p>
    <p>種類：${esc(item.type)}</p>
    <p>子分類：${esc(item.subtype)}</p>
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
