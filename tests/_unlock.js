// Test helper: a browser session in which the administrator password was already typed in (lock.js).
module.exports = (w, html) => {
  const m = /LOCK_DEFAULT = \{ salt: "[^"]+", hash: "([^"]{12})/.exec(html);
  if (m) w.sessionStorage.setItem("sh.unlock", JSON.stringify({ until: Date.now() + 864e5, check: m[1] }));
};
