const tg = window.Telegram.WebApp;

tg.ready();
tg.expand();

document.getElementById('btn').addEventListener('click', () => {
  tg.showAlert('Кнопка нажата!');
});