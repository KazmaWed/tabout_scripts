// Customizations injected into www.threads.com: open on the Following feed showing just the selected feed's tab, hide the Open app button, and move the bottom tabs to the app's native tab bar.
(function () {
  const bottomBar = 'nav:has(> div > a[href="/messages/"])';
  const feedTabs = 'div:has(> div > div > a[href="/following"])';

  // Inserted first so the hiding still applies if anything below throws.
  const style = document.createElement('style');
  style.textContent = `
    /* Replaced by the native tab bar below. */
    ${bottomBar} { display: none !important; }

    /* Show just the feed being shown (For you or Following), so the screen still says which. */
    ${feedTabs} > div:has(> div > a:not([aria-current="page"])) { display: none !important; }
  `;
  document.documentElement.appendChild(style);

  // The regular feed ("For you") is at "/"; open on Following instead.
  if (location.pathname === '/') location.replace('/following');

  // The app's native tab bar always shows these, in Threads' own order. A tap clicks Threads' own
  // (hidden) link or button when the page has one and opens the URL otherwise.
  const tabs = [
    { id: 'following', title: 'Following', symbol: 'person.2', href: '/following', find: () => document.querySelector(`${feedTabs} a[href="/following"]`) },
    { id: 'messages', title: 'Messages', symbol: 'envelope', href: '/messages/', find: () => document.querySelector(`${bottomBar} a[href="/messages/"]`) },
    // Opens the composer over the current screen.
    { id: 'post', title: 'New thread', symbol: 'plus', selectable: false, find: () => document.querySelector(`${bottomBar} [role="button"]`) },
    { id: 'notifications', title: 'Notifications', symbol: 'bell', href: '/activity', find: () => document.querySelector(`${bottomBar} a[href="/activity"]`) },
    // Its href is your username, filled in from the bottom bar below.
    { id: 'profile', title: 'Profile', symbol: 'person.crop.circle', find: () => document.querySelector(`${bottomBar} a[href^="/@"]`) },
  ];
  const profileTab = tabs.find(({ id }) => id === 'profile');

  // Remember your profile's URL for pages without the bottom bar.
  const profileKey = 'taboutProfilePath';
  try { profileTab.href = localStorage.getItem(profileKey); } catch {}

  let postedTabs = null;
  const postTabs = () => {
    const profileLink = profileTab.find();
    if (profileLink && profileLink.getAttribute('href') !== profileTab.href) {
      profileTab.href = profileLink.getAttribute('href');
      try { localStorage.setItem(profileKey, profileTab.href); } catch {}
    }
    const declared = tabs.filter((tab) => tab.href || !tab.selectable).map((tab) => ({
      id: tab.id,
      title: tab.title,
      symbol: tab.symbol,
      selectable: tab.selectable,
      // An unread count is the only number in the link's text.
      badge: parseInt(tab.find()?.textContent.match(/\d+/)?.[0], 10) || 0,
    }));
    const json = JSON.stringify(declared);
    if (json === postedTabs) return;
    postedTabs = json;
    window.webkit?.messageHandlers?.tabout?.postMessage({ tabs: declared });
  };
  window.addEventListener('tabout:tabtap', (event) => {
    const tab = tabs.find(({ id }) => id === event.detail.id);
    if (!tab) return;
    const element = tab.find();
    if (element) element.click();
    else if (tab.href) location.assign(tab.href);
  });

  // The Open app button in the header has no stable attributes, so find it by its text.
  const hideOpenApp = () => {
    const label = [...document.querySelectorAll('header div, header span')].find((el) => el.children.length === 0 && el.textContent.trim() === 'Open app');
    const button = label?.closest('a, [role="button"]');
    if (button && button.style.display !== 'none') button.style.setProperty('display', 'none', 'important');
  };

  // Threads re-renders often, so reapply whenever the page changes.
  new MutationObserver(() => {
    postTabs();
    hideOpenApp();
  }).observe(document.documentElement, { childList: true, subtree: true, characterData: true });
  postTabs();
})();
