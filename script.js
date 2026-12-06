const btn = document.getElementById('light-btn');
btn.addEventListener('click', () => {
    const on = document.body.classList.toggle('light');
    btn.setAttribute('aria-pressed', String(on));
});