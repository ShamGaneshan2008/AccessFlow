export function dismissDialog(dialog, close) {
  if (!dialog || dialog.inert) return;
  if (!dialog.animate || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    close();
    return;
  }
  dialog.inert = true;
  const exit = dialog.animate([{ opacity: 1 }, { opacity: 0, transform: 'translateY(4px)' }], {
    duration: 140, easing: 'ease-out', fill: 'forwards',
  });
  const finish = () => { if (dialog.isConnected) close(); };
  exit.finished.then(finish, finish);
}
