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

let currentSeries = "all";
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
    generateTypeButtons();

    closeAllSubmenus();
    displayItems();

    // 還原下拉選單 & 搜尋框
    document.getElementById("seriesSelect").value = currentSeries;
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

    const passFilters =
      !currentFilters.length ||
      currentFilters.every(f => filters.includes(f));

    const keywordMatch =
      !currentKeyword ||
      (item.name || "").toLowerCase().includes(keyword) ||
      (item.tags || "").toLowerCase().includes(keyword);

    return (
      (currentSeries === "all" || item.series === currentSeries) &&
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
