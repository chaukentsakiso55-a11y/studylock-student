(() => {
  if (window.__studyLockAboutAttached) return;
  window.__studyLockAboutAttached = true;
  const button = document.getElementById('aboutCopyEmailBtn');
  const email = document.getElementById('aboutEmail');
  const note = document.getElementById('aboutCopyNote');
  if (!button || !email) return;

  async function copy(text) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (_) {}
    try {
      const area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', '');
      area.style.cssText = 'position:fixed;opacity:0;top:0;left:0;';
      document.body.appendChild(area);
      area.select();
      const ok = document.execCommand('copy');
      area.remove();
      return ok;
    } catch (_) {
      return false;
    }
  }

  button.addEventListener('click', async () => {
    const ok = await copy(email.textContent.trim());
    if (note) {
      note.textContent = ok ? 'Email copied.' : 'Could not copy. Press and hold the email to select it.';
      setTimeout(() => { note.textContent = ''; }, 3000);
    }
  });
})();
