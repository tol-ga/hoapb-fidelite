'use strict';
// Bas de la carte (prenom + QR au monogramme), dessine une fois ici puis envoye au service, deja compresse.
// Memes mesures que outils/wallet/wallet.py (_affiche) ; le haut est ajoute par le service.
const Dessin = (() => {
  const COUPE = 161, QR_L = 132, N = 41, MARGE = 4, OCTETS = 211;
  const image = (src) => new Promise((ok, non) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => non({message: 'Image de la carte introuvable. Réessaie.'}); i.src = src; });
  let qr;
  async function points(numero) {
    qr ??= await fetch('qr.bin').then((r) => { if (!r.ok) throw {message: 'QR introuvable. Réessaie.'}; return r.arrayBuffer(); }).then((b) => new Uint8Array(b));
    const n = Number(numero.split('-')[1]);
    if (!(n > 0) || (n + 1) * OCTETS > qr.length) throw {message: 'Il faut préparer de nouveaux QR : préviens Tolga.'};
    const bit = (k, i) => qr[k * OCTETS + (i >> 3)] >> (7 - (i & 7)) & 1, l = [];
    for (let i = 0; i < N * N; i++) if (bit(n, i)) l.push([Math.floor(i / N), i % N, !bit(0, i)]);
    return l;
  }
  async function un(numero, nom, e, l) {
    const c = document.createElement('canvas'); c.width = 358 * e; c.height = (448 - COUPE) * e;
    const x = c.getContext('2d', {alpha: false, willReadFrequently: true});
    x.drawImage(await image(`bas-${e}.png`), 0, 0);
    // prenom
    const max = (358 - 67 - 9 - 47) * e, corps = Math.min(17.4, 17.4 * 24 / Math.max(1, nom.length)) * e;
    x.font = `${corps}px Inter`; x.fontKerning = 'normal'; x.fillStyle = '#EADFD3'; x.textAlign = 'right'; x.textBaseline = 'alphabetic';
    let t = nom;
    if (x.measureText(t).width > max) { while (t && x.measureText(t.trimEnd() + '…').width > max) t = t.slice(0, -1); t = t.trimEnd() + '…'; }
    x.fillText(t, (358 - 33.5) * e, (183.83 - COUPE) * e);
    // QR
    const x0 = (358 - QR_L) / 2 * e, y0 = (340 - QR_L - COUPE) * e, k = QR_L * e / (N + 2 * MARGE);
    x.drawImage(await image(`qr-${e}.png`), x0, y0);
    for (const [r, col, plein] of l) { x.fillStyle = plein ? '#40131A' : '#EFEAE0'; x.beginPath(); x.arc(x0 + (col + .5 + MARGE) * k, y0 + (r + .5 + MARGE) * k, .46 * k, 0, 7); x.fill(); }
    // lignes PNG (sans filtre), compressees
    const d = x.getImageData(0, 0, c.width, c.height).data, L = 1 + c.width * 3, brut = new Uint8Array(L * c.height);
    for (let y = 0, s = 0; y < c.height; y++) for (let i = y * L + 1, f = i + L - 1; i < f; s += 4) { brut[i++] = d[s]; brut[i++] = d[s + 1]; brut[i++] = d[s + 2]; }
    const z = new Uint8Array(await new Response(new Blob([brut]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer());
    let b = ''; for (let i = 0; i < z.length; i += 8192) b += String.fromCharCode(...z.subarray(i, i + 8192));
    return btoa(b);
  }
  return {
    async bas(numero, nom) {
      nom = nom.normalize('NFC').split(/\s+/).filter(Boolean).join(' ');
      await Promise.all([document.fonts.load('40px Inter', 'A'), document.fonts.load('40px Inter', 'ğ')]);
      const l = await points(numero);
      return {bas2: await un(numero, nom, 2, l), bas3: await un(numero, nom, 3, l)};
    },
  };
})();
