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
    instructions.textContent = ios
      ? 'Open this page in Safari, tap Share, choose Add to Home Screen, turn on Open as Web App if shown, then tap Add.'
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
