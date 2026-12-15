document.querySelectorAll(".obf").forEach((el) => {
  const user = el.dataset.u;
  const domain = el.dataset.d;
  if (!user || !domain) return;
  const address = user + "@" + domain;
  const link = document.createElement("a");
  link.href = "mailto:" + address;
  link.textContent = address;
  el.replaceWith(link);
});
