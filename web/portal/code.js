// Shows a recovery code, once. Resolves when the person says they have kept it.
export function showCode(code, email) {
  const dialog = document.createElement('dialog');
  dialog.innerHTML = `<form method="dialog"><h2>Save your recovery code</h2>
    <p>If you forget your password, this code is the way back in. It is shown only now.</p>
    <p class="code"></p>
    <div class="row"><button type="button" class="btn" data-copy>Copy</button><button type="button" class="btn" data-file>Download</button><button class="btn btn-primary">I've saved it</button></div></form>`;
  dialog.querySelector('.code').textContent = code;
  const copy = dialog.querySelector('[data-copy]');
  copy.addEventListener('click', () => navigator.clipboard.writeText(code).then(() => { copy.textContent = 'Copied'; }, () => {}));
  dialog.querySelector('[data-file]').addEventListener('click', () => {
    const url = URL.createObjectURL(new Blob([`DevFolio recovery code for ${email}\n${code}\n`], { type: 'text/plain' }));
    Object.assign(document.createElement('a'), { href: url, download: 'devfolio-recovery-code.txt' }).click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  });
  dialog.addEventListener('cancel', (e) => e.preventDefault());   // Esc must not lose the code
  document.body.append(dialog);
  dialog.showModal();
  return new Promise((done) => dialog.addEventListener('close', () => { dialog.remove(); done(); }, { once: true }));
}
