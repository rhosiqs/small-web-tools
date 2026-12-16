// Apply the saved theme before first paint so there is no flash.
// A separate file (not inline) so the Content-Security-Policy can forbid inline scripts.
try {
  const saved = JSON.parse(localStorage.getItem('swt.theme'));
  const dark = saved ? saved === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
  if (dark) document.documentElement.classList.add('dark');
} catch {}
