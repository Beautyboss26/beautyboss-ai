(() => {
  const button = document.getElementById('installApp');
  const help = document.getElementById('installHelp');
  const instructions = document.getElementById('installInstructions');
  const standalone = window.matchMedia('(display-mode: standalone)');
  let promptEvent = null;
  const installed = () => standalone.matches || navigator.standalone === true;
  function closeHelp() {
    help.hidden = true;
    button.setAttribute('aria-expanded', 'false');
  }
  function sync() {
    button.hidden = installed();
    if (installed()) closeHelp();
  }
  function showHelp() {
    const ios = /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const android = /Android/i.test(navigator.userAgent);
    instructions.style.whiteSpace = 'pre-line';
    instructions.textContent = ios
      ? '1. Open BeautyBoss in the Safari app (blue compass). If you came from TikTok or another app, copy the website address into Safari.\n2. Tap Safari’s Share button (square with an up arrow). If it is hidden, tap the page menu next to the address and choose Share.\n3. Tap View More if shown, then Add to Home Screen.\n4. Keep the name BeautyBoss, turn on Open as Web App if shown, and tap Add.\n5. Open BeautyBoss from its gold BB icon on your Home Screen.\nNo App Store download or payment is needed to install.'
      : android
      ? 'Open this page in Chrome, tap the three-dot menu, then choose Install app or Add to Home screen.'
      : 'Open this page in Chrome or Edge and use the install icon in the address bar or the browser menu if available.';
    help.hidden = false;
    button.setAttribute('aria-expanded', 'true');
  }
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    promptEvent = event;
    sync();
  });
  window.addEventListener('appinstalled', () => {
    promptEvent = null;
    closeHelp();
    button.hidden = true;
  });
  if (standalone.addEventListener) standalone.addEventListener('change', sync);
  document.getElementById('closeInstall').addEventListener('click', () => {
    closeHelp();
    button.focus();
  });
  button.addEventListener('click', async () => {
    if (!promptEvent) { showHelp(); return; }
    const pending = promptEvent;
    promptEvent = null;
    try {
      await pending.prompt();
      const choice = await pending.userChoice;
      if (choice.outcome === 'accepted') { closeHelp(); button.hidden = true; }
    } catch { showHelp(); }
  });
  sync();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
})();
