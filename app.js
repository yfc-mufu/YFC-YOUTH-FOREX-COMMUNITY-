(() => {
  "use strict";

  // ==========================================
  // YFC CONFIGURATION & SUPABASE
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

  const AVATAR_BUCKET = "yfc-avatars";

  let mode = "signin";
  let selectedBot = "";
  let activeTab = "overview";
  let isAdmin = false;

  const $ = id => document.getElementById(id);

  const $$ = selector =>
    [...document.querySelectorAll(selector)];

  const esc = value =>
    String(value ?? "").replace(/[&<>"']/g, char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[char]);


  // ==========================================
  // GENERAL HELPERS
  // ==========================================

  function toast(message) {
    if (!$("toast")) return;

    $("toast").textContent = message;
    $("toast").classList.add("show");

    setTimeout(() => {
      $("toast").classList.remove("show");
    }, 3200);
  }

  function open(id) {
    $(id)?.classList.add("open");
  }

  function closeAll() {
    $$(".modal").forEach(modal =>
      modal.classList.remove("open")
    );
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
      toast(
        "Demo mode: configure Supabase in config.js to activate accounts and saved data."
      );
    }
  }

  function initials(firstName, lastName, email) {
    const first = firstName?.trim()?.[0] || "";
    const last = lastName?.trim()?.[0] || "";

    if (first || last) {
      return (first + last).toUpperCase();
    }

    return email?.[0]?.toUpperCase() || "YFC";
  }


  // ==========================================
  // INITIAL PAGE SETUP
  // ==========================================

  if ($("year")) {
    $("year").textContent = new Date().getFullYear();
  }

  $("menuToggle")?.addEventListener("click", () => {
    $("nav")?.classList.toggle("open");
  });

  $$("[data-close]").forEach(button => {
    button.addEventListener("click", closeAll);
  });

  $$(".modal").forEach(modal => {
    modal.addEventListener("click", event => {
      if (event.target === modal) {
        closeAll();
      }
    });
  });


  // ==========================================
  // AUTH MODE: SIGN IN / SIGN UP
  // ==========================================

  function authModal(newMode) {
    mode = newMode;

    const signup = mode === "signup";

    $("authTitle").textContent = signup
      ? "Create your YFC account"
      : "Welcome back.";

    $("authSubmit").textContent = signup
      ? "Create account"
      : "Sign in";

    $("authPassword").autocomplete = signup
      ? "new-password"
      : "current-password";

    // Show or hide signup fields.
    if ($("signupFields")) {
      $("signupFields").hidden = !signup;
    }

    if ($("confirmPasswordField")) {
      $("confirmPasswordField").hidden = !signup;
    }

    // Required fields only during registration.
    if ($("firstName")) {
      $("firstName").required = signup;
    }

    if ($("lastName")) {
      $("lastName").required = signup;
    }

    if ($("confirmPassword")) {
      $("confirmPassword").required = signup;
    }

    if ($("authNotice")) {
      $("authNotice").textContent = "";
    }

    $("authSwitch").innerHTML = signup
      ? 'Already registered? <button class="inline-btn" id="switchAuth" type="button">Sign in</button>'
      : 'New to YFC? <button class="inline-btn" id="switchAuth" type="button">Create account</button>';

    $("switchAuth").onclick = () => {
      authModal(mode === "signin" ? "signup" : "signin");
    };

    open("authModal");
  }


  $("loginOpen")?.addEventListener("click", () => {
    authModal("signin");
  });

  $("signupOpen")?.addEventListener("click", () => {
    authModal("signup");
  });


  // ==========================================
  // PROFILE PICTURE UPLOAD
  // ==========================================

  async function uploadAvatar(user, file) {
    if (!file || !user) return null;

    if (!file.type.startsWith("image/")) {
      throw new Error("Please select an image file.");
    }

    if (file.size > 3 * 1024 * 1024) {
      throw new Error("Profile picture must be smaller than 3 MB.");
    }

    const extension =
      file.name.split(".").pop().toLowerCase() || "jpg";

    const path = `${user.id}/avatar-${Date.now()}.${extension}`;

    const { error: uploadError } = await sb.storage
      .from(AVATAR_BUCKET)
      .upload(path, file, {
        upsert: true,
        contentType: file.type
      });

    if (uploadError) {
      throw new Error(
        "Profile picture upload is not configured yet. Your account was not affected."
      );
    }

    const { data } = sb.storage
      .from(AVATAR_BUCKET)
      .getPublicUrl(path);

    return data.publicUrl;
  }


  // ==========================================
  // SAVE / LOAD PROFILE
  // ==========================================

  async function saveProfile(user, firstName, lastName, avatarUrl = null) {
    const profile = {
      user_id: user.id,
      first_name: firstName,
      last_name: lastName,
      updated_at: new Date().toISOString()
    };

    if (avatarUrl) {
      profile.avatar_url = avatarUrl;
    }

    const { error } = await sb
      .from("yfc_profiles")
      .upsert(profile, {
        onConflict: "user_id"
      });

    if (error) {
      console.error("Profile save error:", error);
    }

    return error;
  }


  async function getProfile(user) {
    const { data, error } = await sb
      .from("yfc_profiles")
      .select("first_name,last_name,avatar_url")
      .eq("user_id", user.id)
      .maybeSingle();

    if (error) {
      console.error("Profile loading error:", error);
    }

    const metadata = user.user_metadata || {};

    return {
      first_name:
        data?.first_name || metadata.first_name || "",

      last_name:
        data?.last_name || metadata.last_name || "",

      avatar_url:
        data?.avatar_url || metadata.avatar_url || ""
    };
  }


  // ==========================================
  // HEADER PROFILE
  // ==========================================

  async function updateHeaderProfile(user) {
    if (!user) {
      if ($("guestNav")) $("guestNav").hidden = false;
      if ($("profileArea")) $("profileArea").hidden = true;
      return;
    }

    const profile = await getProfile(user);

    const fullName = [
      profile.first_name,
      profile.last_name
    ].filter(Boolean).join(" ") || "YFC Member";

    if ($("guestNav")) {
      $("guestNav").hidden = true;
    }

    if ($("profileArea")) {
      $("profileArea").hidden = false;
    }

    if ($("profileName")) {
      $("profileName").textContent = fullName;
    }

    if ($("profileEmail")) {
      $("profileEmail").textContent = user.email || "";
    }

    if ($("profileInitials")) {
      $("profileInitials").textContent = initials(
        profile.first_name,
        profile.last_name,
        user.email
      );
    }

    if ($("profileAvatar")) {
      if (profile.avatar_url) {
        $("profileAvatar").src = profile.avatar_url;
        $("profileAvatar").hidden = false;
      } else {
        $("profileAvatar").hidden = true;
      }
    }
  }


  // ==========================================
  // AUTH FORM SUBMISSION
  // ==========================================

  $("authForm").onsubmit = async event => {
    event.preventDefault();

    if (!sb) {
      $("authNotice").textContent =
        "Connect Supabase first. Check config.js.";
      return;
    }

    const email = $("authEmail").value.trim();
    const password = $("authPassword").value;

    $("authSubmit").disabled = true;

    try {

      // ---------------- SIGN UP ----------------

      if (mode === "signup") {

        const firstName = $("firstName").value.trim();
        const lastName = $("lastName").value.trim();
        const confirmPassword = $("confirmPassword").value;
        const picture = $("profilePicture")?.files?.[0] || null;

        if (!firstName || !lastName) {
          throw new Error("Please enter your first and last name.");
        }

        if (password !== confirmPassword) {
          throw new Error("Passwords do not match.");
        }

        if (password.length < 8) {
          throw new Error("Password must contain at least 8 characters.");
        }

        const { data, error } = await sb.auth.signUp({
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

        if (error) throw error;

        const user = data.user;

        if (user) {

          let avatarUrl = null;

          // Upload picture only when Supabase provides an active session.
          if (picture && data.session) {
            try {
              avatarUrl = await uploadAvatar(user, picture);
            } catch (uploadError) {
              console.warn(uploadError);
              toast(uploadError.message);
            }
          }

          await saveProfile(
            user,
            firstName,
            lastName,
            avatarUrl
          );
        }

        closeAll();

        if (data.session) {
          toast("Account created successfully.");
          await updateHeaderProfile(user);
          await showDashboard();
        } else {
          toast(
            "Account created. Check your email to confirm your account."
          );
        }

      }

      // ---------------- SIGN IN ----------------

      else {

        const { data, error } = await sb.auth.signInWithPassword({
          email,
          password
        });

        if (error) throw error;

        closeAll();

        toast("Signed in successfully.");

        await updateHeaderProfile(data.user);

        await showDashboard();
      }

    } catch (error) {

      $("authNotice").textContent =
        error.message || "Something went wrong.";

    } finally {

      $("authSubmit").disabled = false;

    }
  };


  // ==========================================
  // SIGN OUT
  // ==========================================

  $("signOut").onclick = async () => {

    if (sb) {
      const { error } = await sb.auth.signOut();

      if (error) {
        toast(error.message);
        return;
      }
    }

    isAdmin = false;

    await updateHeaderProfile(null);

    closeAll();

    toast("Signed out successfully.");
  };


  // ==========================================
  // BOT DETAILS
  // ==========================================

  function botInfo(name) {

    if (name === "MUFU BOT") {
      return {
        description:
          "MUFU BOT is an automated trading Expert Advisor designed for MetaTrader 5.",

        how:
          "The bot executes its configured trading strategy automatically. Exact entry, exit, lot size and risk settings should be confirmed with the YFC team before use.",

        platform: "MetaTrader 5 (MT5)"
      };
    }

    return {
      description:
        "YFC GRID BOT is a grid-style automated trading Expert Advisor for MetaTrader 5.",

      how:
        "The bot manages a configured grid of trades. Grid strategies can create substantial exposure during strong market movements. Understand the grid spacing, lot progression and account risk before activation.",

      platform: "MetaTrader 5 (MT5)"
    };
  }


  function showBotDetails(name) {

    selectedBot = name;

    const info = botInfo(name);

    $("botModalTitle").textContent = name;
    $("botModalText").textContent = info.description;

    if ($("botHowItWorks")) {
      $("botHowItWorks").textContent = info.how;
    }

    if ($("botPlatform")) {
      $("botPlatform").textContent = info.platform;
    }

    // Optional video links can be added to config.js later.
    const videoKey = name === "MUFU BOT"
      ? "MUFU_DEMO_VIDEO_URL"
      : "GRID_DEMO_VIDEO_URL";

    const tutorialKey = name === "MUFU BOT"
      ? "MUFU_TUTORIAL_VIDEO_URL"
      : "GRID_TUTORIAL_VIDEO_URL";

    renderVideo("botDemoVideo", cfg[videoKey]);
    renderVideo("botTutorialVideo", cfg[tutorialKey]);

    open("botModal");
  }


  function renderVideo(elementId, url) {

    const container = $(elementId);

    if (!container) return;

    if (!url) {
      container.innerHTML =
        '<p class="empty">Video will be added by the YFC team.</p>';
      return;
    }

    // Only allow YouTube embed URLs.
    if (!/^https:\/\/www\.youtube\.com\/embed\//i.test(url)) {
      container.textContent = "Invalid video URL.";
      return;
    }

    container.innerHTML = `
      <div class="video-container">
        <iframe
          src="${esc(url)}"
          title="YFC tutorial video"
          loading="lazy"
          allowfullscreen>
        </iframe>
      </div>
    `;
  }


  $$("[data-bot]").forEach(button => {
    button.addEventListener("click", () => {
      showBotDetails(button.dataset.bot);
    });
  });


  // ==========================================
  // ORDER BUTTON
  // ==========================================

  $("orderBotBtn").onclick = () => {

    closeAll();

    if (!sb) {
      configWarning();
      authModal("signin");
      return;
    }

    showDashboard("neworder");
  };


  // ==========================================
  // CURRENT USER / ADMIN
  // ==========================================

  async function currentUser() {

    if (!sb) return null;

    const { data, error } = await sb.auth.getUser();

    if (error) return null;

    return data.user;
  }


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

      $("appTitle").textContent = "YFC preview";

      $("appContent").innerHTML = `
        <div class="notice">
          Configure Supabase to activate accounts, orders,
          payment submissions, tickets and admin controls.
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

    await updateHeaderProfile(user);

    isAdmin = await getAdmin();

    activeTab = tab || "overview";

    open("appModal");

    $("appTitle").textContent = isAdmin
      ? "Admin dashboard"
      : "Client dashboard";

    await renderApp();
  }


  // Bind every dashboard button, because the HTML may contain
  // more than one element with this ID.
  $$("#dashboardOpen").forEach(button => {
    button.addEventListener("click", () => showDashboard());
  });


  function tabButton(id, label) {

    return `
      <button
        class="tab ${activeTab === id ? "active" : ""}"
        data-tab="${id}">
        ${label}
      </button>
    `;
  }


  async function renderApp() {

    $("appContent").innerHTML = `
      <div class="tabs">

        ${
          (
            isAdmin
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
          )
          .map(item => tabButton(...item))
          .join("")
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

    if (activeTab === "settings" && isAdmin) {
      return renderSettings();
    }
  }


  // ==========================================
  // DASHBOARD OVERVIEW
  // ==========================================

  async function renderOverview() {

    const user = await currentUser();

    let query = sb
      .from("yfc_orders")
      .select("id,status,amount,created_at", {
        count: "exact"
      });

    if (!isAdmin) {
      query = query.eq("user_id", user.id);
    }

    const result = await query;

    if (result.error) {
      $("panelBody").textContent = result.error.message;
      return;
    }

    const total = result.count || 0;

    let pendingQuery = sb
      .from("yfc_orders")
      .select("*", {
        count: "exact",
        head: true
      })
      .eq("status", "pending");

    if (!isAdmin) {
      pendingQuery = pendingQuery.eq("user_id", user.id);
    }

    const { count: pending } = await pendingQuery;

    const profile = await getProfile(user);

    const fullName = [
      profile.first_name,
      profile.last_name
    ].filter(Boolean).join(" ");

    $("panelBody").innerHTML = `

      <div class="stat-grid">

        <div class="stat">
          <small>${isAdmin ? "TOTAL ORDERS" : "YOUR ORDERS"}</small>
          <b>${total}</b>
        </div>

        <div class="stat">
          <small>PENDING REVIEW</small>
          <b>${pending || 0}</b>
        </div>

        <div class="stat">
          <small>ACCOUNT</small>
          <b style="font-size:13px">
            ${isAdmin ? "ADMIN" : "ACTIVE"}
          </b>
        </div>

      </div>

      <div class="notice">
        ${
          isAdmin
            ? "Admin mode is enabled. Review orders and customer tickets using the tabs above."
            : `Welcome ${esc(fullName || user.email)}. Submit a bot order, upload payment proof and follow your order status here.`
        }
      </div>

      <p class="admin-note">
        Signed in as ${esc(user.email)}
      </p>

    `;
  }


  // ==========================================
  // NEW ORDER
  // ==========================================

  async function renderNewOrder() {

    const { data: settings } = await sb
      .from("yfc_settings")
      .select("*")
      .eq("id", 1)
      .maybeSingle();

    const bots = settings?.bots || {};

    const available = [
      "MUFU BOT",
      "YFC GRID BOT"
    ].filter(name => bots[name]?.enabled !== false);

    if (settings?.sales_enabled === false) {
      $("panelBody").innerHTML = `
        <div class="notice">
          New orders are temporarily disabled.
          Please contact YFC support.
        </div>
      `;
      return;
    }

    if (!available.length) {
      $("panelBody").innerHTML = `
        <div class="notice">
          No bots are currently available.
          Please contact YFC support.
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
            ${available.map(bot =>
              `<option>${esc(bot)}</option>`
            ).join("")}
          </select>
        </label>

        <label>
          Account / platform details

          <textarea
            id="orderDetails"
            rows="3"
            placeholder="MT5 account type, broker, questions (do not enter passwords)">
          </textarea>
        </label>

        <button class="btn btn-primary">
          Submit order request
        </button>

      </form>

      <p class="admin-note">
        Prices and availability are confirmed by YFC before payment.

(() => {
  "use strict";

  if (!$(" YFCFC || {}; const configured ? window.supabase .createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY || !cfg.SUPABASE_ANON_KEY.includes("YOUR_")) { toast("Connect Supabase first. See README."); return; await currentUser (), const u = await current User(); if (!u) { authModal
