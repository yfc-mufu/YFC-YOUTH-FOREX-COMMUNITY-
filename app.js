
(() => {
  "use strict";

  const cfg = window.YFC_CONFIG || {};
  const configured =
    cfg.SUPABASE_URL?.includes("supabase.co") &&
    !cfg.SUPABASE_URL.includes("YOUR-PROJECT") &&
    cfg.SUPABASE_ANON_KEY &&
    !cfg.SUPABASE_ANON_KEY.includes("YOUR_");

  const sb = configured
    ? window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY)
    : null;

  let mode = "signin";
  let selectedBot = "";
  let activeTab = "overview";
  let isAdmin = false;

  const $ = id => document.getElementById(id);
  const $$ = selector => [...document.querySelectorAll(selector)];

  const esc = value =>
    String(value ?? "").replace(/[&<>"']/g, char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    }[char]));

  // --------------------------------------------------
  // BOT INFORMATION
  // Add your real video links in the videos arrays.
  // --------------------------------------------------

  const BOT_DETAILS = {
    "MUFU BOT": {
      description:
        "MUFU BOT is an automated trading Expert Advisor designed for MetaTrader 5. Review its working process, setup requirements and risk information before purchasing.",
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
      videos: []
    },

    "YFC GRID BOT": {
      description:
        "YFC GRID BOT is a grid-style automated trading Expert Advisor for MetaTrader 5. Understand its order placement, grid configuration and exposure risks before using it.",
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
      videos: []
    }
  };

  // --------------------------------------------------
  // BASIC HELPERS
  // --------------------------------------------------

  function toast(message) {
    if (!$("toast")) return;
    $("toast").textContent = message;
    $("toast").classList.add("show");
    setTimeout(() => $("toast").classList.remove("show"), 3200);
  }

  function open(id) {
    $(id)?.classList.add("open");
  }

  function closeAll() {
    $$(".modal").forEach(modal => modal.classList.remove("open"));
  }

  function money(value, currency = "USD") {
    return value
      ? new Intl.NumberFormat("en-US", {
          style: "currency",
          currency
        }).format(value)
      : "Contact for price";
  }

  function configWarning() {
    if (!sb) {
      toast("Demo mode: connect Supabase using config.js.");
    }
  }

  if ($("year")) {
    $("year").textContent = new Date().getFullYear();
  }

  // --------------------------------------------------
  // ADDITIONAL STYLES
  // --------------------------------------------------

  const extraStyles = document.createElement("style");

  extraStyles.textContent = `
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
      font-size:14px;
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

    .auth-name-grid label {
      min-width:0;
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

    .bot-detail-section h3 {
      margin-bottom:10px;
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

    .bot-video-link {
      display:inline-block;
      margin:6px 0;
      color:#b7ff54;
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

  document.head.appendChild(extraStyles);

  // --------------------------------------------------
  // HEADER PROFILE
  // --------------------------------------------------

  function getUserName(user) {
    const metadata = user?.user_metadata || {};

    const first = metadata.first_name || "";
    const last = metadata.last_name || "";

    return `${first} ${last}`.trim() ||
      metadata.full_name ||
      user?.email?.split("@")[0] ||
      "YFC Member";
  }

  function getInitials(name) {
    return name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map(part => part[0].toUpperCase())
      .join("") || "Y";
  }

  function renderHeaderProfile(user) {
    if (!$("nav")) return;

    $("userProfile")?.remove();

    const loginButton = $("loginOpen");
    const signupButton = $("signupOpen");

    if (!user) {
      if (loginButton) loginButton.style.display = "";
      if (signupButton) signupButton.style.display = "";
      return;
    }

    if (loginButton) loginButton.style.display = "none";
    if (signupButton) signupButton.style.display = "none";

    const name = getUserName(user);

    const profile = document.createElement("button");
    profile.type = "button";
    profile.id = "userProfile";
    profile.className = "yfc-profile";
    profile.title = `${name} — ${user.email || ""}`;

    profile.innerHTML = `
      <span class="yfc-avatar">${esc(getInitials(name))}</span>
      <span class="yfc-profile-name">${esc(name)}</span>
    `;

    profile.onclick = () => showDashboard("overview");

    $("nav").appendChild(profile);
  }

  async function currentUser() {
    if (!sb) return null;

    const { data, error } = await sb.auth.getUser();

    if (error) return null;
    return data.user;
  }

  async function refreshHeader() {
    const user = await currentUser();
    renderHeaderProfile(user);
  }

  // --------------------------------------------------
  // AUTHENTICATION
  // --------------------------------------------------

  function ensureNameFields() {
    if ($("authNameFields")) return;

    const fields = document.createElement("div");
    fields.id = "authNameFields";
    fields.className = "auth-name-grid";

    fields.innerHTML = `
      <label>
        First name
        <input
          type="text"
          id="authFirstName"
          placeholder="First name"
          autocomplete="given-name"
          maxlength="60"
        >
      </label>

      <label>
        Last name
        <input
          type="text"
          id="authLastName"
          placeholder="Last name"
          autocomplete="family-name"
          maxlength="60"
        >
      </label>
    `;

    const emailLabel = $("authEmail")?.closest("label");

    if (emailLabel) {
      emailLabel.parentNode.insertBefore(fields, emailLabel);
    }
  }

  function authModal(newMode) {
    mode = newMode;

    ensureNameFields();

    $("authTitle").textContent =
      mode === "signin"
        ? "Welcome back."
        : "Create your YFC account";

    $("authSubmit").textContent =
      mode === "signin" ? "Sign in" : "Create account";

    $("authNameFields").style.display =
      mode === "signup" ? "grid" : "none";

    $("authFirstName").required = mode === "signup";
    $("authLastName").required = mode === "signup";

    $("authPassword").autocomplete =
      mode === "signin" ? "current-password" : "new-password";

    $("authSwitch").innerHTML =
      mode === "signin"
        ? 'New to YFC? <button class="inline-btn" id="switchAuth">Create account</button>'
        : 'Already registered? <button class="inline-btn" id="switchAuth">Sign in</button>';

    $("switchAuth").onclick = () =>
      authModal(mode === "signin" ? "signup" : "signin");

    $("authNotice").textContent = "";

    open("authModal");
  }

  $("loginOpen").onclick = () => authModal("signin");
  $("signupOpen").onclick = () => authModal("signup");

  $("authForm").onsubmit = async event => {
    event.preventDefault();

    if (!sb) {
      $("authNotice").textContent =
        "Connect Supabase first. Check config.js.";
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
          "Please enter your first name and last name.";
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
        : "Signed in successfully."
    );

    showDashboard();
  };

  $("signOut").onclick = async () => {
    if (sb) {
      const { error } = await sb.auth.signOut();
      if (error) return toast(error.message);
    }

    isAdmin = false;
    renderHeaderProfile(null);
    closeAll();
    toast("Signed out successfully.");
  };

  if (sb) {
    sb.auth.onAuthStateChange((_event, session) => {
      renderHeaderProfile(session?.user || null);
    });
  }

  // --------------------------------------------------
  // NAVIGATION AND MODALS
  // --------------------------------------------------

  $("menuToggle").onclick = () =>
    $("nav").classList.toggle("open");

  $$("[data-close]").forEach(button => {
    button.onclick = closeAll;
  });

  $$(".modal").forEach(modal => {
    modal.addEventListener("click", event => {
      if (event.target === modal) closeAll();
    });
  });

  $("dashboardOpen").onclick = () => showDashboard();

  // --------------------------------------------------
  // BOT DETAILS PAGE CONTENT
  // --------------------------------------------------

  function ensureBotDetailsArea() {
    if ($("botDetailsExtra")) return;

    const area = document.createElement("div");
    area.id = "botDetailsExtra";

    $("botModalText").insertAdjacentElement("afterend", area);
  }

  function videoEmbed(url) {
    try {
      const parsed = new URL(url);
      let videoId = "";

      if (parsed.hostname.includes("youtu.be")) {
        videoId = parsed.pathname.slice(1);
      } else if (parsed.hostname.includes("youtube.com")) {
        videoId =
          parsed.searchParams.get("v") ||
          parsed.pathname.split("/").pop();
      }

      if (videoId) {
        return `
          <iframe
            class="bot-video"
            src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}"
            title="YFC bot working video"
            loading="lazy"
            allowfullscreen
          ></iframe>
        `;
      }

      return `
        <a class="bot-video-link"
           href="${esc(url)}"
           target="_blank"
           rel="noopener">
          Watch video ↗
        </a>
      `;
    } catch {
      return "";
    }
  }

  function renderBotDetails(name) {
    const details = BOT_DETAILS[name];

    if (!details) return;

    ensureBotDetailsArea();

    const videos = details.videos.length
      ? details.videos.map(video => `
          <div>
            <b>${esc(video.title || "Working video")}</b>
            ${videoEmbed(video.url)}
          </div>
        `).join("")
      : `<p class="muted">Working videos will be added here by the YFC team.</p>`;

    $("botDetailsExtra").innerHTML = `
      <div class="bot-detail-section">
        <h3>How it works</h3>
        <p>${esc(details.description)}</p>
      </div>

      <div class="bot-detail-section">
        <h3>Key features</h3>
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
        <h3>Working videos and tutorials</h3>
        ${videos}
      </div>

      <div class="bot-detail-section">
        <p class="notice">
          Trading involves substantial risk. Automated trading can cause
          losses. Past performance does not guarantee future results.
          Always test settings on a demo account first.
        </p>
      </div>
    `;
  }

  function botInfo(name) {
    return BOT_DETAILS[name]?.description || "Contact YFC for bot details.";
  }

  $$("[data-bot]").forEach(button => {
    button.onclick = () => {
      selectedBot = button.dataset.bot;

      $("botModalTitle").textContent = selectedBot;
      $("botModalText").textContent = botInfo(selectedBot);

      renderBotDetails(selectedBot);
      open("botModal");
    };
  });

  $("orderBotBtn").onclick = () => {
    closeAll();

    if (!sb) {
      configWarning();
      authModal("signin");
      return;
    }

    showDashboard("neworder");
  };

  // --------------------------------------------------
  // ADMIN CHECK
  // --------------------------------------------------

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

  // --------------------------------------------------
  // DASHBOARD
  // --------------------------------------------------

  async function showDashboard(tab) {
    if (!sb) {
      open("appModal");

      $("appTitle").textContent = "YFC preview";

      $("appContent").innerHTML = `
        <div class="notice">
          This is a preview. Connect Supabase to activate accounts,
          orders, payments, support tickets and admin controls.
        </div>
        <button class="btn btn-primary" id="previewSignIn">
          Sign in / Create account
        </button>
      `;

      $("previewSignIn").onclick = () => authModal("signin");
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

    $("appTitle").textContent =
      isAdmin ? "Admin dashboard" : "Client dashboard";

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
    $("appContent").innerHTML = `
      <div class="tabs">
        ${
          (isAdmin
            ? [
                ["overview", "Overview"],
                ["orders", "Orders & payments"],
                ["tickets", "Tickets"],
                ["settings", "Site settings"]
              ]
            : [
                ["overview", "Overview"],
                ["orders", "My orders"],
                ["neworder", "New order"],
                ["tickets", "Support tickets"]
              ]
          ).map(item => tabButton(...item)).join("")
        }
      </div>

      <div class="panel" id="panelBody">
        <span class="empty">Loading…</span>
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
  }

  // --------------------------------------------------
  // OVERVIEW
  // --------------------------------------------------

  async function renderOverview() {
    const user = await currentUser();

    let orderQuery = sb
      .from("yfc_orders")
      .select("id,status,amount,created_at", { count: "exact" });

    let pendingQuery = sb
      .from("yfc_orders")
      .select("*", { count: "exact", head: true })
      .eq("status", "pending");

    if (!isAdmin) {
      orderQuery = orderQuery.eq("user_id", user.id);
      pendingQuery = pendingQuery.eq("user_id", user.id);
    }

    const [ordersResult, pendingResult] = await Promise.all([
      orderQuery,
      pendingQuery
    ]);

    if (ordersResult.error) {
      $("panelBody").textContent = ordersResult.error.message;
      return;
    }

    const total = ordersResult.count || 0;
    const pending = pendingResult.count || 0;
    const name = getUserName(user);

    $("panelBody").innerHTML = `
      <div class="stat-grid">
        <div class="stat">
          <small>${isAdmin ? "TOTAL ORDERS" : "YOUR ORDERS"}</small>
          <b>${total}</b>
        </div>

        <div class="stat">
          <small>PENDING REVIEW</small>
          <b>${pending}</b>
        </div>

        <div class="stat">
          <small>ACCOUNT</small>
          <b style="font-size:13px">${isAdmin ? "ADMIN" : "ACTIVE"}</b>
        </div>
      </div>

      <div class="notice">
        ${
          isAdmin
            ? "Admin mode is enabled. Review orders and customer tickets using the tabs above."
            : `Welcome to YFC, ${esc(name)}. Submit bot orders, upload payment proof and follow your order status here.`
        }
      </div>

      <p class="admin-note">Signed in as ${esc(user.email)}</p>
    `;
  }

  // --------------------------------------------------
  // NEW ORDER
  // --------------------------------------------------

  async function renderNewOrder() {
    const { data: settings, error: settingsError } = await sb
      .from("yfc_settings")
      .select("*")
      .eq("id", 1)
      .maybeSingle();

    if (settingsError) {
      $("panelBody").textContent = settingsError.message;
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

    const available = ["MUFU BOT", "YFC GRID BOT"].filter(
      bot => bots[bot]?.enabled !== false
    );

    if (!available.length) {
      $("panelBody").innerHTML = `
        <div class="notice">
          No bots are currently available. Please contact YFC support.
        </div>
      `;
      return;
    }

    $("panelBody").innerHTML = `
      <h3>Request a bot</h3>

      <form id="orderForm">
        <label>
          Choose bot
          <select id="orderBot">
            ${available.map(bot => `<option>${esc(bot)}</option>`).join("")}
          </select>
        </label>

        <label>
          Account / platform details
          <textarea
            id="orderDetails"
            rows="3"
            placeholder="MT5 account type, broker, questions (do not enter passwords)"
          ></textarea>
        </label>

        <button class="btn btn-primary">Submit order request</button>
      </form>

      <p class="admin-note">
        Prices and availability are confirmed by YFC before payment.
      </p>
    `;

    $("orderForm").onsubmit = async event => {
      event.preventDefault();

      const user = await currentUser();
      const bot = $("orderBot").value;

      const { error } = await sb.from("yfc_orders").insert({
        user_id: user.id,
        bot_name: bot,
        details: $("orderDetails").value,
        amount: null,
        currency: "USD",
        status: "awaiting_quote"
      });

      if (error) return toast(error.message);

      toast("Order request submitted.");
      activeTab = "orders";
      renderApp();
    };
  }

  // --------------------------------------------------
  // ORDERS AND PAYMENTS
  // --------------------------------------------------

  async function renderOrders() {
    const user = await currentUser();

    let query = sb
      .from("yfc_orders")
      .select("*")
      .order("created_at", { ascending: false });

    if (!isAdmin) query = query.eq("user_id", user.id);

    const { data, error } = await query;

    if (error) {
      $("panelBody").textContent = error.message;
      return;
    }

    if (!data?.length) {
      $("panelBody").innerHTML = '<p class="empty">No orders yet.</p>';
      return;
    }

    $("panelBody").innerHTML = `
      <table class="data-table">
        <thead>
          <tr>
            <th>BOT / ORDER</th>
            <th>AMOUNT</th>
            <th>STATUS</th>
            <th>PAYMENT PROOF</th>
            ${isAdmin ? "<th>ACTION</th>" : ""}
          </tr>
        </thead>

        <tbody>
          ${data.map(order => `
            <tr>
              <td>
                <b>${esc(order.bot_name)}</b><br>
                <span class="muted">
                  ${esc(order.id.slice(0, 8))} ·
                  ${new Date(order.created_at).toLocaleDateString()}
                </span>
              </td>

              <td>
                ${order.amount ? money(order.amount, order.currency) : "Quote pending"}
              </td>

              <td>${esc(order.status)}</td>

              <td>${order.proof_path ? "Submitted" : "—"}</td>

              ${
                isAdmin
                  ? `<td>
                      <button class="mini-btn" data-approve="${esc(order.id)}">Approve</button>
                      <button class="mini-btn" data-reject="${esc(order.id)}">Reject</button>
                    </td>`
                  : ""
              }
            </tr>
          `).join("")}
        </tbody>
      </table>

      ${
        !isAdmin
          ? `
            <h3>Submit payment proof</h3>

            <form id="proofForm">
              <label>
                Order ID
                <select id="proofOrder">
                  ${data.map(order => `
                    <option value="${esc(order.id)}">
                      ${esc(order.bot_name)} — ${esc(order.id.slice(0, 8))}
                    </option>
                  `).join("")}
                </select>
              </label>

              <label>
                Payment method
                <select id="proofMethod">
                  <option>Bank transfer</option>
                  <option>USDT</option>
                  <option>Other crypto</option>
                </select>
              </label>

              <label>
                Transaction reference
                <input id="proofRef" required placeholder="Transaction ID / bank reference">
              </label>

              <label>
                Screenshot / receipt
                <input type="file" id="proofFile" accept="image/*,.pdf" required>
              </label>

              <button class="btn btn-primary">Upload proof</button>
            </form>
          `
          : ""
      }
    `;

    if (isAdmin) {
      $$("[data-approve]").forEach(button => {
        button.onclick = () =>
          updateOrder(button.dataset.approve, "approved");
      });

      $$("[data-reject]").forEach(button => {
        button.onclick = () =>
          updateOrder(button.dataset.reject, "rejected");
      });
    }

    if (!isAdmin) {
      $("proofForm").onsubmit = async event => {
        event.preventDefault();

        const file = $("proofFile").files[0];
        if (!file) return;

        if (file.size > 10 * 1024 * 1024) {
          return toast("File must be smaller than 10 MB.");
        }

        const current = await currentUser();
        const orderId = $("proofOrder").value;

        const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
        const path = `${current.id}/${orderId}/${Date.now()}-${safeName}`;

        const upload = await sb.storage
          .from("payment-proofs")
          .upload(path, file, { upsert: false });

        if (upload.error) return toast(upload.error.message);

        const { error: paymentError } = await sb
          .from("yfc_payments")
          .insert({
            order_id: orderId,
            user_id: current.id,
            method: $("proofMethod").value,
            reference: $("proofRef").value,
            proof_path: path
          });

        if (paymentError) return toast(paymentError.message);

        const { error: orderError } = await sb
          .from("yfc_orders")
          .update({
            status: "payment_submitted",
            proof_path: path
          })
          .eq("id", orderId)
          .eq("user_id", current.id);

        if (orderError) return toast(orderError.message);

        toast("Payment proof submitted.");
        renderApp();
      };
    }
  }

  async function updateOrder(id, status) {
    const { error } = await sb
      .from("yfc_orders")
      .update({ status })
      .eq("id", id);

    if (error) return toast(error.message);

    toast("Order updated.");
    renderOrders();
  }

  // --------------------------------------------------
  // SUPPORT TICKETS
  // --------------------------------------------------

  async function renderTickets() {
    const user = await currentUser();

    const { data: ticketSettings } = await sb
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

    $("panelBody").innerHTML = `
      ${
        !isAdmin && ticketSettings?.tickets_enabled !== false
          ? `
            <h3>Open a support ticket</h3>

            <form id="ticketForm">
              <label>
                Subject
                <input id="ticketSubject" required maxlength="120">
              </label>

              <label>
                Message
                <textarea id="ticketMessage" rows="3" required></textarea>
              </label>

              <button class="btn btn-primary">Create ticket</button>
            </form>
          `
          : ""
      }

      <h3 style="margin-top:25px">Ticket inbox</h3>

      ${
        data?.length
          ? `
            <table class="data-table">
              <thead>
                <tr>
                  <th>SUBJECT</th>
                  <th>STATUS</th>
                  <th>CREATED</th>
                  ${isAdmin ? "<th>ACTION</th>" : ""}
                </tr>
              </thead>

              <tbody>
                ${data.map(ticket => `
                  <tr>
                    <td>
                      ${esc(ticket.subject)}<br>
                      <span class="muted">${esc(ticket.message)}</span>
                    </td>

                    <td>${esc(ticket.status)}</td>

                    <td>${new Date(ticket.created_at).toLocaleDateString()}</td>

                    ${
                      isAdmin
                        ? `<td><button class="mini-btn" data-ticket="${esc(ticket.id)}">Close</button></td>`
                        : ""
                    }
                  </tr>
                `).join("")}
              </tbody>
            </table>
          `
          : '<p class="empty">No tickets yet.</p>'
      }
    `;

    if (!isAdmin && ticketSettings?.tickets_enabled === false) {
      $("panelBody").insertAdjacentHTML(
        "afterbegin",
        '<div class="notice">New support tickets are temporarily disabled. Please use the contact links.</div>'
      );
    }

    if (!isAdmin && ticketSettings?.tickets_enabled !== false) {
      $("ticketForm").onsubmit = async event => {
        event.preventDefault();

        const { error } = await sb.from("yfc_tickets").insert({
          user_id: user.id,
          subject: $("ticketSubject").value,
          message: $("ticketMessage").value
        });

        if (error) return toast(error.message);

        toast("Ticket created.");
        renderTickets();
      };
    }

    if (isAdmin) {
      $$("[data-ticket]").forEach(button => {
        button.onclick = async () => {
          const { error } = await sb
            .from("yfc_tickets")
            .update({ status: "closed" })
            .eq("id", button.dataset.ticket);

          if (error) return toast(error.message);

          toast("Ticket closed.");
          renderTickets();
        };
      });
    }
  }

  // --------------------------------------------------
  // ADMIN SITE SETTINGS
  // --------------------------------------------------

  async function renderSettings() {
    const { data: settings, error } = await sb
      .from("yfc_settings")
      .select("*")
      .eq("id", 1)
      .maybeSingle();

    if (error) {
      $("panelBody").textContent = error.message;
      return;
    }

    const value = settings || {};

    $("panelBody").innerHTML = `
      <h3>Store and billing settings</h3>

      <form id="settingsForm">
        <div class="grid-two">
          <label>
            WhatsApp URL
            <input id="setWa" value="${esc(value.whatsapp_url || "")}">
          </label>

          <label>
            Discord URL
            <input id="setDiscord" value="${esc(value.discord_url || "")}">
          </label>

          <label>
            Instagram URL
            <input id="setInstagram" value="${esc(value.instagram_url || "")}">
          </label>

          <label>
            Support email
            <input id="setEmail" value="${esc(value.support_email || "")}">
          </label>

          <label>
            Bank instructions
            <textarea id="setBank" rows="3">${esc(value.bank_instructions || "")}</textarea>
          </label>

          <label>
            Crypto instructions
            <textarea id="setCrypto" rows="3">${esc(value.crypto_instructions || "")}</textarea>
          </label>
        </div>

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

        <label>
          <input type="checkbox" id="setMufu"
            ${value.bots?.["MUFU BOT"]?.enabled !== false ? "checked" : ""}
            style="display:inline;width:auto">
          List MUFU BOT
        </label>

        <label>
          <input type="checkbox" id="setGrid"
            ${value.bots?.["YFC GRID BOT"]?.enabled !== false ? "checked" : ""}
            style="display:inline;width:auto">
          List YFC GRID BOT
        </label>

        <button class="btn btn-primary">Save settings</button>
      </form>

      <p class="admin-note">
        Keep bank and wallet information accurate. Never enter private keys
        or bank passwords.
      </p>
    `;

    $("settingsForm").onsubmit = async event => {
      event.preventDefault();

      const payload = {
        id: 1,
        whatsapp_url: $("setWa").value,
        discord_url: $("setDiscord").value,
        instagram_url: $("setInstagram").value,
        support_email: $("setEmail").value,
        bank_instructions: $("setBank").value,
        crypto_instructions: $("setCrypto").value,
        sales_enabled: $("setSales").checked,
        tickets_enabled: $("setTickets").checked,
        bots: {
          "MUFU BOT": { enabled: $("setMufu").checked },
          "YFC GRID BOT": { enabled: $("setGrid").checked }
        }
      };

      const { error } = await sb
        .from("yfc_settings")
        .upsert(payload);

      if (error) return toast(error.message);

      toast("Settings saved.");
    };
  }

  // --------------------------------------------------
  // PUBLIC CONTACT AND BOT SETTINGS
  // --------------------------------------------------

  async function loadPublicSettings() {
    if (!sb) {
      $("waLink").textContent = "Configure contact details";
      $("discordLink").textContent = "Configure contact details";
      $("instagramLink").textContent = "Configure contact details";
      $("emailLink").textContent = "Configure support email";
      return;
    }

    const { data: settings, error } = await sb
      .from("yfc_settings")
      .select("*")
      .eq("id", 1)
      .maybeSingle();

    if (error || !settings) return;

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

    if (settings.support_email) {
      $("emailLink").href = "mailto:" + settings.support_email;
      $("emailLink").textContent = settings.support_email;
    }

    if (settings.bots) {
      $("mufuStatus").textContent =
        settings.bots["MUFU BOT"]?.enabled === false
          ? "CURRENTLY UNAVAILABLE"
          : "AVAILABLE";

      $("gridStatus").textContent =
        settings.bots["YFC GRID BOT"]?.enabled === false
          ? "CURRENTLY UNAVAILABLE"
          : "AVAILABLE";

      if (settings.bots["MUFU BOT"]?.price) {
        $("mufuPrice").textContent =
          settings.bots["MUFU BOT"].price;
      }

      if (settings.bots["YFC GRID BOT"]?.price) {
        $("gridPrice").textContent =
          settings.bots["YFC GRID BOT"].price;
      }
    }
  }

  // --------------------------------------------------
  // STARTUP
  // --------------------------------------------------

  loadPublicSettings();

  refreshHeader();

  // Scroll reveal animation
  const revealTargets = document.querySelectorAll(
    ".section, .feature-inner, .contact-card, .bot-card"
  );

  revealTargets.forEach(element => element.classList.add("reveal"));

  if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add("in-view");
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12 });

    revealTargets.forEach(element => observer.observe(element));
  } else {
    revealTargets.forEach(element => element.classList.add("in-view"));
  }

})();
