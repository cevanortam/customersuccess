// Tiny modal helper shared by every view.

export function openModal(innerHtml, { onMount } = {}) {
  const host = document.getElementById("modal-host");
  host.innerHTML = `<div class="modal-overlay" id="modal-overlay"><div class="modal-box glass-panel">${innerHtml}</div></div>`;
  const overlay = document.getElementById("modal-overlay");
  overlay.addEventListener("click", (e) => { if (e.target === overlay) closeModal(); });
  document.addEventListener("keydown", escListener);
  if (onMount) onMount(overlay);
  return overlay;
}

export function closeModal() {
  document.getElementById("modal-host").innerHTML = "";
  document.removeEventListener("keydown", escListener);
}

function escListener(e) {
  if (e.key === "Escape") closeModal();
}
