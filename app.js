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

  const BOT_IMAGE_BUCKET = "bot-images";
  const ALLOWED_IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"];

  let mode = "signin";
  let selectedBot = "";
  let activeTab = "overview";
  let isAdmin = false;
  let savedBotSettings = {};
  let publicSettings = {};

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
          ? `<img class="bot-detail-image" src="${esc(details.image)}" alt="${esc(name)}">`
          : ""
      }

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

  function bindBotButtons() {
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

    const bots = settings?.bots || {};

    const available = [
      ...new Set([...Object.keys(BOT_DEFAULTS), ...Object.keys(bots)])
    ].filter(bot => bots[bot]?.enabled !== false);

    if (!available.length) {
      $("panelBody").textContent = "No bots are currently available.";
      return;
    }

    const user = await currentUser();

    $("panelBody").innerHTML = `
      <h3>Request your YFC bot</h3>

      <form id="orderForm">

        <label>Select bot</label>
        <select id="orderBot" required>
          ${available.map(bot => `
            <option value="${esc(bot)}"
              ${bot === selectedBot ? "selected" : ""}>
              ${esc(bot)}
            </option>
          `).join("")}
        </select>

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

        <button class="btn btn-primary" type="submit">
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

    $("orderForm").onsubmit = async event => {
      event.preventDefault();

      const customerName = $("customerName").value.trim();
      const customerGmail = $("customerGmail").value.trim();
      const customerPhone = $("customerPhone").value.trim();
      const bot = $("orderBot").value;
      const additional = $("orderDetails").value.trim();

      const details = [
        "CUSTOMER NAME: " + customerName,
        "CUSTOMER LOGIN EMAIL: " + (user.email || ""),
        "BOT DELIVERY GMAIL: " + customerGmail,
        "PHONE NUMBER: " + customerPhone,
        "BOT: " + bot,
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
  // ORDER STATUS UPDATE
  // ==========================================

  async function updateOrder(id, status) {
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
              ${esc(n)} available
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
            <h3>${esc(name)}</h3>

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

            <form data-bot-form="${esc(name)}">
              ${botFormFields(details)}
              <button class="btn btn-primary" type="submit">
                Save ${esc(name)}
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

      toast(botName + " details saved successfully.");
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
        [name]: { enabled: true, image, ...result.data }
      });

      toast(name + " added successfully.");
      await renderBotManager();
    } catch (error) {
      toast("Could not add bot: " + error.message);
      submit.disabled = false;
    }
  }

  // ==========================================
  // PUBLIC BOT CARDS (new bots + images)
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

        card.querySelector(".bot-card-title").textContent = name;
        card.querySelector("button").dataset.bot = name;

        container.appendChild(card);
      }

      const isDynamic = !!card.querySelector(".bot-card-title");

      if (isDynamic) {
        card.querySelector(".bot-card-desc").textContent =
          (details.description || "").slice(0, 150);

        card.querySelector(".bot-card-price").textContent =
          details.price || "Contact for price";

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
        img.alt = name;
        img.loading = "lazy";
      }
    });

    bindBotButtons();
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

    if ($("mufuPrice") && bots["MUFU BOT"]?.price) {
      $("mufuPrice").textContent = bots["MUFU BOT"].price;
    }

    if ($("gridPrice") && bots["YFC GRID BOT"]?.price) {
      $("gridPrice").textContent = bots["YFC GRID BOT"].price;
    }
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
  // LEFT SIDEBAR MENU
  // ==========================================

  // Edit this list to add, remove or rename menu items.
  // Use ONE of: scroll (CSS selector on this page), url (link or function), soon (shows "coming soon")
  const SIDEBAR_ITEMS = [
    { icon: "🤖", label: "YFC Bots", scroll: ".bot-card" },
    { icon: "📈", label: "YFC Indicators", soon: true },
    { icon: "🧠", label: "YFC Strategies", soon: true },
    { icon: "📘", label: "Using YFC", soon: true },
    { icon: "🎬", label: "YFC Reels", soon: true },
    { icon: "📸", label: "YFC Instagram", url: () => publicSettings.instagram_url },
    { icon: "💬", label: "YFC Discord Updates", url: () => publicSettings.discord_url }
  ];

  function initSidebar() {
    if ($("yfcSidebar")) return;

    const sideStyle = document.createElement("style");

    sideStyle.textContent = `
      .yfc-fab {
        position:fixed; left:14px; top:96px; z-index:9990;
        width:52px; height:52px; border-radius:50%;
        border:1px solid rgba(180,255,70,.5);
        background:#101510; color:#b7ff54;
        font:800 14px/1 inherit; letter-spacing:.5px;
        cursor:pointer; box-shadow:0 6px 20px rgba(0,0,0,.35);
      }

      .yfc-fab-box {
        position:fixed; left:14px; top:156px; z-index:9990;
        padding:10px 16px; border-radius:10px;
        border:1px solid rgba(180,255,70,.35);
        background:#101510; color:#fff; font:inherit; font-size:13px;
        cursor:pointer; display:none;
        box-shadow:0 6px 20px rgba(0,0,0,.35);
      }

      .yfc-fab-box.show { display:block; }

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
        background:none; border:0; color:#fff; font-size:20px; cursor:pointer;
      }

      .yfc-side-list { flex:1; overflow-y:auto; padding:10px; }

      .yfc-side-item {
        display:flex; align-items:center; gap:12px;
        width:100%; padding:13px 14px; margin-bottom:4px;
        border:0; border-radius:10px;
        background:transparent; color:inherit;
        font:inherit; font-size:14px; text-align:left; cursor:pointer;
      }

      .yfc-side-item:hover { background:rgba(180,255,70,.1); }

      .yfc-side-foot {
        padding:10px;
        border-top:1px solid rgba(180,255,70,.15);
      }
    `;

    document.head.appendChild(sideStyle);

    const wrap = document.createElement("div");

    wrap.innerHTML = `
      <button type="button" class="yfc-fab" id="yfcFab"
        aria-label="YFC menu">YFC</button>

      <button type="button" class="yfc-fab-box" id="yfcFabBox">☰ Menu</button>

      <div class="yfc-side-overlay" id="yfcSideOverlay"></div>

      <aside class="yfc-sidebar" id="yfcSidebar" aria-hidden="true">
        <div class="yfc-side-head">
          <b>YFC</b>
          <button type="button" id="yfcSideClose" aria-label="Close menu">✕</button>
        </div>

        <nav class="yfc-side-list">
          ${SIDEBAR_ITEMS.map((item, i) => `
            <button type="button" class="yfc-side-item" data-side="${i}">
              <span>${item.icon}</span>${esc(item.label)}
            </button>
          `).join("")}
        </nav>

        <div class="yfc-side-foot">
          <button type="button" class="yfc-side-item" id="yfcSideHelp">
            <span>🛟</span>Help Center &amp; Support
          </button>
        </div>
      </aside>
    `;

    document.body.appendChild(wrap);

    const sidebar = $("yfcSidebar");
    const overlay = $("yfcSideOverlay");
    const fabBox = $("yfcFabBox");

    function openSide() {
      fabBox.classList.remove("show");
      sidebar.classList.add("open");
      overlay.classList.add("open");
      sidebar.setAttribute("aria-hidden", "false");
    }

    function closeSide() {
      sidebar.classList.remove("open");
      overlay.classList.remove("open");
      sidebar.setAttribute("aria-hidden", "true");
    }

    $("yfcFab").onclick = () => fabBox.classList.toggle("show");
    fabBox.onclick = openSide;
    overlay.onclick = closeSide;
    $("yfcSideClose").onclick = closeSide;

    document.addEventListener("keydown", event => {
      if (event.key === "Escape") closeSide();
    });

    document.addEventListener("click", event => {
      if (!event.target.closest("#yfcFab, #yfcFabBox")) {
        fabBox.classList.remove("show");
      }
    });

    $$("[data-side]").forEach(button => {
      button.onclick = () => {
        const item = SIDEBAR_ITEMS[Number(button.dataset.side)];

        closeSide();

        if (item.scroll) {
          const target = document.querySelector(item.scroll);
          (target?.closest("section") || target)?.scrollIntoView({
            behavior: "smooth",
            block: "start"
          });
          return;
        }

        const url = typeof item.url === "function" ? item.url() : item.url;

        if (url) {
          window.open(url, "_blank", "noopener");
          return;
        }

        toast(item.label + " is coming soon.");
      };
    });

    $("yfcSideHelp").onclick = () => {
      closeSide();
      showDashboard("tickets");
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
  initSidebar();

})();
