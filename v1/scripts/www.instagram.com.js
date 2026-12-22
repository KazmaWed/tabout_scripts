// Customizations injected into www.instagram.com: hide the Explore and Reels tabs, open the home feed as "Following" (the regular feed is left to the native tab bar), and move the bottom tabs to the app's native tab bar.
(function () {
  // Inserted first so the hiding still applies if anything below throws.
  const style = document.createElement('style');
  style.textContent = `
    a[href="/explore/"], a[href="/reels/"] { display: none !important; }

    /* Replaced by the native tab bar below; the class is set there. */
    .tabout-tab-bar { display: none !important; }

    /* The "Following" header is a back link to the regular feed (?variant=home), which has
       suggestions: hide its back icon and make the title inert. */
    a[href="/?variant=home"] > div > span:has(> svg) { display: none !important; }
    a[href="/?variant=home"] { pointer-events: none; }
  `;
  document.documentElement.appendChild(style);

  // The plain home feed mixes in suggested posts and ads. "Following" (?variant=following)
  // shows only accounts you follow, newest first, so send every visit to the home feed there.
  const followingURL = '/?variant=following';
  const isPlainHome = (url) => url.pathname === '/' && !url.searchParams.has('variant');

  if (isPlainHome(new URL(location.href))) {
    location.replace(followingURL);
  }

  // In-page navigation to "/" (the Home tab, the logo, the back button in Messages) goes through
  // the History API, so load the Following feed instead of letting Instagram render the regular one.
  for (const [name, load] of [['pushState', (url) => location.assign(url)], ['replaceState', (url) => location.replace(url)]]) {
    const original = history[name];
    history[name] = function (state, title, url) {
      if (url != null && isPlainHome(new URL(url, location.href))) {
        load(followingURL);
        return;
      }
      return original.apply(this, arguments);
    };
  }

  window.addEventListener('popstate', () => {
    if (isPlainHome(new URL(location.href))) location.replace(followingURL);
  });

  // The app's native tab bar always shows these. A tap clicks Instagram's own (hidden) link when
  // the page has one and opens the URL otherwise (Messages, for one, has no tab bar).
  const tabs = [
    // The Following feed (see above).
    { id: 'home', title: 'Following', symbol: 'person.2', href: '/', inTabBar: true },
    // The regular feed.
    { id: 'feed', title: 'Feed', symbol: 'newspaper', href: '/?variant=home' },
    // Notifications is in the header rather than the tab bar.
    { id: 'notifications', title: 'Notifications', symbol: 'bell', href: '/notifications/' },
    { id: 'messages', title: 'Messages', symbol: 'envelope', href: '/direct/inbox/', inTabBar: true },
    // Its href is your username, filled in below.
    { id: 'profile', title: 'Profile', symbol: 'person.crop.circle', inTabBar: true },
  ];
  const profileTab = tabs.find(({ id }) => id === 'profile');
  // Links that mark themselves selected: the tab bar's and the header's buttons.
  const tabLink = '[href]:has([aria-selected])';
  const findLink = (tab) => document.querySelector(tab === profileTab ? `a${tabLink}:has(img)` : `a${tabLink}[href="${tab.href}"]`);

  // Remember your profile's URL from the tab bar for pages without one.
  const profileKey = 'taboutProfilePath';
  try { profileTab.href = localStorage.getItem(profileKey); } catch {}

  // The tab bar has no stable attributes: take the tab links' closest common ancestor, plus the
  // wrappers around it, so hiding it leaves no empty strip.
  const markTabBar = (links) => {
    if (links[0].closest('.tabout-tab-bar')) return;
    let bar = links[0].parentElement;
    while (bar && !links.every((link) => bar.contains(link))) bar = bar.parentElement;
    // Leave the page alone if that turned out to be more than the bar.
    if (!bar || bar.querySelector(`a:not(${tabLink})`)) return;
    while (bar.parentElement?.children.length === 1) bar = bar.parentElement;
    bar.classList.add('tabout-tab-bar');
  };

  let postedTabs = null;
  const update = () => {
    const profileLink = findLink(profileTab);
    if (profileLink && profileLink.getAttribute('href') !== profileTab.href) {
      profileTab.href = profileLink.getAttribute('href');
      try { localStorage.setItem(profileKey, profileTab.href); } catch {}
    }
    const barLinks = tabs.filter((tab) => tab.inTabBar).map(findLink).filter(Boolean);
    if (barLinks.length > 1) markTabBar(barLinks);
    const declared = tabs.filter((tab) => tab.href).map((tab) => {
      const link = findLink(tab);
      return {
        id: tab.id,
        title: tab.title,
        symbol: tab.symbol,
        // An unread count is the only number in the link's text.
        badge: parseInt(link?.textContent.match(/\d+/)?.[0], 10) || 0,
      };
    });
    const json = JSON.stringify(declared);
    if (json === postedTabs) return;
    postedTabs = json;
    window.webkit?.messageHandlers?.tabout?.postMessage({ tabs: declared });
  };
  window.addEventListener('tabout:tabtap', (event) => {
    const tab = tabs.find(({ id }) => id === event.detail.id);
    if (!tab) return;
    const link = findLink(tab);
    if (link) link.click();
    else if (tab.href) location.assign(tab.href);
  });
  new MutationObserver(update).observe(document.documentElement, { childList: true, subtree: true, characterData: true });
  update();
})();
