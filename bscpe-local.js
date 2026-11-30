/* BSCPE Hub: verified sign-in and account-owned profiles. */
(() => {
  "use strict";
  if (window.BSCPEAuth) return;
  // Public settings are supplied by the website server.
  const CONFIG = {
    url: "",
    publishableKey: ""
  };
  const $ = id => document.getElementById(id);
  const root = document.documentElement;
  const page =
    location.pathname.split("/").pop().toLowerCase() ||
    "index.html";
  const loginPage = page === "login.html" || root.hasAttribute("data-bscpe-login-page");
  // Keep this list in sync with the server's protected PAGES list.
  // These pages all use the same login session and must renew it before navigation.
  const protectedPages = new Set([
    "index.html",
    "about.html",
    "color.html",
    "flappybird.html",
    "quiz.html",
    "midterm.html",
    "food.html",
    "codeplay.html",
    "spotify.html",
    "music.html",
    "ai-assistant.html"
  ]);
  const protectedPage = protectedPages.has(page);
  const providers = new Set([
    "google",
    "facebook",
    "linkedin_oidc"
  ]);
  const hostedLoginURL =
    "https://bscpe-hub.onrender.com/login.html";
  const isMobileBrowser =
    /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const mirrors = [
    "isLoggedIn",
    "userName",
    "userEmail",
    "userAvatar",
    "bscpeRememberSession"
  ];
  const areas = {};
  for (const name of ["localStorage", "sessionStorage"]) {
    try {
      areas[name] = window[name];
    } catch {
      areas[name] = null;
    }
  }
  const read = (area, key) => {
    try {
      return areas[area]?.getItem(key) ?? null;
    } catch {
      return null;
    }
  };
  const write = (area, key, value) => {
    try {
      if (!areas[area]) return false;
      if (value === null) {
        areas[area].removeItem(key);
      } else {
        areas[area].setItem(key, String(value));
      }
      return true;
    } catch {
      return false;
    }
  };
  const nameOf = value =>
    typeof value === "string"
      ? value.trim().slice(0, 80)
      : "";
  const emailOf = value =>
    String(value || "").trim().toLowerCase();
  const validEmail = value =>
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
  const avatarOf = value =>
    typeof value === "string" &&
    value.length <= 250000 &&
    /^data:image\/(jpeg|png|webp|gif);base64,[a-z0-9+/=]+$/i.test(value)
      ? value
      : "";
  const domReady = document.readyState === "loading"
    ? new Promise(resolve => {
        document.addEventListener(
          "DOMContentLoaded",
          resolve,
          {once: true}
        );
      })
    : Promise.resolve();
  /* CIRCULAR THEME REVEAL */
  const themeStyle = document.createElement("style");
  themeStyle.id = "bscpe-soft-theme";
  themeStyle.textContent = `
    @media screen {
      :root[data-theme="light"] {
        --bg: #dce5df !important;
        --surface: #e5ece7 !important;
        --nav: #dce5dff2 !important;
      }
      #bscpe-theme-veil {
        position: fixed;
        inset: 0;
        width: 100%;
        height: 100%;
        max-width: none;
        max-height: none;
        margin: 0;
        padding: 0;
        border: 0;
        background: #1b2c25;
        z-index: 2147483647;
        pointer-events: auto;
        touch-action: none;
        clip-path: circle(
          0px at
          var(--bscpe-reveal-x)
          var(--bscpe-reveal-y)
        );
        will-change: clip-path;
      }
      :root.bscpe-theme-circle::view-transition-group(root) {
        animation: none;
      }
      :root.bscpe-theme-circle::view-transition-image-pair(root) {
        isolation: auto;
      }
      :root.bscpe-theme-circle::view-transition-old(root),
      :root.bscpe-theme-circle::view-transition-new(root) {
        animation: none;
        mix-blend-mode: normal;
      }
      :root.bscpe-theme-circle::view-transition-old(root) {
        z-index: 1;
      }
      :root.bscpe-theme-circle::view-transition-new(root) {
        z-index: 2;
        animation:
          bscpe-circle-reveal
          900ms
          cubic-bezier(.4, 0, .2, 1)
          both;
      }
      @keyframes bscpe-circle-reveal {
        from {
          clip-path: circle(
            0px at
            var(--bscpe-reveal-x)
            var(--bscpe-reveal-y)
          );
        }
        to {
          clip-path: circle(
            var(--bscpe-reveal-r) at
            var(--bscpe-reveal-x)
            var(--bscpe-reveal-y)
          );
        }
      }
    }
  `;
  document.head.append(themeStyle);
  function installThemeTransition() {
    const motion = matchMedia(
      "(prefers-reduced-motion: reduce)"
    );
    const normalize = value =>
      value === "light" ? "light" : "dark";
    let requested = {
      theme: normalize(root.dataset.theme),
      persist: false,
      button: null
    };
    let switching = false;
    let activeAnimation;
    let activeTransition;
    function render() {
      const light = root.dataset.theme === "light";
      const button = $("themeToggle");
      if (button) {
        button.textContent = light ? "☾" : "☼";
        button.setAttribute(
          "aria-pressed",
          String(light)
        );
        button.setAttribute(
          "aria-label",
          `Switch to ${light ? "dark" : "light"} theme`
        );
      }
      if ($("footerThemeToggle")) {
        $("footerThemeToggle").textContent =
          `Switch to ${light ? "dark" : "light"} mode`;
      }
    }
    function commit(job) {
      root.dataset.theme = job.theme;
      render();
      if (job.persist) {
        write(
          "localStorage",
          "bscpeTheme",
          job.theme
        );
      }
      // Capture complete theme colors to keep text sharp.
      for (
        const animation of
        document.getAnimations?.() || []
      ) {
        const property =
          animation.transitionProperty || "";
        if (
          /(color$|^(background|fill|stroke|box-shadow|text-shadow)$)/
            .test(property)
        ) {
          try {
            animation.finish();
          } catch {}
        }
      }
    }
    function geometry(button) {
      const width = Math.max(
        innerWidth,
        root.clientWidth
      );
      const height = Math.max(
        innerHeight,
        root.clientHeight
      );
      const box = (
        button || $("themeToggle")
      )?.getBoundingClientRect();
      const x = Math.max(
        0,
        Math.min(
          width,
          box
            ? box.left + box.width / 2
            : width / 2
        )
      );
      const y = Math.max(
        0,
        Math.min(
          height,
          box
            ? box.top + box.height / 2
            : 36
        )
      );
      const radius = Math.hypot(
        Math.max(x, width - x),
        Math.max(y, height - y)
      ) + 2;
      root.style.setProperty(
        "--bscpe-reveal-x",
        `${x}px`
      );
      root.style.setProperty(
        "--bscpe-reveal-y",
        `${y}px`
      );
      root.style.setProperty(
        "--bscpe-reveal-r",
        `${radius}px`
      );
      return [
        `circle(0px at ${x}px ${y}px)`,
        `circle(${radius}px at ${x}px ${y}px)`
      ];
    }
    // Circular fallback for older browsers.
    async function fallbackReveal(clips) {
      const veil = document.createElement("div");
      veil.id = "bscpe-theme-veil";
      veil.setAttribute("aria-hidden", "true");
      document.body.append(veil);
      if (veil.showPopover) {
        try {
          veil.setAttribute("popover", "manual");
          veil.showPopover();
        } catch {
          veil.removeAttribute("popover");
        }
      }
      async function animate(from, to, duration) {
        veil.style.clipPath = from;
        if (!motion.matches && !document.hidden) {
          activeAnimation = veil.animate(
            [
              {clipPath: from},
              {clipPath: to}
            ],
            {
              duration,
              easing: "cubic-bezier(.4,0,.2,1)",
              fill: "forwards"
            }
          );
          await activeAnimation.finished.catch(
            () => {}
          );
          veil.style.clipPath = to;
          activeAnimation.cancel();
          activeAnimation = null;
        } else {
          veil.style.clipPath = to;
        }
      }
      try {
        await animate(
          clips[0],
          clips[1],
          360
        );
        commit(requested);
        await animate(
          clips[1],
          clips[0],
          420
        );
      } finally {
        veil.remove();
      }
    }
    async function reveal() {
      switching = true;
      root.classList.add("bscpe-theme-busy");
      const controls = [
        $("themeToggle"),
        $("footerThemeToggle")
      ].filter(Boolean);
      const disabled = controls.map(
        button => button.disabled
      );
      controls.forEach(button => {
        button.disabled = true;
      });
      const clips = geometry(requested.button);
      try {
        if (
          typeof document.startViewTransition ===
          "function"
        ) {
          root.classList.add("bscpe-theme-circle");
          activeTransition =
            document.startViewTransition(() => {
              commit(requested);
            });
          activeTransition.ready.catch(() => {});
          activeTransition.updateCallbackDone.catch(
            () => {}
          );
          await activeTransition.finished.catch(
            () => {}
          );
        } else {
          await fallbackReveal(clips);
        }
      } catch {
        activeTransition?.skipTransition();
        if (requested.theme !== root.dataset.theme) {
          commit(requested);
        }
      } finally {
        activeAnimation?.cancel();
        activeAnimation = null;
        activeTransition = null;
        root.classList.remove(
          "bscpe-theme-busy",
          "bscpe-theme-circle"
        );
        for (const key of ["x", "y", "r"]) {
          root.style.removeProperty(
            `--bscpe-reveal-${key}`
          );
        }
        controls.forEach((button, index) => {
          button.disabled = disabled[index];
        });
        switching = false;
        if (requested.theme !== root.dataset.theme) {
          request(
            requested.theme,
            requested.persist
          );
        }
      }
    }
    function request(
      value,
      persist = false,
      button = null
    ) {
      requested = {
        theme: normalize(value),
        persist,
        button
      };
      if (switching) return;
      if (
        requested.theme === root.dataset.theme ||
        motion.matches ||
        document.hidden ||
        !Element.prototype.animate
      ) {
        commit(requested);
      } else {
        void reveal();
      }
    }
    // Handle each theme click once.
    document.addEventListener("click", event => {
      const button = event.target.closest?.(
        "#themeToggle,#footerThemeToggle"
      );
      if (!button) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (!switching && !button.disabled) {
        request(
          root.dataset.theme === "light"
            ? "dark"
            : "light",
          true,
          button
        );
      }
    }, true);
    window.addEventListener("storage", event => {
      if (event.key !== "bscpeTheme") return;
      event.stopImmediatePropagation();
      request(event.newValue);
    }, true);
    const finish = () => {
      activeTransition?.skipTransition();
      try {
        activeAnimation?.finish();
      } catch {}
    };
    motion.addEventListener("change", () => {
      if (motion.matches) finish();
    });
    document.addEventListener(
      "visibilitychange",
      () => {
        if (document.hidden) finish();
      }
    );
    window.addEventListener("pagehide", finish);
    window.addEventListener(
      "resize",
      finish,
      {passive: true}
    );
    window.addEventListener("beforeprint", finish);
    render();
  }
  domReady.then(installThemeTransition);
  /* AUTHENTICATION */
  let clientPromise;
  let client;
  let operation = 0;
  let booting = true;
  let refreshTask;
  let user = null;
  let profile = null;
  let approved = false;
  let recovery = false;
  let revision = 0;
  let toastTimer;
  const storageKey = "bscpe-auth-v1";
  const rememberKey = "bscpeAuthRemember";
  const emailKey = "bscpeRememberedEmail";
  const logoutKey = "bscpeAuthLogout";
  let rememberChoice =
    read("localStorage", rememberKey) === "true";
  let remember = read("sessionStorage", storageKey)
    ? false
    : read("localStorage", storageKey)
      ? true
      : rememberChoice;
  const status = {
    state: "loading",
    message: "Checking your sign-in…"
  };
  const initialURL = new URL(location.href);
  const callbackCode = initialURL.searchParams.get("code");
  const callbackError = initialURL.searchParams.get("error");
  const recoveryCallback =
    initialURL.searchParams.get("flow") === "recovery";
  if (initialURL.hash.startsWith("#bscpe-local=")) {
    initialURL.hash = "";
    try {
      history.replaceState(null, "", initialURL.href);
    } catch {}
  }
  if (protectedPage) {
    const style = document.createElement("style");
    style.textContent =
      "html.bscpe-auth-pending body{visibility:hidden!important}";
    document.head.append(style);
  }
  function error(message, code = "AUTH") {
    return Object.assign(new Error(message), {code});
  }
  function emit() {
    window.dispatchEvent(
      new CustomEvent("bscpe:auth", {
        detail: {...status}
      })
    );
  }
  function setStatus(state, message = "") {
    status.state = state;
    status.message = message;
    emit();
  }
  function storageEvent(key, value) {
    try {
      window.dispatchEvent(
        new StorageEvent("storage", {
          key,
          newValue: value,
          storageArea: areas.localStorage,
          url: location.href
        })
      );
    } catch {
      const event = new Event("storage");
      Object.defineProperties(event, {
        key: {value: key},
        newValue: {value}
      });
      window.dispatchEvent(event);
    }
  }
  function clearMirrors() {
    for (const key of mirrors) {
      write("localStorage", key, null);
      write("sessionStorage", key, null);
    }
  }
  function syncMirrors() {
    if (!approved || !user || !profile) return;
    const values = {
      isLoggedIn: "true",
      userName: profile.display_name,
      userEmail: user.email || "",
      userAvatar: profile.avatar_data || "",
      bscpeRememberSession: String(remember)
    };
    for (const [key, value] of Object.entries(values)) {
      write("sessionStorage", key, value);
      if (remember) {
        write("localStorage", key, value);
      } else {
        write("localStorage", key, null);
      }
    }
    storageEvent("userName", values.userName);
  }
  // Preserve the protected page the visitor originally requested.
  // Only pages in the known allowlist are accepted; external redirects are rejected.
  let pendingNavigationTarget = null;
  let protectedNavigationTask = null;
  let queuedProtectedDestination = null;
  function safeProtectedDestination(value) {
    try {
      const target = new URL(value, location.origin);
      const filename = target.pathname.split("/").pop().toLowerCase();
      if (
        target.origin !== location.origin ||
        !protectedPages.has(filename)
      ) return null;
      return target.pathname + target.search + target.hash;
    } catch {
      return null;
    }
  }
  function loginTargetFor(destination) {
    const loginURL = new URL("login.html", location.href);
    const safeTarget = safeProtectedDestination(destination);
    if (safeTarget) loginURL.searchParams.set("next", safeTarget);
    return loginURL.href;
  }
  function returnAfterLogin() {
    const requested = new URLSearchParams(location.search).get("next");
    return safeProtectedDestination(requested) || "index.html";
  }
  function go(target) {
    const url = new URL(target, location.href);
    if (
      url.origin !== location.origin ||
      !url.pathname.endsWith(".html")
    ) {
      throw error("Invalid page address.");
    }
    location.replace(url.href);
  }
  function route() {
    if (recovery && loginPage) return;
    if (approved) {
      if (loginPage) {
        go(returnAfterLogin());
      } else {
        root.classList.remove("bscpe-auth-pending", "auth-checking");
      }
    } else if (protectedPage) {
      go(loginTargetFor(pendingNavigationTarget || location.href));
    }
  }
  function cleanCallback() {
    const url = new URL(location.href);
    for (const key of [
      "code",
      "error",
      "error_code",
      "error_description",
      "flow"
    ]) {
      url.searchParams.delete(key);
    }
    try {
      history.replaceState(null, "", url.href);
    } catch {}
  }
  function callbackURL(reset = false) {
    if (
      isMobileBrowser &&
      ["localhost", "127.0.0.1", "::1", "[::1]"]
        .includes(location.hostname.toLowerCase())
    ) {
      throw error(
        `This phone cannot return to a localhost sign-in. Open ${hostedLoginURL} and try again.`,
        "LOCAL_OAUTH"
      );
    }
    const url = new URL("login.html", location.href);
    if (reset) {
      url.searchParams.set("flow", "recovery");
    }
    return url.href;
  }
  function checkStorage(persist) {
    const area = persist
      ? "localStorage"
      : "sessionStorage";
    const probe = "bscpe-auth-storage-check";
    if (
      !write(area, probe, "1") ||
      read(area, probe) !== "1"
    ) {
      throw error(
        persist
          ? "This browser cannot remember your sign-in. Uncheck Remember me or allow browser storage."
          : "Allow browser storage before signing in.",
        "STORAGE"
      );
    }
    write(area, probe, null);
  }
  function rememberedEmail() {
    const email = emailOf(
      read("localStorage", emailKey)
    );
    return rememberChoice && validEmail(email)
      ? email
      : "";
  }
  function emitRemember() {
    window.dispatchEvent(
      new CustomEvent("bscpe:remember", {
        detail: {
          checked: rememberChoice,
          email: rememberedEmail()
        }
      })
    );
  }
  function setRemember(persist) {
    const next = !!persist;
    checkStorage(next);
    const saved = write(
      "localStorage",
      rememberKey,
      String(next)
    );
    if (next && !saved) {
      throw error(
        "Your Remember me choice could not be saved.",
        "STORAGE"
      );
    }
    rememberChoice = next;
    if (!next) {
      write("localStorage", emailKey, null);
    }
    emitRemember();
    return next;
  }
  function selectStorage(persist) {
    remember = setRemember(persist);
  }
  function saveEmail(email) {
    if (
      remember &&
      rememberChoice &&
      validEmail(emailOf(email))
    ) {
      write("localStorage", emailKey, emailOf(email));
    }
  }
  function clearAuthStorage() {
    for (const area of Object.keys(areas)) {
      try {
        for (
          let i = areas[area].length - 1;
          i >= 0;
          i--
        ) {
          const key = areas[area].key(i);
          if (key?.startsWith(storageKey)) {
            write(area, key, null);
          }
        }
      } catch {}
    }
  }
  const isVerifierKey = key =>
    typeof key === "string" &&
    key.startsWith(storageKey + "-") &&
    key.endsWith("-code-verifier");
  const authStorage = {
    getItem(key) {
      if (isVerifierKey(key)) {
        const expiry = read(
          "localStorage",
          key + "-expires"
        );
        if (
          expiry !== null &&
          (
            !Number.isFinite(Number(expiry)) ||
            Number(expiry) <= Date.now()
          )
        ) {
          this.removeItem(key);
          return null;
        }
        const value =
          read("localStorage", key) ||
          read("sessionStorage", key);
        const mode = read(
          "localStorage",
          key + "-remember"
        );
        if (
          callbackCode &&
          value &&
          ["true", "false"].includes(mode)
        ) {
          remember = mode === "true";
        }
        return value;
      }
      return read(
        remember ? "localStorage" : "sessionStorage",
        key
      );
    },
    setItem(key, value) {
      if (isVerifierKey(key)) {
        const expires = String(
          Date.now() + 24 * 60 * 60 * 1000
        );
        if (
          !write("localStorage", key, value) ||
          !write(
            "localStorage",
            key + "-expires",
            expires
          ) ||
          !write(
            "localStorage",
            key + "-remember",
            String(remember)
          )
        ) {
          this.removeItem(key);
          throw error(
            "Allow browser storage so the email confirmation link can be verified.",
            "STORAGE"
          );
        }
        write("sessionStorage", key, null);
        return;
      }
      const area = remember
        ? "localStorage"
        : "sessionStorage";
      if (!write(area, key, value)) {
        throw error(
          "Your session could not be saved.",
          "STORAGE"
        );
      }
      write(
        remember ? "sessionStorage" : "localStorage",
        key,
        null
      );
    },
    removeItem(key) {
      write("localStorage", key, null);
      write("sessionStorage", key, null);
      if (isVerifierKey(key)) {
        write("localStorage", key + "-expires", null);
        write("localStorage", key + "-remember", null);
      }
    }
  };
  async function timedFetch(input, init = {}) {
    const controller = new AbortController();
    const abort = () => controller.abort();
    if (init.signal?.aborted) {
      controller.abort();
    } else {
      init.signal?.addEventListener(
        "abort",
        abort,
        {once: true}
      );
    }
    const timer = setTimeout(abort, 20000);
    try {
      return await fetch(input, {
        ...init,
        signal: controller.signal
      });
    } finally {
      clearTimeout(timer);
      init.signal?.removeEventListener("abort", abort);
    }
  }
  async function validateConfig() {
    if (location.protocol === "file:") {
      throw error(
        "Open the hosted website to sign in. Social and email sign-in need an online website address.",
        "FILE_MODE"
      );
    }
    if (
      location.protocol !== "https:" &&
      !["localhost", "127.0.0.1", "[::1]"]
        .includes(location.hostname)
    ) {
      throw error(
        "Open the HTTPS version of this website to sign in.",
        "HTTPS"
      );
    }
    const response = await timedFetch(
      new URL("auth/config", location.href),
      {cache: "no-store"}
    );
    if (!response.ok) {
      throw error(
        "Sign-in is not configured yet. Please contact the website owner.",
        "SETUP"
      );
    }
    Object.assign(CONFIG, await response.json());
    let url;
    try {
      url = new URL(CONFIG.url);
    } catch {}
    const key = CONFIG.publishableKey;
    let publicKey =
      /^sb_publishable_[a-z0-9_-]{15,}$/i.test(key);
    if (key.startsWith("eyJ")) {
      try {
        const payload = key.split(".")[1]
          .replace(/-/g, "+")
          .replace(/_/g, "/");
        publicKey =
          JSON.parse(atob(payload)).role === "anon";
      } catch {
        publicKey = false;
      }
    }
    if (
      !url ||
      url.protocol !== "https:" ||
      !publicKey
    ) {
      throw error(
        "Sign-in is not configured yet. Please contact the website owner.",
        "SETUP"
      );
    }
  }
  function loadSDK() {
    if (window.supabase?.createClient) {
      return Promise.resolve();
    }
    return new Promise((resolve, reject) => {
      const script = document.createElement("script");
      const timer = setTimeout(() => {
        reject(error(
          "Sign-in could not load. Check your internet connection.",
          "NETWORK"
        ));
      }, 12000);
      script.src =
        "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2";
      script.async = true;
      script.onload = () => {
        clearTimeout(timer);
        if (window.supabase?.createClient) {
          resolve();
        } else {
          reject(error(
            "Sign-in could not load.",
            "NETWORK"
          ));
        }
      };
      script.onerror = () => {
        clearTimeout(timer);
        reject(error(
          "Sign-in could not load. Check your internet connection.",
          "NETWORK"
        ));
      };
      document.head.append(script);
    });
  }
  function getClient() {
    if (!clientPromise) {
      clientPromise = (async () => {
        await validateConfig();
        checkStorage(remember);
        await loadSDK();
        client = window.supabase.createClient(
          CONFIG.url,
          CONFIG.publishableKey,
          {
            auth: {
              storage: authStorage,
              storageKey,
              persistSession: true,
              autoRefreshToken: true,
              detectSessionInUrl: false,
              flowType: "pkce"
            },
            global: {
              fetch: timedFetch
            }
          }
        );
        client.auth.onAuthStateChange((event, session) => {
          if (
            event === "PASSWORD_RECOVERY" &&
            session?.user
          ) {
            recovery = true;
          }
          if (booting || operation) return;
          setTimeout(() => {
            if (!operation) {
              refresh().catch(handleFailure);
            }
          }, 0);
        });
        return client;
      })();
    }
    return clientPromise;
  }
  function legacyProfile(email) {
    try {
      const saved = JSON.parse(
        read("localStorage", "bscpeSavedProfiles") ||
        "{}"
      );
      const entry = saved[emailOf(email)];
      if (entry && nameOf(entry.name)) {
        return {
          display_name: nameOf(entry.name),
          avatar_data: avatarOf(entry.avatar)
        };
      }
    } catch {}
    if (
      emailOf(
        read("localStorage", "userEmail") ||
        read("sessionStorage", "userEmail")
      ) === emailOf(email)
    ) {
      return {
        display_name: nameOf(
          read("localStorage", "userName") ||
          read("sessionStorage", "userName")
        ),
        avatar_data: avatarOf(
          read("localStorage", "userAvatar") ||
          read("sessionStorage", "userAvatar")
        )
      };
    }
    return null;
  }
  async function fetchProfile(account) {
    let result = await client
      .from("bscpe_profiles")
      .select("id,display_name,avatar_data")
      .eq("id", account.id)
      .maybeSingle();
    if (result.error) throw result.error;
    if (result.data) return result.data;
    const previous = legacyProfile(account.email);
    const displayName =
      previous?.display_name ||
      nameOf(account.user_metadata?.display_name) ||
      nameOf(account.user_metadata?.full_name) ||
      nameOf(account.user_metadata?.name) ||
      nameOf(account.email?.split("@")[0]) ||
      "Student";
    result = await client
      .from("bscpe_profiles")
      .insert({
        id: account.id,
        display_name: displayName,
        avatar_data: previous?.avatar_data || ""
      })
      .select("id,display_name,avatar_data")
      .single();
    if (result.error?.code === "23505") {
      result = await client
        .from("bscpe_profiles")
        .select("id,display_name,avatar_data")
        .eq("id", account.id)
        .single();
    }
    if (result.error) throw result.error;
    return result.data;
  }
  function refresh() {
    if (refreshTask) return refreshTask;
    refreshTask = (async () => {
      await getClient();
      const version = ++revision;
      const result = await client.auth.getUser();
      if (version !== revision) return {...status};
      if (result.error || !result.data?.user) {
        if (
          result.error &&
          ![
            "AuthSessionMissingError",
            "AuthApiError"
          ].includes(result.error.name)
        ) {
          throw result.error;
        }
        user = profile = null;
        approved = false;
        clearMirrors();
        setStatus(
          "signed_out",
          "Sign in to open the hub."
        );
        route();
        return {...status};
      }
      const account = result.data.user;
      const membership = await client.rpc(
        "bscpe_is_allowed"
      );
      if (membership.error) throw membership.error;
      if (version !== revision) return {...status};
      user = account;
      approved = false;
      if (membership.data !== true) {
        profile = null;
        clearMirrors();
        setStatus(
          "pending",
          account.email_confirmed_at
            ? "You are signed in, but access could not be completed. Try again or contact support."
            : "Confirm your email before entering the hub."
        );
        route();
        return {...status};
      }
      const record = await fetchProfile(account);
      if (version !== revision) return {...status};
      const session = await client.auth.getSession();
      if (
        session.error ||
        !session.data?.session?.access_token
      ) {
        throw error("Sign in again to continue.");
      }
      const serverSession = await timedFetch(
        new URL("auth/session", location.href),
        {
          method: "POST",
          credentials: "same-origin",
          cache: "no-store",
          headers: {
            Authorization:
              `Bearer ${session.data.session.access_token}`,
            "X-BSCPE-Remember": String(remember)
          }
        }
      );
      if (!serverSession.ok) {
        throw error(
          "Your sign-in could not be verified. Please try again."
        );
      }
      if (version !== revision) return {...status};
      profile = {
        id: account.id,
        display_name: nameOf(record.display_name),
        avatar_data: avatarOf(record.avatar_data)
      };
      approved = true;
      saveEmail(account.email);
      syncMirrors();
      setStatus(
        "approved",
        "Your account is ready."
      );
      route();
      return {...status};
    })().finally(() => {
      refreshTask = null;
    });
    return refreshTask;
  }
  function handleFailure(cause) {
    const message = [
      "SETUP",
      "FILE_MODE",
      "HTTPS",
      "STORAGE",
      "NETWORK",
      "INPUT"
    ].includes(cause?.code)
      ? cause.message
      : "Sign-in is temporarily unavailable. Please try again or contact the website owner.";
    setStatus("error", message);
    if (protectedPage) {
      root.classList.remove("bscpe-auth-pending", "auth-checking");
      notify(message);
    }
  }
  async function run(task) {
    await ready;
    const auth = await getClient();
    operation++;
    try {
      return await task(auth);
    } finally {
      operation--;
    }
  }
  function checkEmail(value) {
    const email = emailOf(value);
    if (!validEmail(email)) {
      throw error(
        "Enter a valid email address.",
        "INPUT"
      );
    }
    return email;
  }
  const API = {
    get state() {
      return {...status};
    },
    get account() {
      return user
        ? {
            id: user.id,
            email: user.email,
            email_confirmed_at:
              user.email_confirmed_at
          }
        : null;
    },
    get needsPasswordReset() {
      return recovery;
    },
    get rememberMe() {
      return rememberChoice;
    },
    get rememberedEmail() {
      return rememberedEmail();
    },
    setRemember,
    refresh,
    async login(email, password, persist) {
      return run(async auth => {
        selectStorage(persist);
        const result =
          await auth.auth.signInWithPassword({
            email: checkEmail(email),
            password
          });
        if (result.error) throw result.error;
        return refresh();
      });
    },
    async register(name, email, password, persist) {
      return run(async auth => {
        const displayName = nameOf(name);
        if (!displayName) {
          throw error(
            "Enter your display name.",
            "INPUT"
          );
        }
        if (password.length < 6) {
          throw error(
            "Use a password with at least 6 characters.",
            "INPUT"
          );
        }
        selectStorage(persist);
        const result = await auth.auth.signUp({
          email: checkEmail(email),
          password,
          options: {
            data: {
              display_name: displayName
            },
            emailRedirectTo: callbackURL()
          }
        });
        if (result.error) throw result.error;
        if (result.data.session) {
          await refresh();
        }
        saveEmail(email);
        return {
          confirmationRequired:
            !result.data.session
        };
      });
    },
    async social(provider, persist) {
      if (!providers.has(provider)) {
        throw error(
          "Unknown sign-in provider.",
          "INPUT"
        );
      }
      return run(async auth => {
        selectStorage(persist);
        const result =
          await auth.auth.signInWithOAuth({
            provider,
            options: {
              redirectTo: callbackURL(),
              skipBrowserRedirect: true
            }
          });
        if (result.error) throw result.error;
        if (
          !result.data?.url ||
          new URL(result.data.url).origin !==
            new URL(CONFIG.url).origin
        ) {
          throw error(
            "The sign-in provider could not be opened."
          );
        }
        location.assign(result.data.url);
      });
    },
    async sendCode(email, persist) {
      return run(async auth => {
        selectStorage(persist);
        const result =
          await auth.auth.signInWithOtp({
            email: checkEmail(email),
            options: {
              shouldCreateUser: false
            }
          });
        if (result.error) throw result.error;
      });
    },
    async verifyCode(email, token) {
      if (!/^[0-9]{6,10}$/.test(token)) {
        throw error(
          "Enter the code from your email.",
          "INPUT"
        );
      }
      return run(async auth => {
        const result = await auth.auth.verifyOtp({
          email: checkEmail(email),
          token,
          type: "email"
        });
        if (result.error) throw result.error;
        return refresh();
      });
    },
    async resetPassword(email) {
      return run(async auth => {
        const result =
          await auth.auth.resetPasswordForEmail(
            checkEmail(email),
            {
              redirectTo: callbackURL(true)
            }
          );
        if (result.error) throw result.error;
      });
    },
    async updatePassword(password) {
      if (password.length < 6) {
        throw error(
          "Use a password with at least 6 characters.",
          "INPUT"
        );
      }
      return run(async auth => {
        const result = await auth.auth.updateUser({
          password
        });
        if (result.error) throw result.error;
        recovery = false;
        return refresh();
      });
    },
    async logout() {
      return run(async auth => {
        const cleared = await timedFetch(
          new URL("auth/session", location.href),
          {
            method: "DELETE",
            credentials: "same-origin"
          }
        );
        if (!cleared.ok) {
          throw error(
            "Sign-out could not be completed. Please try again."
          );
        }
        try {
          await auth.auth.signOut({
            scope: "local"
          });
        } catch {}
        clearAuthStorage();
        revision++;
        user = profile = null;
        approved = recovery = false;
        clearMirrors();
        write(
          "localStorage",
          logoutKey,
          `${Date.now()}:${Math.random()}`
        );
        setStatus(
          "signed_out",
          "You have signed out."
        );
        go("login.html");
      });
    }
  };
  window.BSCPEAuth = API;
  window.BSCPELocal = {
    go,
    linkTo: target =>
      new URL(target, location.href).href
  };
  window.addEventListener("storage", event => {
    if (
      event.key === rememberKey ||
      event.key === null
    ) {
      rememberChoice =
        read("localStorage", rememberKey) === "true";
      emitRemember();
    }
    if (
      (event.key === logoutKey && event.newValue) ||
      event.key === null
    ) {
      revision++;
      clearAuthStorage();
      user = profile = null;
      approved = recovery = false;
      clearMirrors();
      setStatus(
        "signed_out",
        "You have signed out."
      );
      if (protectedPage) {
        go("login.html");
      }
    }
  });
  /* PROFILE EDITING */
  function notify(message) {
    const toast = $("toast");
    if (!toast) return;
    clearTimeout(toastTimer);
    toast.textContent = message;
    toast.hidden = false;
    toastTimer = setTimeout(() => {
      toast.hidden = true;
    }, 4000);
  }
  async function updateProfile(changes) {
    await ready;
    if (!approved || !user || !profile) {
      throw error(
        "Sign in before editing your profile."
      );
    }
    const id = user.id;
    const result = await client
      .from("bscpe_profiles")
      .update(changes)
      .eq("id", id)
      .select("id,display_name,avatar_data")
      .single();
    if (result.error) throw result.error;
    if (user?.id !== id || !approved) return;
    profile = {
      ...profile,
      ...result.data
    };
    $("cancelEditBtn")?.click();
    syncMirrors();
    notify(
      "Your profile has been saved to your account."
    );
  }
  function imageData(file) {
    return new Promise((resolve, reject) => {
      if (
        !/^image\/(jpeg|png|webp|gif)$/i.test(file.type) ||
        file.size > 5 * 1024 * 1024
      ) {
        reject(error(
          "Choose a JPG, PNG, WebP, or GIF smaller than 5 MB.",
          "INPUT"
        ));
        return;
      }
      const image = new Image();
      const url = URL.createObjectURL(file);
      image.onload = () => {
        URL.revokeObjectURL(url);
        try {
          const canvas =
            document.createElement("canvas");
          canvas.width = canvas.height = 256;
          const context = canvas.getContext("2d");
          const size = Math.min(
            image.naturalWidth,
            image.naturalHeight
          );
          context.fillStyle = "#111816";
          context.fillRect(0, 0, 256, 256);
          context.drawImage(
            image,
            (image.naturalWidth - size) / 2,
            (image.naturalHeight - size) / 2,
            size,
            size,
            0,
            0,
            256,
            256
          );
          resolve(
            canvas.toDataURL("image/jpeg", .85)
          );
        } catch {
          reject(error(
            "This image could not be processed.",
            "INPUT"
          ));
        }
      };
      image.onerror = () => {
        URL.revokeObjectURL(url);
        reject(error(
          "This image could not be opened.",
          "INPUT"
        ));
      };
      image.src = url;
    });
  }
  document.addEventListener("submit", event => {
    if (
      event.target.id !== "loginForm" ||
      loginPage
    ) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    go("login.html");
  }, true);
  document.addEventListener("click", event => {
    const target = event.target.closest?.(
      "#logoutMenuBtn,#modalEditSaveBtn"
    );
    if (!target) return;
    if (
      target.id === "modalEditSaveBtn" &&
      $("profileModalNameInput")?.hidden
    ) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (target.disabled) return;
    const task = target.id === "logoutMenuBtn"
      ? API.logout
      : async () => {
          const name = nameOf(
            $("profileModalNameInput")?.value
          );
          if (!name) {
            throw error(
              "Your name cannot be empty.",
              "INPUT"
            );
          }
          await updateProfile({
            display_name: name
          });
        };
    target.disabled = true;
    task().catch(cause => {
      const message = cause.code === "INPUT"
        ? cause.message
        : "The change could not be completed. Please try again.";
      if ($("profileError")) {
        $("profileError").textContent = message;
      }
      notify(message);
    }).finally(() => {
      target.disabled = false;
    });
  }, true);
  document.addEventListener("change", event => {
    if (
      event.target.id !== "profileImageInput"
    ) return;
    event.stopImmediatePropagation();
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const id = user?.id;
    imageData(file).then(data => {
      if (!id || user?.id !== id || !approved) {
        throw error(
          "Sign in again before changing your picture."
        );
      }
      return updateProfile({
        avatar_data: data
      });
    }).catch(cause => {
      if ($("profileError")) {
        $("profileError").textContent =
          cause.code === "INPUT"
            ? cause.message
            : "Your picture could not be saved. Please try again.";
      }
    });
  }, true);
  /* STARTUP */
  const ready = domReady.then(async () => {
    try {
      await getClient();
      if (callbackError) {
        throw error(
          "Sign-in was cancelled or could not be completed.",
          "INPUT"
        );
      }
      if (callbackCode) {
        const result =
          await client.auth.exchangeCodeForSession(
            callbackCode
          );
        if (result.error) throw result.error;
        if (
          recoveryCallback &&
          result.data?.session?.user
        ) {
          recovery = true;
        }
      }
      cleanCallback();
      const note = document.querySelector(
        "#profileModal .modal-note"
      );
      if (note) {
        note.textContent =
          "Your display name and picture are saved to your account. Click your picture to change it.";
      }
      return await refresh();
    } catch (cause) {
      cleanCallback();
      handleFailure(cause);
      return {...status};
    } finally {
      booting = false;
    }
  });
  API.ready = ready;

  // Refresh the server-side HttpOnly session cookie BEFORE opening another
  // protected page. Otherwise an expired cookie can make the server redirect
  // to login before the next page's Supabase client has a chance to refresh it.
  document.addEventListener("click", event => {
    const anchor = event.target.closest?.("a[href]");
    if (
      !anchor ||
      loginPage ||
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey || event.ctrlKey || event.shiftKey || event.altKey ||
      anchor.hasAttribute("download") ||
      (anchor.target && anchor.target.toLowerCase() !== "_self")
    ) return;

    let destination;
    try {
      destination = new URL(anchor.href, location.href);
    } catch {
      return;
    }
    const filename = destination.pathname.split("/").pop().toLowerCase();
    if (
      destination.origin !== location.origin ||
      !protectedPages.has(filename) ||
      (destination.pathname === location.pathname &&
       destination.search === location.search)
    ) return;

    event.preventDefault();
    pendingNavigationTarget = destination.href;
    queuedProtectedDestination = destination.href;
    if (protectedNavigationTask) return;

    protectedNavigationTask = (async () => {
      try {
        await ready;
        const current = await refresh();
        const target = queuedProtectedDestination;
        if (!target) return;
        if (!approved || current.state !== "approved") {
          go(loginTargetFor(target));
          return;
        }
        // refresh() has already sent the latest access token to /auth/session.
        // The updated HttpOnly cookie is now available for the destination request.
        location.assign(target);
      } catch (cause) {
        handleFailure(cause);
      } finally {
        protectedNavigationTask = null;
        queuedProtectedDestination = null;
        pendingNavigationTarget = null;
      }
    })();
  }, true);

  window.addEventListener("pageshow", event => {
    if (event.persisted) {
      if (protectedPage) {
        root.classList.add("bscpe-auth-pending");
      }
      ready
        .then(() => refresh())
        .catch(handleFailure);
    }
  });
})();
/* BSCPE Hub: verified sign-in and account-owned profiles. */
(() => {
  "use strict";
  if (window.BSCPEAuth) return;
  // Public settings are supplied by the website server.
  const CONFIG = {
    url: "",
    publishableKey: ""
  };
  const $ = id => document.getElementById(id);
  const root = document.documentElement;
  const page =
    location.pathname.split("/").pop().toLowerCase() ||
    "index.html";
  const loginPage = page === "login.html" || root.hasAttribute("data-bscpe-login-page");
  // Keep this list in sync with the server's protected PAGES list.
  // These pages all use the same login session and must renew it before navigation.
  const protectedPages = new Set([
    "index.html",
    "about.html",
    "color.html",
    "flappybird.html",
    "quiz.html",
    "midterm.html",
    "food.html",
    "codeplay.html",
    "spotify.html",
    "music.html",
    "ai-assistant.html"
  ]);
  const protectedPage = protectedPages.has(page);
  const providers = new Set([
    "google",
    "facebook",
    "linkedin_oidc"
  ]);
  const mirrors = [
    "isLoggedIn",
    "userName",
    "userEmail",
    "userAvatar",
    "bscpeRememberSession"
  ];
  const areas = {};
  for (const name of ["localStorage", "sessionStorage"]) {
    try {
      areas[name] = window[name];
    } catch {
      areas[name] = null;
    }
  }
  const read = (area, key) => {
    try {
      return areas[area]?.getItem(key) ?? null;
    } catch {
      return null;
    }
  };
  const write = (area, key, value) => {
    try {
      if (!areas[area]) return false;
      if (value === null) {
        areas[area].removeItem(key);
      } else {
        areas[area].setItem(key, String(value));
      }
      return true;
    } catch {
      return false;
    }
  };
  const nameOf = value =>
    typeof value === "string"
      ? value.trim().slice(0, 80)
      : "";
  const emailOf = value =>
    String(value || "").trim().toLowerCase();
  const validEmail = value =>
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
  const avatarOf = value =>
    typeof value === "string" &&
    value.length <= 250000 &&
    /^data:image\/(jpeg|png|webp|gif);base64,[a-z0-9+/=]+$/i.test(value)
      ? value
      : "";
  const domReady = document.readyState === "loading"
    ? new Promise(resolve => {
        document.addEventListener(
          "DOMContentLoaded",
          resolve,
          {once: true}
        );
      })
    : Promise.resolve();
  /* CIRCULAR THEME REVEAL */
  const themeStyle = document.createElement("style");
  themeStyle.id = "bscpe-soft-theme";
  themeStyle.textContent = `
    @media screen {
      :root[data-theme="light"] {
        --bg: #dce5df !important;
        --surface: #e5ece7 !important;
        --nav: #dce5dff2 !important;
      }
      #bscpe-theme-veil {
        position: fixed;
        inset: 0;
        width: 100%;
        height: 100%;
        max-width: none;
        max-height: none;
        margin: 0;
        padding: 0;
        border: 0;
        background: #1b2c25;
        z-index: 2147483647;
        pointer-events: auto;
        touch-action: none;
        clip-path: circle(
          0px at
          var(--bscpe-reveal-x)
          var(--bscpe-reveal-y)
        );
        will-change: clip-path;
      }
      :root.bscpe-theme-circle::view-transition-group(root) {
        animation: none;
      }
      :root.bscpe-theme-circle::view-transition-image-pair(root) {
        isolation: auto;
      }
      :root.bscpe-theme-circle::view-transition-old(root),
      :root.bscpe-theme-circle::view-transition-new(root) {
        animation: none;
        mix-blend-mode: normal;
      }
      :root.bscpe-theme-circle::view-transition-old(root) {
        z-index: 1;
      }
      :root.bscpe-theme-circle::view-transition-new(root) {
        z-index: 2;
        animation:
          bscpe-circle-reveal
          900ms
          cubic-bezier(.4, 0, .2, 1)
          both;
      }
      @keyframes bscpe-circle-reveal {
        from {
          clip-path: circle(
            0px at
            var(--bscpe-reveal-x)
            var(--bscpe-reveal-y)
          );
        }
        to {
          clip-path: circle(
            var(--bscpe-reveal-r) at
            var(--bscpe-reveal-x)
            var(--bscpe-reveal-y)
          );
        }
      }
    }
  `;
  document.head.append(themeStyle);
  function installThemeTransition() {
    const motion = matchMedia(
      "(prefers-reduced-motion: reduce)"
    );
    const normalize = value =>
      value === "light" ? "light" : "dark";
    let requested = {
      theme: normalize(root.dataset.theme),
      persist: false,
      button: null
    };
    let switching = false;
    let activeAnimation;
    let activeTransition;
    function render() {
      const light = root.dataset.theme === "light";
      const button = $("themeToggle");
      if (button) {
        button.textContent = light ? "☾" : "☼";
        button.setAttribute(
          "aria-pressed",
          String(light)
        );
        button.setAttribute(
          "aria-label",
          `Switch to ${light ? "dark" : "light"} theme`
        );
      }
      if ($("footerThemeToggle")) {
        $("footerThemeToggle").textContent =
          `Switch to ${light ? "dark" : "light"} mode`;
      }
    }
    function commit(job) {
      root.dataset.theme = job.theme;
      render();
      if (job.persist) {
        write(
          "localStorage",
          "bscpeTheme",
          job.theme
        );
      }
      // Capture complete theme colors to keep text sharp.
      for (
        const animation of
        document.getAnimations?.() || []
      ) {
        const property =
          animation.transitionProperty || "";
        if (
          /(color$|^(background|fill|stroke|box-shadow|text-shadow)$)/
            .test(property)
        ) {
          try {
            animation.finish();
          } catch {}
        }
      }
    }
    function geometry(button) {
      const width = Math.max(
        innerWidth,
        root.clientWidth
      );
      const height = Math.max(
        innerHeight,
        root.clientHeight
      );
      const box = (
        button || $("themeToggle")
      )?.getBoundingClientRect();
      const x = Math.max(
        0,
        Math.min(
          width,
          box
            ? box.left + box.width / 2
            : width / 2
        )
      );
      const y = Math.max(
        0,
        Math.min(
          height,
          box
            ? box.top + box.height / 2
            : 36
        )
      );
      const radius = Math.hypot(
        Math.max(x, width - x),
        Math.max(y, height - y)
      ) + 2;
      root.style.setProperty(
        "--bscpe-reveal-x",
        `${x}px`
      );
      root.style.setProperty(
        "--bscpe-reveal-y",
        `${y}px`
      );
      root.style.setProperty(
        "--bscpe-reveal-r",
        `${radius}px`
      );
      return [
        `circle(0px at ${x}px ${y}px)`,
        `circle(${radius}px at ${x}px ${y}px)`
      ];
    }
    // Circular fallback for older browsers.
    async function fallbackReveal(clips) {
      const veil = document.createElement("div");
      veil.id = "bscpe-theme-veil";
      veil.setAttribute("aria-hidden", "true");
      document.body.append(veil);
      if (veil.showPopover) {
        try {
          veil.setAttribute("popover", "manual");
          veil.showPopover();
        } catch {
          veil.removeAttribute("popover");
        }
      }
      async function animate(from, to, duration) {
        veil.style.clipPath = from;
        if (!motion.matches && !document.hidden) {
          activeAnimation = veil.animate(
            [
              {clipPath: from},
              {clipPath: to}
            ],
            {
              duration,
              easing: "cubic-bezier(.4,0,.2,1)",
              fill: "forwards"
            }
          );
          await activeAnimation.finished.catch(
            () => {}
          );
          veil.style.clipPath = to;
          activeAnimation.cancel();
          activeAnimation = null;
        } else {
          veil.style.clipPath = to;
        }
      }
      try {
        await animate(
          clips[0],
          clips[1],
          360
        );
        commit(requested);
        await animate(
          clips[1],
          clips[0],
          420
        );
      } finally {
        veil.remove();
      }
    }
    async function reveal() {
      switching = true;
      root.classList.add("bscpe-theme-busy");
      const controls = [
        $("themeToggle"),
        $("footerThemeToggle")
      ].filter(Boolean);
      const disabled = controls.map(
        button => button.disabled
      );
      controls.forEach(button => {
        button.disabled = true;
      });
      const clips = geometry(requested.button);
      try {
        if (
          typeof document.startViewTransition ===
          "function"
        ) {
          root.classList.add("bscpe-theme-circle");
          activeTransition =
            document.startViewTransition(() => {
              commit(requested);
            });
          activeTransition.ready.catch(() => {});
          activeTransition.updateCallbackDone.catch(
            () => {}
          );
          await activeTransition.finished.catch(
            () => {}
          );
        } else {
          await fallbackReveal(clips);
        }
      } catch {
        activeTransition?.skipTransition();
        if (requested.theme !== root.dataset.theme) {
          commit(requested);
        }
      } finally {
        activeAnimation?.cancel();
        activeAnimation = null;
        activeTransition = null;
        root.classList.remove(
          "bscpe-theme-busy",
          "bscpe-theme-circle"
        );
        for (const key of ["x", "y", "r"]) {
          root.style.removeProperty(
            `--bscpe-reveal-${key}`
          );
        }
        controls.forEach((button, index) => {
          button.disabled = disabled[index];
        });
        switching = false;
        if (requested.theme !== root.dataset.theme) {
          request(
            requested.theme,
            requested.persist
          );
        }
      }
    }
    function request(
      value,
      persist = false,
      button = null
    ) {
      requested = {
        theme: normalize(value),
        persist,
        button
      };
      if (switching) return;
      if (
        requested.theme === root.dataset.theme ||
        motion.matches ||
        document.hidden ||
        !Element.prototype.animate
      ) {
        commit(requested);
      } else {
        void reveal();
      }
    }
    // Handle each theme click once.
    document.addEventListener("click", event => {
      const button = event.target.closest?.(
        "#themeToggle,#footerThemeToggle"
      );
      if (!button) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (!switching && !button.disabled) {
        request(
          root.dataset.theme === "light"
            ? "dark"
            : "light",
          true,
          button
        );
      }
    }, true);
    window.addEventListener("storage", event => {
      if (event.key !== "bscpeTheme") return;
      event.stopImmediatePropagation();
      request(event.newValue);
    }, true);
    const finish = () => {
      activeTransition?.skipTransition();
      try {
        activeAnimation?.finish();
      } catch {}
    };
    motion.addEventListener("change", () => {
      if (motion.matches) finish();
    });
    document.addEventListener(
      "visibilitychange",
      () => {
        if (document.hidden) finish();
      }
    );
    window.addEventListener("pagehide", finish);
    window.addEventListener(
      "resize",
      finish,
      {passive: true}
    );
    window.addEventListener("beforeprint", finish);
    render();
  }
  domReady.then(installThemeTransition);
  /* AUTHENTICATION */
  let clientPromise;
  let client;
  let operation = 0;
  let booting = true;
  let refreshTask;
  let user = null;
  let profile = null;
  let approved = false;
  let recovery = false;
  let revision = 0;
  let toastTimer;
  const storageKey = "bscpe-auth-v1";
  const rememberKey = "bscpeAuthRemember";
  const emailKey = "bscpeRememberedEmail";
  const logoutKey = "bscpeAuthLogout";
  let rememberChoice =
    read("localStorage", rememberKey) === "true";
  let remember = read("sessionStorage", storageKey)
    ? false
    : read("localStorage", storageKey)
      ? true
      : rememberChoice;
  const status = {
    state: "loading",
    message: "Checking your sign-in…"
  };
  const initialURL = new URL(location.href);
  const callbackCode = initialURL.searchParams.get("code");
  const callbackError = initialURL.searchParams.get("error");
  const recoveryCallback =
    initialURL.searchParams.get("flow") === "recovery";
  if (initialURL.hash.startsWith("#bscpe-local=")) {
    initialURL.hash = "";
    try {
      history.replaceState(null, "", initialURL.href);
    } catch {}
  }
  if (protectedPage) {
    const style = document.createElement("style");
    style.textContent =
      "html.bscpe-auth-pending body{visibility:hidden!important}";
    document.head.append(style);
  }
  function error(message, code = "AUTH") {
    return Object.assign(new Error(message), {code});
  }
  function emit() {
    window.dispatchEvent(
      new CustomEvent("bscpe:auth", {
        detail: {...status}
      })
    );
  }
  function setStatus(state, message = "") {
    status.state = state;
    status.message = message;
    emit();
  }
  function storageEvent(key, value) {
    try {
      window.dispatchEvent(
        new StorageEvent("storage", {
          key,
          newValue: value,
          storageArea: areas.localStorage,
          url: location.href
        })
      );
    } catch {
      const event = new Event("storage");
      Object.defineProperties(event, {
        key: {value: key},
        newValue: {value}
      });
      window.dispatchEvent(event);
    }
  }
  function clearMirrors() {
    for (const key of mirrors) {
      write("localStorage", key, null);
      write("sessionStorage", key, null);
    }
  }
  function syncMirrors() {
    if (!approved || !user || !profile) return;
    const values = {
      isLoggedIn: "true",
      userName: profile.display_name,
      userEmail: user.email || "",
      userAvatar: profile.avatar_data || "",
      bscpeRememberSession: String(remember)
    };
    for (const [key, value] of Object.entries(values)) {
      write("sessionStorage", key, value);
      if (remember) {
        write("localStorage", key, value);
      } else {
        write("localStorage", key, null);
      }
    }
    storageEvent("userName", values.userName);
  }
  // Preserve the protected page the visitor originally requested.
  // Only pages in the known allowlist are accepted; external redirects are rejected.
  let pendingNavigationTarget = null;
  let protectedNavigationTask = null;
  let queuedProtectedDestination = null;
  function safeProtectedDestination(value) {
    try {
      const target = new URL(value, location.origin);
      const filename = target.pathname.split("/").pop().toLowerCase();
      if (
        target.origin !== location.origin ||
        !protectedPages.has(filename)
      ) return null;
      return target.pathname + target.search + target.hash;
    } catch {
      return null;
    }
  }
  function loginTargetFor(destination) {
    const loginURL = new URL("login.html", location.href);
    const safeTarget = safeProtectedDestination(destination);
    if (safeTarget) loginURL.searchParams.set("next", safeTarget);
    return loginURL.href;
  }
  function returnAfterLogin() {
    const requested = new URLSearchParams(location.search).get("next");
    return safeProtectedDestination(requested) || "index.html";
  }
  function go(target) {
    const url = new URL(target, location.href);
    if (
      url.origin !== location.origin ||
      !url.pathname.endsWith(".html")
    ) {
      throw error("Invalid page address.");
    }
    location.replace(url.href);
  }
  function route() {
    if (recovery && loginPage) return;
    if (approved) {
      if (loginPage) {
        go(returnAfterLogin());
      } else {
        root.classList.remove("bscpe-auth-pending", "auth-checking");
      }
    } else if (protectedPage) {
      go(loginTargetFor(pendingNavigationTarget || location.href));
    }
  }
  function cleanCallback() {
    const url = new URL(location.href);
    for (const key of [
      "code",
      "error",
      "error_code",
      "error_description",
      "flow"
    ]) {
      url.searchParams.delete(key);
    }
    try {
      history.replaceState(null, "", url.href);
    } catch {}
  }
  function callbackURL(reset = false) {
    const url = new URL("login.html", location.href);
    if (reset) {
      url.searchParams.set("flow", "recovery");
    }
    return url.href;
  }
  function checkStorage(persist) {
    const area = persist
      ? "localStorage"
      : "sessionStorage";
    const probe = "bscpe-auth-storage-check";
    if (
      !write(area, probe, "1") ||
      read(area, probe) !== "1"
    ) {
      throw error(
        persist
          ? "This browser cannot remember your sign-in. Uncheck Remember me or allow browser storage."
          : "Allow browser storage before signing in.",
        "STORAGE"
      );
    }
    write(area, probe, null);
  }
  function rememberedEmail() {
    const email = emailOf(
      read("localStorage", emailKey)
    );
    return rememberChoice && validEmail(email)
      ? email
      : "";
  }
  function emitRemember() {
    window.dispatchEvent(
      new CustomEvent("bscpe:remember", {
        detail: {
          checked: rememberChoice,
          email: rememberedEmail()
        }
      })
    );
  }
  function setRemember(persist) {
    const next = !!persist;
    checkStorage(next);
    const saved = write(
      "localStorage",
      rememberKey,
      String(next)
    );
    if (next && !saved) {
      throw error(
        "Your Remember me choice could not be saved.",
        "STORAGE"
      );
    }
    rememberChoice = next;
    if (!next) {
      write("localStorage", emailKey, null);
    }
    emitRemember();
    return next;
  }
  function selectStorage(persist) {
    remember = setRemember(persist);
  }
  function saveEmail(email) {
    if (
      remember &&
      rememberChoice &&
      validEmail(emailOf(email))
    ) {
      write("localStorage", emailKey, emailOf(email));
    }
  }
  function clearAuthStorage() {
    for (const area of Object.keys(areas)) {
      try {
        for (
          let i = areas[area].length - 1;
          i >= 0;
          i--
        ) {
          const key = areas[area].key(i);
          if (key?.startsWith(storageKey)) {
            write(area, key, null);
          }
        }
      } catch {}
    }
  }
  const isVerifierKey = key =>
    typeof key === "string" &&
    key.startsWith(storageKey + "-") &&
    key.endsWith("-code-verifier");
  const authStorage = {
    getItem(key) {
      if (isVerifierKey(key)) {
        const expiry = read(
          "localStorage",
          key + "-expires"
        );
        if (
          expiry !== null &&
          (
            !Number.isFinite(Number(expiry)) ||
            Number(expiry) <= Date.now()
          )
        ) {
          this.removeItem(key);
          return null;
        }
        const value =
          read("localStorage", key) ||
          read("sessionStorage", key);
        const mode = read(
          "localStorage",
          key + "-remember"
        );
        if (
          callbackCode &&
          value &&
          ["true", "false"].includes(mode)
        ) {
          remember = mode === "true";
        }
        return value;
      }
      return read(
        remember ? "localStorage" : "sessionStorage",
        key
      );
    },
    setItem(key, value) {
      if (isVerifierKey(key)) {
        const expires = String(
          Date.now() + 24 * 60 * 60 * 1000
        );
        if (
          !write("localStorage", key, value) ||
          !write(
            "localStorage",
            key + "-expires",
            expires
          ) ||
          !write(
            "localStorage",
            key + "-remember",
            String(remember)
          )
        ) {
          this.removeItem(key);
          throw error(
            "Allow browser storage so the email confirmation link can be verified.",
            "STORAGE"
          );
        }
        write("sessionStorage", key, null);
        return;
      }
      const area = remember
        ? "localStorage"
        : "sessionStorage";
      if (!write(area, key, value)) {
        throw error(
          "Your session could not be saved.",
          "STORAGE"
        );
      }
      write(
        remember ? "sessionStorage" : "localStorage",
        key,
        null
      );
    },
    removeItem(key) {
      write("localStorage", key, null);
      write("sessionStorage", key, null);
      if (isVerifierKey(key)) {
        write("localStorage", key + "-expires", null);
        write("localStorage", key + "-remember", null);
      }
    }
  };
  async function timedFetch(input, init = {}) {
    const controller = new AbortController();
    const abort = () => controller.abort();
    if (init.signal?.aborted) {
      controller.abort();
    } else {
      init.signal?.addEventListener(
        "abort",
        abort,
        {once: true}
      );
    }
    const timer = setTimeout(abort, 20000);
    try {
      return await fetch(input, {
        ...init,
        signal: controller.signal
      });
    } finally {
      clearTimeout(timer);
      init.signal?.removeEventListener("abort", abort);
    }
  }
  async function validateConfig() {
    if (location.protocol === "file:") {
      throw error(
        "Open the hosted website to sign in. Social and email sign-in need an online website address.",
        "FILE_MODE"
      );
    }
    if (
      location.protocol !== "https:" &&
      !["localhost", "127.0.0.1", "[::1]"]
        .includes(location.hostname)
    ) {
      throw error(
        "Open the HTTPS version of this website to sign in.",
        "HTTPS"
      );
    }
    const response = await timedFetch(
      new URL("auth/config", location.href),
      {cache: "no-store"}
    );
    if (!response.ok) {
      throw error(
        "Sign-in is not configured yet. Please contact the website owner.",
        "SETUP"
      );
    }
    Object.assign(CONFIG, await response.json());
    let url;
    try {
      url = new URL(CONFIG.url);
    } catch {}
    const key = CONFIG.publishableKey;
    let publicKey =
      /^sb_publishable_[a-z0-9_-]{15,}$/i.test(key);
    if (key.startsWith("eyJ")) {
      try {
        const payload = key.split(".")[1]
          .replace(/-/g, "+")
          .replace(/_/g, "/");
        publicKey =
          JSON.parse(atob(payload)).role === "anon";
      } catch {
        publicKey = false;
      }
    }
    if (
      !url ||
      url.protocol !== "https:" ||
      !publicKey
    ) {
      throw error(
        "Sign-in is not configured yet. Please contact the website owner.",
        "SETUP"
      );
    }
  }
  function loadSDK() {
    if (window.supabase?.createClient) {
      return Promise.resolve();
    }
    return new Promise((resolve, reject) => {
      const script = document.createElement("script");
      const timer = setTimeout(() => {
        reject(error(
          "Sign-in could not load. Check your internet connection.",
          "NETWORK"
        ));
      }, 12000);
      script.src =
        "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2";
      script.async = true;
      script.onload = () => {
        clearTimeout(timer);
        if (window.supabase?.createClient) {
          resolve();
        } else {
          reject(error(
            "Sign-in could not load.",
            "NETWORK"
          ));
        }
      };
      script.onerror = () => {
        clearTimeout(timer);
        reject(error(
          "Sign-in could not load. Check your internet connection.",
          "NETWORK"
        ));
      };
      document.head.append(script);
    });
  }
  function getClient() {
    if (!clientPromise) {
      clientPromise = (async () => {
        await validateConfig();
        checkStorage(remember);
        await loadSDK();
        client = window.supabase.createClient(
          CONFIG.url,
          CONFIG.publishableKey,
          {
            auth: {
              storage: authStorage,
              storageKey,
              persistSession: true,
              autoRefreshToken: true,
              detectSessionInUrl: false,
              flowType: "pkce"
            },
            global: {
              fetch: timedFetch
            }
          }
        );
        client.auth.onAuthStateChange((event, session) => {
          if (
            event === "PASSWORD_RECOVERY" &&
            session?.user
          ) {
            recovery = true;
          }
          if (booting || operation) return;
          setTimeout(() => {
            if (!operation) {
              refresh().catch(handleFailure);
            }
          }, 0);
        });
        return client;
      })();
    }
    return clientPromise;
  }
  function legacyProfile(email) {
    try {
      const saved = JSON.parse(
        read("localStorage", "bscpeSavedProfiles") ||
        "{}"
      );
      const entry = saved[emailOf(email)];
      if (entry && nameOf(entry.name)) {
        return {
          display_name: nameOf(entry.name),
          avatar_data: avatarOf(entry.avatar)
        };
      }
    } catch {}
    if (
      emailOf(
        read("localStorage", "userEmail") ||
        read("sessionStorage", "userEmail")
      ) === emailOf(email)
    ) {
      return {
        display_name: nameOf(
          read("localStorage", "userName") ||
          read("sessionStorage", "userName")
        ),
        avatar_data: avatarOf(
          read("localStorage", "userAvatar") ||
          read("sessionStorage", "userAvatar")
        )
      };
    }
    return null;
  }
  async function fetchProfile(account) {
    let result = await client
      .from("bscpe_profiles")
      .select("id,display_name,avatar_data")
      .eq("id", account.id)
      .maybeSingle();
    if (result.error) throw result.error;
    if (result.data) return result.data;
    const previous = legacyProfile(account.email);
    const displayName =
      previous?.display_name ||
      nameOf(account.user_metadata?.display_name) ||
      nameOf(account.user_metadata?.full_name) ||
      nameOf(account.user_metadata?.name) ||
      nameOf(account.email?.split("@")[0]) ||
      "Student";
    result = await client
      .from("bscpe_profiles")
      .insert({
        id: account.id,
        display_name: displayName,
        avatar_data: previous?.avatar_data || ""
      })
      .select("id,display_name,avatar_data")
      .single();
    if (result.error?.code === "23505") {
      result = await client
        .from("bscpe_profiles")
        .select("id,display_name,avatar_data")
        .eq("id", account.id)
        .single();
    }
    if (result.error) throw result.error;
    return result.data;
  }
  function refresh() {
    if (refreshTask) return refreshTask;
    refreshTask = (async () => {
      await getClient();
      const version = ++revision;
      const result = await client.auth.getUser();
      if (version !== revision) return {...status};
      if (result.error || !result.data?.user) {
        if (
          result.error &&
          ![
            "AuthSessionMissingError",
            "AuthApiError"
          ].includes(result.error.name)
        ) {
          throw result.error;
        }
        user = profile = null;
        approved = false;
        clearMirrors();
        setStatus(
          "signed_out",
          "Sign in to open the hub."
        );
        route();
        return {...status};
      }
      const account = result.data.user;
      const membership = await client.rpc(
        "bscpe_is_allowed"
      );
      if (membership.error) throw membership.error;
      if (version !== revision) return {...status};
      user = account;
      approved = false;
      if (membership.data !== true) {
        profile = null;
        clearMirrors();
        setStatus(
          "pending",
          account.email_confirmed_at
            ? "You are signed in, but access could not be completed. Try again or contact support."
            : "Confirm your email before entering the hub."
        );
        route();
        return {...status};
      }
      const record = await fetchProfile(account);
      if (version !== revision) return {...status};
      const session = await client.auth.getSession();
      if (
        session.error ||
        !session.data?.session?.access_token
      ) {
        throw error("Sign in again to continue.");
      }
      const serverSession = await timedFetch(
        new URL("auth/session", location.href),
        {
          method: "POST",
          credentials: "same-origin",
          cache: "no-store",
          headers: {
            Authorization:
              `Bearer ${session.data.session.access_token}`,
            "X-BSCPE-Remember": String(remember)
          }
        }
      );
      if (!serverSession.ok) {
        throw error(
          "Your sign-in could not be verified. Please try again."
        );
      }
      if (version !== revision) return {...status};
      profile = {
        id: account.id,
        display_name: nameOf(record.display_name),
        avatar_data: avatarOf(record.avatar_data)
      };
      approved = true;
      saveEmail(account.email);
      syncMirrors();
      setStatus(
        "approved",
        "Your account is ready."
      );
      route();
      return {...status};
    })().finally(() => {
      refreshTask = null;
    });
    return refreshTask;
  }
  function handleFailure(cause) {
    const message = [
      "SETUP",
      "FILE_MODE",
      "HTTPS",
      "STORAGE",
      "NETWORK",
      "INPUT"
    ].includes(cause?.code)
      ? cause.message
      : "Sign-in is temporarily unavailable. Please try again or contact the website owner.";
    setStatus("error", message);
    if (protectedPage) {
      root.classList.remove("bscpe-auth-pending", "auth-checking");
      notify(message);
    }
  }
  async function run(task) {
    await ready;
    const auth = await getClient();
    operation++;
    try {
      return await task(auth);
    } finally {
      operation--;
    }
  }
  function checkEmail(value) {
    const email = emailOf(value);
    if (!validEmail(email)) {
      throw error(
        "Enter a valid email address.",
        "INPUT"
      );
    }
    return email;
  }
  const API = {
    get state() {
      return {...status};
    },
    get account() {
      return user
        ? {
            id: user.id,
            email: user.email,
            email_confirmed_at:
              user.email_confirmed_at
          }
        : null;
    },
    get needsPasswordReset() {
      return recovery;
    },
    get rememberMe() {
      return rememberChoice;
    },
    get rememberedEmail() {
      return rememberedEmail();
    },
    setRemember,
    refresh,
    async login(email, password, persist) {
      return run(async auth => {
        selectStorage(persist);
        const result =
          await auth.auth.signInWithPassword({
            email: checkEmail(email),
            password
          });
        if (result.error) throw result.error;
        return refresh();
      });
    },
    async register(name, email, password, persist) {
      return run(async auth => {
        const displayName = nameOf(name);
        if (!displayName) {
          throw error(
            "Enter your display name.",
            "INPUT"
          );
        }
        if (password.length < 6) {
          throw error(
            "Use a password with at least 6 characters.",
            "INPUT"
          );
        }
        selectStorage(persist);
        const result = await auth.auth.signUp({
          email: checkEmail(email),
          password,
          options: {
            data: {
              display_name: displayName
            },
            emailRedirectTo: callbackURL()
          }
        });
        if (result.error) throw result.error;
        if (result.data.session) {
          await refresh();
        }
        saveEmail(email);
        return {
          confirmationRequired:
            !result.data.session
        };
      });
    },
    async social(provider, persist) {
      if (!providers.has(provider)) {
        throw error(
          "Unknown sign-in provider.",
          "INPUT"
        );
      }
      return run(async auth => {
        selectStorage(persist);
        const result =
          await auth.auth.signInWithOAuth({
            provider,
            options: {
              redirectTo: callbackURL(),
              skipBrowserRedirect: true
            }
          });
        if (result.error) throw result.error;
        if (
          !result.data?.url ||
          new URL(result.data.url).origin !==
            new URL(CONFIG.url).origin
        ) {
          throw error(
            "The sign-in provider could not be opened."
          );
        }
        location.assign(result.data.url);
      });
    },
    async sendCode(email, persist) {
      return run(async auth => {
        selectStorage(persist);
        const result =
          await auth.auth.signInWithOtp({
            email: checkEmail(email),
            options: {
              shouldCreateUser: false
            }
          });
        if (result.error) throw result.error;
      });
    },
    async verifyCode(email, token) {
      if (!/^[0-9]{6,10}$/.test(token)) {
        throw error(
          "Enter the code from your email.",
          "INPUT"
        );
      }
      return run(async auth => {
        const result = await auth.auth.verifyOtp({
          email: checkEmail(email),
          token,
          type: "email"
        });
        if (result.error) throw result.error;
        return refresh();
      });
    },
    async resetPassword(email) {
      return run(async auth => {
        const result =
          await auth.auth.resetPasswordForEmail(
            checkEmail(email),
            {
              redirectTo: callbackURL(true)
            }
          );
        if (result.error) throw result.error;
      });
    },
    async updatePassword(password) {
      if (password.length < 6) {
        throw error(
          "Use a password with at least 6 characters.",
          "INPUT"
        );
      }
      return run(async auth => {
        const result = await auth.auth.updateUser({
          password
        });
        if (result.error) throw result.error;
        recovery = false;
        return refresh();
      });
    },
    async logout() {
      return run(async auth => {
        const cleared = await timedFetch(
          new URL("auth/session", location.href),
          {
            method: "DELETE",
            credentials: "same-origin"
          }
        );
        if (!cleared.ok) {
          throw error(
            "Sign-out could not be completed. Please try again."
          );
        }
        try {
          await auth.auth.signOut({
            scope: "local"
          });
        } catch {}
        clearAuthStorage();
        revision++;
        user = profile = null;
        approved = recovery = false;
        clearMirrors();
        write(
          "localStorage",
          logoutKey,
          `${Date.now()}:${Math.random()}`
        );
        setStatus(
          "signed_out",
          "You have signed out."
        );
        go("login.html");
      });
    }
  };
  window.BSCPEAuth = API;
  window.BSCPELocal = {
    go,
    linkTo: target =>
      new URL(target, location.href).href
  };
  window.addEventListener("storage", event => {
    if (
      event.key === rememberKey ||
      event.key === null
    ) {
      rememberChoice =
        read("localStorage", rememberKey) === "true";
      emitRemember();
    }
    if (
      (event.key === logoutKey && event.newValue) ||
      event.key === null
    ) {
      revision++;
      clearAuthStorage();
      user = profile = null;
      approved = recovery = false;
      clearMirrors();
      setStatus(
        "signed_out",
        "You have signed out."
      );
      if (protectedPage) {
        go("login.html");
      }
    }
  });
  /* PROFILE EDITING */
  function notify(message) {
    const toast = $("toast");
    if (!toast) return;
    clearTimeout(toastTimer);
    toast.textContent = message;
    toast.hidden = false;
    toastTimer = setTimeout(() => {
      toast.hidden = true;
    }, 4000);
  }
  async function updateProfile(changes) {
    await ready;
    if (!approved || !user || !profile) {
      throw error(
        "Sign in before editing your profile."
      );
    }
    const id = user.id;
    const result = await client
      .from("bscpe_profiles")
      .update(changes)
      .eq("id", id)
      .select("id,display_name,avatar_data")
      .single();
    if (result.error) throw result.error;
    if (user?.id !== id || !approved) return;
    profile = {
      ...profile,
      ...result.data
    };
    $("cancelEditBtn")?.click();
    syncMirrors();
    notify(
      "Your profile has been saved to your account."
    );
  }
  function imageData(file) {
    return new Promise((resolve, reject) => {
      if (
        !/^image\/(jpeg|png|webp|gif)$/i.test(file.type) ||
        file.size > 5 * 1024 * 1024
      ) {
        reject(error(
          "Choose a JPG, PNG, WebP, or GIF smaller than 5 MB.",
          "INPUT"
        ));
        return;
      }
      const image = new Image();
      const url = URL.createObjectURL(file);
      image.onload = () => {
        URL.revokeObjectURL(url);
        try {
          const canvas =
            document.createElement("canvas");
          canvas.width = canvas.height = 256;
          const context = canvas.getContext("2d");
          const size = Math.min(
            image.naturalWidth,
            image.naturalHeight
          );
          context.fillStyle = "#111816";
          context.fillRect(0, 0, 256, 256);
          context.drawImage(
            image,
            (image.naturalWidth - size) / 2,
            (image.naturalHeight - size) / 2,
            size,
            size,
            0,
            0,
            256,
            256
          );
          resolve(
            canvas.toDataURL("image/jpeg", .85)
          );
        } catch {
          reject(error(
            "This image could not be processed.",
            "INPUT"
          ));
        }
      };
      image.onerror = () => {
        URL.revokeObjectURL(url);
        reject(error(
          "This image could not be opened.",
          "INPUT"
        ));
      };
      image.src = url;
    });
  }
  document.addEventListener("submit", event => {
    if (
      event.target.id !== "loginForm" ||
      loginPage
    ) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    go("login.html");
  }, true);
  document.addEventListener("click", event => {
    const target = event.target.closest?.(
      "#logoutMenuBtn,#modalEditSaveBtn"
    );
    if (!target) return;
    if (
      target.id === "modalEditSaveBtn" &&
      $("profileModalNameInput")?.hidden
    ) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (target.disabled) return;
    const task = target.id === "logoutMenuBtn"
      ? API.logout
      : async () => {
          const name = nameOf(
            $("profileModalNameInput")?.value
          );
          if (!name) {
            throw error(
              "Your name cannot be empty.",
              "INPUT"
            );
          }
          await updateProfile({
            display_name: name
          });
        };
    target.disabled = true;
    task().catch(cause => {
      const message = cause.code === "INPUT"
        ? cause.message
        : "The change could not be completed. Please try again.";
      if ($("profileError")) {
        $("profileError").textContent = message;
      }
      notify(message);
    }).finally(() => {
      target.disabled = false;
    });
  }, true);
  document.addEventListener("change", event => {
    if (
      event.target.id !== "profileImageInput"
    ) return;
    event.stopImmediatePropagation();
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const id = user?.id;
    imageData(file).then(data => {
      if (!id || user?.id !== id || !approved) {
        throw error(
          "Sign in again before changing your picture."
        );
      }
      return updateProfile({
        avatar_data: data
      });
    }).catch(cause => {
      if ($("profileError")) {
        $("profileError").textContent =
          cause.code === "INPUT"
            ? cause.message
            : "Your picture could not be saved. Please try again.";
      }
    });
  }, true);
  /* STARTUP */
  const ready = domReady.then(async () => {
    try {
      await getClient();
      if (callbackError) {
        throw error(
          "Sign-in was cancelled or could not be completed.",
          "INPUT"
        );
      }
      if (callbackCode) {
        const result =
          await client.auth.exchangeCodeForSession(
            callbackCode
          );
        if (result.error) throw result.error;
        if (
          recoveryCallback &&
          result.data?.session?.user
        ) {
          recovery = true;
        }
      }
      cleanCallback();
      const note = document.querySelector(
        "#profileModal .modal-note"
      );
      if (note) {
        note.textContent =
          "Your display name and picture are saved to your account. Click your picture to change it.";
      }
      return await refresh();
    } catch (cause) {
      cleanCallback();
      handleFailure(cause);
      return {...status};
    } finally {
      booting = false;
    }
  });
  API.ready = ready;

  // Refresh the server-side HttpOnly session cookie BEFORE opening another
  // protected page. Otherwise an expired cookie can make the server redirect
  // to login before the next page's Supabase client has a chance to refresh it.
  document.addEventListener("click", event => {
    const anchor = event.target.closest?.("a[href]");
    if (
      !anchor ||
      loginPage ||
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey || event.ctrlKey || event.shiftKey || event.altKey ||
      anchor.hasAttribute("download") ||
      (anchor.target && anchor.target.toLowerCase() !== "_self")
    ) return;

    let destination;
    try {
      destination = new URL(anchor.href, location.href);
    } catch {
      return;
    }
    const filename = destination.pathname.split("/").pop().toLowerCase();
    if (
      destination.origin !== location.origin ||
      !protectedPages.has(filename) ||
      (destination.pathname === location.pathname &&
       destination.search === location.search)
    ) return;

    event.preventDefault();
    pendingNavigationTarget = destination.href;
    queuedProtectedDestination = destination.href;
    if (protectedNavigationTask) return;

    protectedNavigationTask = (async () => {
      try {
        await ready;
        const current = await refresh();
        const target = queuedProtectedDestination;
        if (!target) return;
        if (!approved || current.state !== "approved") {
          go(loginTargetFor(target));
          return;
        }
        // refresh() has already sent the latest access token to /auth/session.
        // The updated HttpOnly cookie is now available for the destination request.
        location.assign(target);
      } catch (cause) {
        handleFailure(cause);
      } finally {
        protectedNavigationTask = null;
        queuedProtectedDestination = null;
        pendingNavigationTarget = null;
      }
    })();
  }, true);

  window.addEventListener("pageshow", event => {
    if (event.persisted) {
      if (protectedPage) {
        root.classList.add("bscpe-auth-pending");
      }
      ready
        .then(() => refresh())
        .catch(handleFailure);
    }
  });
})();
