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

  const sb =
    configured && window.supabase?.createClient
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
  // GENERAL HELPERS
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

    const amount = Number(value);

    if (!Number.isFinite(amount)) {
      return "Awaiting quote";
    }

    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency
    }).format(amount);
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

    return data.user || null;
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
  // WEBSITE SETTINGS DATABASE FUNCTION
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
        "Website settings not found. Check your yfc_settings table and row ID 1."
      );
    }

    return data;
  }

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
      image_path: saved.image_path || defaults.image_path || "",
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
      $("mufuPrice").textContent =
        mufu.price || "Contact for price";
    }

    if ($("gridPrice")) {
      $("gridPrice").textContent =
        grid.price || "Contact for price";
    }

    if ($("mufuStatus")) {
      $("mufuStatus").textContent =
        mufu.enabled ? "AVAILABLE" : "CURRENTLY UNAVAILABLE";
    }

    if ($("gridStatus")) {
      $("gridStatus").textContent =
        grid.enabled ? "AVAILABLE" : "CURRENTLY UNAVAILABLE";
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
        ? `
          <img
            src="${esc(bot.image)}"
            alt="${esc(name)}"
            loading="lazy"
            style="width:100%;height:100%;object-fit:cover;border-radius:inherit;">
        `
        : `
          <div class="bot-art-inner">${esc(name)}</div>
        `;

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

            <button
              class="btn btn-primary"
              type="button"
              data-dynamic-bot="${esc(name)}">
              View details
            </button>
          </div>
        </article>
      `;
    }).join("");

    container.querySelectorAll("[data-dynamic-bot]").forEach(button => {
      button.onclick = () => {
        selectedBot = button.dataset.dynamicBot;

        if ($("botModalTitle")) {
          $("botModalTitle").textContent = selectedBot;
        }

        renderBotDetails(selectedBot);
        open("botModal");
      };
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
        mode === "signin"
          ? "Welcome back."
          : "Create your YFC account";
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

    if ($("authNotice")) {
      $("authNotice").textContent = "";
    }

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

      try {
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
          result = await sb.auth.signInWithPassword({
            email,
            password
          });
        }
      } catch (error) {
        $("authNotice").textContent = error.message;
        return;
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

      if (error) {
        toast(error.message);
        return;
      }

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
    $("menuToggle").onclick = () =>
      $("nav")?.classList.toggle("open");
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
  // BOT DETAILS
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
        [
          "youtube.com",
          "www.youtube.com",
          "m.youtube.com"
        ].includes(parsed.hostname)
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
        <a href="${esc(url)}" target="_blank" rel="noopener noreferrer">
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
    if (!sb) return false;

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

      if ($("appTitle")) {
        $("appTitle").textContent = "YFC preview";
      }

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
              data-tab="${esc(id)}">
        ${esc(label)}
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

    if (activeTab === "settings" && isAdmin) {
      return renderSettings();
    }

    if (activeTab === "botmanager" && isAdmin) {
      return renderBotManager();
    }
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
          <b style="font-size:13px">
            ${isAdmin ? "ADMIN" : "ACTIVE"}
          </b>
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

      <p class="admin-note">
        Signed in as ${esc(user.email)}
      </p>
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

    if (!settings) {
      $("panelBody").textContent =
        "Website settings not found. Please contact YFC support.";
      return;
    }

    if (settings.sales_enabled === false) {
      $("panelBody").innerHTML = `
        <div class="notice">
          New orders are temporarily disabled.
          Please contact YFC support.
        </div>
      `;
      return;
    }

    applySavedBotSettings(settings);

    const available = getBotNames().filter(name =>
      getBotDetails(name).enabled
    );

    if (!available.length) {
      $("panelBody").textContent =
        "No bots are currently available.";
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
        <input id="customerPhone" type="tel"
          placeholder="+92XXXXXXXXXX" required>

        <label>Additional details (optional)</label>
        <textarea id="orderDetails" rows="3"
          placeholder="Any additional information"></textarea>

        <div class="yfc-payment-box">
          <h3>YFC payment instructions</h3>
          <p><b>Payment currency:</b> USDT</p>
          <p><b>Network:</b> BEP20 (BNB Smart Chain)</p>
          <p>Send your payment to this receiving address:</p>

          <code class="yfc-payment-address">
            ${esc(YFC_PAYMENT.address)}
          </code>

          <button type="button" class="mini-btn" id="copyYfcWallet">
            Copy wallet address
          </button>

          <p style="margin-top:15px">
            ${esc(YFC_PAYMENT.instruction)}
          </p>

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

        <button class="btn btn-primary" type="submit">
          Submit bot request
        </button>
      </form>
    `;

    function updateSelectedBotInfo() {
      const name = $("orderBot").value;
      const bot = getBotDetails(name);

      $("selectedOrderBotInfo").innerHTML = `
        <b>${esc(name)}</b>
        <p>${esc(bot.description || "Bot details coming soon.")}</p>
        <p><b>Price:</b> ${esc(bot.price || "Contact for price")}</p>
      `;
    }

    $("orderBot").onchange = updateSelectedBotInfo;
    updateSelectedBotInfo();

    $("copyYfcWallet").onclick = async () => {
      try {
        await navigator.clipboard.writeText(YFC_PAYMENT.address);
        toast("Wallet address copied.");
      } catch {
        toast("Please copy the displayed wallet address manually.");
      }
    };

    $("orderForm").onsubmit = async event => {
      event.preventDefault();

      const customerName = $("customerName").value.trim();
      const customerGmail = $("customerGmail").value.trim();
      const customerPhone = $("customerPhone").value.trim();
      const bot = $("orderBot").value;
      const additional = $("orderDetails").value.trim();

      const latestDetails = getBotDetails(bot);

      if (!latestDetails.enabled || !getBotNames().includes(bot)) {
        toast("This bot is no longer available. Please refresh the form.");
        return;
      }

      const details = [
        "CUSTOMER NAME: " + customerName,
        "CUSTOMER LOGIN EMAIL: " + (user.email || ""),
        "BOT DELIVERY GMAIL: " + customerGmail,
        "PHONE NUMBER: " + customerPhone,
        "BOT: " + bot,
        "BOT PRICE SHOWN: " + (latestDetails.price || "Contact for price"),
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
          amount: null,
          currency: "USD",
          status: "awaiting_quote"
        });

      if (insertError) {
        toast(insertError.message);
        return;
      }

      toast("Bot request submitted successfully.");

      selectedBot = bot;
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
    const path =
      `${user.id}/${order.id}/${Date.now()}-${safeName}`;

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
      (order.details || "") +
      "\n\nPAYMENT SUBMISSION:\n" +
      reference;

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
  // ORDER STATUS UPDATE
  // ==========================================

  async function updateOrder(id, status) {
    if (!isAdmin) {
      toast("Admin access required.");
      return;
    }

    const { error } = await sb
      .from("yfc_orders")
      .update({ status })
      .eq("id", id);

    if (error) {
      toast(error.message);
      return;
    }

    toast("Order status updated.");
    await renderOrders();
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

    if (!isAdmin) {
      query = query.eq("user_id", user.id);
    }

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
      console.warn(
        "Payment records could not be loaded:",
        paymentReadError.message
      );
    }

    const paymentRecords = payments || [];

    $("panelBody").innerHTML = `
      <h3>
        ${isAdmin ? "Customer orders and payments" : "My orders"}
      </h3>

      ${orders.map(order => {
        const orderPayments = paymentRecords.filter(
          payment => payment.order_id === order.id
        );

        return `
          <div class="yfc-order-card">
            <h3>${esc(order.bot_name)}</h3>

            <p><b>Order ID:</b> ${esc(order.id)}</p>

            <p><b>Order date:</b>
              ${new Date(order.created_at).toLocaleString()}
            </p>

            <p><b>Status:</b> ${esc(order.status)}</p>

            <p><b>Amount:</b>
              ${money(order.amount, order.currency)}
            </p>

            <h4>Customer and order details</h4>
            <pre>${esc(order.details || "No details provided")}</pre>

            <h4>Payment submissions</h4>

            ${
              orderPayments.length
                ? orderPayments.map(payment => `
                    <div class="yfc-admin-payment">
                      <p><b>Payment method:</b>
                        ${esc(payment.method)}
                      </p>

                      <p><b>Transaction details:</b></p>
                      <pre>${esc(payment.reference || "No reference provided")}</pre>

                      <p><b>Proof file:</b>
                        ${payment.proof_path ? "Uploaded" : "Not uploaded"}
                      </p>

                      ${
                        isAdmin && payment.proof_path
                          ? `
                            <button class="mini-btn"
                              data-proof="${esc(payment.proof_path)}">
                              View payment proof
                            </button>
                          `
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
      $$("[data-approve]").forEach(button => {
        button.onclick = () =>
          updateOrder(button.dataset.approve, "approved");
      });

      $$("[data-reject]").forEach(button => {
        button.onclick = () =>
          updateOrder(button.dataset.reject, "rejected");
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

    const { data: settings, error: settingsError } = await sb
      .from("yfc_settings")
      .select("tickets_enabled")
      .eq("id", 1)
      .maybeSingle();

    if (settingsError) {
      $("panelBody").textContent = settingsError.message;
      return;
    }

    let query = sb
      .from("yfc_tickets")
      .select("*")
      .order("created_at", { ascending: false });

    if (!isAdmin) {
      query = query.eq("user_id", user.id);
    }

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
                    ? `
                      <button class="mini-btn"
                        data-ticket="${esc(ticket.id)}">
                        Close ticket
                      </button>
                    `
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
  // ADMIN WEBSITE SETTINGS
  // ==========================================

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
      .map(video =>
        `${video.title || "Tutorial"} | ${video.url || ""}`
      )
      .join("\n");
  }

  function parseVideos(text) {
    return linesToArray(text).map(line => {
      const separator = line.indexOf("|");

      return separator === -1
        ? { title: "Bot tutorial", url: line.trim() }
        : {
            title: line.slice(0, separator).trim() || "Bot tutorial",
            url: line.slice(separator + 1).trim()
          };
    }).filter(video =>
      video.url && /^https?:\/\//i.test(video.url)
    );
  }

  function botEditorFields(name, saved) {
    const details = {
      ...getBotDetails(name),
      ...saved
    };

    return `
      <input type="hidden" name="originalName"
        value="${esc(name)}">

      <label>Bot name</label>
      <input name="botName" value="${esc(name)}"
        maxlength="80" required>

      <label>Bot price</label>
      <input name="price" value="${esc(details.price || "")}"
        placeholder="Example: $50 or Contact us">

      <label>Bot display image</label>

      ${
        details.image
          ? `
            <img src="${esc(details.image)}" alt="${esc(name)}"
              style="width:100%;max-width:260px;height:150px;object-fit:cover;border-radius:12px;margin:10px 0;">
          `
          : '<p class="admin-note">No image uploaded yet.</p>'
      }

      <input type="file" name="botImage" accept="image/*">

      <p class="yfc-bot-help">
        Choose a new image to replace the current one. Maximum 5 MB.
      </p>

      <label>Short / full description</label>
      <textarea name="description" rows="4" required>${esc(details.description || "")}</textarea>

      <label>Features (one per line)</label>
      <textarea name="features" rows="4">${esc((details.features || []).join("\n"))}</textarea>

      <label>Supported platforms (one per line)</label>
      <textarea name="platforms" rows="3">${esc((details.platforms || []).join("\n"))}</textarea>

      <label>YouTube videos and tutorial links</label>
      <textarea name="videos" rows="4">${esc(videosToText(details.videos))}</textarea>

      <p class="yfc-bot-help">
        Format: Video title | https://www.youtube.com/watch?v=VIDEO_ID
      </p>

      <label>Risk disclaimer</label>
      <textarea name="risk" rows="3">${esc(details.risk || "")}</textarea>

      <label>
        <input type="checkbox" name="enabled"
          ${details.enabled !== false ? "checked" : ""}
          style="display:inline;width:auto">
        Make this bot available to customers
      </label>
    `;
  }

  async function renderBotManager() {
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

    applySavedBotSettings(settings);

    const bots = settings.bots || {};
    const names = getBotNames();

    $("panelBody").innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">
        <div>
          <h3>YFC Bot Manager</h3>
          <p class="admin-note">
            Manage bot images, prices, descriptions and availability.
          </p>
        </div>

        <button class="btn btn-primary" type="button" id="showAddBot">
          + Add New Bot
        </button>
      </div>

      <div class="yfc-bot-editor" id="addBotArea"
        style="display:none">

        <h3>Add a new bot</h3>

        <form id="newBotForm">
          ${botEditorFields("", {
            description: "",
            price: "",
            image: "",
            enabled: true,
            features: [],
            platforms: ["MetaTrader 5 (MT5)"],
            videos: [],
            risk:
              "Trading involves substantial risk. Always test on a demo account first."
          })}

          <button class="btn btn-primary" type="submit">
            Create Bot
          </button>

          <button class="mini-btn" type="button" id="cancelAddBot">
            Cancel
          </button>
        </form>
      </div>

      <div id="botEditors">
        ${
          names.length
            ? names.map((name, index) => `
                <div class="yfc-bot-editor">

                  <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
                    <h3>${esc(name)}</h3>

                    <button class="mini-btn" type="button"
                      data-delete-bot="${esc(name)}">
                      Delete Bot
                    </button>
                  </div>

                  <form data-bot-editor="${index}">
                    ${botEditorFields(name, bots[name] || {})}

                    <button class="btn btn-primary" type="submit">
                      Save ${esc(name)} Changes
                    </button>
                  </form>
                </div>
              `).join("")
            : '<p class="empty">No bots have been added yet.</p>'
        }
      </div>

      <div class="notice">
        Your changes are saved to Supabase.
        Uploaded images are stored in the yfc-bot-media bucket.
      </div>
    `;

    $("showAddBot").onclick = () => {
      $("addBotArea").style.display = "block";
      $("addBotArea").scrollIntoView({
        behavior: "smooth",
        block: "start"
      });
    };

    $("cancelAddBot").onclick = () => {
      $("addBotArea").style.display = "none";
    };

    $("newBotForm").onsubmit = async event => {
      event.preventDefault();
      await saveBotDetails(event.currentTarget, true);
    };

    $$("[data-bot-editor]").forEach(form => {
      form.onsubmit = async event => {
        event.preventDefault();
        await saveBotDetails(event.currentTarget, false);
      };
    });

    $$("[data-delete-bot]").forEach(button => {
      button.onclick = () =>
        deleteBot(button.dataset.deleteBot);
    });
  }

  // ==========================================
  // SAVE BOT DETAILS
  // ==========================================

  async function saveBotDetails(form, isNew) {
    if (!isAdmin) {
      toast("Admin access required.");
      return;
    }

    const formData = new FormData(form);

    const originalName =
      String(formData.get("originalName") || "").trim();

    const botName =
      String(formData.get("botName") || "").trim();

    const description =
      String(formData.get("description") || "").trim();

    const price =
      String(formData.get("price") || "").trim();

    const features =
      linesToArray(String(formData.get("features") || ""));

    const platforms =
      linesToArray(String(formData.get("platforms") || ""));

    const videosText =
      String(formData.get("videos") || "");

    const risk =
      String(formData.get("risk") || "").trim();

    const enabled =
      formData.get("enabled") === "on";

    const file = formData.get("botImage");

    if (!botName || !description) {
      toast("Please enter a bot name and description.");
      return;
    }

    if (botName.length > 80) {
      toast("Bot name must be 80 characters or fewer.");
      return;
    }

    if (file && file.size > 0) {
      if (!file.type.startsWith("image/")) {
        toast("Please select a valid image file.");
        return;
      }

      if (file.size > 5 * 1024 * 1024) {
        toast("Bot image must be smaller than 5 MB.");
        return;
      }
    }

    const videos = parseVideos(videosText);

    const invalidVideoLines = linesToArray(videosText).filter(line => {
      const separator = line.indexOf("|");
      const url =
        separator === -1
          ? line
          : line.slice(separator + 1).trim();

      return !/^https?:\/\//i.test(url);
    });

    if (invalidVideoLines.length) {
      toast("Please check your video links. Use the title | URL format.");
      return;
    }

    let settings;

    try {
      settings = await getWebsiteSettings();
    } catch (error) {
      toast(error.message);
      return;
    }

    const currentBots = { ...(settings.bots || {}) };

    if (
      botName !== originalName &&
      currentBots[botName] &&
      currentBots[botName].deleted !== true
    ) {
      toast("A bot with this name already exists.");
      return;
    }

    if (
      botName !== originalName &&
      Object.prototype.hasOwnProperty.call(BOT_DEFAULTS, botName)
    ) {
      toast("That name is reserved for a default YFC bot.");
      return;
    }

    const existing = isNew
      ? {}
      : getBotDetails(originalName);

    let image = existing.image || "";
    let imagePath = existing.image_path || "";
    let uploadedNewPath = "";

    if (file && file.size > 0) {
      const safeName = botName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "") || "bot";

      const extension =
        file.name.split(".").pop().toLowerCase();

      const path =
        `${safeName}/${Date.now()}-${Math.random().toString(36).slice(2)}.${extension}`;

      const upload = await sb.storage
        .from("yfc-bot-media")
        .upload(path, file, { upsert: false });

      if (upload.error) {
        toast("Image upload failed: " + upload.error.message);
        return;
      }

      const publicResult = sb.storage
        .from("yfc-bot-media")
        .getPublicUrl(path);

      image = publicResult.data.publicUrl;
      imagePath = path;
      uploadedNewPath = path;
    }

    const updatedBots = { ...currentBots };

    if (!isNew && originalName !== botName) {
      if (
        Object.prototype.hasOwnProperty.call(
          BOT_DEFAULTS,
          originalName
        )
      ) {
        updatedBots[originalName] = {
          ...(updatedBots[originalName] || {}),
          deleted: true,
          enabled: false
        };
      } else {
        delete updatedBots[originalName];
      }
    }

    updatedBots[botName] = {
      ...(isNew ? {} : existing),
      name: botName,
      price,
      description,
      image,
      image_path: imagePath,
      enabled,
      features,
      platforms,
      videos,
      risk,
      deleted: false
    };

    const { error } = await sb
      .from("yfc_settings")
      .update({ bots: updatedBots })
      .eq("id", 1);

    if (error) {
      if (uploadedNewPath) {
        await sb.storage
          .from("yfc-bot-media")
          .remove([uploadedNewPath]);
      }

      toast("Could not save bot: " + error.message);
      return;
    }

    if (
      existing.image_path &&
      existing.image_path !== imagePath
    ) {
      await sb.storage
        .from("yfc-bot-media")
        .remove([existing.image_path]);
    }

    savedBotSettings = updatedBots;

    await loadPublicSettings();

    toast(
      isNew
        ? "New bot created successfully."
        : "Bot updated successfully."
    );

    await renderBotManager();
  }

  // ==========================================
  // DELETE BOT
  // ==========================================

  async function deleteBot(botName) {
    if (!isAdmin) {
      toast("Admin access required.");
      return;
    }

    if (!window.confirm(`Are you sure you want to delete ${botName}?`)) {
      return;
    }

    let settings;

    try {
      settings = await getWebsiteSettings();
    } catch (error) {
      toast(error.message);
      return;
    }

    const updatedBots = { ...(settings.bots || {}) };
    const oldBot = getBotDetails(botName);

    if (
      Object.prototype.hasOwnProperty.call(BOT_DEFAULTS, botName)
    ) {
      updatedBots[botName] = {
        ...(updatedBots[botName] || {}),
        deleted: true,
        enabled: false
      };
    } else {
      delete updatedBots[botName];
    }

    const { error } = await sb
      .from("yfc_settings")
      .update({ bots: updatedBots })
      .eq("id", 1);

    if (error) {
      toast("Could not delete bot: " + error.message);
      return;
    }

    if (oldBot.image_path) {
      await sb.storage
        .from("yfc-bot-media")
        .remove([oldBot.image_path]);
    }

    savedBotSettings = updatedBots;

    await loadPublicSettings();

    toast(botName + " deleted.");

    await renderBotManager();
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

    if (error || !settings) {
      if (error) {
        console.warn("Website settings could not load:", error.message);
      }
      return;
    }

    const links = [
      ["waLink", settings.whatsapp_url],
      ["discordLink", settings.discord_url],
      ["instagramLink", settings.instagram_url]
    ];

    links.forEach(([id, url]) => {
      if ($(id)) {
        if (url) {
          $(id).href = url;
          $(id).textContent = "Open channel ↗";
        } else {
          $(id).removeAttribute("href");
        }
      }
    });

    if ($("emailLink")) {
      if (settings.support_email) {
        $("emailLink").href =
          "mailto:" + settings.support_email;

        $("emailLink").textContent =
          settings.support_email;
      } else {
        $("emailLink").removeAttribute("href");
      }
    }

    applySavedBotSettings(settings);
  }

  // ==========================================
  // REVEAL ANIMATION
  // ==========================================

  function initializeReveal() {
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

      revealTargets.forEach(element => {
        observer.observe(element);
      });
    } else {
      revealTargets.forEach(element => {
        element.classList.add("in-view");
      });
    }
  }

  // ==========================================
  // START WEBSITE
  // ==========================================

  async function initializeWebsite() {
    if ($("year")) {
      $("year").textContent = new Date().getFullYear();
    }

    initializeReveal();

    if (!sb) {
      console.warn(
        "YFC: Supabase is not connected. Check your config.js file."
      );
      renderHeaderProfile(null);
      return;
    }

    await refreshHeader();
    await loadPublicSettings();
  }

  initializeWebsite().catch(error => {
    console.error("YFC initialization error:", error);
    toast("Website initialization error. Please refresh the page.");
  });

})();
