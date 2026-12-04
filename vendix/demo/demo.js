/* VendiX · Modo demo (solo para la versión de prueba en el navegador o el teléfono) */
(function () {
  var bar = document.createElement('div');
  bar.id = 'demoBar';
  bar.innerHTML = '<b>Modo demo</b><span>Usuario <code>admin</code> · PIN <code>1234</code><i class="demo-long"> · Los datos quedan solo en este dispositivo</i></span><button type="button" id="demoReset">Reiniciar demo</button>';
  document.body.appendChild(bar);
  document.body.classList.add('is-demo');
  document.getElementById('demoReset').onclick = function () {
    var b = this;
    if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = '¿Seguro? Tocá de nuevo'; setTimeout(function () { b.dataset.sure = ''; b.textContent = 'Reiniciar demo'; }, 3500); return; }
    try { Object.keys(localStorage).forEach(function (k) { if (/kiosco|vendix/i.test(k)) localStorage.removeItem(k); }); sessionStorage.clear(); } catch (e) { }
    location.reload();
  };
  // Completa usuario y PIN de prueba en la pantalla de ingreso
  var fill = function () {
    var u = document.getElementById('lqUser'), p = document.getElementById('lqPin');
    if (u && !u.dataset.demo) { u.dataset.demo = '1'; u.value = 'admin'; if (p) p.value = '1234'; }
  };
  new MutationObserver(fill).observe(document.body, { childList: true, subtree: true });
  fill();
})();
