/* BSCPE HUB — Shared navigation. Keep on the same origin as the website. */

(() => {
  'use strict';

  const $ = id => document.getElementById(id);

  const musicFramePages = new Set([
    'index.html', 'about.html', 'color.html', 'flappybird.html', 'quiz.html',
    'midterm.html', 'food.html', 'codeplay.html', 'spotify.html', 'ai-assistant.html'
  ]);
  const isPersistentMusicFrame = window.top !== window &&
    new URLSearchParams(location.search).get('musicFrame') === '1';

  if (isPersistentMusicFrame) {
    document.addEventListener('click', event => {
      if (event.defaultPrevented || event.button !== 0 ||
          event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element
        ? event.target.closest('a[href]')
        : null;
      if (!link || link.hasAttribute('download') ||
          (link.target && link.target !== '_self')) return;
      const url = new URL(link.href, location.href);
      const page = url.pathname.split('/').pop().toLowerCase();
      if (url.origin !== location.origin || !musicFramePages.has(page)) return;
      const current = new URL(location.href);
      if (url.pathname === current.pathname && url.search === current.search) return;
      event.preventDefault();
      window.top.postMessage({type:'bscpe-music-route', href:url.href}, location.origin);
    }, true);
  }

  const storage = {
    get(k) { try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch {} },
    remove(k) { try { localStorage.removeItem(k); } catch {} }
  };

  function activeLinks() {
    const current = location.pathname.split('/').pop() || 'index.html';

    document.querySelectorAll('#shared-navigation a.nav-link').forEach(a => {
      const page = new URL(a.getAttribute('href'), document.baseURI).pathname.split('/').pop();
      if (page === current) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });

    document.querySelectorAll('#shared-navigation a[href="index.html#overview"]').forEach(a => {
      a.setAttribute('href', 'index.html#overview');
    });

    if (current !== 'index.html') {
      document.querySelectorAll('#shared-navigation a[href="#overview"]').forEach(a => {
        a.setAttribute('href', 'index.html#overview');
      });
    }
  }

  function initIndependentNavigation() {
    const menu = $('mobileMenu');
    const burger = $('hamburger');
    const profileMenu = $('profileMenu');
    const profileBtn = $('profileTrigger');
    const modal = $('profileModal');

    const closeProfile = () => {
      profileMenu.hidden = true;
      profileBtn.setAttribute('aria-expanded', 'false');
    };

    const closeMobile = () => {
      menu.hidden = true;
      burger.textContent = '☰';
      burger.setAttribute('aria-expanded', 'false');
      document.body.style.overflow = '';
    };

    burger.addEventListener('click', () => {
      closeProfile();
      const show = menu.hidden;
      menu.hidden = !show;
      burger.textContent = show ? '×' : '☰';
      burger.setAttribute('aria-expanded', String(show));
      document.body.style.overflow = show ? 'hidden' : '';
    });

    menu.querySelectorAll('a').forEach(a => a.addEventListener('click', closeMobile));

    profileBtn.addEventListener('click', () => {
      closeMobile();
      const show = profileMenu.hidden;
      profileMenu.hidden = !show;
      profileBtn.setAttribute('aria-expanded', String(show));
    });

    document.addEventListener('pointerdown', e => {
      if (!e.target.closest('.profile-menu')) closeProfile();
    });

    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') {
        closeProfile();
        closeMobile();
        if (modal.open) modal.close();
      }
    });

    const themeButton = $('themeToggle');
    let themeTransitionTimer;
    const withThemeTransition = update => {
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        update();
        return;
      }

      const currentPage = location.pathname.split('/').pop().toLowerCase();
      if (currentPage === 'spotify.html' &&
          typeof document.startViewTransition === 'function') {
        document.startViewTransition(update);
        return;
      }

      const root = document.documentElement;
      root.classList.add('theme-transitioning');
      update();
      window.clearTimeout(themeTransitionTimer);
      themeTransitionTimer = window.setTimeout(() => {
        root.classList.remove('theme-transitioning');
      }, 240);
    };

    const setTheme = mode => {
      document.documentElement.dataset.theme = mode;
      themeButton.textContent = mode === 'dark' ? '☼' : '☾';
      themeButton.setAttribute('aria-label', 'Switch to ' + (mode === 'dark' ? 'light' : 'dark') + ' theme');
      themeButton.setAttribute('aria-pressed', String(mode === 'light'));
    };

    setTheme(storage.get('bscpeTheme') === 'light' ? 'light' : 'dark');

    themeButton.addEventListener('click', () => {
      const next = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
      withThemeTransition(() => {
        setTheme(next);
        storage.set('bscpeTheme', next);
      });
    });

    const colorBtn = $('colorMenuBtn');
    const palette = $('colorPalettePanel');

    const paint = value => {
      const name = ['ocean', 'amethyst', 'black'].includes(value) ? value : 'default';
      if (name === 'default') delete document.documentElement.dataset.palette;
      else document.documentElement.dataset.palette = name;
      storage.set('bscpePalette', name);
      palette.querySelectorAll('[data-palette]').forEach(button => {
        button.setAttribute('aria-pressed', String(button.dataset.palette === name));
      });
    };

    paint(storage.get('bscpePalette'));

    colorBtn.addEventListener('click', () => {
      palette.hidden = !palette.hidden;
      colorBtn.setAttribute('aria-expanded', String(!palette.hidden));
    });

    palette.addEventListener('click', e => {
      const button = e.target.closest('[data-palette]');
      if (!button) return;
      paint(button.dataset.palette);
      palette.hidden = true;
      colorBtn.setAttribute('aria-expanded', 'false');
    });

    const safeAvatar = value => /^data:image\/(?:png|jpeg|gif|webp);base64,/i.test(value || '') ? value : '';
    let verified = null;

    try {
      const session = $('bscpe-server-session');
      const info = JSON.parse(session?.textContent || 'null');
      if (info?.verified) verified = info.user || {};
    } catch {}

    let loggedIn = Boolean(verified) || storage.get('isLoggedIn') === 'true';
    let name = verified?.display_name || storage.get('userName') || 'Guest User';
    let avatar = safeAvatar(storage.get('userAvatar'));

    const render = () => {
      $('navProfileName').textContent = loggedIn ? name : 'Guest User';
      $('profileModalNameDisplay').textContent = loggedIn ? name : 'Guest User';
      $('profileModalNameInput').value = name;
      $('loginMenuBtn').hidden = loggedIn;
      $('logoutMenuBtn').hidden = !loggedIn;

      for (const id of ['navAvatarContainer', 'avatarContent']) {
        const box = $(id);
        box.replaceChildren();

        if (loggedIn && avatar) {
          const img = new Image();
          img.src = avatar;
          img.alt = 'Your profile picture';
          box.append(img);
        } else {
          const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
          const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
          use.setAttribute('href', '#person');
          svg.setAttribute('aria-hidden', 'true');
          svg.append(use);
          box.append(svg);
        }
      }
    };

    const resetEdit = () => {
      $('profileModalNameInput').hidden = true;
      $('editNameLabel').hidden = true;
      $('cancelEditBtn').hidden = true;
      $('modalEditSaveBtn').textContent = 'Edit name';
      $('profileError').textContent = '';
    };

    $('loginMenuBtn').addEventListener('click', () => location.assign('login.html'));

    $('openProfileModalBtn').addEventListener('click', () => {
      closeProfile();
      if (!loggedIn) {
        location.assign('login.html');
        return;
      }
      resetEdit();
      render();
      modal.showModal();
    });

    $('logoutMenuBtn').addEventListener('click', () => {
      ['isLoggedIn', 'userName', 'userEmail', 'userAvatar', 'bscpeRememberSession'].forEach(storage.remove);
      location.replace('login.html');
    });

    $('printPageBtn').addEventListener('click', () => {
      closeProfile();
      window.print();
    });

    modal.querySelector('[data-close]').addEventListener('click', () => modal.close());
    modal.addEventListener('click', e => { if (e.target === modal) modal.close(); });
    modal.addEventListener('close', resetEdit);

    $('modalEditSaveBtn').addEventListener('click', () => {
      const field = $('profileModalNameInput');

      if (field.hidden) {
        field.hidden = false;
        $('editNameLabel').hidden = false;
        $('cancelEditBtn').hidden = false;
        $('modalEditSaveBtn').textContent = 'Save name';
        field.focus();
        return;
      }

      const next = field.value.trim();
      if (!next) {
        $('profileError').textContent = 'Your name cannot be empty';
        return;
      }

      name = next;
      storage.set('userName', next);
      resetEdit();
      render();
    });

    $('cancelEditBtn').addEventListener('click', resetEdit);
    $('profileAvatarBtn').addEventListener('click', () => { if (loggedIn) $('profileImageInput').click(); });

    $('profileImageInput').addEventListener('change', e => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file || !loggedIn) return;

      if (!/^image\/(?:png|jpeg|webp|gif)$/i.test(file.type) || file.size > 5 * 1024 * 1024) {
        $('profileError').textContent = 'Choose JPG, PNG, WebP, or GIF under 5 MB.';
        return;
      }

      const url = URL.createObjectURL(file);
      const img = new Image();

      img.onload = () => {
        URL.revokeObjectURL(url);
        const size = Math.min(img.naturalWidth, img.naturalHeight);
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 256;
        const context = canvas.getContext('2d');
        context.drawImage(img, (img.naturalWidth - size) / 2, (img.naturalHeight - size) / 2, size, size, 0, 0, 256, 256);
        avatar = canvas.toDataURL('image/jpeg', 0.85);
        storage.set('userAvatar', avatar);
        render();
      };

      img.onerror = () => URL.revokeObjectURL(url);
      img.src = url;
    });

    window.addEventListener('storage', e => {
      if (e.key === 'bscpeTheme' || e.key === null) {
        const next = storage.get('bscpeTheme') === 'light' ? 'light' : 'dark';
        if (document.documentElement.dataset.theme !== next) {
          withThemeTransition(() => setTheme(next));
        }
      }
      if (e.key === 'bscpePalette' || e.key === null) paint(storage.get('bscpePalette'));

      if (e.key === null || ['isLoggedIn', 'userName', 'userAvatar'].includes(e.key)) {
        loggedIn = storage.get('isLoggedIn') === 'true';
        name = storage.get('userName') || 'Guest User';
        avatar = safeAvatar(storage.get('userAvatar'));
        render();
      }
    });

    render();

    // Shared sidebar collapse state and reliable expanded-brand spacing.
    const sidebar = $('desktopSidebar');
    const collapse = $('sidebarCollapseBtn');
    let collapsed = storage.get('bscpeSidebarCollapsed') === 'true';

    const applyBrandTopSpacing = () => {
      const expandedDesktop = window.matchMedia('(min-width: 1101px)').matches && !collapsed;
      document.body.classList.toggle('bscpe-sidebar-brand-spaced', expandedDesktop);
    };

    const applyCollapse = () => {
      document.body.classList.toggle('sidebar-is-collapsed', collapsed);
      collapse.setAttribute('aria-expanded', String(!collapsed));

      const text = collapsed ? 'Expand sidebar' : 'Collapse sidebar';
      collapse.setAttribute('title', text);
      collapse.setAttribute('aria-label', text);
      collapse.querySelector('svg').innerHTML = collapsed
        ? '<path d="m10 6 6 6-6 6"/>'
        : '<path d="m14 6-6 6 6 6"/>';

      // The class moves the actual logo/name and expand button down 16px.
      // It is active only on desktop while the sidebar is expanded.
      applyBrandTopSpacing();
    };

    collapse.addEventListener('click', () => {
      collapsed = !collapsed;
      storage.set('bscpeSidebarCollapsed', String(collapsed));
      applyCollapse();
    });

    applyCollapse();
    window.addEventListener('resize', applyBrandTopSpacing, { passive: true });

    const tip = document.createElement('div');
    tip.className = 'sidebar-hover-label';
    tip.setAttribute('role', 'tooltip');
    tip.setAttribute('aria-hidden', 'true');
    document.body.append(tip);

    const hide = () => {
      tip.classList.remove('is-visible');
      tip.setAttribute('aria-hidden', 'true');
    };

    for (const link of sidebar.querySelectorAll('a.nav-link')) {
      const label = link.querySelector('.sidebar-link-text')?.textContent?.trim() || link.getAttribute('title') || '';
      link.setAttribute('aria-label', label);
      link.removeAttribute('title');

      link.addEventListener('mouseenter', () => {
        if (!collapsed || matchMedia('(max-width:1100px)').matches) return;
        const rect = link.getBoundingClientRect();
        const sideRect = sidebar.getBoundingClientRect();
        tip.textContent = label;
        tip.style.left = sideRect.right + 11 + 'px';
        tip.style.top = rect.top + rect.height / 2 + 'px';
        tip.classList.add('is-visible');
        tip.setAttribute('aria-hidden', 'false');
      });

      link.addEventListener('mouseleave', hide);
      link.addEventListener('blur', hide);
    }

    window.addEventListener('scroll', hide, { passive: true });

    const links = [
      ['Home', 'index.html', 'Page'],
      ['Portfolio', 'about.html', 'Page'],
      ['Color Game', 'color.html', 'Game'],
      ['Flappy Bird', 'flappybird.html', 'Game'],
      ['Web Quiz', 'quiz.html', 'Exam'],
      ['Student Form', 'midterm.html', 'Exam'],
      ['Canteen', 'food.html', 'Page'],
      ['CodePlay', 'codeplay.html', 'Editor'],
      ['Music', 'spotify.html', 'Player'],
      ['Idea Wall', 'index.html#ideaWall', 'Community'],
      ['Projects', 'index.html#work', 'Section'],
      ['About', 'index.html#learn', 'Section']
    ];

    const search = $('hubSearchInput');
    const results = $('hubSearchResults');
    const closeSearch = () => {
      results.hidden = true;
      search.setAttribute('aria-expanded', 'false');
    };

    function matches() {
      const query = search.value.trim().toLowerCase();
      return (query ? links.filter(row => row.join(' ').toLowerCase().includes(query)) : links.slice(0, 6)).slice(0, 8);
    }

    function draw() {
      results.replaceChildren();

      for (const [title, href, type] of matches()) {
        const button = document.createElement('button');
        button.type = 'button';
        button.setAttribute('role', 'option');
        const label = document.createElement('span');
        label.textContent = title;
        const small = document.createElement('small');
        small.textContent = type;
        button.append(label, small);
        button.addEventListener('click', () => {
          closeSearch();
          location.assign(href);
        });
        results.append(button);
      }

      if (!results.children.length) {
        const div = document.createElement('div');
        div.className = 'search-empty';
        div.textContent = 'No matching pages';
        results.append(div);
      }

      results.hidden = false;
      search.setAttribute('aria-expanded', 'true');
    }

    search.addEventListener('focus', draw);
    search.addEventListener('input', draw);
    search.addEventListener('keydown', e => {
      if (e.key === 'Escape') {
        closeSearch();
        search.blur();
      }
      if (e.key === 'ArrowDown' && !results.hidden) {
        e.preventDefault();
        results.querySelector('button')?.focus();
      }
    });

    $('hubSearchForm').addEventListener('submit', e => {
      e.preventDefault();
      const row = matches()[0];
      if (row) {
        closeSearch();
        location.assign(row[1]);
      }
    });

    document.addEventListener('pointerdown', e => {
      if (!e.target.closest('#hubSearch')) closeSearch();
    });

    document.addEventListener('keydown', e => {
      if (e.key === '/' && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName) && !e.ctrlKey && !e.altKey && !e.metaKey) {
        e.preventDefault();
        search.focus();
      }
    });
  }

  window.BSCPE_NAV_READY = (async () => {
    const target = $('shared-navigation');
    if (!target) throw Error('Missing #shared-navigation container.');

    // Load navigation.html first. The built-in fallback keeps navigation usable
    // when navigation.html cannot be fetched by the local server.
    let content = '';

    try {
      const response = await fetch('navigation.html?v=3', {
        credentials: 'same-origin',
        cache: 'no-cache'
      });

      if (response.ok) {
        const fetched = await response.text();
        if (new DOMParser().parseFromString(fetched, 'text/html').querySelector('#header')) {
          content = fetched;
        }
      }
    } catch (error) {
      console.warn('[BSCPE Navigation] Using local navigation fallback', error);
    }

    if (!content) {
      // Keep the full local fallback so navigation still works if the server
      // cannot fetch navigation.html.
      content = `<header class="top-header" id="header">
  <div class="wrap header-inner">
    <a href="index.html" class="brand" aria-label="BSCPE Hub home">
      <span class="brand-mark">
        <span aria-hidden="true">&lt;/&gt;</span>
        <img src="image/ccte logo.jpg" alt="" data-fallback>
      </span>
      <span>BSCPE HUB<span class="accent">.</span></span>
    </a>

    <div class="header-tools">
      <div class="hub-search" id="hubSearch">
        <form id="hubSearchForm" role="search" autocomplete="off">
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m16.2 16.2 4.2 4.2"/></svg>
          <label class="sr-only" for="hubSearchInput">Search BSCPE Hub</label>
          <input id="hubSearchInput" type="search" placeholder="Search Hub..." aria-controls="hubSearchResults" aria-expanded="false" maxlength="80" />
          <kbd class="search-key">/</kbd>
        </form>
        <div class="hub-search-results" id="hubSearchResults" hidden role="listbox" aria-label="Search suggestions"></div>
      </div>
      <button class="icon-btn" id="themeToggle" type="button" aria-label="Switch to light theme" aria-pressed="false">☼</button>

      <div class="profile-menu">
        <button class="icon-btn" id="profileTrigger" type="button" aria-label="Open profile menu" aria-expanded="false" aria-controls="profileMenu">
          <span class="avatar-small" id="navAvatarContainer"><svg aria-hidden="true"><use href="#person"/></svg></span>
        </button>

        <div class="dropdown-content" id="profileMenu" hidden>
          <p class="menu-name" id="navProfileName">Guest User</p>
          <button id="loginMenuBtn" type="button">Login</button>
          <button id="openProfileModalBtn" type="button">View / Edit Profile</button>
          <button id="colorMenuBtn" type="button" aria-expanded="false" aria-controls="colorPalettePanel">Change colors <span aria-hidden="true" class="palette-arrow">▾</span></button>
          <div class="color-palette-panel" id="colorPalettePanel" hidden>
            <span class="palette-caption">Website color combinations</span>
            <button type="button" data-palette="default"><span class="palette-dots"><i style="--swatch:#070909"></i><i style="--swatch:#19221f"></i><i style="--swatch:#65efda"></i></span>Default — Forest Mint</button>
            <button type="button" data-palette="ocean"><span class="palette-dots"><i style="--swatch:#0a1524"></i><i style="--swatch:#17293f"></i><i style="--swatch:#68c9e8"></i></span>Ocean Blue</button>
            <button type="button" data-palette="amethyst"><span class="palette-dots"><i style="--swatch:#171420"></i><i style="--swatch:#292335"></i><i style="--swatch:#c2a1f2"></i></span>Amethyst Slate</button>
            <button type="button" data-palette="black"><span class="palette-dots"><i style="--swatch:#050505"></i><i style="--swatch:#181818"></i><i style="--swatch:#f8f8f8"></i></span>Carbon Black</button>
          </div>
          <a href="#overview">Activity guide</a>
          <button id="printPageBtn" type="button">Print this page</button>
          <button id="logoutMenuBtn" type="button" hidden>Log out</button>
        </div>
      </div>

      <button class="icon-btn" id="hamburger" type="button" aria-label="Open navigation" aria-expanded="false" aria-controls="mobileMenu">☰</button>
    </div>
  </div>
</header>

<aside class="desktop-sidebar" id="desktopSidebar" aria-label="BSCPE Hub navigation">
  <div class="sidebar-brand-area">
    <a href="index.html" class="sidebar-brand" title="BSCPE Hub Home" aria-label="BSCPE Hub Home">
      <img src="image/ccte logo.jpg" alt="CCTE logo" onerror="this.style.display='none'">
      <span class="sidebar-brand-name">BSCPE HUB<span class="accent">.</span></span>
    </a>
    <button class="sidebar-collapse-btn" id="sidebarCollapseBtn" type="button" title="Collapse sidebar" aria-label="Collapse sidebar" aria-expanded="true" aria-controls="desktopSidebar">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14 6-6 6 6 6"/></svg>
    </button>
  </div>
  <p class="sidebar-intro"><span class="sidebar-heading-dot"></span><span>EXPLORE BSCPE HUB</span></p>
  <nav class="nav-links" aria-label="Main navigation">
    <a class="nav-link" href="index.html" title="Home" aria-current="page"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/></svg><span class="sidebar-link-text">Home</span></a>
    <a class="nav-link" href="about.html" title="Portfolio"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/></svg><span class="sidebar-link-text">Portfolio</span></a>
    <div class="sidebar-nav-title"><span>GAMES</span></div>
    <a class="nav-link" href="color.html" title="Color Game"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><circle cx="7.5" cy="10" r="1"/><circle cx="12" cy="6" r="1"/><circle cx="17" cy="10" r="1"/><path d="M12 21a3 3 0 0 1-2-5c1-1 3-1 4 0"/></svg><span class="sidebar-link-text">Color Game</span></a>
    <a class="nav-link" href="flappybird.html" title="Flappy Bird"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 8c-2-1-4-1-6 0L8 5 6 9l-4 2 4 3v3l6 1c5 0 8-4 8-10Z"/><path d="M16 9h.01M4 11l-2-2"/></svg><span class="sidebar-link-text">Flappy Bird</span></a>
    <div class="sidebar-nav-title"><span>EXAMS</span></div>
    <a class="nav-link" href="quiz.html" title="Web Quiz"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 9h8M8 13h4M8 17h6"/></svg><span class="sidebar-link-text">Web Quiz</span></a>
    <a class="nav-link" href="midterm.html" title="Student Form"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 3h9l5 5v13H5zM14 3v6h5M9 13h6M9 17h6"/></svg><span class="sidebar-link-text">Student Form</span></a>
    <div class="sidebar-nav-title"><span>MORE</span></div>
    <a class="nav-link" href="food.html" title="Canteen"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 3v6a3 3 0 0 0 6 0V3M7 3v18M18 3v18M18 3c-4 3-4 8 0 10h2"/></svg><span class="sidebar-link-text">Canteen</span></a>
    <a class="nav-link" href="codeplay.html" title="CodePlay"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m8 7-5 5 5 5m8-10 5 5-5 5m-3-14-4 18"/></svg><span class="sidebar-link-text">CodePlay</span></a>
    <a class="nav-link" href="spotify.html" title="Music"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18V5l12-2v13M9 9l12-2"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg><span class="sidebar-link-text">Music</span></a>
  </nav>
  <div class="sidebar-bottom">
    <span class="sidebar-bottom-mark">&lt;/&gt;</span>
    <div class="sidebar-bottom-text"><strong>Code. Create. Explore.</strong><small>Lipa City Colleges · CCTE</small></div>
  </div>
</aside>

<nav class="mobile-menu" id="mobileMenu" aria-label="Mobile navigation" hidden>
  <a href="index.html" class="nav-link" aria-current="page">Home</a>
  <a href="about.html" class="nav-link">Portfolio</a>
  <div class="mobile-section-title">GAMES</div>
  <a href="color.html" class="nav-link">Color Game</a>
  <a href="flappybird.html" class="nav-link">Flappy Bird</a>
  <div class="mobile-section-title">EXAMS</div>
  <a href="quiz.html" class="nav-link">Web Quiz</a>
  <a href="midterm.html" class="nav-link">Student Form</a>
  <div class="mobile-section-title">MORE</div>
  <a href="food.html" class="nav-link">Canteen</a>
  <a href="codeplay.html" class="nav-link">CodePlay</a>
  <a href="spotify.html" class="nav-link">Music</a>
  <p class="mono mobile-note">BSCPE Digital Lab · Lipa City Colleges</p>
</nav>

<dialog class="modal" id="profileModal" aria-labelledby="profileModalNameDisplay">
  <button class="icon-btn modal-close" type="button" data-close aria-label="Close profile">×</button>
  <div class="profile-cover"></div>
  <div class="profile-content">
    <button class="avatar-large" id="profileAvatarBtn" type="button" aria-label="Change profile picture">
      <span id="avatarContent"><svg aria-hidden="true"><use href="#person"/></svg></span>
    </button>
    <input type="file" id="profileImageInput" accept="image/jpeg,image/png,image/webp,image/gif" hidden>
    <p class="mono accent">Student profile</p>
    <h2 id="profileModalNameDisplay">Guest User</h2>
    <label for="profileModalNameInput" id="editNameLabel" hidden>Display name</label>
    <input class="field" id="profileModalNameInput" maxlength="80" autocomplete="name" hidden>
    <p class="muted">Lipa City Colleges</p>
    <p class="modal-note">Click your picture to change it. Your profile is saved in this browser and shared with the About page.</p>
    <p class="form-error" id="profileError" role="status"></p>
    <div class="profile-actions">
      <button class="btn btn-solid" id="modalEditSaveBtn" type="button">Edit name</button>
      <button class="btn" id="cancelEditBtn" type="button" hidden>Cancel</button>
    </div>
  </div>
</dialog>
<p class="toast" id="toast" role="status" hidden></p>
`;
    }

    target.innerHTML = content;
    activeLinks();

    if (!document.body.hasAttribute('data-bscpe-nav-managed')) {
      initIndependentNavigation();
    }

    return true;
  })();

  window.BSCPE_NAV_READY.catch(error => {
    const target = $('shared-navigation');
    if (target) {
      target.textContent = 'Navigation could not load: ' + error.message;
      target.className = 'nav-load-error';
    }
    console.error('[BSCPE Navigation]', error);
  });
})();
