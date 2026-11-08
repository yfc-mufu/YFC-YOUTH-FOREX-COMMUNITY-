(() => {
  "use strict";

  // ==========================================
  // YFC CONFIGURATION
  // ==========================================

  const cfg = window.YFC_CONFIG || {};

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

  let mode = "signin";
  let selectedBot = "";
  let activeTab = "overview";
  let isAdmin = false;
  let savedBotSettings = {};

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
    ])].filter(name => savedBotSettings[name]?.deleted !== true);
  }

  function getBotDetails(name) {
    const defaults = BOT_DEFAULTS[name] || {
      description: "",
      price: "",
      image: "",
      image_path: "",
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
      image: saved.image || defaults.image || "",
      image_path: saved.image_path || "",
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

    const mufu = getBotDetails("MUFU BOT");
    const grid = getBotDetails("YFC GRID BOT");

    if ($("mufuPrice")) {
      $("mufuPrice").textContent = mufu.price || "Contact for price";
    }

    if ($("gridPrice")) {
      $("gridPrice").textContent = grid.price || "Contact for price";
    }

    renderPublicBotCards();
  }

  // ==========================================
  // DYNAMIC PUBLIC BOT CARDS
  // ==========================================

  function renderPublicBotCards() {
    const container = document.querySelector(".bot-grid");
    if (!container) return;

    const names = getBotNames();

    container.innerHTML = names.map(name => {
      const bot = getBotDetails(name);
      const image = bot.image
        ? `<img src="${esc(bot.image)}" alt="${esc(name)}" loading="lazy"
               style="width:100%;height:100%;object-fit:cover;border-radius:inherit;">`
        : `<div class="bot-art-inner">${esc(name)}</div>`;

      return `
        <article class="bot-card">
          <div class="bot-art">
            ${image}
          </div>
          <div class="bot-info">
            <span class="status">
              ${bot.enabled ? "AVAILABLE" : "CURRENTLY UNAVAILABLE"}
            </span>
            <h3>${esc(name)}</h3>
            <p>${esc(bot.description || "")}</p>
            <div class="price">
              ${esc(bot.price || "Contact for price")}
            </div>
            <button class="btn btn-primary" type="button"
              data-bot="${esc(name)}">
              View details
            </button>
          </div>
        </article>
      `;
    }).join("");

    container.querySelectorAll("[data-bot]").forEach(button => {
      button.onclick = () => {
        selectedBot = button.dataset.bot;

        if ($("botModalTitle")) {
          $("botModalTitle").textContent = selectedBot;
        }

        renderBotDetails(selectedBot);
        open("botModal");
      };
    });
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
        details.price
          ? `<div class="bot-detail-section"><h3>Price</h3><p>${esc(details.price)}</p></div>`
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

  $$("[data-bot]").forEach(button => {
    button.onclick = () => {
      selectedBot = button.dataset.bot;

      if ($("botModalTitle")) {
        $("botModalTitle").textContent = selectedBot;
      }

      renderBotDetails(selectedBot);
      open("botModal");
    };
  });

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
          ["botmanager", "Bot Manager"]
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

      <div class="notice">
        Welcome, ${esc(getUserName(user))}.
        ${
          isAdmin
            ? "Manage customer orders, bot details, videos and support tickets."
            : "Request a bot, submit payment details and follow your order status."
        }
      </div>

      <p class="admin-note">Signed in as ${esc(user.email)}</p>
    `;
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

    applySavedBotSettings(settings);

    const available = getBotNames().filter(name =>
      getBotDetails(name).enabled
    );

    if (!available.length) {
      $("panelBody").textContent = "No bots are currently available.";
      return;
    }

    const user = await currentUser();

    const selected = available.includes(selectedBot)
      ? selectedBot
      : available[0];

    $("panelBody").innerHTML = `
      <h3>Request your YFC bot</h3>

      <form id="orderForm">

        <label>Select bot</label>
        <select id="orderBot" required>
          ${available.map(name => {
            const bot = getBotDetails(name);
            const label = bot.price
              ? `${name} — ${bot.price}`
              : name;

            return `
              <option value="${esc(name)}"
                ${name === selected ? "selected" : ""}>
                ${esc(label)}
              </option>
            `;
          }).join("")}
        </select>

        <div id="selectedOrderBotInfo" class="notice"></div>

        <label>Your full name</label>
        <input id="customerName"
          value="${esc(getUserName(user))}"
          required maxlength="120">

        <label>Your Gmail address (bot delivery email)</label>
        <input id="customerGmail" type="email"
          value="${esc(user.email || "")}"
          placeholder="yourname@gmail.com" required>

        <label>Your phone number with country code</label>
        <input id="customerPhone" type="tel" placeholder="+1..." required>
        
        <!-- Additional ordering markup goes here -->
      </form>
    `;
  }

  // ==========================================
  // ADMIN WEBSITE SETTINGS
  // ==========================================

  async function getWebsiteSettings() {
    if (!sb) {
      throw new Error("Supabase is not connected.");
    }

    const { data, error } = await sb
      .from("yfc_settings")
      .select("*")
      .eq("id", 1)
      .maybeSingle();

    if (error) throw error;

    if (!data) {
      throw new Error(
        "Website settings were not found. Check that yfc_settings contains a row with ID 1."
      );
    }

    return data;
  }

  async function renderSettings() {
    if (!isAdmin) {
      $("panelBody").textContent = "Admin access required.";
      return;
    }

    let settings;

    try {
      settings = await getWebsiteSettings();
    } catch (error) {
      $("panelBody").textContent = error.message;
      return;
    }

    $("panelBody").innerHTML = `
      <h3>Website Settings</h3>
      <p class="admin-note">
        Update your community links, support email and website controls.
      </p>

      <form id="websiteSettingsForm">

        <label>WhatsApp URL</label>
        <input id="settingWhatsapp" type="url"
          value="${esc(settings.whatsapp_url || "")}"
          placeholder="https://chat.whatsapp.com/...">

        <label>Discord URL</label>
        <input id="settingDiscord" type="url"
          value="${esc(settings.discord_url || "")}"
          placeholder="https://discord.gg/...">

        <label>Instagram URL</label>
        <input id="settingInstagram" type="url"
          value="${esc(settings.instagram_url || "")}"
          placeholder="https://instagram.com/...">

        <label>Support email</label>
        <input id="settingEmail" type="email"
          value="${esc(settings.support_email || "")}"
          placeholder="support@example.com">

        <div class="bot-detail-section">
          <h3>Website Controls</h3>

          <label>
            <input id="settingSales" type="checkbox"
              ${settings.sales_enabled !== false ? "checked" : ""}
              style="display:inline;width:auto">
            Enable new bot orders
          </label>

          <label>
            <input id="settingTickets" type="checkbox"
              ${settings.tickets_enabled !== false ? "checked" : ""}
              style="display:inline;width:auto">
            Enable new support tickets
          </label>
        </div>

        <button class="btn btn-primary" type="submit">
          Save Website Settings
        </button>
      </form>
    `;

    $("websiteSettingsForm").onsubmit = async event => {
      event.preventDefault();

      if (!isAdmin) {
        toast("Admin access required.");
        return;
      }

      const updates = {
        whatsapp_url: $("settingWhatsapp").value.trim(),
        discord_url: $("settingDiscord").value.trim(),
        instagram_url: $("settingInstagram").value.trim(),
        support_email: $("settingEmail").value.trim(),
        sales_enabled: $("settingSales").checked,
        tickets_enabled: $("settingTickets").checked
      };

      const { error } = await sb
        .from("yfc_settings")
        .update(updates)
        .eq("id", 1);

      if (error) {
        toast("Settings could not be saved: " + error.message);
        return;
      }

      toast("Website settings saved successfully.");
      await loadPublicSettings();
      await renderSettings();
    };
  }

  // ==========================================
  // PUBLIC WEBSITE SETTINGS (AND BOT DETAILS SAVE)
  // ==========================================

  async function saveBotDetails() {
    if (!isAdmin) {
      toast("Admin access required.");
      return;
    }
    
    // Existing saveBotDetails logic continues here...
  }

})();
