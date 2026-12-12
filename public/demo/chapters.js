const video = document.querySelector('video');
for (const time of document.querySelectorAll('ol time')) {
  const item = time.parentElement;
  const [minutes, seconds] = time.textContent.split(':').map(Number);
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'chapter';
  button.append(...item.childNodes);
  item.append(button);
  button.addEventListener('click', () => {
    video.currentTime = minutes * 60 + seconds;
    video.scrollIntoView({ block: 'center' });
    video.focus({ preventScroll: true });
    video.play().catch(() => video.focus());
  });
}
