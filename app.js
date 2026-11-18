(() => {
  "use strict";

  // ==========================================
  // YFC CONFIGURATION
  // ==========================================

  const cfg = window.YFC_CONFIG || {};

  // Shown to the admin in Dashboard -> Overview, so you can see at a glance
  // that the newest app.js is the one your website is really running.
  const YFC_BUILD = "2026-11-18-email-giveaway";

  const configured =
    cfg.SUPABASE_URL?.includes("supabase.co") &&
    !cfg.SUPABASE_URL.includes("YOUR-PROJECT") &&
    cfg.SUPABASE_ANON_KEY &&
    !cfg.SUPABASE_ANON_KEY.includes("YOUR_");

  const sb = configured
    ? window.supabase.createClient(
        cfg.SUPABASE_URL,
        cfg.SUPABASE_ANON_KEY
      )
    : null;

  const YFC_PAYMENT = {
    currency: "USDT",
    network: "BEP20",
    address: "0x2548d8fe1fea43299545c1e05a296660ef5a9f55",
    instruction:
      "Once we confirm your payment and verify your address, we will directly provide the bot to your registered Gmail address."
  };

  const BOT_IMAGE_BUCKET = "bot-images";
  const BOT_FILE_BUCKET = "bot-files";   // private bucket for giveaway bot files
  const ALLOWED_IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"];

  let mode = "signin";
  let selectedBot = "";
  let activeTab = "overview";
  let isAdmin = false;
  let savedBotSettings = {};
  let publicSettings = {};
  let savedPages = {};
  let settingsLoaded = false;
  let activeSale = null;          // { id, percent, message } or null
  let saleBarSig = "";
  let orderPriceRefresh = null;   // set while the "New order" form is open
  let adAutoShown = false;        // the popup ad opens automatically only once per page load

  const $ = id => document.getElementById(id);
  const $$ = selector => [...document.querySelectorAll(selector)];


  // ==========================================
  // DEFAULT BOT DETAILS
  // ==========================================

  const BOT_DEFAULTS = {
    "MUFU BOT": {
      description:
        "MUFU BOT is an automated trading Expert Advisor designed for MetaTrader 5.",
      price: "",
      image: "",
      enabled: true,
      platforms: [
        "MetaTrader 5 (MT5)",
        "Windows VPS or Windows computer",
        "Compatible MT5 broker account"
      ],
      features: [
        "Automated trade execution",
        "Configurable trading settings",
        "MT5 account integration",
        "YFC setup assistance"
      ],
      videos: [],
      risk:
        "Trading involves substantial risk. Automated trading can result in financial losses. Past performance does not guarantee future results. Always test on a demo account first."
    },

    "YFC GRID BOT": {
      description:
        "YFC GRID BOT is a grid-style automated trading Expert Advisor for MetaTrader 5.",
      price: "",
      image: "",
      enabled: true,
      platforms: [
        "MetaTrader 5 (MT5)",
        "Windows VPS or Windows computer",
        "Compatible MT5 hedging account, where required"
      ],
      features: [
        "Automated grid order management",
        "Configurable grid parameters",
        "Basket management settings",
        "YFC setup assistance"
      ],
      videos: [],
      risk:
        "Grid trading involves substantial risk. Market trends and volatility can cause significant drawdown and financial losses. Past performance does not guarantee future results. Always test on a demo account first."
    }
  };

  // ==========================================
  // BOT SETTINGS HELPERS
  // ==========================================

  function getBotNames() {
    return [...new Set([
      ...Object.keys(BOT_DEFAULTS),
      ...Object.keys(savedBotSettings || {})
    ])];
  }

  function getBotDetails(name) {
    const defaults = BOT_DEFAULTS[name] || {
      description: "",
      price: "",
      image: "",
      enabled: true,
      platforms: ["MetaTrader 5 (MT5)"],
      features: [],
      videos: [],
      risk:
        "Trading involves substantial risk. Past performance does not guarantee future results. Always test on a demo account first."
    };

    const saved = savedBotSettings[name] || {};

    return {
      ...defaults,
      ...saved,

      name,

      // The "name" is the internal key (never changes, orders use it).
      // "displayName" is what visitors see and can be edited by the admin.
      displayName: String(saved.displayName || "").trim() || name,

      image: saved.image || defaults.image || "",

      enabled: saved.enabled !== false,

      features: Array.isArray(saved.features)
        ? saved.features
        : defaults.features,

      platforms: Array.isArray(saved.platforms)
        ? saved.platforms
        : defaults.platforms,

      videos: Array.isArray(saved.videos)
        ? saved.videos
        : defaults.videos
    };
  }

  function applySavedBotSettings(settings) {
    savedBotSettings = settings?.bots || {};
    savedPages = settings?.pages || {};

    const mufu = getBotDetails("MUFU BOT");
    const grid = getBotDetails("YFC GRID BOT");

    // Prices go through priceHtml(), so an active sale shows
    // "15% OFF  old price  new price" automatically.
    setPriceEl($("mufuPrice"), mufu.price);
    setPriceEl($("gridPrice"), grid.price);
  }
  
  // ==========================================
  // GENERAL WEBSITE HELPERS
  // ==========================================

  function esc(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    }[char]));
  }

  function money(value, currency = "USD") {
    if (value === null || value === undefined || value === "") {
      return "Awaiting quote";
    }

    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency
    }).format(Number(value));
  }

  function toast(message) {
    if (!$("toast")) {
      console.log(message);
      return;
    }

    $("toast").textContent = message;
    $("toast").classList.add("show");

    setTimeout(() => {
      $("toast")?.classList.remove("show");
    }, 3200);
  }

  function open(id) {
    $(id)?.classList.add("open");
  }

  function closeAll() {
    $$(".modal").forEach(modal => {
      modal.classList.remove("open");
    });
  }

  async function currentUser() {
    if (!sb) return null;

    const { data, error } = await sb.auth.getUser();

    if (error) return null;

    return data.user;
  }

  function getUserName(user) {
    const metadata = user?.user_metadata || {};

    return (
      `${metadata.first_name || ""} ${metadata.last_name || ""}`.trim() ||
      metadata.full_name ||
      user?.email?.split("@")[0] ||
      "YFC Member"
    );
  }

  function getInitials(name) {
    return name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map(part => part[0].toUpperCase())
      .join("") || "Y";
  }

  // ==========================================
  // SALE SYSTEM
  // - scrolling sale bar at the top of the website
  // - automatic "15% OFF  old price  new price" everywhere a price shows
  // - "Add a sale" / "Manage sale" panel, visible to admins only
  // Needs the yfc_sales table (run sale-setup.sql once in Supabase).
  // ==========================================

  // ---- SALE PRICE HELPERS START ----

  // Splits a price text like "$1,200.50" into prefix / number / suffix.
  function parseSalePrice(text) {
    const m = /^([^\d]*?)(\d[\d,]*(?:\.\d+)?)([\s\S]*)$/.exec(String(text || "").trim());

    if (!m) return null;

    const value = parseFloat(m[2].replace(/,/g, ""));

    if (!isFinite(value) || value <= 0) return null;

    return { prefix: m[1], numText: m[2], suffix: m[3], value };
  }

  // Writes a number back in the same style as the original price text.
  function formatSalePrice(parsed, value) {
    const origDecimals = (parsed.numText.split(".")[1] || "").length;
    const whole = Math.abs(value - Math.round(value)) < 0.005;
    const decimals = whole ? origDecimals : Math.max(origDecimals, 2);

    let out = value.toFixed(decimals);

    if (parsed.numText.includes(",")) {
      const parts = out.split(".");
      parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ",");
      out = parts.join(".");
    }

    return parsed.prefix + out + parsed.suffix;
  }

  // Returns the sale price details, or null when there is no sale
  // or the price is not a number (for example "Contact us").
  function salePricing(priceText) {
    const text = String(priceText || "").trim();

    if (!activeSale || !text) return null;

    const parsed = parseSalePrice(text);

    if (!parsed) return null;

    const finalValue =
      Math.round(parsed.value * (100 - activeSale.percent)) / 100;

    return {
      percent: activeSale.percent,
      listText: text,
      finalValue,
      finalText: formatSalePrice(parsed, finalValue)
    };
  }

  // HTML for a price: normal text, or "15% OFF  ~~old~~  new" during a sale.
  function priceHtml(priceText) {
    const text = String(priceText || "").trim();

    if (!text) return "";

    const pricing = salePricing(text);

    if (!pricing) return esc(text);

    return `
      <span class="yfc-sale-wrap">
        <span class="yfc-sale-badge">${pricing.percent}% OFF</span>
        <del class="yfc-sale-old">${esc(text)}</del>
        <strong class="yfc-sale-new">${esc(pricing.finalText)}</strong>
      </span>
    `;
  }

  function setPriceEl(element, priceText) {
    if (!element) return;

    element.innerHTML = priceHtml(priceText) || "Contact for price";
  }

  // ---- SALE PRICE HELPERS END ----

  let saleStylesAdded = false;
  let saleResizeObs = null;
  let saleResizeTimer = null;

  function injectSaleStyles() {
    if (saleStylesAdded) return;

    saleStylesAdded = true;

    const css = document.createElement("style");

    css.id = "yfc-sale-styles";

    css.textContent = `
      /* ---- top bar ---- */
      .yfc-sale-bar {
        position:fixed; top:0; left:0; right:0; z-index:10040;
        overflow:hidden; white-space:nowrap;
        background:linear-gradient(90deg,#020a04,#07240b 50%,#020a04);
        border-bottom:1px solid rgba(57,255,20,.4);
        box-shadow:0 0 24px rgba(57,255,20,.15);
      }

      .yfc-sale-track {
        display:flex; width:max-content;
        animation:yfcSaleScroll 28s linear infinite;
      }

      .yfc-sale-bar:hover .yfc-sale-track { animation-play-state:paused; }

      .yfc-sale-group { display:flex; flex-shrink:0; }

      .yfc-sale-item {
        display:inline-flex; align-items:center; gap:12px;
        padding:9px 28px;
        font-family:"Space Grotesk",system-ui,sans-serif;
        font-weight:700; font-size:13px;
        letter-spacing:.14em; text-transform:uppercase;
        color:#39ff14; text-shadow:0 0 10px rgba(57,255,20,.65);
      }

      .yfc-sale-dot {
        width:8px; height:8px; border-radius:50%;
        background:#39ff14; box-shadow:0 0 10px #39ff14;
        animation:yfcSalePulse 1.4s ease-in-out infinite;
      }

      .yfc-sale-tag {
        padding:2px 9px; border-radius:999px;
        background:#39ff14; color:#021004;
        text-shadow:none; letter-spacing:.08em;
      }

      .yfc-sale-sep {
        color:#ff4d6d; text-shadow:0 0 8px rgba(255,77,109,.7);
      }

      @keyframes yfcSaleScroll {
        from { transform:translateX(0); }
        to   { transform:translateX(-50%); }
      }

      @keyframes yfcSalePulse {
        0%,100% { opacity:1; transform:scale(1); }
        50%     { opacity:.35; transform:scale(.7); }
      }

      @media (prefers-reduced-motion:reduce) {
        .yfc-sale-track { animation:none; width:100%; justify-content:center; }
        .yfc-sale-group + .yfc-sale-group { display:none; }
      }

      /* ---- keep the rest of the website below the bar ---- */
      body.yfc-has-sale { padding-top:var(--yfc-sale-h,0px); }
      body.yfc-has-sale .yfc-pageview { top:var(--yfc-sale-h,0px); }
      body.yfc-has-sale .yfc-sidebar,
      body.yfc-has-sale .yfc-side-overlay { top:var(--yfc-sale-h,0px); }

      /* ---- prices ---- */
      .yfc-sale-wrap {
        display:inline-flex; flex-wrap:wrap; align-items:center;
        gap:6px 10px;
      }

      .yfc-sale-badge {
        padding:3px 8px; border-radius:999px;
        background:#39ff14; color:#021004;
        font-size:.68em; font-weight:800; letter-spacing:.06em;
        white-space:nowrap;
        box-shadow:0 0 12px rgba(57,255,20,.5);
      }

      .yfc-sale-old {
        opacity:.65; font-size:.88em;
        text-decoration:line-through;
        text-decoration-color:#ff4d6d;
        text-decoration-thickness:2px;
      }

      .yfc-sale-new {
        color:#39ff14; font-weight:800;
        text-shadow:0 0 12px rgba(57,255,20,.45);
      }

      /* ---- admin button + panel ---- */
      .yfc-hbtn.yfc-sale-admin {
        background:#39ff14; border-color:#39ff14; color:#021004;
        font-weight:800;
      }

      .yfc-sale-admin[hidden] { display:none !important; }

      .yfc-sale-live {
        margin:0 0 6px; padding:10px 14px; border-radius:10px;
        border:1px solid rgba(57,255,20,.35);
        background:rgba(57,255,20,.1); color:#39ff14;
        font-size:13px; overflow-wrap:anywhere;
      }

      .yfc-price-box {
        margin:10px 0 0; padding:10px 14px; border-radius:10px;
        border:1px solid rgba(57,255,20,.25);
        background:rgba(57,255,20,.05);
      }

      .yfc-price-box:empty { display:none; }
    `;

    document.head.appendChild(css);
  }

  function buildSaleItem() {
    const item = document.createElement("span");

    item.className = "yfc-sale-item";

    const dot = document.createElement("span");
    dot.className = "yfc-sale-dot";

    const tag = document.createElement("span");
    tag.className = "yfc-sale-tag";
    tag.textContent = "SALE";

    const text = document.createElement("span");
    text.textContent = activeSale.message;

    const sep = document.createElement("span");
    sep.className = "yfc-sale-sep";
    sep.textContent = "✦";

    item.append(dot, tag, text, sep);

    return item;
  }

  // Pushes the page (and a fixed/sticky site header) below the sale bar.
  function setSaleOffset() {
    const bar = $("yfcSaleBar");
    const height = bar ? bar.offsetHeight : 0;

    document.documentElement.style.setProperty("--yfc-sale-h", height + "px");
    document.body.classList.toggle("yfc-has-sale", !!bar);

    const header = document.querySelector("header");

    if (!header) return;

    if (bar) {
      const position = getComputedStyle(header).position;

      if (position === "fixed" || position === "sticky") {
        header.style.top = height + "px";
        header.dataset.yfcSaleTop = "1";
      }
    } else if (header.dataset.yfcSaleTop) {
      header.style.top = "";
      delete header.dataset.yfcSaleTop;
    }
  }

  function renderSaleBar() {
    const existing = $("yfcSaleBar");

    if (!activeSale) {
      existing?.remove();
      saleBarSig = "";
      saleResizeObs?.disconnect();
      setSaleOffset();
      return;
    }

    injectSaleStyles();

    const sig = activeSale.id + "|" + activeSale.percent + "|" + activeSale.message;

    // Unchanged sale: do not rebuild, so the animation keeps running.
    if (existing && sig === saleBarSig) return;

    saleBarSig = sig;
    existing?.remove();

    const bar = document.createElement("div");

    bar.id = "yfcSaleBar";
    bar.className = "yfc-sale-bar";
    bar.setAttribute("role", "region");
    bar.setAttribute("aria-label", "Sale announcement");

    const track = document.createElement("div");
    track.className = "yfc-sale-track";

    const group = document.createElement("div");
    group.className = "yfc-sale-group";

    track.appendChild(group);
    bar.appendChild(track);
    document.body.prepend(bar);

    // Fill one group until it is wider than the screen, then clone it,
    // so the loop never shows a gap.
    let count = 0;

    do {
      group.appendChild(buildSaleItem());
      count += 1;
    } while (group.offsetWidth < window.innerWidth + 40 && count < 40);

    const copy = group.cloneNode(true);
    copy.setAttribute("aria-hidden", "true");
    track.appendChild(copy);

    track.style.animationDuration =
      Math.max(14, Math.round(group.offsetWidth / 60)) + "s";

    setSaleOffset();

    if ("ResizeObserver" in window) {
      saleResizeObs?.disconnect();
      saleResizeObs = new ResizeObserver(setSaleOffset);
      saleResizeObs.observe(bar);
    }
  }

  window.addEventListener("resize", () => {
    clearTimeout(saleResizeTimer);

    saleResizeTimer = setTimeout(() => {
      if (activeSale) {
        saleBarSig = "";
        renderSaleBar();
      }
    }, 250);
  });

  // Re-draws every price on the website after a sale starts / stops / changes.
  function repriceEverything() {
    if (!settingsLoaded) return;

    applySavedBotSettings(publicSettings);
    renderPublicBotCards();
    refreshOpenPage();
  }

  async function loadSale() {
    if (!sb) return;

    const { data, error } = await sb
      .from("yfc_sales")
      .select("id,percent,message")
      .eq("active", true)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) {
      console.warn("[YFC sale]", error.message);
      return;
    }

    const next = data || null;

    const same =
      (!next && !activeSale) ||
      (next && activeSale &&
        next.id === activeSale.id &&
        next.percent === activeSale.percent &&
        next.message === activeSale.message);

    if (same) return;

    activeSale = next;

    renderSaleBar();
    repriceEverything();
    updateSaleAdminButtons();

    if (orderPriceRefresh && $("orderPriceBox")) orderPriceRefresh();
  }

  function saleErrorText(error) {
    const message = String(error?.message || error || "");

    if (/yfc_sales|relation|schema cache|does not exist/i.test(message)) {
      return "Database setup missing: run sale-setup.sql in Supabase first.";
    }

    if (/row-level security|permission|42501/i.test(message)) {
      return "Only admins can change sales.";
    }

    return message || "Something went wrong.";
  }

  function updateSaleAdminButtons() {
    $$("[data-yfc-sale]").forEach(button => {
      button.hidden = !isAdmin;
      button.textContent = activeSale ? "⚡ Manage sale" : "⚡ Add a sale";
    });
  }

  function openSalePanel() {
    if (!isAdmin) {
      toast("Only admins can manage sales.");
      return;
    }

    injectSaleStyles();

    const box = ensureOverlay("yfcSaleEditor");

    box.innerHTML = `
      <div class="yfc-ov-panel">
        <button type="button" class="yfc-ov-close" data-ov-close
          aria-label="Close">✕</button>

        <h2>${activeSale ? "Manage sale" : "Add a sale"}</h2>

        ${
          activeSale
            ? `<div class="yfc-sale-live">Live now: ${activeSale.percent}% OFF — “${esc(activeSale.message)}”</div>`
            : ""
        }

        <form id="yfcSaleForm">
          <label>Discount (%)</label>
          <input type="text" name="percent" inputmode="numeric" maxlength="2"
            required placeholder="Example: 15"
            value="${activeSale ? activeSale.percent : ""}">

          <label>Banner message</label>
          <input type="text" name="message" maxlength="140"
            placeholder="15% OFF is going on"
            value="${activeSale ? esc(activeSale.message) : ""}">

          <p class="yfc-help">
            The bar appears at the top of the website for all visitors, and
            every bot price updates automatically. Allowed: 1% to 90%.
          </p>

          <div class="yfc-editor-actions">
            ${
              activeSale
                ? '<button type="button" class="yfc-btn danger" data-stop-sale>Stop sale</button>'
                : ""
            }
            <button type="button" class="yfc-btn" data-ov-close>Close</button>
            <button type="submit" class="yfc-btn primary">
              ${activeSale ? "Update sale" : "Start sale"}
            </button>
          </div>
        </form>
      </div>
    `;

    box.classList.add("open");

    const form = $("yfcSaleForm");
    let messageTouched = !!activeSale;

    form.elements.message.addEventListener("input", () => {
      messageTouched = true;
    });

    form.elements.percent.addEventListener("input", () => {
      const digits = form.elements.percent.value.replace(/\D/g, "");

      form.elements.percent.value = digits;

      if (!messageTouched) {
        form.elements.message.value = digits ? digits + "% OFF is going on" : "";
      }
    });

    form.onsubmit = async event => {
      event.preventDefault();

      const percent = parseInt(form.elements.percent.value.trim(), 10);

      if (!(percent >= 1 && percent <= 90)) {
        toast("Enter a discount between 1 and 90.");
        return;
      }

      const message =
        form.elements.message.value.trim() || percent + "% OFF is going on";

      const submit = form.querySelector("button[type=submit]");
      submit.disabled = true;

      try {
        const user = await currentUser();

        if (!user) throw new Error("Please sign in again.");

        const off = await sb
          .from("yfc_sales")
          .update({ active: false })
          .eq("active", true);

        if (off.error) throw off.error;

        const added = await sb
          .from("yfc_sales")
          .insert({ percent, message, active: true, created_by: user.id });

        if (added.error) throw added.error;

        closeOverlay("yfcSaleEditor");
        await loadSale();
        toast("Sale is live on the website.");
      } catch (error) {
        toast(saleErrorText(error));
        submit.disabled = false;
      }
    };

    box.querySelector("[data-stop-sale]")?.addEventListener("click", async () => {
      try {
        const off = await sb
          .from("yfc_sales")
          .update({ active: false })
          .eq("active", true);

        if (off.error) throw off.error;

        closeOverlay("yfcSaleEditor");
        await loadSale();
        toast("Sale stopped.");
      } catch (error) {
        toast(saleErrorText(error));
      }
    });
  }

  // ==========================================
  // ADDITIONAL STYLES
  // ==========================================

  const style = document.createElement("style");

  style.textContent = `
    .yfc-profile {
      display:inline-flex;
      align-items:center;
      gap:9px;
      margin-left:10px;
      padding:5px 11px 5px 5px;
      border:1px solid rgba(180,255,70,.35);
      border-radius:30px;
      background:rgba(180,255,70,.07);
      color:inherit;
      font:inherit;
      cursor:pointer;
    }

    .yfc-avatar {
      width:34px;
      height:34px;
      display:flex;
      align-items:center;
      justify-content:center;
      border-radius:50%;
      background:#b7ff54;
      color:#101510;
      font-weight:800;
      overflow:hidden;
    }

    .yfc-profile-name {
      font-size:13px;
      font-weight:700;
    }

    .auth-name-grid {
      display:grid;
      grid-template-columns:1fr 1fr;
      gap:12px;
      margin-bottom:12px;
    }

    .auth-name-grid input {
      width:100%;
      box-sizing:border-box;
    }

    .bot-detail-section {
      margin-top:22px;
      padding-top:15px;
      border-top:1px solid rgba(180,255,70,.15);
    }

    .bot-detail-list {
      padding-left:20px;
      line-height:1.9;
    }

    .bot-video {
      width:100%;
      aspect-ratio:16/9;
      border:0;
      border-radius:12px;
      margin-top:10px;
    }

    .yfc-payment-box {
      padding:16px;
      margin:18px 0;
      border:1px solid rgba(180,255,70,.25);
      border-radius:12px;
      background:rgba(180,255,70,.05);
      overflow-wrap:anywhere;
    }

    .yfc-payment-address {
      display:block;
      padding:12px;
      margin:10px 0;
      border-radius:8px;
      background:rgba(128,128,128,.12);
      overflow-wrap:anywhere;
      font-size:13px;
    }

    .yfc-order-card {
      padding:16px;
      margin:15px 0;
      border:1px solid rgba(180,255,70,.18);
      border-radius:12px;
    }

    .yfc-order-card pre {
      white-space:pre-wrap;
      overflow-wrap:anywhere;
      font:inherit;
      padding:12px;
      border-radius:8px;
      background:rgba(128,128,128,.08);
    }

    .yfc-admin-payment {
      padding:12px;
      margin-top:12px;
      border-radius:10px;
      background:rgba(128,128,128,.08);
      overflow-wrap:anywhere;
    }

    .yfc-status-box {
      padding:14px 16px;
      margin:12px 0;
      border-radius:10px;
      border:1px solid rgba(180,255,70,.3);
      background:rgba(180,255,70,.07);
      line-height:1.6;
      overflow-wrap:anywhere;
    }

    .yfc-status-box b { display:block; margin-bottom:4px; font-size:15px; }
    .yfc-status-box.ok { border-color:rgba(80,255,120,.55); background:rgba(80,255,120,.10); }
    .yfc-status-box.bad { border-color:rgba(255,90,90,.6); background:rgba(255,90,90,.10); }
    .yfc-status-box.wait { border-color:rgba(255,200,0,.5); background:rgba(255,200,0,.08); }

    .yfc-note-box {
      width:100%;
      box-sizing:border-box;
      margin:6px 0 10px;
    }

    .yfc-bot-editor {
      padding:16px;
      margin:16px 0;
      border:1px solid rgba(180,255,70,.2);
      border-radius:12px;
    }

    .yfc-bot-editor label {
      display:block;
      margin-top:13px;
      margin-bottom:6px;
    }

    .yfc-bot-editor input,
    .yfc-bot-editor textarea,
    .yfc-bot-editor select {
      width:100%;
      box-sizing:border-box;
    }

    .yfc-bot-help {
      font-size:12px;
      opacity:.7;
      margin-top:5px;
    }

    .bot-detail-image,
    .bot-card-img {
      width:100%;
      aspect-ratio:16/9;
      object-fit:cover;
      border-radius:12px;
      margin-bottom:14px;
    }

    .yfc-image-row {
      display:flex;
      flex-wrap:wrap;
      align-items:center;
      gap:10px;
      margin:10px 0 4px;
    }

    .yfc-image-row input[type=file] {
      width:auto;
      max-width:100%;
    }

    .yfc-image-preview {
      width:120px;
      height:68px;
      object-fit:cover;
      border-radius:8px;
      border:1px solid rgba(180,255,70,.25);
    }

    .yfc-bot-editor summary {
      cursor:pointer;
      font-size:16px;
    }

    @media(max-width:520px) {
      .auth-name-grid {
        grid-template-columns:1fr;
      }

      .yfc-profile-name {
        display:none;
      }
    }
  `;

  document.head.appendChild(style);

  // ==========================================
  // HEADER PROFILE
  // ==========================================

  function renderHeaderProfile(user) {
    if (!$("nav")) return;

    $("userProfile")?.remove();

    if (!user) {
      if ($("loginOpen")) $("loginOpen").style.display = "";
      if ($("signupOpen")) $("signupOpen").style.display = "";
      return;
    }

    if ($("loginOpen")) $("loginOpen").style.display = "none";
    if ($("signupOpen")) $("signupOpen").style.display = "none";

    const name = getUserName(user);
    const profile = document.createElement("button");

    profile.id = "userProfile";
    profile.type = "button";
    profile.className = "yfc-profile";
    profile.title = user.email || name;

    profile.innerHTML = `
      <span class="yfc-avatar">${esc(getInitials(name))}</span>
      <span class="yfc-profile-name">${esc(name)}</span>
    `;

    profile.onclick = () => showDashboard("overview");

    $("nav").appendChild(profile);
  }

  async function refreshHeader() {
    renderHeaderProfile(await currentUser());
  }

  // ==========================================
  // AUTHENTICATION
  // ==========================================

  function ensureNameFields() {
    if ($("authNameFields") || !$("authEmail")) return;

    const fields = document.createElement("div");

    fields.id = "authNameFields";
    fields.className = "auth-name-grid";

    fields.innerHTML = `
      <label>
        First name
        <input id="authFirstName" type="text"
          maxlength="60" autocomplete="given-name"
          placeholder="First name">
      </label>

      <label>
        Last name
        <input id="authLastName" type="text"
          maxlength="60" autocomplete="family-name"
          placeholder="Last name">
      </label>
    `;

    const emailLabel = $("authEmail").closest("label");

    if (emailLabel) {
      emailLabel.parentNode.insertBefore(fields, emailLabel);
    } else {
      $("authEmail").parentNode.insertBefore(fields, $("authEmail"));
    }
  }

  function authModal(newMode) {
    mode = newMode;

    ensureNameFields();

    if ($("authTitle")) {
      $("authTitle").textContent =
        mode === "signin" ? "Welcome back." : "Create your YFC account";
    }

    if ($("authSubmit")) {
      $("authSubmit").textContent =
        mode === "signin" ? "Sign in" : "Create account";
    }

    if ($("authNameFields")) {
      $("authNameFields").style.display =
        mode === "signup" ? "grid" : "none";
    }

    if ($("authFirstName")) {
      $("authFirstName").required = mode === "signup";
    }

    if ($("authLastName")) {
      $("authLastName").required = mode === "signup";
    }

    if ($("authPassword")) {
      $("authPassword").autocomplete =
        mode === "signin" ? "current-password" : "new-password";
    }

    if ($("authSwitch")) {
      $("authSwitch").innerHTML =
        mode === "signin"
          ? 'New to YFC? <button class="inline-btn" id="switchAuth">Create account</button>'
          : 'Already registered? <button class="inline-btn" id="switchAuth">Sign in</button>';
    }

    if ($("switchAuth")) {
      $("switchAuth").onclick = () =>
        authModal(mode === "signin" ? "signup" : "signin");
    }

    if ($("authNotice")) $("authNotice").textContent = "";

    open("authModal");
  }

  if ($("loginOpen")) {
    $("loginOpen").onclick = () => authModal("signin");
  }

  if ($("signupOpen")) {
    $("signupOpen").onclick = () => authModal("signup");
  }

  if ($("authForm")) {
    $("authForm").onsubmit = async event => {
      event.preventDefault();

      if (!sb) {
        $("authNotice").textContent =
          "Supabase is not connected. Check config.js.";
        return;
      }

      const email = $("authEmail").value.trim();
      const password = $("authPassword").value;

      let result;

      if (mode === "signup") {
        const firstName = $("authFirstName").value.trim();
        const lastName = $("authLastName").value.trim();

        if (!firstName || !lastName) {
          $("authNotice").textContent =
            "Please enter your first and last name.";
          return;
        }

        if (password.length < 6) {
          $("authNotice").textContent =
            "Password must contain at least 6 characters.";
          return;
        }

        result = await sb.auth.signUp({
          email,
          password,
          options: {
            data: {
              first_name: firstName,
              last_name: lastName,
              full_name: `${firstName} ${lastName}`
            }
          }
        });
      } else {
        result = await sb.auth.signInWithPassword({ email, password });
      }

      if (result.error) {
        $("authNotice").textContent = result.error.message;
        return;
      }

      closeAll();

      if (mode === "signup" && !result.data.session) {
        toast("Account created. Please verify your email.");
        return;
      }

      renderHeaderProfile(result.data.user);

      toast(
        mode === "signup"
          ? "Account created successfully."
          : "Welcome back."
      );

      await showDashboard();
    };
  }

  // ==========================================
  // SIGN OUT AND AUTH LISTENER
  // ==========================================

  if ($("signOut")) {
    $("signOut").onclick = async () => {
      if (!sb) return;

      const { error } = await sb.auth.signOut();

      if (error) return toast(error.message);

      isAdmin = false;
      renderHeaderProfile(null);
      closeAll();

      toast("Signed out successfully.");
    };
  }

  if (sb) {
    sb.auth.onAuthStateChange((_event, session) => {
      renderHeaderProfile(session?.user || null);
    });
  }

  // ==========================================
  // GENERAL NAVIGATION
  // ==========================================

  if ($("menuToggle")) {
    $("menuToggle").onclick = () => $("nav")?.classList.toggle("open");
  }

  $$("[data-close]").forEach(button => {
    button.onclick = closeAll;
  });

  $$(".modal").forEach(modal => {
    modal.addEventListener("click", event => {
      if (event.target === modal) closeAll();
    });
  });

  if ($("dashboardOpen")) {
    $("dashboardOpen").onclick = () => showDashboard();
  }

  // ==========================================
  // BOT DETAILS PAGE
  // ==========================================

  function ensureBotDetailsArea() {
    if ($("botDetailsExtra") || !$("botModalText")) return;

    const area = document.createElement("div");
    area.id = "botDetailsExtra";

    $("botModalText").insertAdjacentElement("afterend", area);
  }

  function videoEmbed(url) {
    try {
      const parsed = new URL(url);

      let videoId = "";

      if (
        parsed.hostname === "youtu.be" ||
        parsed.hostname === "www.youtu.be"
      ) {
        videoId = parsed.pathname.slice(1);
      } else if (
        parsed.hostname === "youtube.com" ||
        parsed.hostname === "www.youtube.com" ||
        parsed.hostname === "m.youtube.com"
      ) {
        videoId =
          parsed.searchParams.get("v") ||
          parsed.pathname.split("/").pop();
      }

      if (videoId) {
        return `
          <iframe
            class="bot-video"
            src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}"
            title="YFC bot tutorial"
            loading="lazy"
            allowfullscreen>
          </iframe>
        `;
      }

      return `
        <a href="${esc(url)}" target="_blank" rel="noopener">
          Watch video ↗
        </a>
      `;
    } catch {
      return "";
    }
  }

  function renderBotDetails(name) {
    const details = getBotDetails(name);

    if (!details || !$("botModalText")) return;

    ensureBotDetailsArea();

    const videos = details.videos.length
      ? details.videos.map(video => `
          <h4>${esc(video.title || "Bot tutorial")}</h4>
          ${videoEmbed(video.url)}
        `).join("")
      : "<p>Working videos and setup tutorials will be added soon.</p>";

    $("botModalText").textContent = details.description;

    $("botDetailsExtra").innerHTML = `
      ${
        details.image
          ? `<img class="bot-detail-image" src="${esc(details.image)}" alt="${esc(details.displayName)}">`
          : ""
      }

      ${
        details.price
          ? `<div class="bot-detail-section"><h3>Price</h3><p>${priceHtml(details.price)}</p></div>`
          : ""
      }

      <div class="bot-detail-section">
        <h3>About this bot</h3>
        <p>${esc(details.description)}</p>
      </div>

      <div class="bot-detail-section">
        <h3>Features</h3>
        <ul class="bot-detail-list">
          ${details.features.map(item => `<li>${esc(item)}</li>`).join("")}
        </ul>
      </div>

      <div class="bot-detail-section">
        <h3>Supported platforms</h3>
        <ul class="bot-detail-list">
          ${details.platforms.map(item => `<li>${esc(item)}</li>`).join("")}
        </ul>
      </div>

      <div class="bot-detail-section">
        <h3>Videos and setup tutorials</h3>
        ${videos}
      </div>

      <div class="bot-detail-section">
        <h3>Risk disclaimer</h3>
        <p>${esc(details.risk)}</p>
      </div>
    `;
  }

  function bindBotButtons() {
    $$("[data-bot]").forEach(button => {
      button.onclick = () => {
        selectedBot = button.dataset.bot;

        if ($("botModalTitle")) {
          $("botModalTitle").textContent =
            getBotDetails(selectedBot).displayName;
        }

        renderBotDetails(selectedBot);
        open("botModal");
      };
    });
  }

  bindBotButtons();

  if ($("orderBotBtn")) {
    $("orderBotBtn").onclick = async () => {
      closeAll();

      if (!sb) {
        authModal("signin");
        return;
      }

      const user = await currentUser();

      if (!user) {
        authModal("signin");
        return;
      }

      await showDashboard("neworder");
    };
  }

  // ==========================================
  // ADMIN AUTHORIZATION
  // ==========================================

  async function getAdmin() {
    const user = await currentUser();

    if (!user) return false;

    const { data, error } = await sb
      .from("yfc_admins")
      .select("user_id")
      .eq("user_id", user.id)
      .maybeSingle();

    return !error && !!data;
  }

  // ==========================================
  // DASHBOARD
  // ==========================================

  async function showDashboard(tab) {
    if (!sb) {
      open("appModal");

      if ($("appTitle")) $("appTitle").textContent = "YFC preview";

      if ($("appContent")) {
        $("appContent").innerHTML = `
          <div class="notice">
            Connect Supabase to activate customer accounts,
            orders, payments and support.
          </div>
          <button class="btn btn-primary" id="previewSignIn">
            Sign in / Create account
          </button>
        `;

        $("previewSignIn").onclick = () => authModal("signin");
      }

      return;
    }

    const user = await currentUser();

    if (!user) {
      authModal("signin");
      return;
    }

    renderHeaderProfile(user);

    isAdmin = await getAdmin();
    activeTab = tab || "overview";

    open("appModal");

    if ($("appTitle")) {
      $("appTitle").textContent =
        isAdmin ? "Admin dashboard" : "Client dashboard";
    }

    await renderApp();
  }

  function tabButton(id, label) {
    return `
      <button class="tab ${activeTab === id ? "active" : ""}"
              data-tab="${id}">
        ${label}
      </button>
    `;
  }

  async function renderApp() {
    if (!$("appContent")) return;

    const tabs = isAdmin
      ? [
          ["overview", "Overview"],
          ["orders", "Orders & payments"],
          ["tickets", "Tickets"],
          ["settings", "Site settings"],
          ["botmanager", "Bot Manager"],
          ["admanager", "Popup Ad"]
        ]
      : [
          ["overview", "Overview"],
          ["orders", "My orders"],
          ["neworder", "New order"],
          ["tickets", "Support tickets"]
        ];

    $("appContent").innerHTML = `
      <div class="tabs">
        ${tabs.map(item => tabButton(item[0], item[1])).join("")}
      </div>

      <div class="panel" id="panelBody">
        <span class="empty">Loading...</span>
      </div>
    `;

    $$("[data-tab]").forEach(button => {
      button.onclick = async () => {
        activeTab = button.dataset.tab;
        await renderApp();
      };
    });

    if (activeTab === "overview") return renderOverview();
    if (activeTab === "neworder") return renderNewOrder();
    if (activeTab === "orders") return renderOrders();
    if (activeTab === "tickets") return renderTickets();
    if (activeTab === "settings" && isAdmin) return renderSettings();
    if (activeTab === "botmanager" && isAdmin) return renderBotManager();
    if (activeTab === "admanager" && isAdmin) return renderAdManager();
  }

  // ==========================================
  // VISITOR STATISTICS (numbers are visible to the admin only)
  // - every visitor's browser logs one anonymous visit per session
  // - only admins can read the totals (checked by the database)
  // Needs the yfc_visits table (run visitors-setup.sql once in Supabase).
  // ==========================================

  function getVisitorId() {
    try {
      let id = localStorage.getItem("yfc_vid");

      if (!id) {
        id = (crypto.randomUUID
          ? crypto.randomUUID()
          : Date.now().toString(36) + Math.random().toString(36).slice(2, 12)
        );
        localStorage.setItem("yfc_vid", id);
      }

      return id;
    } catch {
      return null;
    }
  }

  async function trackVisit() {
    if (!sb) return;

    // Skip search-engine robots and automated browsers
    if (/bot|crawl|spider|slurp|headless|lighthouse/i.test(navigator.userAgent) ||
        navigator.webdriver) {
      return;
    }

    try {
      // One visit per browser session (not on every page change or refresh)
      if (sessionStorage.getItem("yfc_visit_logged")) return;

      // The admin's own visits are not counted
      const user = await currentUser();

      if (user && await getAdmin()) return;

      const visitorId = getVisitorId();

      if (!visitorId) return;

      sessionStorage.setItem("yfc_visit_logged", "1");

      await sb.from("yfc_visits").insert({
        visitor_id: visitorId,
        page: location.pathname.slice(0, 200)
      });
    } catch {
      // tracking must never break the website
    }
  }

  async function renderVisitorStats() {
    const box = $("visitorStats");

    if (!box || !isAdmin) return;

    box.innerHTML = '<p class="admin-note">Loading visitor numbers...</p>';

    let timeZone = "UTC";

    try {
      timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
    } catch {}

    const { data, error } = await sb.rpc("yfc_visit_stats", { tz: timeZone });

    // The admin may have switched tabs while this was loading
    if (!$("visitorStats")) return;

    if (error) {
      $("visitorStats").innerHTML = `
        <div class="notice">
          ${
            /yfc_visit_stats|yfc_visits|schema cache|does not exist/i.test(error.message)
              ? "Visitor statistics need a one-time setup: run visitors-setup.sql in Supabase."
              : esc(error.message)
          }
        </div>
      `;
      return;
    }

    const n = value => Number(value || 0).toLocaleString();

    const tile = (label, visitors, visits) => `
      <div class="stat">
        <small>${label}</small>
        <b>${n(visitors)}</b>
        <small>${n(visits)} visits</small>
      </div>
    `;

    $("visitorStats").innerHTML = `
      <h3 style="margin:22px 0 10px">Website visitors <small class="admin-note">(only you can see this)</small></h3>

      <div class="stat-grid">
        ${tile("TODAY", data.today_unique, data.today_visits)}
        ${tile("LAST 7 DAYS", data.week_unique, data.week_visits)}
        ${tile("LAST 30 DAYS", data.month_unique, data.month_visits)}
        ${tile("ALL TIME", data.total_unique, data.total_visits)}
      </div>

      <p class="yfc-help">
        The big number is unique visitors (one per browser). A visit is one
        browsing session. Your own visits and search-engine robots are not counted.
      </p>

      <button type="button" class="mini-btn" id="visitorRefresh">Refresh numbers</button>
    `;

    $("visitorRefresh").onclick = renderVisitorStats;
  }

  // ==========================================
  // DASHBOARD OVERVIEW
  // ==========================================

  async function renderOverview() {
    const user = await currentUser();

    let ordersQuery = sb
      .from("yfc_orders")
      .select("id,status", { count: "exact" });

    let pendingQuery = sb
      .from("yfc_orders")
      .select("*", { count: "exact", head: true })
      .eq("status", "pending");

    if (!isAdmin) {
      ordersQuery = ordersQuery.eq("user_id", user.id);
      pendingQuery = pendingQuery.eq("user_id", user.id);
    }

    const [orders, pending] = await Promise.all([
      ordersQuery,
      pendingQuery
    ]);

    if (orders.error) {
      $("panelBody").textContent = orders.error.message;
      return;
    }

    $("panelBody").innerHTML = `
      <div class="stat-grid">
        <div class="stat">
          <small>${isAdmin ? "TOTAL ORDERS" : "YOUR ORDERS"}</small>
          <b>${orders.count || 0}</b>
        </div>

        <div class="stat">
          <small>PENDING REVIEW</small>
          <b>${pending.count || 0}</b>
        </div>

        <div class="stat">
          <small>ACCOUNT</small>
          <b style="font-size:13px">${isAdmin ? "ADMIN" : "ACTIVE"}</b>
        </div>
      </div>

      ${isAdmin ? '<div id="visitorStats"></div>' : ""}

      <div class="notice">
        Welcome, ${esc(getUserName(user))}.
        ${
          isAdmin
            ? "Manage customer orders, bot details, videos and support tickets."
            : "Request a bot, submit payment details and follow your order status."
        }
      </div>

      <p class="admin-note">Signed in as ${esc(user.email)}${
        isAdmin ? " · app version " + esc(YFC_BUILD) : ""
      }</p>
    `;

    if (isAdmin) renderVisitorStats();
  }

  // ==========================================
  // NEW BOT ORDER FORM
  // ==========================================

  async function renderNewOrder() {
    const { data: settings, error } = await sb
      .from("yfc_settings")
      .select("*")
      .eq("id", 1)
      .maybeSingle();

    if (error) {
      $("panelBody").textContent = error.message;
      return;
    }

    if (settings?.sales_enabled === false) {
      $("panelBody").innerHTML = `
        <div class="notice">
          New orders are temporarily disabled. Please contact YFC support.
        </div>
      `;
      return;
    }

    const bots = settings?.bots || {};

    const pages = settings?.pages || {};

    const extraProducts = Object.keys(SECTIONS)
      .filter(key => key !== "bots" && SECTIONS[key].sellable)
      .flatMap(key =>
        Object.values(pages[key]?.items || {})
          .filter(item => item.enabled !== false && item.title)
          .map(item => item.title)
      );

    const available = [
      ...new Set([
        ...Object.keys(BOT_DEFAULTS),
        ...Object.keys(bots),
        ...extraProducts
      ])
    ].filter(name => bots[name] ? bots[name].enabled !== false : true);

    if (!available.length) {
      $("panelBody").textContent = "No bots are currently available.";
      return;
    }

    // List price of every product (bots + other sellable pages).
    const pagePrices = {};

    Object.keys(SECTIONS)
      .filter(key => key !== "bots" && SECTIONS[key].sellable)
      .forEach(key => {
        Object.values(pages[key]?.items || {}).forEach(item => {
          if (item.title) pagePrices[item.title] = item.price || "";
        });
      });

    const listPriceOf = name =>
      bots[name]?.price || BOT_DEFAULTS[name]?.price || pagePrices[name] || "";

    const user = await currentUser();

    $("panelBody").innerHTML = `
      <h3>Request your YFC bot</h3>

      <form id="orderForm">

        <label>Select bot</label>
        <select id="orderBot" required>
          ${available.map(bot => `
            <option value="${esc(bot)}"
              ${bot === selectedBot ? "selected" : ""}>
              ${esc(bots[bot]?.displayName || bot)}
            </option>
          `).join("")}
        </select>

        <div class="yfc-price-box" id="orderPriceBox"></div>

        <label>Your full name</label>
        <input id="customerName"
          value="${esc(getUserName(user))}"
          required maxlength="120">

        <label>Your Gmail address (bot delivery email)</label>
        <input id="customerGmail" type="email"
          value="${esc(user.email || "")}"
          placeholder="yourname@gmail.com" required>

        <label>Your phone number with country code</label>
        <input id="customerPhone" type="tel"
          placeholder="+92XXXXXXXXXX" required>

        <label>Additional details (optional)</label>
        <textarea id="orderDetails" rows="3"
          placeholder="Any additional information"></textarea>

        <div class="yfc-status-box ok" id="giveawayNote" hidden>
          <b>🎁 Free giveaway bot</b>
          <span>No payment is needed. As soon as you press the button, the bot and its details are emailed to your Gmail address. Please also check your Spam folder.</span>
        </div>

        <div id="paidOnly">
        <div class="yfc-payment-box">
          <h3>YFC payment instructions</h3>
          <p><b>Payment currency:</b> USDT</p>
          <p><b>Network:</b> BEP20 (BNB Smart Chain)</p>
          <p>Send your payment to this receiving address:</p>

          <code class="yfc-payment-address">${YFC_PAYMENT.address}</code>

          <button type="button" class="mini-btn" id="copyYfcWallet">
            Copy wallet address
          </button>

          <p style="margin-top:15px">${esc(YFC_PAYMENT.instruction)}</p>

          <p class="admin-note">
            Only send USDT using the BEP20 network.
            Do not send using TRC20 or ERC20.
          </p>
        </div>

        <label>
          <input type="checkbox" id="paymentAcknowledged"
            required style="display:inline;width:auto">
          I understand the BEP20 payment instructions.
        </label>
        </div>

        <button class="btn btn-primary" type="submit" id="orderSubmit">
          Submit bot request
        </button>
      </form>
    `;

    $("copyYfcWallet").onclick = async () => {
      try {
        await navigator.clipboard.writeText(YFC_PAYMENT.address);
        toast("Wallet address copied.");
      } catch {
        toast("Please copy the displayed wallet address manually.");
      }
    };

    // Shows the price (with the sale, if one is running) for the chosen bot.
    const showOrderPrice = () => {
      const box = $("orderPriceBox");

      if (!box) return;

      // Free giveaway bot: no payment part, the bot is emailed instantly
      const gvBot = bots[$("orderBot").value];
      const gv = gvBot?.giveaway === true && !!gvBot?.filePath;

      if ($("paidOnly")) $("paidOnly").hidden = gv;
      if ($("giveawayNote")) $("giveawayNote").hidden = !gv;
      if ($("paymentAcknowledged")) $("paymentAcknowledged").required = !gv;
      if ($("orderSubmit")) {
        $("orderSubmit").textContent = gv ? "Get my free bot by email" : "Submit bot request";
      }

      const list = listPriceOf($("orderBot").value);

      if (!list) {
        box.innerHTML = "";
        return;
      }

      const pricing = salePricing(list);

      box.innerHTML = `
        <b>Price:</b> ${priceHtml(list)}
        ${
          pricing
            ? `<p class="yfc-help">Sale price applies automatically.
                 Please send exactly <b>${esc(pricing.finalText)}</b>.</p>`
            : ""
        }
      `;
    };

    orderPriceRefresh = showOrderPrice;
    $("orderBot").addEventListener("change", showOrderPrice);
    showOrderPrice();

    $("orderForm").onsubmit = async event => {
      event.preventDefault();

      const customerName = $("customerName").value.trim();
      const customerGmail = $("customerGmail").value.trim();
      const customerPhone = $("customerPhone").value.trim();
      const bot = $("orderBot").selectedOptions[0].textContent.trim();
      const additional = $("orderDetails").value.trim();

      // Sale price is worked out again at the moment of ordering.
      await loadSale();

      const listPrice = listPriceOf($("orderBot").value);
      const pricing = salePricing(listPrice);

      const details = [
        "CUSTOMER NAME: " + customerName,
        "CUSTOMER LOGIN EMAIL: " + (user.email || ""),
        "BOT DELIVERY GMAIL: " + customerGmail,
        "PHONE NUMBER: " + customerPhone,
        "PRODUCT: " + bot,
        ...(listPrice ? ["LIST PRICE: " + listPrice] : []),
        ...(pricing
          ? [
              "SALE: " + pricing.percent + "% OFF",
              "PRICE TO PAY: " + pricing.finalText
            ]
          : []),
        "PAYMENT CURRENCY: USDT",
        "PAYMENT NETWORK: BEP20",
        "YFC RECEIVING ADDRESS: " + YFC_PAYMENT.address,
        "CUSTOMER INSTRUCTION: " + YFC_PAYMENT.instruction,
        "ADDITIONAL DETAILS: " + additional
      ].join("\n");

      const { error: insertError } = await sb
        .from("yfc_orders")
        .insert({
          user_id: user.id,
          bot_name: bot,
          details,
          amount: pricing ? pricing.finalValue : null,
          currency: "USD",
          status: "awaiting_quote"
        });

      if (insertError) {
        toast(insertError.message);
        return;
      }

      const gvOrderBot = bots[$("orderBot").value];
      const gvOrder = gvOrderBot?.giveaway === true && !!gvOrderBot?.filePath;

      toast(
        gvOrder
          ? "Done! Your free bot is being emailed to " + customerGmail + ". Please check Inbox and Spam."
          : "Bot request submitted successfully."
      );

      selectedBot = $("orderBot").value;
      activeTab = "orders";

      await renderApp();
    };
  }

  // ==========================================
  // CUSTOMER PAYMENT SUBMISSION
  // ==========================================

  async function submitPayment(form, order) {
    const user = await currentUser();

    const file = form.elements.proof.files[0];
    const amount = Number(form.elements.amount.value);
    const txid = form.elements.txid.value.trim();
    const platform = form.elements.platform.value;
    const sender = form.elements.sender.value.trim();

    if (!file || !txid || !sender || !amount || amount <= 0) {
      toast("Please complete all payment details.");
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      toast("File must be smaller than 10 MB.");
      return;
    }

    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const path = `${user.id}/${order.id}/${Date.now()}-${safeName}`;

    const upload = await sb.storage
      .from("payment-proofs")
      .upload(path, file, { upsert: false });

    if (upload.error) {
      toast(upload.error.message);
      return;
    }

    const reference = [
      "TXID: " + txid,
      "SENDING PLATFORM: " + platform,
      "SENDER WALLET / FROM ADDRESS: " + sender,
      "NETWORK: BEP20",
      "CURRENCY: USDT",
      "AMOUNT SENT: " + amount + " USDT"
    ].join("\n");

    const { error: paymentError } = await sb
      .from("yfc_payments")
      .insert({
        order_id: order.id,
        user_id: user.id,
        method: "USDT BEP20",
        reference,
        proof_path: path
      });

    if (paymentError) {
      toast(paymentError.message);
      return;
    }

    const updatedDetails =
      (order.details || "") + "\n\nPAYMENT SUBMISSION:\n" + reference;

    const { error: orderError } = await sb
      .from("yfc_orders")
      .update({
        status: "payment_submitted",
        proof_path: path,
        details: updatedDetails
      })
      .eq("id", order.id)
      .eq("user_id", user.id);

    if (orderError) {
      toast(orderError.message);
      return;
    }

    toast("Payment submitted for YFC verification.");

    await renderOrders();
  }

  // ==========================================
  // ORDER STATUS UPDATE (approve / reject + message)
  // ==========================================

  async function updateOrder(id, status, note) {
    const { error } = await sb
      .from("yfc_orders")
      .update({ status, admin_note: note || null })
      .eq("id", id);

    if (error) {
      toast(
        /admin_note/i.test(error.message)
          ? "Database setup missing: add the 'admin_note' column to yfc_orders in Supabase."
          : error.message
      );
      return;
    }

    toast(
      status === "approved"
        ? "Order approved. The customer will see your message in My Orders."
        : "Order rejected. The customer will see your reason in My Orders."
    );

    await renderOrders();
  }

  // The message a customer sees on each of their orders
  function customerStatusBox(order) {
    const note = String(order.admin_note || "").trim();

    if (order.status === "approved") {
      return `
        <div class="yfc-status-box ok">
          <b>✅ Your order has been approved</b>
          ${
            note
              ? `<span>Message from YFC: ${esc(note)}</span>`
              : "<span>We will send your bot to your registered Gmail address.</span>"
          }
        </div>
      `;
    }

    if (order.status === "rejected") {
      return `
        <div class="yfc-status-box bad">
          <b>❌ Your order has been rejected</b>
          ${
            note
              ? `<span>Reason: ${esc(note)}</span>`
              : "<span>Please contact YFC support for more information.</span>"
          }
        </div>
      `;
    }

    if (order.status === "payment_submitted") {
      return `
        <div class="yfc-status-box wait">
          <b>⏳ Payment submitted</b>
          <span>YFC is verifying your payment. You will see the result here.</span>
        </div>
      `;
    }

    return `
      <div class="yfc-status-box wait">
        <b>📝 Order received</b>
        <span>Please send your payment and submit the payment details below.</span>
      </div>
    `;
  }

  // ==========================================
  // ORDERS AND PAYMENTS
  // ==========================================

  async function renderOrders() {
    const user = await currentUser();

    let query = sb
      .from("yfc_orders")
      .select("*")
      .order("created_at", { ascending: false });

    if (!isAdmin) query = query.eq("user_id", user.id);

    const { data: orders, error } = await query;

    if (error) {
      $("panelBody").textContent = error.message;
      return;
    }

    if (!orders?.length) {
      $("panelBody").innerHTML =
        '<p class="empty">No orders yet.</p>';
      return;
    }

    const orderIds = orders.map(order => order.id);

    const { data: payments, error: paymentReadError } = await sb
      .from("yfc_payments")
      .select("*")
      .in("order_id", orderIds);

    if (paymentReadError) {
      console.warn("Payment records could not be loaded:", paymentReadError.message);
    }

    const paymentRecords = payments || [];

    $("panelBody").innerHTML = `
      <h3>${isAdmin ? "Customer orders and payments" : "My orders"}</h3>

      ${orders.map(order => {
        const orderPayments = paymentRecords.filter(
          payment => payment.order_id === order.id
        );

        return `
          <div class="yfc-order-card">
            <h3>${esc(order.bot_name)}</h3>

            ${isAdmin ? "" : customerStatusBox(order)}

            <p><b>Order ID:</b> ${esc(order.id)}</p>

            <p><b>Order date:</b>
              ${new Date(order.created_at).toLocaleString()}
            </p>

            <p><b>Status:</b> ${esc(order.status)}</p>

            <p><b>Amount:</b> ${money(order.amount, order.currency)}</p>

            <h4>Customer and order details</h4>
            <pre>${esc(order.details || "No details provided")}</pre>

            <h4>Payment submissions</h4>

            ${
              orderPayments.length
                ? orderPayments.map(payment => `
                    <div class="yfc-admin-payment">
                      <p><b>Payment method:</b> ${esc(payment.method)}</p>
                      <p><b>Transaction details:</b></p>
                      <pre>${esc(payment.reference || "No reference provided")}</pre>
                      <p><b>Proof file:</b>
                        ${payment.proof_path ? "Uploaded" : "Not uploaded"}
                      </p>

                      ${
                        isAdmin && payment.proof_path
                          ? `<button class="mini-btn"
                               data-proof="${esc(payment.proof_path)}">
                               View payment proof
                             </button>`
                          : ""
                      }
                    </div>
                  `).join("")
                : '<p class="muted">No payment submission yet.</p>'
            }

            ${
              !isAdmin &&
              !["approved", "rejected", "payment_submitted"].includes(order.status)
                ? `
                  <h4>Submit payment details</h4>

                  <form data-payment-form="${esc(order.id)}">
                    <label>Amount sent (USDT)</label>
                    <input name="amount" type="number"
                      min="0.01" step="0.01" required>

                    <label>Transaction hash / TXID</label>
                    <input name="txid"
                      placeholder="Enter your transaction hash" required>

                    <label>Sending platform</label>
                    <select name="platform">
                      <option>Binance</option>
                      <option>Trust Wallet</option>
                      <option>MetaMask</option>
                      <option>Other wallet</option>
                    </select>

                    <label>Sender wallet / From address</label>
                    <input name="sender"
                      placeholder="Public sending wallet address" required>

                    <label>Payment screenshot / receipt</label>
                    <input name="proof" type="file"
                      accept="image/*,.pdf" required>

                    <p class="admin-note">
                      Never share your Binance password, OTP,
                      private key or recovery phrase.
                    </p>

                    <button class="btn btn-primary">
                      Submit payment proof
                    </button>
                  </form>
                `
                : ""
            }

            ${
              isAdmin
                ? `
                  <div class="bot-detail-section">
                    <label>Message / reason for the customer
                      (shown in their My Orders)</label>

                    <textarea class="yfc-note-box" rows="2"
                      data-note="${esc(order.id)}"
                      placeholder="Example: Payment not received on BEP20 network.">${esc(order.admin_note || "")}</textarea>

                    <button class="mini-btn"
                      data-approve="${esc(order.id)}">
                      Approve order
                    </button>

                    <button class="mini-btn"
                      data-reject="${esc(order.id)}">
                      Reject order
                    </button>
                  </div>
                `
                : ""
            }
          </div>
        `;
      }).join("")}
    `;

    $$("[data-payment-form]").forEach(form => {
      form.onsubmit = async event => {
        event.preventDefault();

        const order = orders.find(
          item => item.id === form.dataset.paymentForm
        );

        if (!order) {
          toast("Order not found.");
          return;
        }

        await submitPayment(form, order);
      };
    });

    if (isAdmin) {
      const noteFor = id =>
        ($$("[data-note]").find(box => box.dataset.note === id)?.value || "").trim();

      $$("[data-approve]").forEach(button => {
        button.onclick = () =>
          updateOrder(
            button.dataset.approve,
            "approved",
            noteFor(button.dataset.approve)
          );
      });

      $$("[data-reject]").forEach(button => {
        button.onclick = () => {
          const reason = noteFor(button.dataset.reject);

          if (!reason) {
            toast("Please type the reason for rejection first.");
            return;
          }

          updateOrder(button.dataset.reject, "rejected", reason);
        };
      });

      $$("[data-proof]").forEach(button => {
        button.onclick = async () => {
          const { data, error } = await sb.storage
            .from("payment-proofs")
            .createSignedUrl(button.dataset.proof, 300);

          if (error) {
            toast(error.message);
            return;
          }

          window.open(data.signedUrl, "_blank", "noopener");
        };
      });
    }
  }

  // ==========================================
  // SUPPORT TICKETS
  // ==========================================

  async function renderTickets() {
    const user = await currentUser();

    const { data: settings } = await sb
      .from("yfc_settings")
      .select("tickets_enabled")
      .eq("id", 1)
      .maybeSingle();

    let query = sb
      .from("yfc_tickets")
      .select("*")
      .order("created_at", { ascending: false });

    if (!isAdmin) query = query.eq("user_id", user.id);

    const { data, error } = await query;

    if (error) {
      $("panelBody").textContent = error.message;
      return;
    }

    const tickets = data || [];

    $("panelBody").innerHTML = `
      ${
        !isAdmin && settings?.tickets_enabled !== false
          ? `
            <h3>Open a support ticket</h3>
            <form id="ticketForm">
              <label>Subject</label>
              <input id="ticketSubject" required maxlength="120">

              <label>Message</label>
              <textarea id="ticketMessage" rows="4" required></textarea>

              <button class="btn btn-primary">Create ticket</button>
            </form>
          `
          : ""
      }

      <h3 style="margin-top:25px">Support inbox</h3>

      ${
        tickets.length
          ? tickets.map(ticket => `
              <div class="yfc-order-card">
                <b>${esc(ticket.subject)}</b>
                <p>${esc(ticket.message)}</p>
                <p><b>Status:</b> ${esc(ticket.status)}</p>
                <p class="admin-note">
                  ${new Date(ticket.created_at).toLocaleString()}
                </p>

                ${
                  isAdmin
                    ? `<button class="mini-btn"
                         data-ticket="${esc(ticket.id)}">
                         Close ticket
                       </button>`
                    : ""
                }
              </div>
            `).join("")
          : '<p class="empty">No support tickets yet.</p>'
      }
    `;

    if (!isAdmin && settings?.tickets_enabled === false) {
      $("panelBody").insertAdjacentHTML(
        "afterbegin",
        '<div class="notice">New support tickets are temporarily disabled.</div>'
      );
    }

    if (!isAdmin && settings?.tickets_enabled !== false) {
      $("ticketForm").onsubmit = async event => {
        event.preventDefault();

        const { error } = await sb.from("yfc_tickets").insert({
          user_id: user.id,
          subject: $("ticketSubject").value.trim(),
          message: $("ticketMessage").value.trim()
        });

        if (error) {
          toast(error.message);
          return;
        }

        toast("Support ticket created.");
        await renderTickets();
      };
    }

    if (isAdmin) {
      $$("[data-ticket]").forEach(button => {
        button.onclick = async () => {
          const { error } = await sb
            .from("yfc_tickets")
            .update({ status: "closed" })
            .eq("id", button.dataset.ticket);

          if (error) {
            toast(error.message);
            return;
          }

          toast("Ticket closed.");
          await renderTickets();
        };
      });
    }
  }

  // ==========================================
  // ADMIN SITE SETTINGS
  // ==========================================

  async function getWebsiteSettings() {
    const { data, error } = await sb
      .from("yfc_settings")
      .select("*")
      .eq("id", 1)
      .maybeSingle();

    if (error) throw error;

    if (!data) {
      throw new Error("YFC settings row was not found.");
    }

    return data;
  }

  async function renderSettings() {
    let value;

    try {
      value = await getWebsiteSettings();
    } catch (error) {
      $("panelBody").textContent = error.message;
      return;
    }

    const bots = value.bots || {};

    const botNames = [
      ...new Set([...Object.keys(BOT_DEFAULTS), ...Object.keys(bots)])
    ];

    const heroUrl = value.pages?._site?.heroImage || "";

    $("panelBody").innerHTML = `
      <h3>Website settings</h3>

      <form id="settingsForm">
        <label>WhatsApp URL</label>
        <input id="setWa" value="${esc(value.whatsapp_url || "")}">

        <label>Discord URL</label>
        <input id="setDiscord" value="${esc(value.discord_url || "")}">

        <label>Instagram URL</label>
        <input id="setInstagram" value="${esc(value.instagram_url || "")}">

        <label>Support email</label>
        <input id="setEmail" value="${esc(value.support_email || "")}">

        <label>Bank payment instructions</label>
        <textarea id="setBank" rows="3">${esc(value.bank_instructions || "")}</textarea>

        <label>Crypto payment instructions</label>
        <textarea id="setCrypto" rows="3">${esc(value.crypto_instructions || "")}</textarea>

        <div class="bot-detail-section">
          <h3>Front page image</h3>

          ${
            heroUrl
              ? `<img class="yfc-image-preview" src="${esc(heroUrl)}" alt="">`
              : '<p class="yfc-bot-help">No custom image set yet.</p>'
          }

          <input type="file" id="setHeroImage"
            accept="image/png,image/jpeg,image/webp,image/gif">

          <p class="yfc-bot-help">
            Replaces the big image on the front page.
            Choose a file, then press Save settings.
          </p>
        </div>

        <div class="bot-detail-section">
          <h3>Order controls</h3>

          <label>
            <input type="checkbox" id="setSales"
              ${value.sales_enabled !== false ? "checked" : ""}
              style="display:inline;width:auto">
            Accept new orders
          </label>

          <label>
            <input type="checkbox" id="setTickets"
              ${value.tickets_enabled !== false ? "checked" : ""}
              style="display:inline;width:auto">
            Enable support tickets
          </label>
        </div>

        <div class="bot-detail-section">
          <h3>Bot availability</h3>

          ${botNames.map(n => `
            <label>
              <input type="checkbox" data-bot-enabled="${esc(n)}"
                ${bots[n]?.enabled !== false ? "checked" : ""}
                style="display:inline;width:auto">
              ${esc(bots[n]?.displayName || n)} available
            </label>
          `).join("")}
        </div>

        <button class="btn btn-primary">Save settings</button>
      </form>
    `;

    $("settingsForm").onsubmit = async event => {
      event.preventDefault();

      const updatedBots = { ...bots };

      $$("[data-bot-enabled]").forEach(box => {
        const n = box.dataset.botEnabled;
        updatedBots[n] = { ...(bots[n] || {}), enabled: box.checked };
      });

      let heroPages = null;
      const heroFile = $("setHeroImage").files[0];

      if (heroFile) {
        try {
          const url = await uploadBotImage(heroFile, "front-page");

          heroPages = {
            ...(value.pages || {}),
            _site: { ...(value.pages?._site || {}), heroImage: url }
          };
        } catch (error) {
          toast(error.message || "Image upload failed.");
          return;
        }
      }

      const payload = {
        whatsapp_url: $("setWa").value.trim(),
        discord_url: $("setDiscord").value.trim(),
        instagram_url: $("setInstagram").value.trim(),
        support_email: $("setEmail").value.trim(),
        bank_instructions: $("setBank").value,
        crypto_instructions: $("setCrypto").value,
        sales_enabled: $("setSales").checked,
        tickets_enabled: $("setTickets").checked,
        bots: updatedBots
      };

      if (heroPages) payload.pages = heroPages;

      const { error } = await sb
        .from("yfc_settings")
        .update(payload)
        .eq("id", 1);

      if (error) {
        toast(error.message);
        return;
      }

      toast("Website settings saved.");
      await loadPublicSettings();
    };
  }

  // ==========================================
  // ADMIN BOT MANAGER
  // ==========================================

  function linesToArray(text) {
    return text
      .split("\n")
      .map(item => item.trim())
      .filter(Boolean);
  }

  function videosToText(videos) {
    return (videos || [])
      .map(video => `${video.title || "Tutorial"} | ${video.url || ""}`)
      .join("\n");
  }

  function parseVideos(text) {
    return linesToArray(text).map(line => {
      const separator = line.indexOf("|");

      if (separator === -1) {
        return {
          title: "Bot tutorial",
          url: line.trim()
        };
      }

      return {
        title: line.slice(0, separator).trim() || "Bot tutorial",
        url: line.slice(separator + 1).trim()
      };
    }).filter(video => {
      return video.url && /^https?:\/\//i.test(video.url);
    });
  }

  function botSlug(name) {
    return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "bot";
  }

  async function uploadBotImage(file, botName) {
    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      throw new Error("Please choose a PNG, JPG, WEBP or GIF image.");
    }

    if (file.size > 5 * 1024 * 1024) {
      throw new Error("Image must be smaller than 5 MB.");
    }

    const ext = file.type.split("/")[1].replace("jpeg", "jpg");
    const path = `${botSlug(botName)}/${Date.now()}.${ext}`;

    const { error } = await sb.storage
      .from(BOT_IMAGE_BUCKET)
      .upload(path, file, { upsert: false, contentType: file.type });

    if (error) throw error;

    return sb.storage.from(BOT_IMAGE_BUCKET).getPublicUrl(path).data.publicUrl;
  }

  function botFormFields(details) {
    return `
      <label>Bot price</label>
      <input name="price" value="${esc(details.price || "")}"
        placeholder="Example: $50 or Contact us">

      <label>Short / full description</label>
      <textarea name="description" rows="5"
        required>${esc(details.description || "")}</textarea>

      <label>Features (one feature per line)</label>
      <textarea name="features" rows="5"
        placeholder="Automated trading&#10;MT5 integration">${esc((details.features || []).join("\n"))}</textarea>

      <label>Supported platforms (one per line)</label>
      <textarea name="platforms" rows="4">${esc((details.platforms || []).join("\n"))}</textarea>

      <label>YouTube videos and tutorial links</label>
      <textarea name="videos" rows="5"
        placeholder="MT5 Setup Tutorial | https://www.youtube.com/watch?v=VIDEO_ID">${esc(videosToText(details.videos))}</textarea>

      <p class="yfc-bot-help">
        Add one video per line. Use: Video title | YouTube URL
      </p>

      <label>Risk disclaimer</label>
      <textarea name="risk" rows="4">${esc(details.risk || "")}</textarea>
    `;
  }

  function readBotForm(form) {
    const fd = new FormData(form);
    const videosText = String(fd.get("videos") || "");

    const description = String(fd.get("description") || "").trim();

    if (!description) {
      return { error: "Please enter a bot description." };
    }

    const invalidVideo = linesToArray(videosText).some(line => {
      const sep = line.indexOf("|");
      const url = sep === -1 ? line : line.slice(sep + 1).trim();
      return !/^https?:\/\//i.test(url);
    });

    if (invalidVideo) {
      return { error: "One or more video links are invalid. Check the video URL format." };
    }

    return {
      data: {
        price: String(fd.get("price") || "").trim(),
        description,
        features: linesToArray(String(fd.get("features") || "")),
        platforms: linesToArray(String(fd.get("platforms") || "")),
        videos: parseVideos(videosText),
        risk: String(fd.get("risk") || "").trim()
      }
    };
  }

  async function renderBotManager() {
    let settings;

    try {
      settings = await getWebsiteSettings();
    } catch (error) {
      $("panelBody").textContent = error.message;
      return;
    }

    applySavedBotSettings(settings);

    const names = getBotNames();

    $("panelBody").innerHTML = `
      <h3>YFC Bot Manager</h3>

      <p class="admin-note">
        Edit your bot pages here. Your changes will be saved
        to Supabase and displayed on your public website.
      </p>

      <details class="yfc-bot-editor" id="addBotBox">
        <summary><b>➕ Add new bot</b></summary>

        <form id="addBotForm">
          <label>Bot name</label>
          <input name="name" required maxlength="60"
            placeholder="Example: YFC SCALPER BOT">

          <label>Bot image</label>
          <input name="imageFile" type="file"
            accept="image/png,image/jpeg,image/webp,image/gif">
          <p class="yfc-bot-help">PNG, JPG, WEBP or GIF, maximum 5 MB.</p>

          ${botFormFields({
            platforms: ["MetaTrader 5 (MT5)"],
            risk: "Trading involves substantial risk. Past performance does not guarantee future results. Always test on a demo account first."
          })}

          <button class="btn btn-primary" type="submit">Add this bot</button>
        </form>
      </details>

      ${names.map(name => {
        const details = getBotDetails(name);

        return `
          <div class="yfc-bot-editor">
            <h3>${esc(details.displayName)}</h3>

            <div class="yfc-image-row">
              ${
                details.image
                  ? `<img class="yfc-image-preview" src="${esc(details.image)}" alt="">`
                  : '<span class="yfc-bot-help">No image yet</span>'
              }
              <input type="file"
                accept="image/png,image/jpeg,image/webp,image/gif">
              <button type="button" class="mini-btn"
                data-change-image="${esc(name)}">
                Change image of this bot
              </button>
            </div>

            <div class="yfc-gv-box" data-gv-box="${esc(name)}"
              style="margin:14px 0;padding:12px;border:1px dashed rgba(180,255,70,.35);border-radius:10px">
              <label style="display:flex;align-items:center;gap:8px;margin:0 0 8px">
                <input type="checkbox" data-gv-on style="width:auto"
                  ${details.giveaway ? "checked" : ""}>
                🎁 Free giveaway bot (emailed instantly to the customer)
              </label>

              <input type="file" data-gv-file>

              <p class="yfc-bot-help">
                ${
                  details.fileName
                    ? "Current bot file: " + esc(details.fileName)
                    : "No bot file uploaded yet."
                }
                Choose a file only to add or replace it (max 20 MB, kept private).
              </p>

              <button type="button" class="mini-btn" data-gv-save="${esc(name)}">
                Save giveaway settings
              </button>
            </div>

            <form data-bot-form="${esc(name)}">
              <label>Bot name (shown on website)</label>
              <input name="displayName" required maxlength="60"
                value="${esc(details.displayName)}">

              ${botFormFields(details)}
              <button class="btn btn-primary" type="submit">
                Save ${esc(details.displayName)}
              </button>
            </form>
          </div>
        `;
      }).join("")}

      <div class="notice">
        Video format: one video per line.
        Write the video title, then a vertical bar, then the YouTube URL.
        Example: MT5 Setup Tutorial | https://www.youtube.com/watch?v=VIDEO_ID
      </div>
    `;

    $("addBotForm").onsubmit = event => {
      event.preventDefault();
      addNewBot($("addBotForm"));
    };

    $$("[data-bot-form]").forEach(form => {
      form.onsubmit = event => {
        event.preventDefault();
        saveBotDetails(form.dataset.botForm, form);
      };
    });

    $$("[data-change-image]").forEach(button => {
      button.onclick = () =>
        changeBotImage(button.dataset.changeImage, button.closest(".yfc-image-row"));
    });

    $$("[data-gv-save]").forEach(button => {
      button.onclick = () =>
        saveGiveaway(button.dataset.gvSave, button.closest(".yfc-gv-box"), button);
    });
  }

  // Uploads a giveaway bot file into the PRIVATE bot-files bucket.
  async function uploadBotFile(file, botName) {
    if (file.size > 20 * 1024 * 1024) {
      throw new Error("The bot file must be smaller than 20 MB.");
    }

    const safe = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const path = `${botSlug(botName)}/${Date.now()}-${safe}`;

    const { error } = await sb.storage
      .from(BOT_FILE_BUCKET)
      .upload(path, file, { upsert: false, contentType: "application/octet-stream" });

    if (error) {
      throw new Error(
        /bucket not found/i.test(error.message)
          ? "Bucket 'bot-files' not found. Run email-setup.sql in Supabase first."
          : error.message
      );
    }

    return { path, name: file.name };
  }

  async function saveGiveaway(botName, box, button) {
    const on = box.querySelector("[data-gv-on]").checked;
    const file = box.querySelector("[data-gv-file]").files[0];

    button.disabled = true;

    try {
      const patch = { giveaway: on };

      if (file) {
        const uploaded = await uploadBotFile(file, botName);
        patch.filePath = uploaded.path;
        patch.fileName = uploaded.name;
      }

      const settings = await getWebsiteSettings();
      const current = (settings.bots || {})[botName] || {};

      if (on && !(patch.filePath || current.filePath)) {
        throw new Error("Please choose the bot file first.");
      }

      await saveSectionItem("bots", botName, patch);

      toast(on ? "Giveaway is ON for this bot." : "Giveaway is OFF for this bot.");
      await renderBotManager();
    } catch (error) {
      toast(error.message || "Could not save the giveaway settings.");
      button.disabled = false;
    }
  }

  async function saveBotsToSettings(updatedBots) {
    const { error } = await sb
      .from("yfc_settings")
      .update({ bots: updatedBots })
      .eq("id", 1);

    if (error) throw error;

    savedBotSettings = updatedBots;
    await loadPublicSettings();
  }

  async function saveBotDetails(botName, form) {
    const result = readBotForm(form);

    if (result.error) {
      toast(result.error);
      return;
    }

    const displayName = String(
      new FormData(form).get("displayName") || ""
    ).trim();

    if (!displayName) {
      toast("Please enter a bot name.");
      return;
    }

    result.data.displayName = displayName;

    try {
      const settings = await getWebsiteSettings();
      const currentBots = settings.bots || {};

      await saveBotsToSettings({
        ...currentBots,
        [botName]: {
          ...(currentBots[botName] || {}),
          enabled: currentBots[botName]?.enabled !== false,
          ...result.data
        }
      });

      toast(displayName + " details saved successfully.");
      await renderBotManager();
    } catch (error) {
      toast("Could not save bot details: " + error.message);
    }
  }

  async function changeBotImage(botName, row) {
    const file = row.querySelector("input[type=file]").files[0];

    if (!file) {
      toast("Please choose an image first.");
      return;
    }

    const button = row.querySelector("button");
    button.disabled = true;

    try {
      const url = await uploadBotImage(file, botName);
      const settings = await getWebsiteSettings();
      const currentBots = settings.bots || {};

      await saveBotsToSettings({
        ...currentBots,
        [botName]: {
          ...(currentBots[botName] || {}),
          enabled: currentBots[botName]?.enabled !== false,
          image: url
        }
      });

      toast("Bot image updated.");
      await renderBotManager();
    } catch (error) {
      toast(error.message || "Image upload failed.");
      button.disabled = false;
    }
  }

  async function addNewBot(form) {
    const name = String(new FormData(form).get("name") || "").trim();

    if (!name) {
      toast("Please enter a bot name.");
      return;
    }

    const result = readBotForm(form);

    if (result.error) {
      toast(result.error);
      return;
    }

    const submit = form.querySelector("button[type=submit]");
    submit.disabled = true;

    try {
      const settings = await getWebsiteSettings();
      const currentBots = settings.bots || {};

      const exists = [...Object.keys(BOT_DEFAULTS), ...Object.keys(currentBots)]
        .some(existing => existing.toLowerCase() === name.toLowerCase());

      if (exists) {
        toast("A bot with this name already exists.");
        submit.disabled = false;
        return;
      }

      const file = form.elements.imageFile.files[0];
      const image = file ? await uploadBotImage(file, name) : "";

      await saveBotsToSettings({
        ...currentBots,
        [name]: { enabled: true, image, displayName: name, ...result.data }
      });

      toast(name + " added successfully.");
      await renderBotManager();
    } catch (error) {
      toast("Could not add bot: " + error.message);
      submit.disabled = false;
    }
  }

  // ==========================================
  // PUBLIC BOT CARDS (new bots + images + names)
  // ==========================================

  function renderPublicBotCards() {
    const container = document.querySelector(".bot-card")?.parentElement;

    if (!container) return;

    getBotNames().forEach(name => {
      const details = getBotDetails(name);

      let card = $$(".bot-card").find(
        item => item.querySelector("[data-bot]")?.dataset.bot === name
      );

      if (!card) {
        card = document.createElement("article");
        card.className = "bot-card reveal in-view";

        card.innerHTML = `
          <h3 class="bot-card-title"></h3>
          <p class="bot-card-desc"></p>
          <p><b class="bot-card-price"></b></p>
          <p class="bot-card-status"></p>
          <button class="btn btn-primary" type="button">View details</button>
        `;

        card.querySelector(".bot-card-title").textContent = details.displayName;
        card.querySelector("button").dataset.bot = name;

        container.appendChild(card);
      }

      // ----- Update the name on the built-in (hard-coded) cards -----
      const staticTitle = card.querySelector(".bot-info h3");
      const artTitle = card.querySelector(".art-title");

      if (artTitle && !artTitle.dataset.orig) {
        artTitle.dataset.orig = artTitle.innerHTML;
      }

      if (staticTitle) {
        staticTitle.textContent = details.displayName;
      }

      if (artTitle) {
        if (details.displayName !== name) {
          artTitle.textContent = details.displayName;
        } else {
          artTitle.innerHTML = artTitle.dataset.orig;
        }
      }

      const isDynamic = !!card.querySelector(".bot-card-title");

      if (isDynamic) {
        card.querySelector(".bot-card-title").textContent = details.displayName;

        card.querySelector(".bot-card-desc").textContent =
          (details.description || "").slice(0, 150);

        card.querySelector(".bot-card-price").innerHTML =
          priceHtml(details.price) || "Contact for price";

        card.querySelector(".bot-card-status").textContent =
          details.enabled ? "AVAILABLE" : "CURRENTLY UNAVAILABLE";
      }

      if (details.image) {
        let img = card.querySelector("img");

        if (!img) {
          img = document.createElement("img");
          img.className = "bot-card-img";
          card.prepend(img);
        }

        img.src = details.image;
        img.alt = details.displayName;
        img.loading = "lazy";
      }
    });

    bindBotButtons();
  }

  // ==========================================
  // FRONT PAGE IMAGE (set from Site settings)
  // ==========================================

  function applyHeroImage() {
    const url = savedPages?._site?.heroImage;

    if (!url) return;

    const candidates = $$("img").filter(img =>
      /youth forex community/i.test(img.alt || "")
    );

    const nearText = img =>
      (img.parentElement?.textContent || "") +
      (img.parentElement?.parentElement?.textContent || "");

    const hero =
      candidates.find(img => /learn/i.test(nearText(img))) ||
      (candidates.length === 1 ? candidates[0] : null);

    if (hero && hero.getAttribute("src") !== url) hero.src = url;
  }

  // ==========================================
  // PUBLIC WEBSITE SETTINGS
  // ==========================================

  async function loadPublicSettings() {
    if (!sb) return;

    const { data: settings, error } = await sb
      .from("yfc_settings")
      .select("*")
      .eq("id", 1)
      .maybeSingle();

    if (error || !settings) return;

    publicSettings = settings;
    settingsLoaded = true;

    const links = [
      ["waLink", settings.whatsapp_url],
      ["discordLink", settings.discord_url],
      ["instagramLink", settings.instagram_url]
    ];

    links.forEach(([id, url]) => {
      if (url && $(id)) {
        $(id).href = url;
        $(id).textContent = "Open channel ↗";
      }
    });

    if (settings.support_email && $("emailLink")) {
      $("emailLink").href = "mailto:" + settings.support_email;
      $("emailLink").textContent = settings.support_email;
    }

    applySavedBotSettings(settings);

    renderPublicBotCards();
    applyHeroImage();
    refreshOpenPage();

    // Homepage popup ad (opens once when the website is first loaded)
    maybeShowAd();

    const bots = settings.bots || {};

    if ($("mufuStatus")) {
      $("mufuStatus").textContent =
        bots["MUFU BOT"]?.enabled === false
          ? "CURRENTLY UNAVAILABLE"
          : "AVAILABLE";
    }

    if ($("gridStatus")) {
      $("gridStatus").textContent =
        bots["YFC GRID BOT"]?.enabled === false
          ? "CURRENTLY UNAVAILABLE"
          : "AVAILABLE";
    }

    // (Card prices are already drawn by applySavedBotSettings above,
    // including any active sale.)
  }

  // ==========================================
  // REVEAL ANIMATION
  // ==========================================

  const revealTargets = document.querySelectorAll(
    ".section, .feature-inner, .contact-card, .bot-card"
  );

  revealTargets.forEach(element => {
    element.classList.add("reveal");
  });

  if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add("in-view");
          observer.unobserve(entry.target);
        }
      });
    }, {
      threshold: 0.12
    });

    revealTargets.forEach(element => observer.observe(element));
  } else {
    revealTargets.forEach(element => element.classList.add("in-view"));
  }

  // ==========================================
  // YFC PAGES, TOP BAR AND SIDEBAR
  // ==========================================

  const PAGE_PREFIX = "page-";

  const DEFAULT_RISK =
    "Trading involves substantial risk. Past performance does not guarantee future results. Always test on a demo account first.";

  // Only these buttons are shown horizontally on the front page and on every YFC page.
  const HOME_BAR = ["bots", "indicators"];

  // Every page of the website. Add a new entry here to create one more page.
  // sellable: true  -> price, platforms, risk text and a "Request this" button
  const SECTIONS = {
    bots: {
      icon: "🤖", label: "YFC Bots", singular: "bot", sellable: true,
      intro: "Automated trading bots by YFC."
    },
    indicators: {
      icon: "📈", label: "YFC Indicators", singular: "indicator", sellable: true,
      intro: "Trading indicators by YFC."
    },
  };

  let currentPageKey = null;

  // ---------- data helpers ----------

  function normalizeItem(raw) {
    const it = raw || {};

    return {
      title: it.title || "Untitled",
      description: it.description || "",
      price: it.price || "",
      image: it.image || "",
      link: it.link || "",
      risk: it.risk || "",
      created: it.created || 0,
      enabled: it.enabled !== false,
      features: Array.isArray(it.features) ? it.features : [],
      platforms: Array.isArray(it.platforms) ? it.platforms : [],
      videos: Array.isArray(it.videos) ? it.videos : []
    };
  }

  function getSectionItems(key) {
    if (key === "bots") {
      return getBotNames().map(name => {
        const details = getBotDetails(name);

        return {
          ...normalizeItem(details),
          id: name,
          title: details.displayName,
          isDefault: !!BOT_DEFAULTS[name]
        };
      });
    }

    return Object.entries(savedPages[key]?.items || {})
      .map(([id, raw]) => ({ ...normalizeItem(raw), id, isDefault: false }))
      .sort((a, b) => a.created - b.created);
  }

  async function savePagesToSettings(nextPages) {
    const { error } = await sb
      .from("yfc_settings")
      .update({ pages: nextPages })
      .eq("id", 1);

    if (error) {
      throw new Error(
        /pages/i.test(error.message)
          ? "Database setup missing: add the 'pages' column in Supabase (see setup SQL)."
          : error.message
      );
    }

    savedPages = nextPages;
    await loadPublicSettings();
  }

  async function saveSectionItem(key, id, patch) {
    const settings = await getWebsiteSettings();

    if (key === "bots") {
      const bots = settings.bots || {};

      await saveBotsToSettings({
        ...bots,
        [id]: {
          ...(bots[id] || {}),
          enabled: bots[id]?.enabled !== false,
          ...patch
        }
      });

      return;
    }

    const pages = settings.pages || {};
    const section = pages[key] || {};
    const items = section.items || {};

    await savePagesToSettings({
      ...pages,
      [key]: {
        ...section,
        items: { ...items, [id]: { ...(items[id] || {}), ...patch } }
      }
    });
  }

  async function deleteSectionItem(key, id) {
    const settings = await getWebsiteSettings();

    if (key === "bots") {
      const bots = { ...(settings.bots || {}) };
      delete bots[id];
      await saveBotsToSettings(bots);
      return;
    }

    const pages = settings.pages || {};
    const section = pages[key] || {};
    const items = { ...(section.items || {}) };

    delete items[id];

    await savePagesToSettings({ ...pages, [key]: { ...section, items } });
  }

  async function refreshAdminState() {
    if (!sb) return;

    try {
      const user = await currentUser();
      isAdmin = user ? await getAdmin() : false;
    } catch {
      isAdmin = false;
    }

    updateSaleAdminButtons();
    refreshOpenPage();
  }

  async function startOrder() {
    closeAll();

    if (!sb) {
      authModal("signin");
      return;
    }

    const user = await currentUser();

    if (!user) {
      authModal("signin");
      return;
    }

    await showDashboard("neworder");
  }

  function pickImageFile() {
    return new Promise(resolve => {
      const input = document.createElement("input");

      input.type = "file";
      input.accept = ALLOWED_IMAGE_TYPES.join(",");
      input.onchange = () => resolve(input.files[0] || null);
      input.click();
    });
  }

  // ---------- navigation ----------

  function goTo(key) {
    location.hash = PAGE_PREFIX + key;
  }

  function goHome() {
    if (location.hash) {
      history.pushState(null, "", location.pathname + location.search);
    }

    routeFromHash();
  }

  function routeFromHash() {
    const hash = location.hash.replace(/^#/, "");

    if (hash.startsWith(PAGE_PREFIX)) {
      const key = hash.slice(PAGE_PREFIX.length);

      if (SECTIONS[key]) {
        showSectionPage(key);
        return;
      }
    }

    hidePageView();
  }

  function highlightTopbars() {
    $$("[data-yfc-go]").forEach(button => {
      button.classList.toggle("active", button.dataset.yfcGo === currentPageKey);
    });

    $$("[data-side]").forEach(button => {
      button.classList.toggle(
        "active",
        button.dataset.side === (currentPageKey || "home")
      );
    });
  }

  function openSide() {
    $("yfcSidebar")?.classList.add("open");
    $("yfcSideOverlay")?.classList.add("open");
  }

  function closeSide() {
    $("yfcSidebar")?.classList.remove("open");
    $("yfcSideOverlay")?.classList.remove("open");
  }

  function buildTopbar(inPage) {
    const bar = document.createElement("div");

    bar.className = "yfc-topbar";

    bar.innerHTML = `
      <button type="button" class="yfc-burger" aria-label="Open menu"
        data-yfc-menu>
        <span></span><span></span><span></span>
      </button>

      ${
        inPage
          ? '<button type="button" class="yfc-hbtn" data-yfc-home>🏠 Home</button>'
          : ""
      }

      <div class="yfc-hbar">
        ${HOME_BAR.map(key => `
          <button type="button" class="yfc-hbtn" data-yfc-go="${key}">
            ${SECTIONS[key].icon} ${esc(SECTIONS[key].label)}
          </button>
        `).join("")}

        <button type="button" class="yfc-hbtn" data-yfc-orders>
          📦 My Orders
        </button>

        <button type="button" class="yfc-hbtn yfc-sale-admin" data-yfc-sale hidden>
          ⚡ Add a sale
        </button>
      </div>
    `;

    bar.querySelector("[data-yfc-menu]").onclick = openSide;

    bar.querySelector("[data-yfc-home]")?.addEventListener("click", goHome);

    bar.querySelectorAll("[data-yfc-go]").forEach(button => {
      button.onclick = () => goTo(button.dataset.yfcGo);
    });

    // My Orders: opens the dashboard on the orders tab
    // (asks the visitor to sign in first if they are not logged in)
    bar.querySelector("[data-yfc-orders]").onclick = () => {
      closeSide();
      showDashboard("orders");
    };

    // Add / manage a sale (this button is only shown to admins)
    bar.querySelector("[data-yfc-sale]").onclick = openSalePanel;

    return bar;
  }

  // ---------- page view ----------

  async function showSectionPage(key) {
    const view = $("yfcPageView");

    if (!view || !SECTIONS[key]) return;

    currentPageKey = key;
    view.classList.add("open");
    view.scrollTop = 0;
    document.body.style.overflow = "hidden";
    highlightTopbars();

    if (!settingsLoaded) {
      $("yfcPageMain").innerHTML = '<p class="yfc-empty">Loading...</p>';
      await loadPublicSettings();
    }

    if (currentPageKey === key) renderSectionPage();
  }

  function hidePageView() {
    currentPageKey = null;
    $("yfcPageView")?.classList.remove("open");
    document.body.style.overflow = "";
    highlightTopbars();
  }

  function refreshOpenPage() {
    if (currentPageKey && $("yfcPageMain")) renderSectionPage();
  }

  function itemCard(key, item) {
    const desc =
      item.description.length > 140
        ? item.description.slice(0, 140) + "…"
        : item.description;

    const viewButton =
      key === "bots"
        ? `<button type="button" class="yfc-btn primary"
             data-bot="${esc(item.id)}">View details</button>`
        : `<button type="button" class="yfc-btn primary"
             data-act="view" data-id="${esc(item.id)}">View details</button>`;

    return `
      <article class="yfc-card">
        ${
          item.image
            ? `<img src="${esc(item.image)}" alt="${esc(item.title)}" loading="lazy">`
            : ""
        }

        ${item.enabled ? "" : '<span class="yfc-badge">Hidden from visitors</span>'}

        <h3>${esc(item.title)}</h3>

        ${item.price ? `<p class="yfc-price">${priceHtml(item.price)}</p>` : ""}
        ${desc ? `<p>${esc(desc)}</p>` : ""}

        <div class="yfc-card-actions">
          ${viewButton}

          ${
            isAdmin
              ? `
                <button type="button" class="yfc-btn"
                  data-act="edit" data-id="${esc(item.id)}">✏️ Edit</button>

                <button type="button" class="yfc-btn"
                  data-act="image" data-id="${esc(item.id)}">🖼 Change image</button>

                ${
                  item.isDefault
                    ? ""
                    : `<button type="button" class="yfc-btn danger"
                         data-act="delete" data-id="${esc(item.id)}">🗑 Delete</button>`
                }
              `
              : ""
          }
        </div>
      </article>
    `;
  }

  function renderSectionPage() {
    const key = currentPageKey;
    const section = SECTIONS[key];
    const main = $("yfcPageMain");

    if (!section || !main) return;

    const all = getSectionItems(key);
    const items = isAdmin ? all : all.filter(item => item.enabled);

    const linkUrl = section.linkKey ? publicSettings[section.linkKey] : "";
    const linkOk = /^https?:\/\//i.test(linkUrl || "");

    main.innerHTML = `
      <div class="yfc-page-head">
        <div>
          <h1>${section.icon} ${esc(section.label)}</h1>
          <p class="yfc-page-intro">${esc(section.intro)}</p>
        </div>

        <div class="yfc-head-actions">
          ${
            section.linkKey
              ? linkOk
                ? `<a class="yfc-btn primary" href="${esc(linkUrl)}"
                     target="_blank" rel="noopener">${esc(section.linkLabel)}</a>`
                : isAdmin
                  ? '<span class="yfc-help">Set this link in Dashboard → Site settings.</span>'
                  : ""
              : ""
          }

          ${
            isAdmin
              ? `<button type="button" class="yfc-btn primary" data-act="add">
                   ➕ Add new ${esc(section.singular)}
                 </button>`
              : ""
          }
        </div>
      </div>

      ${
        items.length
          ? `<div class="yfc-grid">${items.map(item => itemCard(key, item)).join("")}</div>`
          : `<p class="yfc-empty">Nothing here yet${
              isAdmin ? ". Use the Add button above." : ". Please check back soon."
            }</p>`
      }
    `;

    bindBotButtons();
  }

  // ---------- overlays (editor and details) ----------

  function ensureOverlay(id) {
    let el = $(id);

    if (!el) {
      el = document.createElement("div");
      el.id = id;
      el.className = "yfc-overlay";

      el.addEventListener("click", event => {
        if (event.target === el || event.target.closest("[data-ov-close]")) {
          closeOverlay(id);
        }
      });

      document.body.appendChild(el);
    }

    return el;
  }

  function closeOverlay(id) {
    $(id)?.classList.remove("open");
  }

  function itemFormFields(key, item, isNew) {
    const full = !!SECTIONS[key].sellable;

    return `
      <label>Name</label>
      <input type="text" name="title" required maxlength="80"
        value="${esc(item.title || "")}">

      <label>Image</label>
      ${
        item.image
          ? `<img class="yfc-editor-thumb" src="${esc(item.image)}" alt="">`
          : ""
      }
      <input type="file" name="imageFile"
        accept="image/png,image/jpeg,image/webp,image/gif">
      <p class="yfc-help">PNG, JPG, WEBP or GIF, maximum 5 MB.${
        item.image ? " Choose a file only to replace the current image." : ""
      }</p>

      ${
        full
          ? `<label>Price</label>
             <input type="text" name="price" value="${esc(item.price || "")}"
               placeholder="Example: $50 or Contact us">`
          : ""
      }

      <label>Description</label>
      <textarea name="description" rows="5"
        ${full ? "required" : ""}>${esc(item.description || "")}</textarea>

      <label>Features (one per line)</label>
      <textarea name="features" rows="4">${esc((item.features || []).join("\n"))}</textarea>

      ${
        full
          ? `<label>Supported platforms (one per line)</label>
             <textarea name="platforms" rows="3">${esc((item.platforms || []).join("\n"))}</textarea>`
          : ""
      }

      <label>Videos (one per line: Title | YouTube URL)</label>
      <textarea name="videos" rows="3"
        placeholder="Setup Tutorial | https://www.youtube.com/watch?v=VIDEO_ID">${esc(videosToText(item.videos))}</textarea>

      <label>External link (optional)</label>
      <input type="text" name="link" value="${esc(item.link || "")}"
        placeholder="https://...">

      ${
        full
          ? `<label>Risk disclaimer</label>
             <textarea name="risk" rows="3">${esc(item.risk || "")}</textarea>`
          : ""
      }

      <label class="yfc-check">
        <input type="checkbox" name="enabled"
          ${item.enabled !== false ? "checked" : ""}>
        Visible to visitors / available
      </label>

      <div class="yfc-editor-actions">
        <button type="button" class="yfc-btn" data-ov-close>Cancel</button>
        <button type="submit" class="yfc-btn primary">Save</button>
      </div>
    `;
  }

  function readItemForm(form, key) {
    const section = SECTIONS[key];
    const fd = new FormData(form);
    const get = name => String(fd.get(name) || "").trim();

    const title = get("title");

    if (!title) return { error: "Please enter a name." };

    const description = get("description");

    if (section.sellable && !description) {
      return { error: "Please enter a description." };
    }

    const videosText = String(fd.get("videos") || "");

    const badVideo = linesToArray(videosText).some(line => {
      const sep = line.indexOf("|");
      const url = sep === -1 ? line : line.slice(sep + 1).trim();
      return !/^https?:\/\//i.test(url);
    });

    if (badVideo) {
      return { error: "One or more video links are invalid. Use: Title | https://..." };
    }

    const link = get("link");

    if (link && !/^https?:\/\//i.test(link)) {
      return { error: "The external link must start with http:// or https://" };
    }

    const data = {
      description,
      features: linesToArray(String(fd.get("features") || "")),
      videos: parseVideos(videosText),
      link,
      enabled: fd.get("enabled") === "on"
    };

    if (section.sellable) {
      data.price = get("price");
      data.platforms = linesToArray(String(fd.get("platforms") || ""));
      data.risk = get("risk");
    }

    return { title, data };
  }

  function openItemEditor(key, id) {
    const section = SECTIONS[key];
    const isNew = !id;

    const item = isNew
      ? {
          title: "",
          description: "",
          price: "",
          image: "",
          link: "",
          risk: section.sellable ? DEFAULT_RISK : "",
          enabled: true,
          features: [],
          platforms: section.sellable ? ["MetaTrader 5 (MT5)"] : [],
          videos: []
        }
      : getSectionItems(key).find(entry => entry.id === id);

    if (!item) return;

    const box = ensureOverlay("yfcEditor");

    box.innerHTML = `
      <div class="yfc-ov-panel">
        <button type="button" class="yfc-ov-close" data-ov-close
          aria-label="Close">✕</button>

        <h2>${
          isNew
            ? "Add new " + esc(section.singular)
            : "Edit " + esc(item.title)
        }</h2>

        <form id="yfcEditorForm">${itemFormFields(key, item, isNew)}</form>
      </div>
    `;

    box.classList.add("open");

    const form = $("yfcEditorForm");

    form.onsubmit = async event => {
      event.preventDefault();

      const result = readItemForm(form, key);

      if (result.error) {
        toast(result.error);
        return;
      }

      const clash = getSectionItems(key).some(other =>
        other.id !== id &&
        other.title.toLowerCase() === result.title.toLowerCase()
      );

      if (clash) {
        toast("An item with this name already exists here.");
        return;
      }

      const submit = form.querySelector("button[type=submit]");
      submit.disabled = true;

      try {
        const patch = { ...result.data };
        const file = form.elements.imageFile.files[0];

        if (file) {
          patch.image = await uploadBotImage(file, key + "-" + result.title);
        }

        if (key === "bots") {
          // The internal key stays the same (orders use it);
          // only the name shown on the website changes.
          patch.displayName = result.title;

          await saveSectionItem("bots", isNew ? result.title : id, patch);
        } else {
          const itemId = isNew ? "i" + Date.now().toString(36) : id;

          patch.title = result.title;

          if (isNew) patch.created = Date.now();

          await saveSectionItem(key, itemId, patch);
        }

        closeOverlay("yfcEditor");
        toast(isNew ? "Added successfully." : "Saved successfully.");
      } catch (error) {
        toast("Could not save: " + (error.message || error));
        submit.disabled = false;
      }
    };
  }

  async function changeItemImage(key, id) {
    const item = getSectionItems(key).find(entry => entry.id === id);

    if (!item) return;

    const file = await pickImageFile();

    if (!file) return;

    try {
      toast("Uploading image...");

      const url = await uploadBotImage(file, key + "-" + item.title);

      await saveSectionItem(key, id, { image: url });

      toast("Image updated.");
    } catch (error) {
      toast(error.message || "Image upload failed.");
    }
  }

  async function removeItem(key, id) {
    const item = getSectionItems(key).find(entry => entry.id === id);

    if (!item) return;

    if (!confirm('Delete "' + item.title + '"? This cannot be undone.')) return;

    try {
      await deleteSectionItem(key, id);
      toast("Deleted.");
    } catch (error) {
      toast(error.message || "Could not delete.");
    }
  }

  function openItemDetail(key, id) {
    const section = SECTIONS[key];
    const item = getSectionItems(key).find(entry => entry.id === id);

    if (!item) return;

    const box = ensureOverlay("yfcDetail");

    const videos = item.videos
      .map(video => `<h4>${esc(video.title || "Video")}</h4>${videoEmbed(video.url)}`)
      .join("");

    const hasLink = /^https?:\/\//i.test(item.link);

    box.innerHTML = `
      <div class="yfc-ov-panel">
        <button type="button" class="yfc-ov-close" data-ov-close
          aria-label="Close">✕</button>

        ${
          item.image
            ? `<img class="yfc-detail-img" src="${esc(item.image)}" alt="${esc(item.title)}">`
            : ""
        }

        <h2>${esc(item.title)}</h2>

        ${item.price ? `<p class="yfc-price">${priceHtml(item.price)}</p>` : ""}

        ${
          item.description
            ? `<p style="white-space:pre-wrap">${esc(item.description)}</p>`
            : ""
        }

        ${
          item.features.length
            ? `<h4>Features</h4>
               <ul class="bot-detail-list">
                 ${item.features.map(text => `<li>${esc(text)}</li>`).join("")}
               </ul>`
            : ""
        }

        ${
          item.platforms.length
            ? `<h4>Supported platforms</h4>
               <ul class="bot-detail-list">
                 ${item.platforms.map(text => `<li>${esc(text)}</li>`).join("")}
               </ul>`
            : ""
        }

        ${videos ? `<h4>Videos</h4>${videos}` : ""}

        ${
          item.risk
            ? `<h4>Risk disclaimer</h4><p>${esc(item.risk)}</p>`
            : ""
        }

        <div class="yfc-editor-actions">
          ${
            hasLink
              ? `<a class="yfc-btn" href="${esc(item.link)}"
                   target="_blank" rel="noopener">Open link ↗</a>`
              : ""
          }

          ${
            section.sellable && item.enabled
              ? '<button type="button" class="yfc-btn primary" data-request>Request this</button>'
              : ""
          }
        </div>
      </div>
    `;

    box.classList.add("open");

    box.querySelector("[data-request]")?.addEventListener("click", () => {
      closeOverlay("yfcDetail");
      selectedBot = item.title;
      startOrder();
    });
  }

  // ---------- start everything ----------

  function initYfcNavigation() {
    if ($("yfcPageView")) return;

    const navStyle = document.createElement("style");

    navStyle.textContent = `
      .modal { z-index:10050 !important; }
      #toast { z-index:10300 !important; }

      .yfc-topbar {
        display:flex; align-items:center; gap:10px;
        padding:10px 14px;
        background:#0b100b;
        border-bottom:1px solid rgba(180,255,70,.18);
      }

      .yfc-burger {
        flex:0 0 auto;
        width:44px; height:44px;
        display:flex; flex-direction:column;
        justify-content:center; align-items:center; gap:5px;
        border-radius:10px;
        border:1px solid rgba(180,255,70,.35);
        background:rgba(180,255,70,.06);
        cursor:pointer;
      }

      .yfc-burger span {
        display:block; width:20px; height:2px;
        border-radius:2px; background:#b7ff54;
      }

      .yfc-hbar {
        display:flex; gap:8px;
        overflow-x:auto; scrollbar-width:none;
      }

      .yfc-hbar::-webkit-scrollbar { display:none; }

      .yfc-hbtn {
        white-space:nowrap;
        padding:10px 18px; border-radius:999px;
        border:1px solid rgba(180,255,70,.35);
        background:transparent; color:#fff;
        font:inherit; font-size:14px; font-weight:600;
        cursor:pointer;
      }

      .yfc-hbtn:hover, .yfc-hbtn.active {
        background:#b7ff54; color:#101510;
      }

      .yfc-pageview {
        position:fixed; inset:0; z-index:9000;
        display:none; overflow-y:auto;
        background:#0a0f0a; color:#fff;
      }

      .yfc-pageview.open { display:block; }

      .yfc-pageview > .yfc-topbar {
        position:sticky; top:0; z-index:10;
      }

      .yfc-page-main {
        max-width:1100px; margin:0 auto;
        padding:26px 18px 90px;
      }

      .yfc-page-head {
        display:flex; flex-wrap:wrap;
        align-items:center; justify-content:space-between;
        gap:14px; margin-bottom:24px;
      }

      .yfc-page-head h1 { margin:0; font-size:28px; }
      .yfc-page-intro { margin:6px 0 0; opacity:.75; }

      .yfc-head-actions {
        display:flex; flex-wrap:wrap; align-items:center; gap:10px;
      }

      .yfc-grid {
        display:grid; gap:18px;
        grid-template-columns:repeat(auto-fill, minmax(260px, 1fr));
      }

      .yfc-card {
        display:flex; flex-direction:column; gap:8px;
        padding:14px; border-radius:14px;
        border:1px solid rgba(180,255,70,.2);
        background:rgba(180,255,70,.04);
      }

      .yfc-card img {
        width:100%; aspect-ratio:16/9;
        object-fit:cover; border-radius:10px;
      }

      .yfc-card h3 { margin:4px 0 0; }
      .yfc-card p { margin:0; font-size:14px; line-height:1.5; opacity:.85; }

      .yfc-price { color:#b7ff54; font-weight:700; opacity:1 !important; }

      .yfc-card-actions {
        display:flex; flex-wrap:wrap; gap:8px;
        margin-top:auto; padding-top:8px;
      }

      .yfc-btn {
        display:inline-block;
        padding:9px 16px; border-radius:10px;
        border:1px solid rgba(180,255,70,.4);
        background:transparent; color:#fff;
        font:inherit; font-size:13px; text-decoration:none;
        cursor:pointer;
      }

      .yfc-btn.primary {
        background:#b7ff54; border-color:#b7ff54;
        color:#101510; font-weight:700;
      }

      .yfc-btn.danger { border-color:rgba(255,90,90,.6); color:#ff8a8a; }

      .yfc-btn:disabled { opacity:.5; cursor:default; }

      .yfc-badge {
        align-self:flex-start;
        padding:2px 8px; border-radius:20px;
        background:rgba(255,200,0,.15); color:#ffd54a;
        font-size:11px;
      }

      .yfc-empty { padding:50px 10px; text-align:center; opacity:.7; }
      .yfc-help { margin:5px 0 0; font-size:12px; opacity:.7; }

      .yfc-overlay {
        position:fixed; inset:0; z-index:10200;
        display:none; overflow-y:auto;
        padding:20px 12px;
        background:rgba(0,0,0,.72);
      }

      .yfc-overlay.open { display:block; }

      .yfc-ov-panel {
        position:relative;
        max-width:640px; margin:0 auto; padding:22px;
        border-radius:16px;
        border:1px solid rgba(180,255,70,.3);
        background:#0d120d; color:#fff;
      }

      .yfc-ov-panel h2 { margin:0 40px 14px 0; }

      .yfc-ov-close {
        position:absolute; top:12px; right:14px;
        border:0; background:none; color:#fff;
        font-size:20px; cursor:pointer;
      }

      .yfc-ov-panel label {
        display:block; margin:14px 0 6px; font-size:13px;
      }

      .yfc-ov-panel input[type=text],
      .yfc-ov-panel textarea {
        width:100%; box-sizing:border-box;
        padding:10px; border-radius:8px;
        border:1px solid rgba(180,255,70,.25);
        background:#151b15; color:#fff; font:inherit;
      }

      .yfc-ov-panel input[type=file] { width:100%; box-sizing:border-box; }

      .yfc-ov-panel .yfc-check {
        display:flex; align-items:center; gap:8px;
      }

      .yfc-editor-thumb, .yfc-detail-img {
        display:block; width:100%; max-height:240px;
        object-fit:cover; border-radius:10px; margin-bottom:10px;
      }

      .yfc-editor-actions {
        display:flex; flex-wrap:wrap; justify-content:flex-end;
        gap:10px; margin-top:20px;
      }

      .yfc-side-overlay {
        position:fixed; inset:0; z-index:9998;
        background:rgba(0,0,0,.55);
        opacity:0; pointer-events:none; transition:opacity .25s;
      }

      .yfc-side-overlay.open { opacity:1; pointer-events:auto; }

      .yfc-sidebar {
        position:fixed; top:0; bottom:0; left:0; z-index:9999;
        width:290px; max-width:85vw;
        display:flex; flex-direction:column;
        background:#0d120d; color:#fff;
        border-right:1px solid rgba(180,255,70,.25);
        transform:translateX(-100%); transition:transform .28s ease;
      }

      .yfc-sidebar.open { transform:translateX(0); }

      .yfc-side-head {
        display:flex; align-items:center; justify-content:space-between;
        padding:18px 18px 14px;
        border-bottom:1px solid rgba(180,255,70,.15);
        font-size:20px; color:#b7ff54;
      }

      .yfc-side-head button {
        border:0; background:none; color:#fff;
        font-size:20px; cursor:pointer;
      }

      .yfc-side-list {
        flex:1 1 auto; overflow-y:auto; padding:10px;
        display:flex !important;
        flex-direction:column !important;
        align-items:stretch !important;
        justify-content:flex-start !important;
        gap:4px !important;
        position:static !important;
        height:auto !important;
        background:transparent !important;
      }

      .yfc-side-item {
        display:flex !important; align-items:center; gap:12px;
        width:100% !important; padding:13px 14px; margin:0 !important;
        border:0; border-radius:10px;
        background:transparent; color:inherit;
        font:inherit; font-size:14px; text-align:left;
        white-space:nowrap;
        cursor:pointer;
      }

      .yfc-side-item span { width:24px; text-align:center; flex:0 0 24px; }

      .yfc-side-item:hover, .yfc-side-item.active {
        background:rgba(180,255,70,.12);
      }

      .yfc-side-foot {
        padding:10px;
        border-top:1px solid rgba(180,255,70,.15);
      }

      @media(max-width:520px) {
        .yfc-hbtn { padding:9px 14px; font-size:13px; }
        .yfc-page-head h1 { font-size:22px; }
      }
    `;

    document.head.appendChild(navStyle);

    // ----- page view (one full page per section) -----
    const view = document.createElement("div");

    view.id = "yfcPageView";
    view.className = "yfc-pageview";
    view.appendChild(buildTopbar(true));

    const main = document.createElement("main");

    main.id = "yfcPageMain";
    main.className = "yfc-page-main";
    view.appendChild(main);

    document.body.appendChild(view);

    main.addEventListener("click", event => {
      const button = event.target.closest("[data-act]");

      if (!button) return;

      const key = currentPageKey;
      const id = button.dataset.id;

      if (button.dataset.act === "add") openItemEditor(key, null);
      if (button.dataset.act === "view") openItemDetail(key, id);
      if (button.dataset.act === "edit") openItemEditor(key, id);
      if (button.dataset.act === "image") changeItemImage(key, id);
      if (button.dataset.act === "delete") removeItem(key, id);
    });

    // ----- vertical sidebar (opened by the three lines) -----
    const side = document.createElement("div");

    side.innerHTML = `
      <div class="yfc-side-overlay" id="yfcSideOverlay"></div>

      <aside class="yfc-sidebar" id="yfcSidebar">
        <div class="yfc-side-head">
          <b>YFC</b>
          <button type="button" id="yfcSideClose" aria-label="Close menu">✕</button>
        </div>

        <div class="yfc-side-list">
          <button type="button" class="yfc-side-item" data-side="home">
            <span>🏠</span>Home
          </button>

          ${Object.keys(SECTIONS).map(key => `
            <button type="button" class="yfc-side-item" data-side="${key}">
              <span>${SECTIONS[key].icon}</span>${esc(SECTIONS[key].label)}
            </button>
          `).join("")}
        </div>

        <div class="yfc-side-foot">
          <button type="button" class="yfc-side-item" id="yfcSideHelp">
            <span>🛟</span>Help Center &amp; Support
          </button>
        </div>
      </aside>
    `;

    document.body.appendChild(side);

    $("yfcSideOverlay").onclick = closeSide;
    $("yfcSideClose").onclick = closeSide;

    $$("[data-side]").forEach(button => {
      button.onclick = () => {
        closeSide();

        if (button.dataset.side === "home") goHome();
        else goTo(button.dataset.side);
      };
    });

    $("yfcSideHelp").onclick = () => {
      closeSide();
      showDashboard("tickets");
    };

    // ----- horizontal bar on the front page, under the site header -----
    const header = document.querySelector("header");
    const bar = buildTopbar(false);

    if (header) {
      const position = getComputedStyle(header).position;

      bar.style.position = "sticky";
      bar.style.zIndex = "40";
      // var(--yfc-sale-h) keeps this bar below the sale bar while a sale runs
      bar.style.top =
        position === "fixed" || position === "sticky"
          ? "calc(var(--yfc-sale-h, 0px) + " + header.offsetHeight + "px)"
          : "var(--yfc-sale-h, 0px)";

      if (position === "fixed") {
        bar.style.marginTop = header.offsetHeight + "px";
      }

      header.insertAdjacentElement("afterend", bar);
    } else {
      bar.style.position = "sticky";
      bar.style.top = "var(--yfc-sale-h, 0px)";
      bar.style.zIndex = "40";
      document.body.prepend(bar);
    }

    // ----- keyboard, routing, admin state -----
    document.addEventListener("keydown", event => {
      if (event.key !== "Escape") return;

      closeSide();
      closeOverlay("yfcEditor");
      closeOverlay("yfcDetail");
      closeOverlay("yfcSaleEditor");
      closeAd(true);
    });

    window.addEventListener("hashchange", routeFromHash);

    routeFromHash();
    highlightTopbars();

    refreshAdminState();

    if (sb) {
      sb.auth.onAuthStateChange(() => setTimeout(refreshAdminState, 0));
    }
  }

  // ==========================================
  // HOMEPAGE POPUP AD
  // - opens when a visitor loads the website: blurred background,
  //   the ad image in front, and an X icon to close it
  // - clicking the image opens the bot / indicator chosen by the admin
  // - edited by the admin in Dashboard -> "Popup Ad"
  // - saved inside yfc_settings.pages._site.ad  -> NO SQL needed
  // ==========================================

  const AD_SESSION_KEY = "yfc_ad_closed";
  let adStylesAdded = false;
  let adPrevOverflow = "";

  function getAdConfig() {
    const ad = savedPages?._site?.ad || {};

    return {
      enabled: ad.enabled === true,
      image: ad.image || "",
      target: ad.target || "",
      frequency: ad.frequency === "always" ? "always" : "session"
    };
  }

  function injectAdStyles() {
    if (adStylesAdded) return;

    adStylesAdded = true;

    const css = document.createElement("style");

    css.id = "yfc-ad-styles";

    css.textContent = `
      .yfc-ad-overlay {
        position:fixed; inset:0; z-index:10250;
        display:flex; align-items:center; justify-content:center;
        padding:24px;
        background:rgba(0,0,0,.55);
        -webkit-backdrop-filter:blur(10px);
        backdrop-filter:blur(10px);
        animation:yfcAdFade .35s ease both;
      }

      .yfc-ad-box {
        position:relative;
        max-width:min(92vw,560px);
        max-height:86vh;
        animation:yfcAdPop .4s cubic-bezier(.2,.8,.2,1) both;
      }

      .yfc-ad-img {
        display:block;
        max-width:100%;
        max-height:86vh;
        border-radius:16px;
        border:1px solid rgba(57,255,20,.45);
        box-shadow:0 20px 70px rgba(0,0,0,.7), 0 0 34px rgba(57,255,20,.22);
        background:#0a0f0a;
      }

      .yfc-ad-img.yfc-ad-link { cursor:pointer; }

      .yfc-ad-close {
        position:absolute; top:-14px; right:-14px; z-index:2;
        width:38px; height:38px; padding:0;
        display:flex; align-items:center; justify-content:center;
        border-radius:50%;
        border:2px solid #39ff14;
        background:#050805; color:#39ff14;
        font-size:18px; font-weight:800; line-height:1;
        cursor:pointer;
        box-shadow:0 0 14px rgba(57,255,20,.5);
      }

      .yfc-ad-close:hover { background:#39ff14; color:#050805; }

      @keyframes yfcAdFade { from { opacity:0; } to { opacity:1; } }
      @keyframes yfcAdPop {
        from { opacity:0; transform:scale(.92) translateY(14px); }
        to   { opacity:1; transform:scale(1) translateY(0); }
      }

      @media (prefers-reduced-motion:reduce) {
        .yfc-ad-overlay, .yfc-ad-box { animation:none; }
      }

      @media (max-width:520px) {
        .yfc-ad-overlay { padding:18px; }
        .yfc-ad-close { top:-12px; right:-8px; }
      }
    `;

    document.head.appendChild(css);
  }

  function closeAd(remember) {
    const box = $("yfcAdPopup");

    if (!box) return;

    box.remove();
    document.body.style.overflow = adPrevOverflow;

    if (remember) {
      try {
        sessionStorage.setItem(AD_SESSION_KEY, getAdConfig().image);
      } catch {
        // storage can be blocked; the ad simply shows again next time
      }
    }
  }

  // Opens the bot / indicator the admin picked for this ad.
  function openAdTarget(target) {
    closeAd(true);

    const text = String(target || "");
    const sep = text.indexOf("|");

    if (sep === -1) return;

    const key = text.slice(0, sep);
    const id = text.slice(sep + 1);

    if (!SECTIONS[key]) return;

    if (key === "bots") {
      if (!getBotNames().includes(id)) return;

      selectedBot = id;

      if ($("botModalTitle")) {
        $("botModalTitle").textContent = getBotDetails(id).displayName;
      }

      renderBotDetails(id);
      open("botModal");
      return;
    }

    goTo(key);

    setTimeout(() => openItemDetail(key, id), 150);
  }

  // force = true shows it even if it is switched off or was already closed
  // (used by the admin's "Preview popup" button).
  function showAdPopup(force) {
    const ad = getAdConfig();

    if (!ad.image || $("yfcAdPopup")) return;

    if (!force) {
      if (!ad.enabled) return;

      if (ad.frequency === "session") {
        try {
          if (sessionStorage.getItem(AD_SESSION_KEY) === ad.image) return;
        } catch {
          // ignore
        }
      }
    }

    injectAdStyles();

    // Wait until the picture is loaded, so visitors never see an empty popup.
    const probe = new Image();

    probe.onload = () => {
      if ($("yfcAdPopup")) return;

      const hasTarget = String(ad.target || "").includes("|");

      const overlay = document.createElement("div");
      overlay.id = "yfcAdPopup";
      overlay.className = "yfc-ad-overlay";
      overlay.setAttribute("role", "dialog");
      overlay.setAttribute("aria-label", "YFC announcement");

      const box = document.createElement("div");
      box.className = "yfc-ad-box";

      const close = document.createElement("button");
      close.type = "button";
      close.className = "yfc-ad-close";
      close.setAttribute("aria-label", "Close ad");
      close.textContent = "✕";
      close.onclick = () => closeAd(true);

      const img = document.createElement("img");
      img.className = "yfc-ad-img" + (hasTarget ? " yfc-ad-link" : "");
      img.src = ad.image;
      img.alt = "YFC announcement";

      if (hasTarget) img.onclick = () => openAdTarget(ad.target);

      box.append(close, img);
      overlay.appendChild(box);

      // Clicking the blurred background also closes the ad.
      overlay.addEventListener("click", event => {
        if (event.target === overlay) closeAd(true);
      });

      adPrevOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      document.body.appendChild(overlay);
    };

    probe.onerror = () => console.warn("[YFC ad] image could not be loaded");

    probe.src = ad.image;
  }

  function maybeShowAd() {
    if (adAutoShown) return;

    adAutoShown = true;
    showAdPopup(false);
  }

  // ---------- admin: Dashboard -> Popup Ad ----------

  async function renderAdManager() {
    let settings;

    try {
      settings = await getWebsiteSettings();
    } catch (error) {
      if ($("panelBody")) $("panelBody").textContent = error.message;
      return;
    }

    if (!$("panelBody")) return;

    // Loads the latest bots + pages so the list below is up to date.
    applySavedBotSettings(settings);

    const ad = getAdConfig();

    const targets = Object.keys(SECTIONS).flatMap(key =>
      getSectionItems(key)
        .filter(item => item.enabled)
        .map(item => ({
          value: key + "|" + item.id,
          label: SECTIONS[key].icon + " " + SECTIONS[key].label + ": " + item.title
        }))
    );

    $("panelBody").innerHTML = `
      <h3>Homepage popup ad</h3>

      <p class="admin-note">
        When someone opens your website, the background blurs and this
        picture appears in front, with an X icon to close it. Clicking the
        picture takes the visitor to the bot or indicator you choose below.
      </p>

      <form id="adForm" class="yfc-bot-editor">
        <label>
          <input type="checkbox" name="enabled"
            ${ad.enabled ? "checked" : ""}
            style="display:inline;width:auto">
          Show this ad on the website
        </label>

        <label>Ad image</label>

        <div class="yfc-image-row">
          ${
            ad.image
              ? `<img class="yfc-image-preview" style="width:160px;height:auto;max-height:200px"
                   src="${esc(ad.image)}" alt="">`
              : '<span class="yfc-bot-help">No ad image yet</span>'
          }
          <input type="file" name="adImage"
            accept="image/png,image/jpeg,image/webp,image/gif">
        </div>

        <p class="yfc-bot-help">
          PNG, JPG, WEBP or GIF, maximum 5 MB.${
            ad.image ? " Choose a file only to replace the current image." : ""
          }
        </p>

        <label>When a visitor clicks the ad, open</label>
        <select name="target">
          <option value="">Nothing (image only, no link)</option>
          ${targets.map(item => `
            <option value="${esc(item.value)}"
              ${item.value === ad.target ? "selected" : ""}>
              ${esc(item.label)}
            </option>
          `).join("")}
        </select>

        <label>How often to show</label>
        <select name="frequency">
          <option value="session" ${ad.frequency === "session" ? "selected" : ""}>
            Once per visit (not again after the visitor closes it)
          </option>
          <option value="always" ${ad.frequency === "always" ? "selected" : ""}>
            Every time the website opens
          </option>
        </select>

        <div class="yfc-image-row" style="margin-top:18px">
          <button class="btn btn-primary" type="submit">Save popup ad</button>

          <button type="button" class="mini-btn" id="adPreview"
            ${ad.image ? "" : "disabled"}>Preview popup</button>

          ${
            ad.image
              ? '<button type="button" class="mini-btn danger" id="adRemove">Remove ad</button>'
              : ""
          }
        </div>
      </form>
    `;

    const form = $("adForm");

    $("adPreview").onclick = () => {
      // Preview shows the saved ad; the dashboard stays open behind it.
      showAdPopup(true);
    };

    if ($("adRemove")) {
      $("adRemove").onclick = async () => {
        if (!confirm("Remove the popup ad?")) return;

        try {
          const fresh = await getWebsiteSettings();
          const pages = fresh.pages || {};
          const site = { ...(pages._site || {}) };

          delete site.ad;

          await savePagesToSettings({ ...pages, _site: site });

          toast("Popup ad removed.");
          await renderAdManager();
        } catch (error) {
          toast(error.message || "Could not remove the ad.");
        }
      };
    }

    form.onsubmit = async event => {
      event.preventDefault();

      const submit = form.querySelector("button[type=submit]");
      submit.disabled = true;

      try {
        let image = ad.image;
        const file = form.elements.adImage.files[0];

        if (file) image = await uploadBotImage(file, "popup-ad");

        const enabled = form.elements.enabled.checked;

        if (enabled && !image) {
          throw new Error("Please choose an ad image first.");
        }

        const fresh = await getWebsiteSettings();
        const pages = fresh.pages || {};
        const site = pages._site || {};

        await savePagesToSettings({
          ...pages,
          _site: {
            ...site,
            ad: {
              enabled,
              image,
              target: form.elements.target.value,
              frequency: form.elements.frequency.value
            }
          }
        });

        toast("Popup ad saved.");
        await renderAdManager();
      } catch (error) {
        toast(error.message || "Could not save the ad.");
        submit.disabled = false;
      }
    };
  }

  // ==========================================
  // START WEBSITE
  // ==========================================

  if ($("year")) {
    $("year").textContent = new Date().getFullYear();
  }

  refreshHeader();
  loadPublicSettings();
  initYfcNavigation();

  // Sale: load now, then check again every 30 seconds
  // (customers see a new or stopped sale without refreshing the page).
  loadSale();
  setInterval(loadSale, 30000);

  // Count this visit (anonymous; the numbers are shown to the admin only)
  trackVisit();

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) loadSale();
  });

  // ==========================================
  // YFC PREMIUM BADGE ADD-ON
  // - admin sees "Premium / Not Premium" buttons under every bot & indicator
  // - premium items get a shining gold rotating border + gold "PREMIUM" bar
  // - saved inside yfc_settings (bots / pages JSON) -> NO SQL needed
  // ==========================================

  (function yfcPremiumAddon() {
    const st = document.createElement("style");
    st.id = "yfc-premium-styles";

    st.textContent = `
      @property --yfc-ang {
        syntax: "<angle>";
        inherits: false;
        initial-value: 0deg;
      }

      @keyframes yfcPremSpin { to { --yfc-ang: 360deg; } }
      @keyframes yfcPremShine { from { background-position: 0 0; } to { background-position: -200% 0; } }

      /* ---- premium card: gold glow + rotating gold border ---- */
      .yfc-premium {
        position: relative;
        border-color: #8a6a10 !important;
        box-shadow: 0 0 18px rgba(255,200,40,.30), 0 0 42px rgba(255,170,0,.14) !important;
      }

      .yfc-premium::after {
        content: "";
        position: absolute;
        inset: 0;
        border-radius: inherit;
        padding: 3px;
        pointer-events: none;
        z-index: 5;
        background: conic-gradient(from var(--yfc-ang),
          #8a5a00, #ffd700 15%, #fff6b0 25%, #ffd700 35%,
          #8a5a00 50%, #ffd700 65%, #fff6b0 75%, #ffd700 85%, #8a5a00);
        -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
        -webkit-mask-composite: xor;
        mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
        mask-composite: exclude;
        animation: yfcPremSpin 3s linear infinite;
      }

      /* ---- gold bar at the bottom of the card ---- */
      .yfc-prem-bar {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
        padding: 10px 12px;
        font: 800 12px/1 "Space Grotesk", system-ui, sans-serif;
        letter-spacing: .28em;
        text-transform: uppercase;
        color: #2b1d00;
        text-shadow: 0 1px 0 rgba(255,255,255,.35);
        background: linear-gradient(100deg,#b8860b 0%,#ffd700 25%,#fff6b0 50%,#ffd700 75%,#b8860b 100%);
        background-size: 200% 100%;
        animation: yfcPremShine 3.5s linear infinite;
      }

      .yfc-card .yfc-prem-bar {
        margin: 8px -14px -14px;
        border-radius: 0 0 13px 13px;
      }

      /* ---- admin toggle buttons ---- */
      .yfc-prem-admin { display: flex; gap: 6px; padding: 10px 0 0; }
      .bot-card .yfc-prem-admin { padding: 10px 22px 14px; }

      .yfc-prem-opt {
        flex: 1;
        padding: 8px 10px;
        border-radius: 8px;
        border: 1px solid rgba(255,200,40,.45);
        background: transparent;
        color: #ffd75e;
        font: inherit;
        font-size: 12px;
        font-weight: 700;
        cursor: pointer;
      }

      .yfc-prem-opt:disabled { opacity: .5; cursor: default; }

      .yfc-prem-opt.on {
        background: linear-gradient(135deg,#ffd700,#b8860b);
        border-color: #ffd700;
        color: #1a1200;
      }

      .yfc-prem-opt.off.on {
        background: #262626;
        border-color: #888;
        color: #fff;
      }
    `;

    document.head.appendChild(st);

    function isPremiumItem(key, id) {
      try {
        if (key === "bots") return getBotDetails(id).premium === true;
        return savedPages?.[key]?.items?.[id]?.premium === true;
      } catch {
        return false;
      }
    }

    function decorate(card, key, id) {
      const premium = isPremiumItem(key, id);
      const admin = !!isAdmin;
      const sig = [premium ? 1 : 0, admin ? 1 : 0, key, id].join("|");

      if (card.dataset.premSig === sig) return;

      card.dataset.premSig = sig;
      card.classList.toggle("yfc-premium", premium);

      card
        .querySelectorAll(":scope > .yfc-prem-admin, :scope > .yfc-prem-bar")
        .forEach(node => node.remove());

      if (admin) {
        const box = document.createElement("div");
        box.className = "yfc-prem-admin";

        box.innerHTML = `
          <button type="button" class="yfc-prem-opt ${premium ? "on" : ""}"
            data-prem-set="1" data-prem-key="${esc(key)}" data-prem-id="${esc(id)}">
            ★ Premium
          </button>
          <button type="button" class="yfc-prem-opt off ${premium ? "" : "on"}"
            data-prem-set="0" data-prem-key="${esc(key)}" data-prem-id="${esc(id)}">
            Not Premium
          </button>
        `;

        card.appendChild(box);
      }

      if (premium) {
        const bar = document.createElement("div");
        bar.className = "yfc-prem-bar";
        bar.textContent = "★ PREMIUM ★";
        card.appendChild(bar);
      }
    }

    let scanning = false;

    function scan() {
      if (scanning) return;
      scanning = true;

      try {
        document.querySelectorAll(".bot-card, .yfc-card").forEach(card => {
          const botBtn = card.querySelector("[data-bot]");

          if (botBtn) {
            decorate(card, "bots", botBtn.dataset.bot);
            return;
          }

          const viewBtn = card.querySelector('[data-act="view"]');

          if (viewBtn && currentPageKey) {
            decorate(card, currentPageKey, viewBtn.dataset.id);
          }
        });
      } finally {
        scanning = false;
      }
    }

    // Admin clicks Premium / Not Premium
    document.addEventListener("click", async event => {
      const btn = event.target.closest("[data-prem-set]");

      if (!btn) return;

      event.preventDefault();

      if (!isAdmin) return;

      const makePremium = btn.dataset.premSet === "1";
      const key = btn.dataset.premKey;
      const id = btn.dataset.premId;

      if (isPremiumItem(key, id) === makePremium) return;

      const all = document.querySelectorAll("[data-prem-set]");
      all.forEach(b => { b.disabled = true; });

      try {
        await saveSectionItem(key, id, { premium: makePremium });
        toast(makePremium ? "Marked as Premium." : "Premium removed.");
      } catch (error) {
        toast("Could not save: " + (error.message || error));
      }

      document.querySelectorAll("[data-prem-set]").forEach(b => { b.disabled = false; });
      scan();
    });

    // Re-apply whenever the website redraws its cards
    let timer = null;

    new MutationObserver(() => {
      clearTimeout(timer);
      timer = setTimeout(scan, 60);
    }).observe(document.body, { childList: true, subtree: true });

    setInterval(scan, 1500);
    scan();
  })();


  // ==========================================
  // YFC LICENSE MANAGER ADD-ON (admin only)
  // - adds a "🔑 Licenses" button to the top bar (visible to admins only)
  // - list of every MT5 account that asked for a license
  // - Approve / Block / Delete / expiry date / add account manually
  // Needs the yfc_licenses table (run license-setup.sql once in Supabase).
  // ==========================================

  (function yfcLicenseAddon() {
    const st = document.createElement("style");

    st.textContent = `
      .yfc-lic-panel { max-width: 980px !important; }
      .yfc-lic-bar { display:flex; flex-wrap:wrap; gap:8px; align-items:center; margin:8px 0 14px; }
      .yfc-lic-tbl { width:100%; border-collapse:collapse; font-size:12px; }
      .yfc-lic-tbl th { text-align:left; padding:8px 6px; font-size:10px; letter-spacing:1px; opacity:.65; border-bottom:1px solid rgba(180,255,70,.25); }
      .yfc-lic-tbl td { padding:9px 6px; border-bottom:1px solid rgba(255,255,255,.08); vertical-align:middle; }
      .yfc-lic-tbl input[type=date] { padding:5px; border-radius:6px; border:1px solid rgba(180,255,70,.25); background:#151b15; color:#fff; font:inherit; font-size:11px; }
      .yfc-lic-st { display:inline-block; padding:2px 9px; border-radius:20px; font-size:10px; font-weight:800; letter-spacing:.06em; text-transform:uppercase; }
      .yfc-lic-st.pending  { background:rgba(255,200,0,.15); color:#ffd54a; }
      .yfc-lic-st.approved { background:rgba(57,255,20,.15); color:#39ff14; }
      .yfc-lic-st.blocked  { background:rgba(255,90,90,.15); color:#ff8a8a; }
      .yfc-lic-add { display:grid; grid-template-columns:repeat(auto-fit,minmax(150px,1fr)); gap:8px; margin:6px 0 4px; }
      .yfc-lic-add input { width:100%; box-sizing:border-box; padding:9px; border-radius:8px; border:1px solid rgba(180,255,70,.25); background:#151b15; color:#fff; font:inherit; }
      .yfc-lic-wrap { overflow-x:auto; }
    `;

    document.head.appendChild(st);

    let rows = [];
    let filter = "all";
    let pollTimer = null;

    const fmt = value => value ? new Date(value).toLocaleString() : "—";
    const dateOnly = value => value ? new Date(value).toISOString().slice(0, 10) : "";

    function licError(error) {
      const message = String(error?.message || error || "");
      const code = String(error?.code || "");

      // Real "table missing" errors only
      if (code === "42P01" || code === "PGRST205" ||
          /could not find the table|schema cache/i.test(message)) {
        return "Table yfc_licenses not found. Run license-setup.sql in Supabase. (" + message + ")";
      }

      // Show the real error so it can be fixed
      return "License error " + code + ": " + (message || "unknown");
    }

    async function loadRows() {
      const { data, error } = await sb
        .from("yfc_licenses")
        .select("*")
        .order("created_at", { ascending: false });

      if (error) throw error;

      rows = data || [];
    }

    function render() {
      const box = $("yfcLicenses");

      if (!box) return;

      const body = box.querySelector("[data-lic-body]");

      if (!body) return;

      const shown = rows.filter(row => filter === "all" || row.status === filter);

      // pending first
      shown.sort((a, b) =>
        (a.status === "pending" ? 0 : 1) - (b.status === "pending" ? 0 : 1)
      );

      const pending = rows.filter(row => row.status === "pending").length;

      box.querySelector("[data-lic-count]").textContent =
        rows.length + " accounts · " + pending + " pending";

      body.innerHTML = shown.length
        ? shown.map(row => `
            <tr>
              <td><b>${esc(row.account_login)}</b></td>
              <td>${esc(row.broker_server || "—")}</td>
              <td>${esc(row.customer_name || "—")}<br><small style="opacity:.6">${esc(row.customer_email || "")}</small></td>
              <td><span class="yfc-lic-st ${esc(row.status)}">${esc(row.status)}</span></td>
              <td><input type="date" data-lic-exp="${esc(row.id)}" value="${esc(dateOnly(row.expires_at))}"></td>
              <td><small>${esc(fmt(row.last_check))}</small></td>
              <td style="white-space:nowrap">
                <button type="button" class="yfc-btn primary" data-lic-set="approved" data-lic-id="${esc(row.id)}">Approve</button>
                <button type="button" class="yfc-btn" data-lic-set="blocked" data-lic-id="${esc(row.id)}">Block</button>
                <button type="button" class="yfc-btn danger" data-lic-del="${esc(row.id)}">🗑</button>
              </td>
            </tr>
          `).join("")
        : '<tr><td colspan="7" class="yfc-empty">No accounts here yet.</td></tr>';
    }

    async function refresh(showError) {
      try {
        await loadRows();
        render();
      } catch (error) {
        if (showError) toast(licError(error));
      }
    }

    function closePanel() {
      clearInterval(pollTimer);
      pollTimer = null;
    }

    async function openLicensePanel() {
      if (!isAdmin) {
        toast("Only admins can manage licenses.");
        return;
      }

      const box = ensureOverlay("yfcLicenses");

      box.innerHTML = `
        <div class="yfc-ov-panel yfc-lic-panel">
          <button type="button" class="yfc-ov-close" data-ov-close aria-label="Close">✕</button>

          <h2>🔑 Bot licenses</h2>
          <p class="yfc-help" data-lic-count>Loading...</p>

          <div class="yfc-lic-bar">
            <button type="button" class="yfc-btn" data-lic-filter="all">All</button>
            <button type="button" class="yfc-btn" data-lic-filter="pending">Pending</button>
            <button type="button" class="yfc-btn" data-lic-filter="approved">Approved</button>
            <button type="button" class="yfc-btn" data-lic-filter="blocked">Blocked</button>
            <button type="button" class="yfc-btn" data-lic-refresh>↻ Refresh</button>
          </div>

          <div class="yfc-lic-wrap">
            <table class="yfc-lic-tbl">
              <thead>
                <tr>
                  <th>MT5 ACCOUNT</th><th>BROKER SERVER</th><th>CUSTOMER</th>
                  <th>STATUS</th><th>EXPIRES</th><th>LAST CHECK</th><th>ACTION</th>
                </tr>
              </thead>
              <tbody data-lic-body></tbody>
            </table>
          </div>

          <h3 style="margin-top:22px">Add an account manually</h3>

          <form data-lic-add>
            <div class="yfc-lic-add">
              <input name="login"  inputmode="numeric" placeholder="MT5 account number" required>
              <input name="name"   placeholder="Customer name">
              <input name="email"  placeholder="Customer email">
            </div>

            <label class="yfc-check" style="margin-top:10px">
              <input type="checkbox" name="approve" checked>
              Approve immediately (only after you verified the IB code)
            </label>

            <div class="yfc-editor-actions">
              <button type="submit" class="yfc-btn primary">Add account</button>
            </div>
          </form>

          <p class="yfc-help">
            New accounts appear here as <b>pending</b> by themselves when the
            customer attaches the bot. Check the account under your Advantage IB
            portal first, then press <b>Approve</b>.
          </p>
        </div>
      `;

      box.classList.add("open");

      // one-time listeners for this panel instance
      box.onclick = async event => {
        const target = event.target;

        if (target === box || target.closest("[data-ov-close]")) {
          closeOverlay("yfcLicenses");
          closePanel();
          return;
        }

        const filterBtn = target.closest("[data-lic-filter]");

        if (filterBtn) {
          filter = filterBtn.dataset.licFilter;
          render();
          return;
        }

        if (target.closest("[data-lic-refresh]")) {
          refresh(true);
          return;
        }

        const setBtn = target.closest("[data-lic-set]");

        if (setBtn) {
          const { error } = await sb
            .from("yfc_licenses")
            .update({ status: setBtn.dataset.licSet })
            .eq("id", setBtn.dataset.licId);

          if (error) { toast(licError(error)); return; }

          toast(setBtn.dataset.licSet === "approved" ? "Account approved." : "Account blocked.");
          refresh(true);
          return;
        }

        const delBtn = target.closest("[data-lic-del]");

        if (delBtn) {
          if (!confirm("Delete this license record?")) return;

          const { error } = await sb
            .from("yfc_licenses")
            .delete()
            .eq("id", delBtn.dataset.licDel);

          if (error) { toast(licError(error)); return; }

          toast("Deleted.");
          refresh(true);
        }
      };

      box.onchange = async event => {
        const input = event.target.closest("[data-lic-exp]");

        if (!input) return;

        const value = input.value ? new Date(input.value + "T23:59:59").toISOString() : null;

        const { error } = await sb
          .from("yfc_licenses")
          .update({ expires_at: value })
          .eq("id", input.dataset.licExp);

        if (error) { toast(licError(error)); return; }

        toast(value ? "Expiry date saved." : "Expiry removed (no limit).");
        refresh(false);
      };

      box.querySelector("[data-lic-add]").onsubmit = async event => {
        event.preventDefault();

        const form = event.target;
        const login = String(form.elements.login.value).replace(/\D/g, "");

        if (!login) { toast("Enter the MT5 account number."); return; }

        const { error } = await sb.from("yfc_licenses").insert({
          account_login: Number(login),
          customer_name: form.elements.name.value.trim(),
          customer_email: form.elements.email.value.trim(),
          status: form.elements.approve.checked ? "approved" : "pending"
        });

        if (error) {
          toast(/duplicate|unique/i.test(error.message)
            ? "This account is already in the list."
            : licError(error));
          return;
        }

        form.reset();
        form.elements.approve.checked = true;
        toast("Account added.");
        refresh(true);
      };

      await refresh(true);

      // new pending accounts show up without pressing refresh
      closePanel();
      pollTimer = setInterval(() => {
        if (!$("yfcLicenses")?.classList.contains("open")) { closePanel(); return; }
        refresh(false);
      }, 15000);
    }

    // Put the "Licenses" button into every top bar, for admins only
    function placeButtons() {
      document.querySelectorAll(".yfc-hbar").forEach(bar => {
        const has = bar.querySelector("[data-yfc-lic]");

        if (isAdmin && !has) {
          const button = document.createElement("button");

          button.type = "button";
          button.className = "yfc-hbtn";
          button.dataset.yfcLic = "1";
          button.textContent = "🔑 Licenses";
          button.onclick = openLicensePanel;

          bar.appendChild(button);
        } else if (!isAdmin && has) {
          has.remove();
        }
      });
    }

    new MutationObserver(() => setTimeout(placeButtons, 50))
      .observe(document.body, { childList: true, subtree: true });

    setInterval(placeButtons, 1500);
    placeButtons();
  })();

})();
