// Ngăn kéo mục lục trên màn hình hẹp: tờ giấy trượt vào từ mép trái.
export function mountDrawer(button, panel) {
  const isOpen = () => panel.classList.contains('is-open');
  const set = (open) => {
    panel.classList.toggle('is-open', open);
    button.setAttribute('aria-expanded', String(open));
  };
  button.addEventListener('click', () => set(!isOpen()));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && isOpen()) {
      e.preventDefault(); // Esc này đã dùng để đóng ngăn kéo — không đóng thêm thứ khác
      set(false);
      button.focus();
    }
  });
  return { open: () => set(true), close: () => set(false), isOpen };
}
