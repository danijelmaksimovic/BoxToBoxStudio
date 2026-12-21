// Applies the saved theme before first paint (no light/dark flash). A file, not an inline script,
// so the Content-Security-Policy can forbid inline scripts.
try {
  var p = localStorage.getItem('btb.theme') || 'system'
  var dark = p === 'dark' || (p === 'system' && matchMedia('(prefers-color-scheme: dark)').matches)
  document.documentElement.classList.toggle('dark', dark)
} catch (e) {}
