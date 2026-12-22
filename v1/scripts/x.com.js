// Customizations injected into x.com: hide elements, keep the home timeline on Following, stop swiping into recommended videos, and move the bottom tabs to the app's native tab bar.
(function () {
  // Inserted first so the hiding still applies if anything below throws.
  const style = document.createElement('style');
  style.textContent = `
    a[href^="/i/grok"], a[href="/explore"] { display: none !important; }

    /* Replaced by the native tab bar below. */
    [data-testid="BottomBar"] { display: none !important; }

    /* The fullscreen media viewer scrolls vertically into recommended videos; keep it on the opened one. */
    [data-testid="vss-scroll-view"] { overflow-y: hidden !important; }

    /* Home (the class is set below): show just the Following tab, which comes second, and hide the + button. */
    html.tabout-home [data-testid="TopNavBar"] [data-testid="ScrollSnap-List"] > :not(:nth-child(2)) { display: none !important; }
    html.tabout-home [data-testid="TopNavBar"] div:has(> div > nav [data-testid="ScrollSnap-List"]) > div:not(:has(nav)) { display: none !important; }
  `;
  document.documentElement.appendChild(style);

  // The app's native tab bar always shows these. A tap clicks X's own (hidden) link when the page
  // has one, so X keeps its behavior (e.g. scrolling back to the top), and opens the URL otherwise.
  const ownUserID = () => decodeURIComponent(document.cookie.match(/(?:^|; )twid=([^;]*)/)?.[1] ?? '').replace(/^u=/, '');
  const tabs = [
    // Home opens on the Following timeline (see below).
    { id: 'home', title: 'Following', symbol: 'person.2', link: 'AppTabBar_Home_Link', href: '/home' },
    { id: 'notifications', title: 'Notifications', symbol: 'bell', link: 'AppTabBar_Notifications_Link', href: '/notifications' },
    { id: 'messages', title: 'Messages', symbol: 'envelope', link: 'AppTabBar_DirectMessage_Link', href: '/i/chat' },
    // X redirects this to your profile; only the side menu links to it.
    { id: 'profile', title: 'Profile', symbol: 'person.crop.circle', get href() { return ownUserID() && `/i/user/${ownUserID()}`; } },
  ];
  const findLink = (tab) => tab.link && document.querySelector(`a[data-testid="${tab.link}"]`);
  // Opens a URL in place, the way X's own links do, instead of reloading the page.
  const navigate = (url) => {
    history.pushState({}, '', url);
    window.dispatchEvent(new PopStateEvent('popstate', { state: {} }));
  };

  let postedTabs = null;
  const postTabs = () => {
    const declared = tabs.filter((tab) => tab.href).map((tab) => ({
      id: tab.id,
      title: tab.title,
      symbol: tab.symbol,
      // The unread count is the link's only text.
      badge: parseInt(findLink(tab)?.textContent, 10) || 0,
    }));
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
    else if (tab.href) navigate(tab.href);
  });
  new MutationObserver(postTabs).observe(document.documentElement, { childList: true, subtree: true, characterData: true });
  postTabs();

  // Mark the home page so the styles above can target it.
  const markHome = () => document.documentElement.classList.toggle('tabout-home', location.pathname === '/home');
  for (const name of ['pushState', 'replaceState']) {
    const original = history[name];
    history[name] = function () {
      const result = original.apply(this, arguments);
      markHome();
      return result;
    };
  }
  window.addEventListener('popstate', markHome);
  markHome();

  // Keep home on Following whatever X opens it on (For you right after logging in, say): switch to
  // it whenever another timeline is selected. X then saves it for next time.
  let lastSwitch = 0;
  const keepFollowing = () => {
    if (location.pathname !== '/home') return;
    // For you comes first, Following second.
    const tabs = [...document.querySelectorAll('[data-testid="TopNavBar"] [data-testid="ScrollSnap-List"] [role="tab"]')];
    const following = tabs[1];
    // Only when another tab is selected: while X redraws, no tab may be, and tapping the selected
    // Following tab would scroll back to the top and reload.
    const anotherSelected = tabs.some((tab) => tab !== following && tab.getAttribute('aria-selected') === 'true');
    // X takes a moment to mark Following selected; don't tap it again meanwhile.
    if (!following || !anotherSelected || Date.now() - lastSwitch < 1000) return;
    lastSwitch = Date.now();
    following.click();
  };
  new MutationObserver(keepFollowing).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-selected'] });
})();
