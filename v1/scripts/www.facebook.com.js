// Customizations injected into www.facebook.com: move the top tabs to the app's native tab bar (Home opening Feeds with the Friends filter; no Friends, Reels or Marketplace; your profile added), and hide the header row, Feeds' other filters and the Open app bar.
(function () {
  // Elements are found by marks that don't depend on the language, unlike labels and text, where
  // there are any: Facebook draws icons as characters of its own font.
  const icons = { menu: '\u{F1946}', feed: '\u{F138E}', notifications: '\u{F0386}', messages: '\u{F0388}' };
  const hasIcon = (element, icon) => element.textContent.includes(icon);

  // Inserted first so the hiding still applies if anything below throws. The code below finds the
  // elements and marks them with these classes.
  const style = document.createElement('style');
  style.textContent = `
    /* The top tabs, replaced by the native tab bar below, and the row above them with the logo,
       search and menu. */
    .tabout-tab-bar, .tabout-header-row { display: none !important; }

    /* Feeds' header: keep just its filter bar showing Friends, which Home picks, so the screen
       still says what it is. The header has a set height; let it fit what's left (the content's
       padding follows it, below). */
    .tabout-feeds-container, .tabout-feeds-header { height: auto !important; }
    .tabout-feeds-header > :not(.tabout-feeds-filters) { display: none !important; }
    /* Filters are stacked into one row by negative margins; leave Friends at the start of it. */
    .tabout-feeds-filters > :not(.tabout-friends-filter) { display: none !important; }
    .tabout-friends-filter { margin: 0 !important; }
    /* The content starts with a zero-width spacer above the first post, which shows as a gray band. */
    .tabout-feeds-container ~ [style*="padding-top"] > [style*="width:0px"] { display: none !important; }
  `;
  document.documentElement.appendChild(style);

  // The top tabs: the tab list with a notifications tab.
  const tabBar = () => [...document.querySelectorAll('[role="tablist"]')]
    .find((list) => [...list.querySelectorAll('[role="tab"]')].some((tab) => hasIcon(tab, icons.notifications)));
  // Only while the marked elements are gone (e.g. Facebook rendered them anew), to look for them again.
  const markTopBar = () => {
    if (document.querySelector('.tabout-tab-bar')) return;
    const list = tabBar();
    if (!list) return;
    list.classList.add('tabout-tab-bar');
    const row = list.previousElementSibling;
    if (row && hasIcon(row, icons.menu)) row.classList.add('tabout-header-row');
  };

  // Feeds' header: its nav bar, then the row of filters: All, Favorites, Friends, Groups, Pages.
  const feedsFilters = () => {
    if (location.pathname !== '/') return null;
    const nav = document.querySelector('[data-testid="nav_bar_component"]');
    return (nav && [...nav.parentElement.children]
      .find((child) => child !== nav && child.querySelectorAll(':scope > [role="button"]').length >= 3)) ?? null;
  };
  const markFeeds = () => {
    if (document.querySelector('.tabout-feeds-filters')) return;
    const row = feedsFilters();
    if (!row) return;
    row.classList.add('tabout-feeds-filters');
    row.children[2]?.classList.add('tabout-friends-filter');
    row.parentElement.classList.add('tabout-feeds-header');
    row.parentElement.parentElement?.classList.add('tabout-feeds-container');
  };

  // The app's native tab bar always shows these (Friends, Reels and Marketplace left out). A tap
  // clicks Facebook's own (hidden) tab when the page has one and opens the URL otherwise (a profile,
  // for one, has no tabs).
  const ownUserID = () => document.cookie.match(/(?:^|; )c_user=(\d+)/)?.[1];
  const tabs = [
    // Feeds with the Friends filter: just your friends' posts. Opened through the menu, see below.
    { id: 'home', title: 'Friends', symbol: 'person.2' },
    { id: 'feed', title: 'Feed', symbol: 'newspaper', icon: icons.feed, href: '/' },
    { id: 'notifications', title: 'Notifications', symbol: 'bell', icon: icons.notifications, href: '/notifications/' },
    // Facebook hands this off to the Messenger app.
    { id: 'messages', title: 'Messages', symbol: 'envelope', icon: icons.messages, href: '/messages/', selectable: false },
    // Not one of Facebook's tabs.
    { id: 'profile', title: 'Profile', symbol: 'person.crop.circle', get href() { return ownUserID() && `/profile.php?id=${ownUserID()}`; } },
  ];
  const findTab = (tab) => tab.icon && [...document.querySelectorAll('.tabout-tab-bar [role="tab"]')].find((element) => hasIcon(element, tab.icon));

  const post = (message) => window.webkit?.messageHandlers?.tabout?.postMessage(message);

  // Feeds has no URL of its own (it shows at "/"), so open it the way you would: the menu, then
  // Feeds, then the Friends filter, with the app covering the page meanwhile. The pending step is
  // kept for this session so it survives a page load, and expires so it can't fire later by surprise.
  const homeStepKey = 'taboutOpeningHome';
  const readStep = () => {
    try {
      const pending = JSON.parse(sessionStorage.getItem(homeStepKey));
      return pending && pending.until > Date.now() ? pending.step : null;
    } catch { return null; }
  };
  const writeStep = (step) => {
    try {
      if (step) sessionStorage.setItem(homeStepKey, JSON.stringify({ step, until: Date.now() + 10000 }));
      else sessionStorage.removeItem(homeStepKey);
    } catch {}
    post({ covered: step !== null });
  };
  const menuButton = () => [...document.querySelectorAll('[role="button"]')].find((button) => hasIcon(button, icons.menu));
  // Menu entries have no icon characters, just images whose files change with Facebook's updates,
  // so this one goes by its label (English only).
  const feedsEntry = () => document.querySelector('[role="button"][aria-label="Feeds"]');
  // Friends comes third.
  const friendsFilter = () => feedsFilters()?.children[2] ?? null;
  // Only the text color marks the selected filter: it's the one whose color differs from the rest.
  const isSelectedFilter = (filter) => {
    const color = (button) => getComputedStyle(button.querySelector('span') ?? button).color;
    const colors = [...filter.parentElement.children].map(color);
    return colors.length > 1 && colors.filter((other) => other === color(filter)).length === 1;
  };
  const openHome = () => {
    const step = readStep();
    if (!step) return;
    const filter = friendsFilter();
    if (filter) {
      // Uncover once the filter has switched, not just been tapped.
      if (isSelectedFilter(filter)) writeStep(null);
      else if (step !== 'friends') {
        writeStep('friends');
        filter.click();
      }
    } else if (location.pathname.startsWith('/bookmarks')) {
      const entry = step !== 'feeds' && feedsEntry();
      if (entry) {
        writeStep('feeds');
        entry.click();
      }
    } else if (step === 'menu') {
      const menu = menuButton();
      if (menu) {
        writeStep('bookmarks');
        menu.click();
      }
    }
  };
  const startOpeningHome = () => {
    writeStep('menu');
    // Only the feed has the menu button.
    if (!friendsFilter() && !location.pathname.startsWith('/bookmarks') && !menuButton()) location.assign('/');
    else openHome();
  };
  // Home is the first tab, which the app starts on, so open it once per session (a reload keeps the
  // page you were on).
  try {
    if (!sessionStorage.getItem('taboutStarted') && ownUserID() && location.pathname === '/') {
      sessionStorage.setItem('taboutStarted', 'true');
      writeStep('menu');
    }
  } catch {}
  // A step pending from before a page load keeps the app covering the page.
  if (readStep()) post({ covered: true });

  // The tabs don't change (badges are left out on purpose), so they're posted once.
  post({
    tabs: tabs.filter((tab) => tab.id === 'home' || tab.href).map((tab) => ({
      id: tab.id,
      title: tab.title,
      symbol: tab.symbol,
      selectable: tab.selectable,
    })),
  });
  window.addEventListener('tabout:tabtap', (event) => {
    const tab = tabs.find(({ id }) => id === event.detail.id);
    if (!tab) return;
    if (tab.id === 'home') return startOpeningHome();
    const element = findTab(tab);
    if (element) element.click();
    else if (tab.href) location.assign(tab.href);
  });

  // Feeds' header stays fixed, and the content is padded down by its original height; match the
  // padding to the header as trimmed above.
  const fitFeedsPadding = () => {
    const header = document.querySelector('.tabout-feeds-container');
    const content = header && [...header.parentElement.children].find((el) => el.style.paddingTop);
    const padding = header && `${header.offsetHeight}px`;
    if (content && content.style.paddingTop !== padding) content.style.setProperty('padding-top', padding, 'important');
  };

  // The "Open app" bar has no language-independent mark: it's the fixed bar across the bottom of
  // the screen holding a single button.
  const hideOpenAppBar = () => {
    for (const element of document.elementsFromPoint(innerWidth / 2, innerHeight - 5)) {
      let bar = element;
      while (bar && bar !== document.body && getComputedStyle(bar).position !== 'fixed') bar = bar.parentElement;
      if (!bar || bar === document.body || bar.style.display === 'none') continue;
      const box = bar.getBoundingClientRect();
      if (box.width < innerWidth * 0.9 || box.height > 120 || bar.querySelectorAll('[role="button"]').length !== 1) continue;
      bar.style.setProperty('display', 'none', 'important');
      // The page reserves room for the bar with an inline bottom padding of the same height.
      for (const el of document.querySelectorAll('[style*="padding-bottom"]')) {
        if (Math.abs(parseFloat(el.style.paddingBottom) - box.height) < 2) el.style.setProperty('padding-bottom', '0px', 'important');
      }
      return;
    }
  };

  // Looking up computed styles is slow; look for the bar once things settle rather than on every change.
  let barCheckPending = false;
  const scheduleOpenAppBarCheck = () => {
    if (barCheckPending) return;
    barCheckPending = true;
    setTimeout(() => {
      barCheckPending = false;
      hideOpenAppBar();
    }, 300);
  };

  // Facebook re-renders often, so reapply everything whenever the page changes.
  new MutationObserver(() => {
    markTopBar();
    markFeeds();
    openHome();
    fitFeedsPadding();
    scheduleOpenAppBarCheck();
  }).observe(document.documentElement, { childList: true, subtree: true });
})();
