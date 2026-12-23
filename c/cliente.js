'use strict';
(async () => {
  const $ = (s) => document.querySelector(s), lien = location.search.slice(1).split('&')[0].toUpperCase();
  let r, d = {};
  try { r = /^[A-Z2-7]{16}$/.test(lien) ? await fetch(`${API}/c/${lien}`) : {ok: false, status: 404}; if (r.ok) d = await r.json(); } catch { r = {status: 0}; }
  if (!r.ok || !d.prete) {
    $('#regle').textContent = r.ok ? 'Votre carte est en préparation. Rouvrez cette page dans un instant.' : r.status === 404 ? 'Cette carte n’existe pas ou plus. Demandez un nouveau lien au salon.' : 'Pas de connexion. Rouvrez cette page dans un instant.';
    return;
  }
  $('#nom').textContent = d.nom; $('#compte').textContent = `${d.passages}/${d.total}`; $('#regle').textContent = d.regle;
  $('#carte').src = `${API}/c/${lien}/carte.png?v=${d.version}`; $('#carte').alt = `Carte de fidélité : ${d.passages} passages sur ${d.total}, avec son QR`; $('#carte').hidden = false;
  $('#ajouter').href = `${API}/c/${lien}/carte.pkpass`; $('#classique').href = `${API}/c/${lien}/carte.pkpass?format=classique`;
  document.body.className = /iPhone/.test(navigator.userAgent) ? 'iphone' : 'autre';
})();
