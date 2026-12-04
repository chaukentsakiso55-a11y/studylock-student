(() => {
  if (window.__studyLockRequestsAttached || !window.StudyLockParentDirect) return;
  window.__studyLockRequestsAttached = true;
  const native = window.StudyLockParentDirect;

  const TYPES = [
    { value: 'break', label: 'Ask for a break', needsMinutes: true },
    { value: 'app_pass', label: 'Ask to use an app', needsMinutes: true },
    { value: 'schedule_change', label: 'Ask to change the schedule', needsMinutes: false },
    { value: 'help', label: 'Ask for help', needsMinutes: false }
  ];

  function toast(text) {
    try { window.StudyLockNativeHooks?.showToast?.(text); } catch (_) {}
  }

  function linkInfo() {
    try { return JSON.parse(native.getState() || '{}'); } catch (_) { return {}; }
  }

  function build() {
    if (document.getElementById('studylockRequestButton')) return;

    const button = document.createElement('button');
    button.id = 'studylockRequestButton';
    button.type = 'button';
    button.textContent = 'Ask Parent';
    button.style.cssText =
      'position:fixed;left:14px;bottom:82px;z-index:9000;display:none;padding:10px 14px;border-radius:999px;' +
      'border:1px solid rgba(255,138,31,.45);background:rgba(255,255,255,.92);color:#17181c;font-weight:700;' +
      'box-shadow:0 6px 18px rgba(0,0,0,.18);';

    const sheet = document.createElement('div');
    sheet.id = 'studylockRequestSheet';
    sheet.style.cssText =
      'display:none;position:fixed;inset:0;z-index:10000;background:rgba(0,0,0,.45);' +
      'align-items:flex-end;justify-content:center;padding:14px;';
    sheet.innerHTML =
      '<div style="width:100%;max-width:420px;background:#fff;color:#17181c;border-radius:18px;padding:16px;' +
      'box-shadow:0 12px 40px rgba(0,0,0,.3);display:flex;flex-direction:column;gap:10px;">' +
      '<div style="font-weight:800;font-size:16px;">Ask your parent</div>' +
      '<select id="reqType" style="padding:10px;border-radius:10px;border:1px solid #ddd;">' +
      TYPES.map(t => '<option value="' + t.value + '">' + t.label + '</option>').join('') +
      '</select>' +
      '<select id="reqMinutes" style="padding:10px;border-radius:10px;border:1px solid #ddd;">' +
      '<option value="5">5 minutes</option><option value="10" selected>10 minutes</option>' +
      '<option value="15">15 minutes</option><option value="30">30 minutes</option></select>' +
      '<input id="reqNote" maxlength="160" placeholder="Details (which app, why, ...)" ' +
      'style="padding:10px;border-radius:10px;border:1px solid #ddd;" />' +
      '<div id="reqStatus" style="min-height:16px;font-size:12px;color:#666;"></div>' +
      '<div style="display:flex;gap:8px;">' +
      '<button id="reqCancel" type="button" style="flex:1;padding:11px;border-radius:12px;border:1px solid #ddd;background:#fff;">Cancel</button>' +
      '<button id="reqSend" type="button" style="flex:1;padding:11px;border-radius:12px;border:0;background:#ff7a1f;color:#fff;font-weight:700;">Send</button>' +
      '</div></div>';

    document.body.appendChild(button);
    document.body.appendChild(sheet);

    const typeSel = sheet.querySelector('#reqType');
    const minutesSel = sheet.querySelector('#reqMinutes');
    const noteInput = sheet.querySelector('#reqNote');
    const status = sheet.querySelector('#reqStatus');
    let lastSentAt = 0;

    const syncMinutes = () => {
      const needs = TYPES.find(t => t.value === typeSel.value)?.needsMinutes;
      minutesSel.style.display = needs ? '' : 'none';
    };
    typeSel.addEventListener('change', syncMinutes);
    syncMinutes();

    const close = () => { sheet.style.display = 'none'; status.textContent = ''; };
    button.addEventListener('click', () => { sheet.style.display = 'flex'; });
    sheet.addEventListener('click', event => { if (event.target === sheet) close(); });
    sheet.querySelector('#reqCancel').addEventListener('click', close);
    sheet.querySelector('#reqSend').addEventListener('click', () => {
      if (Date.now() - lastSentAt < 30000) {
        status.textContent = 'You just sent a request. Please wait for your parent.';
        return;
      }
      const needs = TYPES.find(t => t.value === typeSel.value)?.needsMinutes;
      let id = '';
      try {
        id = native.sendRequest(typeSel.value, needs ? Number(minutesSel.value) || 10 : 0, noteInput.value.trim()) || '';
      } catch (_) {}
      if (!id) {
        status.textContent = 'Could not reach your parent. Try again in a moment.';
        return;
      }
      lastSentAt = Date.now();
      noteInput.value = '';
      close();
      toast('Request sent to your parent');
    });

    // Only show the button while this phone is paired with a parent.
    const refresh = () => { button.style.display = linkInfo().pairingCode ? 'block' : 'none'; };
    refresh();
    setInterval(refresh, 4000);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build);
  else build();
})();
