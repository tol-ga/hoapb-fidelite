'use strict';
const $ = (s) => document.querySelector(s);
const TOTAL = 9;
let cartes = [], carte = null, flux = null, scan = 0, annulable = false;

// ---------- échanges ----------
const jeton = () => localStorage.getItem('hoapb-jeton') || '';
async function api(methode, chemin, corps) {
  let r;
  try {
    r = await fetch(API + chemin, {method: methode, headers: {'X-HOAPB': jeton(), 'Content-Type': 'application/json'}, body: corps ? JSON.stringify(corps) : undefined});
  } catch { throw {message: 'Pas de connexion internet. Rien n’est confirmé : réessaie.'}; }
  const d = await r.json().catch(() => ({}));
  if (r.ok) return d;
  if (r.status === 401 && chemin !== '/connexion') { localStorage.removeItem('hoapb-jeton'); vue('code'); }
  throw {message: d.erreur || 'Le service ne répond pas. Réessaie dans un instant.', ...d};
}
const op = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (x) => x.toString(16).padStart(2, '0')).join('');

function dire(texte, erreur) {
  const m = $('#message');
  m.textContent = texte || ''; m.hidden = !texte; m.classList.toggle('erreur', !!erreur);
  if (texte) m.scrollIntoView({block: 'nearest'});
}
// un seul envoi à la fois : les boutons sont bloqués pendant la demande
let occupe = false;
async function faire(fn) {
  if (occupe) return;
  occupe = true; document.body.setAttribute('aria-busy', 'true');
  document.querySelectorAll('button').forEach((b) => { b.disabled = true; });
  try { await fn(); } catch (e) { if (!e.message) console.error(e); dire(e.message || 'Une erreur est survenue.', true); }
  finally { occupe = false; document.body.removeAttribute('aria-busy'); document.querySelectorAll('button').forEach((b) => { b.disabled = false; }); bornes(); }
}

function vue(nom) {
  document.querySelectorAll('main > section').forEach((s) => { s.hidden = s.id !== 'v-' + nom; });
  if (nom !== 'scan') arreter();
  dire(''); scrollTo(0, 0);
  if (nom === 'accueil') faire(charger);
}

// ---------- accueil ----------
async function charger() { cartes = await api('GET', '/cartes'); lister(); }
const plat = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i').toLowerCase();
function lister() {
  const q = plat($('#recherche').value.trim());
  const vues = cartes.filter((c) => plat(c.nom + ' ' + c.numero).includes(q));
  $('#liste').replaceChildren(...vues.slice(0, 50).map((c) => {
    const li = document.createElement('li'), b = document.createElement('button'), a = document.createElement('span'), n = document.createElement('span');
    a.textContent = c.nom; n.textContent = `${c.passages}/${TOTAL}`;
    b.append(a, n); b.onclick = () => ouvrir(c.numero); li.append(b); return li;
  }));
  const v = $('#vide'); v.hidden = vues.length > 0 && vues.length <= 50;
  v.textContent = vues.length > 50 ? 'Précise ta recherche pour voir les autres.' : cartes.length ? 'Aucune cliente trouvée.' : 'Aucune carte pour l’instant. Crée la première.';
}

// ---------- carte ----------
const regle = (n) => n >= TOTAL ? 'Ce passage est offert. Au prochain rendez-vous, commence une nouvelle carte.' : n === TOTAL - 1 ? 'Le prochain passage est offert.' : `Encore ${TOTAL - 1 - n} passage${TOTAL - 1 - n > 1 ? 's' : ''} avant la prestation offerte.`;
const GENRES = {passage: 'Passage ajouté', correction: 'Modifié à la main', nouvelle: 'Nouvelle carte'};
function montrer(c, peutAnnuler) {
  carte = c; annulable = !!peutAnnuler; vue('carte');
  $('#c-nom').textContent = c.nom; $('#c-numero').textContent = c.numero; $('#c-compte').textContent = `${c.passages}/${TOTAL}`;
  $('#c-jetons').replaceChildren(...Array.from({length: TOTAL}, (_, i) => {
    const d = document.createElement('div'), im = document.createElement('img'), fait = i < c.passages, grand = i === TOTAL - 1;
    d.className = 'jeton' + (fait ? ' fait' : '') + (grand ? ' grand' : ''); im.alt = ''; im.src = `mono-${fait ? 'creme' : 'brun'}.svg`; d.append(im); return d;
  }));
  $('#c-regle').textContent = regle(c.passages);
  $('#plus').textContent = c.passages >= TOTAL ? 'Commencer une nouvelle carte' : '+1 passage';
  $('#annuler').hidden = !annulable;
  $('#c-histo').replaceChildren(...(c.historique.length ? c.historique : [null]).map((h) => {
    const li = document.createElement('li'), a = document.createElement('span'), b = document.createElement('span');
    if (h) { a.textContent = `${GENRES[h.genre]} · ${h.avant} → ${h.apres}`; b.textContent = new Date(h.t * 1000).toLocaleString('fr-BE', {day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'}); }
    else a.textContent = 'Aucun changement.';
    li.append(a, b); return li;
  }));
}
function resultat(c, texte) {
  const suite = c.prevenus ? ' Sa carte se met à jour sur son iPhone.' : c.echecs ? ' Enregistré, mais son iPhone n’a pas pu être prévenu.' : c.iphones ? '' : ' La carte n’est pas encore installée sur son iPhone.';
  dire(texte + suite);
}
// si l'image n'a pas pu être envoyée à la création (réseau coupé), elle est refaite à l'ouverture
const preparer = async (c) => c.image ? c : api('PATCH', '/cartes/' + c.numero, await Dessin.bas(c.numero, c.nom));
const lire = async (numero) => preparer(await api('GET', '/cartes/' + numero));
const ouvrir = (numero) => faire(async () => montrer(await lire(numero)));

$('#plus').onclick = () => faire(async () => {
  const u = '/cartes/' + carte.numero;
  if (carte.passages >= TOTAL) {
    if (!confirm(`Commencer une nouvelle carte pour ${carte.nom} ? Le compteur revient à 0.`)) return;
    const c = await api('POST', u + '/recommencer', {}); montrer(c, true); return resultat(c, 'Nouvelle carte commencée.');
  }
  const id = op(); let c;
  try { c = await api('POST', u + '/passage', {op: id}); }
  catch (e) {
    if (e.raison !== 'doublon') throw e;
    const quand = e.minutes < 1 ? 'il y a moins d’une minute' : e.minutes < 60 ? `il y a ${e.minutes} min` : 'il y a plus d’une heure';
    if (!confirm(`Un passage a déjà été ajouté ${quand}. En ajouter un autre ?`)) return;
    c = await api('POST', u + '/passage', {op: id, forcer: true});
  }
  montrer(c, true); resultat(c, 'Passage ajouté.');
});
$('#annuler').onclick = () => faire(async () => { const c = await api('POST', `/cartes/${carte.numero}/annuler`, {version: carte.version}); montrer(c); resultat(c, 'Changement annulé.'); });

// ---------- donner la carte ----------
function installer() {
  vue('installer');
  $('#i-texte').textContent = `${carte.nom} scanne ce QR avec l’appareil photo de son iPhone, puis touche « Ajouter ». Tu peux aussi lui envoyer le lien.`;
  const q = qrcode(0, 'M'); q.addData(carte.lien); q.make();
  $('#i-qr').innerHTML = q.createSvgTag({cellSize: 8, margin: 24, scalable: true});
}
$('#installer').onclick = installer;
$('#partager').onclick = async () => {
  const texte = 'Voici votre carte de fidélité House of APB. Ouvrez ce lien sur votre iPhone :';
  try {
    if (navigator.share) await navigator.share({text: texte, url: carte.lien});
    else { await navigator.clipboard.writeText(carte.lien); dire('Lien copié. Colle-le dans ton message.'); }
  } catch (e) { if (e.name !== 'AbortError') dire('Lien à envoyer : ' + carte.lien); }
};

// ---------- nouvelle, modifier, supprimer ----------
const valeurs = {n: 0, m: 0};
function bornes() {
  document.querySelectorAll('[data-pas]').forEach((p) => {
    const v = valeurs[p.dataset.pas], [moins, plus] = p.querySelectorAll('button');
    p.querySelector('output').textContent = `${v}/${TOTAL}`; moins.disabled = v <= 0; plus.disabled = v >= TOTAL;
  });
}
document.querySelectorAll('[data-pas]').forEach((p) => p.querySelectorAll('button').forEach((b, i) => { b.onclick = () => { valeurs[p.dataset.pas] += i ? 1 : -1; bornes(); }; }));
let opNouvelle = '';
$('#nouvelle').onclick = () => { valeurs.n = 0; bornes(); $('#n-nom').value = ''; opNouvelle = op(); vue('nouvelle'); $('#n-nom').focus(); };
$('#f-nouvelle').onsubmit = (e) => { e.preventDefault(); faire(async () => { carte = await preparer(await api('POST', '/cartes', {nom: $('#n-nom').value, passages: valeurs.n, op: opNouvelle})); installer(); dire(`Carte ${carte.numero} créée.`); }); };
$('#modifier').onclick = () => { valeurs.m = carte.passages; bornes(); $('#m-nom').value = carte.nom; $('#m-format').value = carte.format; vue('modifier'); };
$('#f-modifier').onsubmit = (e) => { e.preventDefault(); faire(async () => {
  const avant = carte, nom = $('#m-nom').value,
    c = await api('PATCH', '/cartes/' + carte.numero, {nom, passages: valeurs.m, format: $('#m-format').value, ...(nom.trim() && nom !== carte.nom ? await Dessin.bas(carte.numero, nom) : {})});
  montrer(c, c.passages !== avant.passages);
  if (c.version === avant.version) dire('Rien n’a changé.'); else resultat(c, 'Modification enregistrée.');
}); };
$('#supprimer').onclick = () => { if (confirm(`Supprimer définitivement ${carte.nom} et ses ${carte.passages} passage(s) ? On ne peut pas revenir en arrière.`)) faire(async () => { await api('DELETE', '/cartes/' + carte.numero); vue('accueil'); cartes = await api('GET', '/cartes'); lister(); dire('Cliente supprimée. Sa carte ne se mettra plus à jour.'); }); };

// ---------- scan ----------
const lecteur = window.ZXingWASM;
lecteur.prepareZXingModule({overrides: {locateFile: (f, d) => f.endsWith('.wasm') ? 'zxing_reader.wasm' : d + f}});
function arreter() { scan++; if (flux) { flux.getTracks().forEach((t) => t.stop()); flux = null; } $('#video').srcObject = null; }
$('#scanner').onclick = async () => {
  vue('scan'); const moi = ++scan, v = $('#video');
  try {
    const f = await navigator.mediaDevices.getUserMedia({video: {facingMode: 'environment', width: {ideal: 1280}, height: {ideal: 1280}}, audio: false});
    if (moi !== scan) { f.getTracks().forEach((t) => t.stop()); return; }
    flux = f; v.srcObject = f; await v.play();
  } catch { if (moi === scan) dire('La caméra n’est pas accessible. Autorise-la pour ce site, ou cherche la cliente par son prénom.', true); return; }
  const cv = document.createElement('canvas'), x = cv.getContext('2d', {willReadFrequently: true});
  while (moi === scan) {
    const c = Math.min(v.videoWidth, v.videoHeight);
    if (c) {
      cv.width = cv.height = Math.min(c, 900);
      x.drawImage(v, (v.videoWidth - c) / 2, (v.videoHeight - c) / 2, c, c, 0, 0, cv.width, cv.width);
      const r = await lecteur.readBarcodes(x.getImageData(0, 0, cv.width, cv.width), {formats: ['QRCode'], tryHarder: true, maxNumberOfSymbols: 1}).catch((e) => { console.error(e); return []; });
      if (moi !== scan) return;
      const t = r.find((b) => b.isValid)?.text;
      if (t && /^HOAPB-\d{4,}$/.test(t)) { navigator.vibrate?.(60); arreter(); return faire(async () => { try { montrer(await lire(t)); } catch (e) { if ($('#v-code').hidden) vue('accueil'); throw e; } }); }
      if (t) dire('Ce QR n’est pas une carte House of APB.', true);
    }
    await new Promise((f) => setTimeout(f, 120));
  }
};

// ---------- départ ----------
document.querySelectorAll('[data-vers]').forEach((b) => { b.onclick = () => b.dataset.vers === 'carte' ? montrer(carte, false) : vue(b.dataset.vers); });
$('#recherche').oninput = lister;
$('#sortir').onclick = () => { localStorage.removeItem('hoapb-jeton'); vue('code'); };
$('#f-code').onsubmit = (e) => { e.preventDefault(); let ok = false; faire(async () => { localStorage.setItem('hoapb-jeton', (await api('POST', '/connexion', {code: $('#code').value})).jeton); $('#code').value = ''; ok = true; }).then(() => { if (ok) vue('accueil'); }); };
vue(jeton() ? 'accueil' : 'code');
