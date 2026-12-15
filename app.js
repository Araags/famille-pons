/* Notre famille — application (aucune dépendance sauf Leaflet pour la carte).
   Lit window.ARBRE (donnees.js, généré par scripts/generer-site.mjs). */
(function () {
  'use strict';

  const A = window.ARBRE;
  const main = document.getElementById('contenu');
  if (!A) { main.innerHTML = '<div class="page"><h1>Données introuvables</h1><p>Le fichier donnees.js est absent : lancez <code>npm run site</code>.</p></div>'; return; }

  // ================================================================ index & utilitaires
  const P = new Map(A.personnes.map((p) => [p.id, p]));
  const BR = new Map(A.branches.map((b, i) => [b.id, { ...b, couleur: i === 0 ? 'var(--b-proche)' : `var(--b-${i})` }]));
  const RACINE = A.meta.racine;
  const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

  const h = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
  /** Nom propre : « MARIE ANNE » → « Marie Anne », « juan » → « Juan » (sans toucher « de », « del »…) */
  // majuscule après une apostrophe seulement après une lettre isolée (d’Artagnan), pas dans « aujourd’hui »
  const propre = (s) => String(s || '').toLowerCase().replace(/(?<=^|[\s\-(]|(?<!\p{L})\p{L}['’])\p{L}/gu, (c) => c.toUpperCase())
    .replace(/\b(De|Del|Des|Du|La|Le|Dit|Dite|Y)\b/g, (m) => m.toLowerCase())
    .replace(/-(Sur|Sous|Lès|Lez|En|Aux)-/g, (m) => m.toLowerCase())
    .replace(/\(Aujourd(['’])hui/g, '(aujourd$1hui');

  const nomAffiche = (p) => p ? [propre(p.prenoms), (p.nom_naissance || p.nom || '').toUpperCase()].filter(Boolean).join(' ') : '';
  const prenomsDe = (p) => propre(p?.prenoms || '');
  const nomDe = (p) => (p?.nom_naissance || p?.nom || '').toUpperCase();
  const initiales = (p) => ((p.prenoms || '?')[0] + ((p.nom_naissance || p.nom || '')[0] || '')).toUpperCase();
  const feminin = (p) => p?.sexe === 'F';
  const accord = (p, m, f) => (feminin(p) ? f : m);

  function dateFr(d, court) {
    if (!d) return '';
    const une = (iso) => {
      if (!iso) return '';
      const [a, m, j] = iso.split('-');
      if (court || !m) return a;
      return `${j ? (Number(j) === 1 ? '1er' : Number(j)) + ' ' : ''}${MOIS[Number(m) - 1]} ${a}`;
    };
    const base = une(d.iso) || (d.annee ? String(d.annee) : d.brut || '');
    switch (d.qualif) {
      case 'vers': return `vers ${base}`;
      case 'estimé': case 'calculé': return `vers ${base}`;
      case 'avant': return `avant ${base}`;
      case 'après': return `après ${base}`;
      case 'entre': return `entre ${une(d.iso)} et ${une(d.fin)}`;
      case 'de': return `de ${une(d.iso)} à ${une(d.fin)}`;
      case 'à partir de': return `à partir de ${base}`;
      case "jusqu'à": return `jusqu'en ${base}`;
      case 'texte': return d.brut;
      default: return base;
    }
  }
  const annee = (f) => f?.date?.annee ?? null;
  const anneeNaiss = (p) => annee(p?.naissance) ?? annee(p?.bapteme);
  const anneeDeces = (p) => annee(p?.deces) ?? annee(p?.sepulture);

  function periode(p) {
    if (!p || p.masque) return '';
    const n = anneeNaiss(p), d = anneeDeces(p);
    if (n && d) return `${n} – ${d}`;
    if (n) return p.vivant ? `né${accord(p, '', 'e')} en ${n}` : `${n} – ?`;
    if (d) return `? – ${d}`;
    return p.vivant ? '' : 'dates inconnues';
  }
  const lieu = (id) => (id ? A.lieux[id] : null);
  function lieuCourt(id) {
    const l = lieu(id);
    if (!l) return '';
    const c = propre(l.commune || l.nom);
    return l.pays && !norm(c).includes(norm(l.pays)) ? `${c} (${l.pays})` : c;
  }

  // Liens familiaux
  const parentsIds = (p) => (p?.parents || []).flatMap((x) => [x.pere, x.mere]).filter((id) => id && P.has(id));
  const pere = (p) => P.get(p?.parents?.[0]?.pere);
  const mere = (p) => P.get(p?.parents?.[0]?.mere);
  const enfantsDe = (p) => (p?.enfants || []).map((id) => P.get(id)).filter(Boolean).sort((a, b) => (anneeNaiss(a) || 9999) - (anneeNaiss(b) || 9999));
  function freresSoeurs(p) {
    const ids = new Set();
    for (const par of parentsIds(p)) for (const c of P.get(par).enfants) if (c !== p.id) ids.add(c);
    return [...ids].map((id) => P.get(id)).filter(Boolean).sort((a, b) => (anneeNaiss(a) || 9999) - (anneeNaiss(b) || 9999));
  }

  // « Frère » / « Sœur », ou « Demi-frère » / « Demi-sœur » quand un seul parent est commun
  function libelleFratrie(p, s) {
    const a = parentsIds(p), b = parentsIds(s);
    const demi = a.length > 1 && b.length > 1 && a.filter((x) => b.includes(x)).length === 1;
    return demi ? accord(s, 'Demi-frère', 'Demi-sœur') : accord(s, 'Frère', 'Sœur');
  }

  function relation(p) {
    const r = P.get(RACINE);
    if (!r || !p) return '';
    if (p.id === RACINE) return '';
    const g = p.generation;
    const de = ` de ${prenomsDe(r).split(' ')[0]}`;
    if (g) {
      if (g === 2) return accord(p, 'Père', 'Mère') + de;
      if (g === 3) return accord(p, 'Grand-père', 'Grand-mère') + de;
      if (g === 4) return accord(p, 'Arrière-grand-père', 'Arrière-grand-mère') + de;
      if (g === 5) return accord(p, 'Arrière-arrière-grand-père', 'Arrière-arrière-grand-mère') + de;
      return `${accord(p, 'Ancêtre', 'Ancêtre')} à la ${g}e génération`;
    }
    if (freresSoeurs(r).some((x) => x.id === p.id)) return accord(p, 'Frère', 'Sœur') + de;
    if (r.conjoints.some((c) => c.id === p.id)) return accord(p, 'Compagnon', 'Compagne') + de;
    return '';
  }

  function portrait(p) {
    const ph = (p.photos || []).find((x) => x.portrait) || (p.photos || [])[0];
    return ph ? ph.fichier : null;
  }
  function medaillon(p, cls = '') {
    const f = portrait(p);
    return `<span class="medaillon ${cls}">${f ? `<img src="${h(f)}" alt="" loading="lazy">` : h(initiales(p))}</span>`;
  }
  // Preuve du lien avec les parents (data/filiations.json)
  const TEXTE_FILIATION = {
    'prouvée': '✔ Lien avec les parents prouvé par un acte',
    'probable': '≈ Lien avec les parents probable (index ou relevé d’acte, acte pas encore lu)',
    'famille': '✔ Lien connu de la famille',
    'arbre': '⚠ Lien non vérifié : seulement des arbres en ligne',
    'non prouvée': '⚠ Lien non vérifié : seulement l’arbre MyHeritage',
  };
  const slugStatut = (s) => (s === 'non prouvée' ? 'non-prouvee' : s === 'prouvée' ? 'prouvee' : s || '');
  const lienDouteux = (p) => p?.filiation && ['non prouvée', 'arbre'].includes(p.filiation.statut);
  function cartePersonne(p, detail) {
    if (!p) return '';
    const d = detail ?? periode(p);
    return `<a class="carte-personne" href="#/personne/${p.id}">${medaillon(p)}<span><span class="nom">${h(nomAffiche(p))}</span>${d ? `<br><span class="detail">${h(d)}</span>` : ''}</span></a>`;
  }
  function puceBranche(p) {
    const b = BR.get(p.branche);
    if (!b || b.id === 'proche') return '';
    return `<span class="puce puce-branche" style="background:${b.couleur}">${h(b.nom)}${b.cote ? ' · côté ' + b.cote : ''}</span>`;
  }
  const LIB_CONF = {
    'confirmé': "Confirmé : vérifié sur un document original (acte, registre…).",
    'probable': "Probable : appuyé par un enregistrement ou une référence d'archive précise, pas encore vu en original.",
    'hypothèse': "Hypothèse : vient d'un arbre en ligne (le nôtre ou celui d'un autre membre), sans document vérifié. À confirmer.",
  };
  const puceConfiance = (c) => (c ? `<span class="puce conf conf-${h(c)}" title="${h(LIB_CONF[c] || '')}">${h(c)}</span>` : '');

  const ICONES = {
    arbre: '<svg viewBox="0 0 24 24"><path d="M5 4h5v4H5zM14 4h5v4h-5zM9.5 16h5v4h-5zM7.5 8v3h9V8M12 11v5"/></svg>',
    fiche: '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/></svg>',
    carte: '<svg viewBox="0 0 24 24"><path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2zM9 4v14M15 6v14"/></svg>',
    plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
    moins: '<svg viewBox="0 0 24 24"><path d="M5 12h14"/></svg>',
    cible: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/></svg>',
    gauche: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>',
    droite: '<svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg>',
    fermer: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    loupe: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/></svg>',
    livre: '<svg viewBox="0 0 24 24"><path d="M4 5c3-1 6-1 8 1 2-2 5-2 8-1v14c-3-1-6-1-8 1-2-2-5-2-8-1zM12 6v14"/></svg>',
  };

  // ================================================================ routeur
  const routes = { accueil: pageAccueil, histoire: pageHistoire, personne: pageFiche, arbre: pageArbre, carte: pageCarte, frise: pageFrise, galerie: pageGalerie, recherche: pageRecherche, questions: pageQuestions };
  let nettoyage = null;
  function lireRoute() {
    const [chemin, qs] = location.hash.replace(/^#\/?/, '').split('?');
    const [nom, id] = chemin.split('/');
    return { nom: routes[nom] ? nom : 'accueil', id: id ? decodeURIComponent(id) : null, params: new URLSearchParams(qs || '') };
  }
  function naviguer() {
    if (nettoyage) { nettoyage(); nettoyage = null; }
    fermerFeuille();
    document.title = A.meta.titre;
    const r = lireRoute();
    document.querySelectorAll('.nav a').forEach((a) => { if (a.dataset.route === r.nom) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    main.innerHTML = '';
    routes[r.nom](r);
    if (!r.params.get('garder')) window.scrollTo(0, 0);
    main.focus({ preventScroll: true });
  }
  window.addEventListener('hashchange', naviguer);

  // ================================================================ en-tête / pied
  document.getElementById('titre-site').textContent = A.meta.titre;
  document.title = A.meta.titre;
  document.getElementById('pied').innerHTML =
    `<p>${h(A.meta.titre)} — ${A.personnes.length} personnes · mis à jour le ${h(dateFr({ iso: A.meta.genere_le }))}</p>` +
    `<p>${A.meta.mode === 'partage' ? 'Version partageable : les personnes vivantes n’apparaissent que par leur prénom.' : 'Version privée — ne pas diffuser.'}</p>`;
  if (A.meta.mode === 'partage') document.body.insertAdjacentHTML('afterbegin', '<div class="bandeau-partage">Version familiale partageable</div>');

  document.addEventListener('click', (e) => { const a = e.target.closest && e.target.closest('[data-vers]'); if (!a) return; e.preventDefault(); document.getElementById(a.dataset.vers)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); });

  // ================================================================ ACCUEIL
  function pageAccueil() {
    const ancetres = A.personnes.filter((p) => p.generation);
    const maxGen = Math.max(...ancetres.map((p) => p.generation));
    const datees = A.personnes.filter((p) => anneeNaiss(p));
    const cle = (p) => (p.naissance || p.bapteme)?.date?.iso || String(anneeNaiss(p));
    const plusAncien = datees.filter((p) => p.generation && !(p.naissance || p.bapteme)?.date?.qualif).sort((a, b) => anneeNaiss(a) - anneeNaiss(b) || cle(b).length - cle(a).length)[0]; // à année égale : la date la plus précise
    const pays = {};
    for (const p of ancetres) for (const l of new Set([p.naissance?.lieu, p.deces?.lieu].filter(Boolean).map((id) => lieu(id)?.pays).filter(Boolean))) pays[l] = (pays[l] || 0) + 1;
    const photos = new Set(A.personnes.flatMap((p) => (p.photos || []).filter((x) => !x.decoupe).map((x) => x.fichier)));
    const collage = A.personnes.filter((p) => portrait(p) && !p.masque).sort((a, b) => (a.generation || 99) - (b.generation || 99)).slice(0, 3);

    const racine = P.get(RACINE);
    const intro = A.meta.introduction ||
      `Les visages, les lieux et les papiers de ceux qui nous ont précédés : des actes retrouvés un à un dans les archives, pour que chacun puisse connaître d’où il vient.`;

    main.innerHTML = `
    <div class="page">
      <section class="heros">
        <div>
          <p class="surtitre">Album de famille</p>
          <h1>${h(A.meta.titre)}</h1>
          <p class="chapeau">${h(intro)}</p>
          <div class="fiche-actions">
            <a class="bouton" href="#/arbre/${RACINE}">${ICONES.arbre} Explorer l’arbre</a>
            ${A.histoire ? `<a class="bouton secondaire" href="#/histoire">${ICONES.livre} Lire notre histoire</a>` : ''}
            <a class="bouton secondaire" href="#/carte">${ICONES.carte} Voir la carte</a>
          </div>
        </div>
        <div class="heros-collage${(A.meta.photos_accueil || []).length ? ' choisies' : ''}" aria-hidden="true">
          ${(A.meta.photos_accueil || []).length ? A.meta.photos_accueil.map((f) => `<figure><img src="${h(f)}" alt="" onload="this.parentNode.classList.add(this.naturalWidth > this.naturalHeight ? 'paysage' : 'portrait')"></figure>`).join('') : collage.map((p) => `<figure><img src="${h(portrait(p))}" alt=""></figure>`).join('')}
        </div>
      </section>

      <div class="chiffres">
        <div class="chiffre"><b>${A.personnes.length}</b><span>personnes</span></div>
        <div class="chiffre"><b>${maxGen}</b><span>générations d’ancêtres</span></div>
        ${plusAncien ? `<div class="chiffre"><b>${anneeNaiss(plusAncien)}</b><span>naissance la plus ancienne${(plusAncien.naissance || plusAncien.bapteme)?.date?.qualif === 'vers' ? ' (estimée)' : ''}<br><a href="#/personne/${plusAncien.id}">${h(nomAffiche(plusAncien))}</a></span></div>` : ''}
        <div class="chiffre"><b>${A.meta.origines ? A.meta.origines.nb_pays : Object.keys(pays).length}</b><span>pays d’origine<br><a href="#/" data-vers="origines">Les pourcentages</a></span></div>
        <div class="chiffre"><b>${new Set(A.personnes.flatMap((p) => (p.documents || []).map((d) => d.fichier))).size}</b><span>documents d’archives<br><a href="#/galerie">Les voir</a></span></div>
        ${photos.size ? `<div class="chiffre"><b>${photos.size}</b><span>photo${photos.size > 1 ? 's' : ''}</span></div>` : ''}
      </div>

      <h2>Les branches de la famille</h2>
      <div class="branches">
        ${A.branches.filter((b) => b.id !== 'proche').map((b) => {
          const gp = P.get(b.id);
          const n = A.personnes.filter((p) => p.branche === b.id).length;
          return `<article class="branche" style="--couleur:${BR.get(b.id).couleur}">
            <h3>${h(b.nom)}</h3>
            <div class="cote">Côté ${h(b.cote)} · ${n} personne${n > 1 ? 's' : ''} · à partir de ${h(nomAffiche(gp))}</div>
            ${(() => {
              const lienNom = (nm) => `<a href="#/recherche?q=${encodeURIComponent(nm)}">${h(nm)}</a>`;
              const noms = b.noms || [];
              if (noms.length <= 8) return `<div class="noms">${noms.map(lienNom).join('')}</div>`;
              return `<div class="noms">${noms.slice(0, 8).map(lienNom).join('')}</div>
                <details class="autres-noms"><summary>+ ${noms.length - 8} autres noms</summary><div class="noms">${noms.slice(8).map(lienNom).join('')}</div></details>`;
            })()}
            <div class="actions"><a href="#/arbre/${b.id}">Voir ses ancêtres →</a><a href="#/personne/${b.id}">La fiche</a></div>
          </article>`;
        }).join('')}
      </div>

      ${A.meta.origines ? `
      <h2 id="origines">Nos origines : ${A.meta.origines.nb_pays} pays</h2>
      <p class="intro-section">Touchez un pays ou une région pour voir ses ancêtres dans l’arbre. D’où viennent les enfants de ${h(prenomsDe(pere(racine) || racine).split(' ')[0])} et de ${h(prenomsDe(mere(racine) || racine).split(' ')[0])} (${h(prenomsDe(racine).split(' ')[0])}, son frère et sa sœur), d’après le lieu de naissance des plus anciens ancêtres connus de chaque lignée.</p>
      <div class="origines-barres">
        ${A.meta.origines.liste.map((o) => `
          <div class="origine-ligne${o.a_retrouver ? ' a-retrouver' : ''}">
            <div class="origine-nom"><a href="#/arbre/${RACINE}?g=99&f=0&ou=${encodeURIComponent(o.pays)}">${h(o.pays)}</a></div>
            <div class="origine-barre" role="img" aria-label="${h(o.pays)} : ${String(o.pct).replace('.', ',')} %"><span style="width:${Math.max(o.pct, 1.5)}%"></span></div>
            <div class="origine-pct">${String(o.pct).replace('.', ',')} %</div>
            ${o.recul && o.recul.plus_ancien ? (() => {
              const a = o.recul.plus_ancien; const x = P.get(a.id); const estime = a.qualif === 'vers' || a.qualif === 'estimé';
              const ans = new Date().getFullYear() - a.annee; const duree = ans % 10 ? 'plus de ' + Math.floor(ans / 10) * 10 : ans;
              return `<div class="origine-recul">Remonte ${estime ? 'à environ' : 'à'} <b>${a.annee}</b> : ${duree} ans, ${o.recul.generations} générations. Plus ancien ancêtre daté : ${x ? `<a href="#/personne/${x.id}">${h(nomAffiche(x))}</a>` : 'un ancêtre'}, ${a.bapteme ? (feminin(x) ? 'baptisée' : 'baptisé') : (feminin(x) ? 'née' : 'né')} ${estime ? 'vers' : a.qualif === 'avant' ? 'avant' : 'en'} ${a.annee}${estime ? ' (année estimée)' : ''} à ${h(a.lieu)}.</div>`;
            })() : ''}
            <div class="origine-regions">${o.regions.map((r) => `<a href="#/arbre/${RACINE}?g=99&f=0&ou=${encodeURIComponent(o.pays + '|' + r.nom)}">${h(r.nom)}${o.regions.length > 1 ? ` <b>${String(r.pct).replace('.', ',')} %</b>` : ''}</a>`).join('')}</div>
          </div>`).join('')}
      </div>
      <details class="origines-detail"><summary>Comment c’est calculé, et les plus anciens ancêtres de chaque pays</summary>
        <p>Chacun hérite de la moitié de chaque parent, du quart de chaque grand-parent, et ainsi de suite. Quand une lignée s’arrête, sa part va au lieu de naissance du plus ancien ancêtre connu (pays d’aujourd’hui). Une lignée qui s’arrête en Algérie n’est pas comptée comme une origine : les ancêtres y étaient des Français ou des Européens installés là, et leur origine reste « à retrouver » tant que leurs parents ne sont pas connus. Ces chiffres changeront avec les recherches.</p>
        <ul>${A.meta.origines.liste.filter((o) => o.lignees.length).map((o) => `<li><b>${h(o.pays)}</b> : ${o.lignees.map((id) => P.get(id)).filter(Boolean).map((x) => `<a href="#/personne/${x.id}">${h(nomAffiche(x))}</a>`).join(', ')}</li>`).join('')}</ul>
      </details>
      ` : `
      <h2>Pays d’origine des ancêtres</h2>
      <div class="origines">${Object.entries(pays).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<span class="puce">${h(k)} · ${v}</span>`).join('')}</div>`}

      ${(A.meta.nouveautes || []).length ? `
      <h2>Dernières découvertes</h2>
      <p class="intro-section">Les derniers documents retrouvés dans les archives. Touchez-en un pour lire l’acte et son histoire.</p>
      <div class="nouveautes">
        ${A.meta.nouveautes.map((n) => {
          const p = P.get(n.personne);
          if (!p) return '';
          return `<a class="nouveaute" href="#/personne/${p.id}">
            <img src="${h(n.fichier)}" alt="" loading="lazy">
            <span class="nouveaute-texte"><b>${h(n.titre)}</b><span>Sur la fiche de ${h(nomAffiche(p))}${n.trouve_le ? ` · trouvé le ${h(dateFr({ iso: n.trouve_le }))}` : ''}</span></span>
          </a>`;
        }).join('')}
      </div>
      ${A.meta.nouveautes.length > 3 ? `<button type="button" class="bouton secondaire voir-nouveautes" onclick="this.previousElementSibling.classList.add('ouvert');this.remove()">Voir les ${A.meta.nouveautes.length - 3} autres découvertes</button>` : ''}` : ''}

      ${(A.questions || []).length ? `<div class="appel-questions"><p><strong>${A.questions.length} questions</strong> attendent vos souvenirs.</p><a class="bouton" href="#/questions">Répondre aux questions</a></div>` : ''}

      <h2>Comment lire ce site</h2>
      <p>Chaque information porte un niveau de confiance :</p>
      <div class="legende-confiance">
        ${['confirmé', 'probable', 'hypothèse'].map((c) => `<span>${puceConfiance(c)} ${h(LIB_CONF[c].split(':')[1])}</span>`).join('<br>')}
      </div>
      <p>Chaque lien parent-enfant est aussi vérifié : sur chaque fiche, sous « Parents », on lit la preuve de ce lien (acte lu, index, souvenir de la famille). Dans l’arbre, une case <strong>entourée de pointillés rouges</strong> signale un lien qui ne repose encore que sur l’arbre MyHeritage ou sur des arbres en ligne : il reste à prouver.</p>
    </div>`;
  }


  // ================================================================ HISTOIRE DE LA FAMILLE
  function cartesBranches(sauf) {
    const liste = (A.histoires || []).filter((b) => b.id !== sauf);
    if (!liste.length) return '';
    return `<nav class="branches-histoire" aria-label="Les branches de la famille">${liste.map((b) => `<a class="carte-branche" href="#/histoire/${h(b.id)}"><span class="branche-cote">${h(b.cote)}</span><strong>${h(b.titre)}</strong><span class="branche-familles">${h(b.familles)}</span><span class="branche-resume">${h(b.resume)}</span></a>`).join('')}</nav>`;
  }
  // « Où nos branches se retrouvent » : chaque couple, depuis Yann jusqu'aux personnes par lesquelles une branche entre
  // dans l'arbre (data/config.json → histoires[].entrees), avec l'année et le lieu de la rencontre (mariage, sinon naissance de l'enfant).
  function schemaRencontres() {
    const entree = new Map();
    (A.histoires || []).forEach((b, i) => (b.entrees || []).forEach((id) => entree.set(id, { ...b, n: i })));
    if (!entree.size) return '';
    const liste = [];
    const monter = (id, prof) => {
      if (entree.has(id)) return null;
      const p = P.get(id); const f = p?.parents?.[0];
      const pere = f?.pere && P.get(f.pere); const mere = f?.mere && P.get(f.mere);
      if (!pere || !mere) return null;
      const r = { enfant: p, pere, mere, prof };
      const c = (pere.conjoints || []).find((x) => x.id === mere.id);
      const m = c?.mariage;
      r.annee = annee(m) ?? anneeNaiss(p); r.lieu = lieu(m?.lieu || p.naissance?.lieu);
      r.marie = !!m;
      r.depPere = monter(pere.id, prof + 1); r.depMere = monter(mere.id, prof + 1);
      liste.push(r); return r;
    };
    monter(RACINE, 0);
    if (!liste.length) return '';
    liste.sort((x, y) => y.prof - x.prof || (x.annee ?? 9999) - (y.annee ?? 9999));
    liste.forEach((r, i) => { r.num = i + 1; });
    const venue = (p, dep) => {
      const b = entree.get(p.id);
      const qui = `<a href="#/personne/${h(p.id)}">${h(nomAffiche(p))}</a>`;
      if (b) return `<li class="venue">${qui}<a class="puce-branche puce-b${b.n % 8}" href="#/histoire/${h(b.id)}">${h(b.titre)}</a></li>`;
      if (dep) return `<li class="venue">${qui}<a class="puce-rencontre" href="#rencontre-${dep.num}">issu${feminin(p) ? 'e' : ''} de la rencontre n° ${dep.num}${dep.annee ? ' (' + dep.annee + ')' : ''}</a></li>`;
      return `<li class="venue">${qui}</li>`;
    };
    const cartes = liste.map((r) => {
      const quand = [r.annee, r.lieu?.commune || (r.lieu?.nom || '').split(',')[0]].filter(Boolean).join(' · ');
      return `<li class="rencontre" id="rencontre-${r.num}">
        <p class="rencontre-quand"><span class="rencontre-num">${r.num}</span>${h(quand || 'Date et lieu à préciser')}${r.marie ? '' : (r.annee ? ' <small>(naissance de l’enfant)</small>' : '')}</p>
        <ul class="rencontre-venues">${venue(r.pere, r.depPere)}${venue(r.mere, r.depMere)}</ul>
        <p class="rencontre-enfant">→ ${r.enfant.id === RACINE ? '' : accord(r.enfant, 'leur fils ', 'leur fille ')}<a href="#/personne/${h(r.enfant.id)}">${h(nomAffiche(r.enfant))}</a></p>
      </li>`;
    }).join('');
    return `<h2 class="titre-branches">Où nos branches se retrouvent</h2>
      <p class="intro-section">Chaque carte est une rencontre : deux familles se rejoignent et un enfant naît. Les étiquettes de couleur mènent au récit de la branche, les numéros à la rencontre d’où vient chacun.</p>
      <ol class="rencontres">${cartes}</ol>`;
  }
  function pageBranche(b) {
    document.title = b.titre + ' — ' + A.meta.titre;
    main.innerHTML = `<div class="page page-histoire">
      <p class="surtitre"><a href="#/histoire">← Notre histoire</a> · ${h(b.cote)}</p>
      <h1>${h(b.titre)}</h1>
      <p class="chapeau">${h(b.familles)}. ${h(b.resume)}</p>
      <article class="recit recit-histoire">${b.html}</article>
      <h2 class="titre-autres-branches">Les autres branches de la famille</h2>
      ${cartesBranches(b.id)}
      <p><a class="bouton secondaire" href="#/histoire">${ICONES.livre} Comment ces familles se sont rencontrées</a></p>
    </div>`;
    brancherIllustrations(main.querySelector('.recit-histoire'));
  }
  function pageHistoire(r) {
    const branche = r && r.id ? (A.histoires || []).find((b) => b.id === r.id) : null;
    if (branche) return pageBranche(branche);
    document.title = 'Notre histoire — ' + A.meta.titre;
    if (!A.histoire) { main.innerHTML = '<div class="page"><h1>Notre histoire</h1><p class="vide">Le récit de la famille reste à écrire.</p></div>'; return; }
    main.innerHTML = `<div class="page page-histoire">
      <p class="surtitre">Le grand récit</p>
      <h1>Notre histoire</h1>
      <p class="chapeau">Des Minorquins et des Espagnols d’Algérie, des Alsaciens, des marins du Médoc, des Niçois, des Provençaux, des Poitevins et des Languedociens : comment des familles que tout séparait ont fini par n’en faire qu’une.</p>
      ${(A.histoires || []).length ? `<h2 class="titre-branches">Les branches de la famille</h2><p class="intro-section">Chaque famille a son propre récit. Touchez une carte pour le lire.</p>${cartesBranches(null)}${schemaRencontres()}<h2 class="titre-branches">Leur histoire, rencontre après rencontre</h2>` : ''}
      <div class="sommaire-histoire" role="navigation" aria-label="Sommaire"><b>Sommaire</b><ul></ul></div>
      <article class="recit recit-histoire">${A.histoire}</article>
    </div>`;
    const ol = main.querySelector('.sommaire-histoire ul');
    main.querySelectorAll('.recit-histoire h3').forEach((t, i) => {
      t.id = 'partie-' + (i + 1);
      const li = document.createElement('li');
      const lien = document.createElement('a');
      lien.href = '#'; lien.textContent = t.textContent;
      lien.addEventListener('click', (e) => { e.preventDefault(); t.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
      li.appendChild(lien); ol.appendChild(li);
    });
    brancherIllustrations(main.querySelector('.recit-histoire'));
    // bouton flottant « Sommaire » : apparaît une fois le sommaire dépassé (page très longue sur téléphone)
    const som = main.querySelector('.sommaire-histoire');
    const btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'retour-sommaire'; btn.hidden = true;
    btn.innerHTML = '<span aria-hidden="true">↑</span> Sommaire';
    btn.addEventListener('click', () => som.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    main.querySelector('.page-histoire').appendChild(btn);
    const suivre = () => {
      if (!btn.isConnected) { window.removeEventListener('scroll', suivre); return; }
      btn.hidden = som.getBoundingClientRect().bottom > 0;
    };
    window.addEventListener('scroll', suivre, { passive: true });
  }

  // ================================================================ FICHE PERSONNE
  function pageFiche(r) {
    const p = P.get(r.id);
    if (!p) { main.innerHTML = `<div class="page"><h1>Personne introuvable</h1><p><a href="#/">Retour à l’accueil</a></p></div>`; return; }
    document.title = `${nomAffiche(p)} — ${A.meta.titre}`;

    // -- sources : numérotation commune à toute la fiche
    const listeSources = [];
    const numSource = (s) => {
      const cle = `${s.id}|${s.page || ''}|${s.extrait || ''}|${s.texte || ''}`;
      let i = listeSources.findIndex((x) => x.cle === cle);
      if (i < 0) { listeSources.push({ cle, ...s }); i = listeSources.length - 1; }
      return i + 1;
    };
    const appels = (f) => {
      if (!f) return '';
      const nums = [...new Set((f.sources || []).map(numSource))];
      const pistes = [...new Set((f.pistes || []).map(numSource))];
      const lien = (n) => `<button class="lien-source" data-src="${n}" aria-label="Voir la source ${n}">source ${n}</button>`;
      return [...nums.map(lien), ...(pistes.length ? [`<span class="puce" title="Arbres d'autres membres qui donnent la même information : des pistes, pas des preuves.">piste${pistes.length > 1 ? 's' : ''} : ${pistes.map(lien).join(', ')}</span>`] : [])].join(' ');
    };
    const ligneFait = (quoi, f, extra = '') => {
      if (!f) return '';
      const qu = dateFr(f.date);
      const ou = f.lieu ? lieuCourt(f.lieu) : '';
      const v = [f.valeur ? cap(f.valeur) : '', qu ? cap(qu) : '', ou ? `à ${ou}` : ''].filter(Boolean).join(', ') || (f.sans_detail ? 'Oui (date et lieu inconnus)' : '—');
      const sous = [extra, f.cause && `Cause : ${f.cause}`, f.age && `Âge : ${f.age}`, f.reference && `Référence : ${f.reference}`, f.adresse && `Adresse : ${f.adresse}`, ...(f.notes || [])].filter(Boolean);
      return `<li><span class="quoi">${h(quoi)}</span><div class="valeur">${h(v)}${sous.map((s) => `<small>${h(s)}</small>`).join('')}<div class="meta">${puceConfiance(f.confiance)} ${appels(f)}</div></div></li>`;
    };

    const ess = [];
    ess.push(ligneFait(accord(p, 'Naissance', 'Naissance'), p.naissance));
    ess.push(ligneFait('Baptême', p.bapteme));
    for (const c of p.conjoints) {
      const cj = P.get(c.id);
      if (c.mariage) ess.push(ligneFait(c.statut === 'partenaires' ? 'Union' : 'Mariage', c.mariage, cj ? `avec ${nomAffiche(cj)}` : ''));
      for (const a of c.autres || []) ess.push(ligneFait(a.libelle || 'Événement', a, cj ? `avec ${nomAffiche(cj)}` : ''));
    }
    for (const m of p.metiers || []) ess.push(ligneFait('Métier', m));
    for (const m of p.lieux_de_vie || []) ess.push(ligneFait('A vécu', m));
    for (const m of p.service_militaire || []) ess.push(ligneFait('Militaire', m));
    for (const m of p.autres_evenements || []) ess.push(ligneFait(m.libelle || 'Événement', m));
    ess.push(ligneFait('Décès', p.deces));
    ess.push(ligneFait('Sépulture', p.sepulture));

    // -- frise de vie
    const vie = [];
    const ajoutVie = (f, texte, cls) => { if (f?.date?.annee) vie.push({ an: f.date.annee, iso: f.date.iso || String(f.date.annee), texte, cls }); };
    ajoutVie(p.naissance || p.bapteme, `${accord(p, 'Naissance', 'Naissance')}${p.naissance?.lieu ? ' à ' + lieuCourt(p.naissance.lieu) : ''}`, '');
    for (const c of p.conjoints) {
      const cj = P.get(c.id);
      ajoutVie(c.mariage, `${c.statut === 'partenaires' ? 'Union' : 'Mariage'} avec ${cj ? nomAffiche(cj) : '?'}${c.mariage?.lieu ? ' à ' + lieuCourt(c.mariage.lieu) : ''}`, '');
      for (const a of c.autres || []) ajoutVie(a, `${a.libelle || 'Événement'} — ${cj ? nomAffiche(cj) : ''}`, '');
    }
    for (const e of enfantsDe(p)) ajoutVie(e.naissance || e.bapteme, `Naissance de ${accord(e, 'son fils', 'sa fille')} ${prenomsDe(e)}`, 'famille');
    for (const par of parentsIds(p).map((i) => P.get(i))) if (par.deces && anneeNaiss(p) && annee(par.deces) >= anneeNaiss(p)) ajoutVie(par.deces, `Décès de ${accord(par, 'son père', 'sa mère')} ${prenomsDe(par)}`, 'famille');
    for (const m of [...(p.metiers || []), ...(p.lieux_de_vie || []), ...(p.service_militaire || []), ...(p.autres_evenements || [])]) ajoutVie(m, [m.libelle, m.valeur, m.lieu && lieuCourt(m.lieu)].filter(Boolean).join(' — '), '');
    ajoutVie(p.deces, `Décès${p.deces?.lieu ? ' à ' + lieuCourt(p.deces.lieu) : ''}`, '');
    const n0 = anneeNaiss(p), d0 = anneeDeces(p) ?? (p.vivant ? new Date().getFullYear() : n0 ? n0 + 80 : null);
    if (n0 && d0) {
      const regions = new Set(['monde']);
      const toutsLieux = [p.naissance, p.bapteme, p.deces, p.sepulture, ...p.conjoints.map((c) => c.mariage), ...(p.lieux_de_vie || [])].filter(Boolean).map((f) => lieu(f.lieu)).filter(Boolean);
      for (const l of toutsLieux) {
        regions.add(l.pays);
        if (/rhin|alsace|wittisheim|artolsheim|heidolsheim|niffer/i.test(l.nom)) regions.add('Alsace');
        if (/gironde|pauillac|médoc|medoc/i.test(l.nom)) regions.add('Gironde');
      }
      for (const c of A.contexte) {
        const an = Number(c.date.slice(0, 4));
        if (an >= n0 && an <= d0 && c.regions.some((x) => regions.has(x))) vie.push({ an, iso: c.date, texte: c.titre, cls: 'histoire', source: c.source, detail: c.texte });
      }
    }
    vie.sort((a, b) => a.iso.localeCompare(b.iso));

    // -- famille
    const parents = parentsIds(p).map((i) => P.get(i));
    const fs = freresSoeurs(p);
    const conj = p.conjoints.map((c) => ({ c, p: P.get(c.id) })).filter((x) => x.p);
    const enf = enfantsDe(p);
    const blocFamille = (titre, liste) => (liste.length ? `<div class="famille-bloc"><h3>${titre}</h3>${liste.join('')}</div>` : '');

    const photos = (p.photos || []).filter((x) => !x.decoupe);
    const recit = p.biographie;

    main.innerHTML = `
    <div class="page">
      <header class="fiche-entete">
        ${medaillon(p, 'grand')}
        <div>
          ${relation(p) ? `<p class="surtitre">${h(relation(p))}</p>` : ''}
          <h1>${h(prenomsDe(p))} ${h(nomDe(p))}</h1>
          ${p.nom_usage && norm(p.nom_usage) !== norm(nomDe(p)) ? `<p class="nee">Nom d’usage : ${h(propre(p.nom_usage))}</p>` : ''}
          ${p.surnom ? `<p class="nee">Dit${accord(p, '', 'e')} « ${h(p.surnom)} »</p>` : ''}
          ${periode(p) ? `<p class="vie">${h(periode(p))}</p>` : ''}
          <div class="etiquettes">${puceBranche(p)}${p.masque ? '<span class="puce">Personne vivante : informations réservées</span>' : ''}${lienDouteux(p) ? '<a class="puce puce-douteux" href="#s-famille">Lien avec ses parents non vérifié</a>' : ''}</div>
          ${(p.signalement || []).length ? `<div class="signalement"><span class="signalement-titre">Signalement${p.signalement[0].date ? ' (' + p.signalement[0].date + ')' : ''}</span>${p.signalement.map((x) => `<p>${h(cap(x.texte))}</p>`).join('')}</div>` : ''}
          <div class="fiche-actions">
            <a class="bouton secondaire" href="#/arbre/${p.id}">${ICONES.arbre} ${p.generation || parentsIds(p).length ? 'Ses ancêtres' : 'Dans l’arbre'}</a>
            ${enf.length ? `<a class="bouton secondaire" href="#/arbre/${p.id}?vue=desc">${ICONES.arbre} Ses descendants</a>` : ''}
          </div>
        </div>
      </header>

      ${p.masque ? '' : `<nav class="sommaire" aria-label="Sur cette fiche">
        <a href="#s-essentiel">L’essentiel</a>
        <a href="#s-histoire">Son histoire</a>
        ${(p.documents || []).length ? `<a href="#s-documents" class="fort">Documents (${p.documents.length})</a>` : ''}
        ${photos.length ? `<a href="#s-photos">Photos (${photos.length})</a>` : ''}
        ${p.frise || vie.length > 1 ? `<a href="#s-vie">Sa vie en dates</a>` : ''}
        <a href="#s-sources">Sources</a>
        <a href="#s-famille" class="seulement-telephone">Famille</a>
      </nav>`}
      <div class="fiche-corps">
        <div>
          ${p.masque ? '' : `
          <h2 id="s-essentiel">L’essentiel</h2>
          ${ess.filter(Boolean).length ? `<ul class="essentiel">${ess.join('')}</ul>` : '<p class="vide">Aucune information pour l’instant.</p>'}


          <h2 id="s-histoire">Son histoire</h2>
          ${recit ? `<div class="recit">${recit}</div>` : `<p class="vide">Son histoire reste à écrire. Vous avez un souvenir, une photo, un document ? Ils trouveront leur place ici.</p>`}

          ${(p.notes || []).length ? `<h3>Notes de l’arbre familial</h3>${p.notes.map((n) => `<div class="note-arbre">${h(n)}<span class="qui">Note de l’arbre MyHeritage — à confirmer</span></div>`).join('')}` : ''}

          ${(p.anecdotes || []).length ? `<h2>Anecdotes</h2>${p.anecdotes.map((a) => `<div class="note-arbre">${h(a.texte)}<span class="qui">${h(a.source || '')} ${puceConfiance(a.confiance)}</span></div>`).join('')}` : ''}

          ${(p.documents || []).length ? `<h2 id="s-documents">Documents d’archives (${p.documents.length})</h2>
          <div class="documents">${p.documents.map((d, i) => `<article class="document">
            ${d.fichier && /.(jpe?g|png|webp|gif)$/i.test(d.fichier) ? `<button class="document-image" data-doc="${i}" title="Agrandir le document"><img src="${h(d.fichier)}" alt="${h(d.titre || 'Document')}" loading="lazy"><span>Agrandir</span></button>` : d.fichier ? `<a href="${h(d.fichier)}" target="_blank">Ouvrir le document</a>` : ''}
            <div class="document-texte">
              <h3>${h(d.titre || d.type || 'Document')}</h3>
              <p class="document-meta">${h(cap(d.type || ''))}${d.date ? ' · ' + h(dateFr({ iso: String(d.date) })) : ''}${d.source && A.sources[d.source] ? ' · ' + h(A.sources[d.source].titre) : ''}</p>
              ${d.proprietaire && P.get(d.proprietaire) ? `<p class="document-meta">Document rattaché à la fiche de <a href="#/personne/${d.proprietaire}">${h(nomAffiche(P.get(d.proprietaire)))}</a>, qui concerne aussi ${h(prenomsDe(p))}.</p>` : ''}
              ${d.version_moderne ? `<h4>Ce que dit le document</h4><p>${h(d.version_moderne)}</p>` : ''}
              ${d.transcription ? `<details open><summary>Transcription exacte</summary><p class="transcription">${h(d.transcription)}</p></details>` : ''}
              ${[].concat(d.notes || []).map((n) => `<p class="document-meta">${h(n)}</p>`).join('')}
            </div>
          </article>`).join('')}</div>` : ''}

          ${p.frise ? `<h2 id="s-vie">Sa vie en dates</h2><div class="recit">${p.frise}</div>` : vie.length > 1 ? `<h2 id="s-vie">Sa vie en dates</h2>
          <ol class="frise-vie">${vie.map((v) => `<li class="${v.cls}"><span class="an">${v.an}</span>${h(v.texte)}${v.detail ? `<br><small>${h(v.detail)} — <a href="${h(v.source.url)}" target="_blank" rel="noopener">${h(v.source.titre)}</a></small>` : ''}</li>`).join('')}</ol>` : ''}

          ${photos.length ? `<h2 id="s-photos">Photos</h2><div class="galerie-fiche">${photos.map((ph, i) => `<button class="vignette" data-photo="${i}"><img src="${h(ph.fichier)}" alt="${h(ph.legende || 'Photo de ' + nomAffiche(p))}" loading="lazy"></button>`).join('')}</div>` : ''}


          ${(p.conflits || []).filter((c) => !c.resolu).length ? `<h2>Informations contradictoires</h2>${p.conflits.filter((c) => !c.resolu).map((c) => `<div class="encart encart-conflit"><h3>${h(cap(c.champ))}</h3><p>${h(c.texte || '')}</p></div>`).join('')}` : ''}
          ${(p.conflits || []).some((c) => c.resolu) ? `<details class="ecarts"><summary>Écarts entre les sources, expliqués (${p.conflits.filter((c) => c.resolu).length})</summary>${p.conflits.filter((c) => c.resolu).map((c) => `<div class="encart encart-ecart"><h3>${h(cap(c.champ))}</h3><p>${h(c.texte || '')}</p>${c.resolution ? `<p class="resolution">${h(c.resolution.replace(/^Tri du [^:]+: /, 'Explication : '))}</p>` : ''}</div>`).join('')}</details>` : ''}

          ${(p.pistes || []).length ? `<h2>Pistes de recherche</h2><div class="encart encart-question"><p>Trouvées dans les archives, pas encore vérifiées :</p><ul>${p.pistes.map((x) => `<li>${h(x)}</li>`).join('')}</ul></div>` : ''}

          ${(p.questions || []).length ? `<h2>Ce qu’on aimerait savoir</h2><div class="encart encart-question"><ul>${p.questions.map((q) => `<li>${h(q)}</li>`).join('')}</ul></div>` : ''}

          ${blocQuestionsFiche(p)}

          ${listeSources.length || (p.citations || []).length ? `<h2 id="s-sources">Sources</h2>
          <ol class="sources-liste" id="sources">${listeSources.map((s, i) => {
            const src = A.sources[s.id] || { titre: s.id };
            const nat = src.nature === 'enregistrement' ? '<span class="nature enregistrement">Document</span>' : '<span class="nature arbre">Arbre en ligne — piste à vérifier</span>';
            return `<li id="src-${i + 1}">${nat}<br><b>${h(src.titre)}</b>${src.auteur ? ` — ${h(src.auteur)}` : ''}${s.page ? ` — ${h(s.page)}` : ''}${src.url ? ` · <a href="${h(src.url)}" target="_blank" rel="noopener">lien</a>` : ''}${s.extrait || s.texte ? `<blockquote>${h(s.extrait || s.texte)}</blockquote>` : ''}</li>`;
          }).join('')}</ol>
          ${(p.citations || []).length ? `<details><summary>Ce que disent les arbres et relevés consultés (${p.citations.length})</summary><ul class="sources-liste">${p.citations.map((c) => `<li style="padding-left:0"><b>${h(A.sources[c.id]?.titre || c.id)}</b><blockquote>${h(c.texte)}</blockquote></li>`).join('')}</ul></details>` : ''}
          <div class="legende-confiance">${['confirmé', 'probable', 'hypothèse'].map((c) => puceConfiance(c)).join('')}<span>Survolez ou touchez une étiquette pour son explication.</span></div>` : ''}
          `}
        </div>
        <aside aria-label="Famille">
          <h2 id="s-famille">Famille</h2>
          ${blocFamille('Parents', parents.map((x) => cartePersonne(x)))}
          ${parents.length && p.filiation ? `<div class="filiation filiation-${slugStatut(p.filiation.statut)}"><strong>${h(TEXTE_FILIATION[p.filiation.statut] || '')}</strong>${p.filiation.preuve ? `<br>${h(p.filiation.preuve)}` : ''}</div>` : ''}
          ${blocFamille(conj.length > 1 ? 'Conjoints' : conj[0]?.c.statut === 'mariés' ? accord(p, 'Épouse', 'Époux') : accord(p, 'Compagne', 'Compagnon'), conj.map((x) => cartePersonne(x.p)))}
          ${blocFamille(`Enfants (${enf.length})`, enf.map((x) => cartePersonne(x)))}
          ${blocFamille(`Frères et sœurs (${fs.length})`, fs.map((x) => { const l = libelleFratrie(p, x); return cartePersonne(x, l.startsWith('Demi') ? l + (periode(x) ? ' · ' + periode(x) : '') : undefined); }))}
          ${!parents.length && !conj.length && !enf.length && !fs.length ? '<p class="vide">Aucun lien familial connu.</p>' : ''}
        </aside>
      </div>
    </div>`;

    main.querySelectorAll('.lien-source').forEach((b) => b.addEventListener('click', () => {
      const cible = document.getElementById('src-' + b.dataset.src);
      if (!cible) return;
      document.querySelectorAll('.sources-liste li.surligne').forEach((x) => x.classList.remove('surligne'));
      cible.classList.add('surligne');
      cible.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }));
    main.querySelectorAll('[data-photo]').forEach((b) => b.addEventListener('click', () => ouvrirVisionneuse(photos.map((ph) => ({ ...ph, qui: p })), Number(b.dataset.photo))));
    brancherFormulaires(main);
    main.querySelectorAll('[data-doc]').forEach((b) => b.addEventListener('click', () => ouvrirVisionneuse(p.documents.filter((d) => /.(jpe?g|png|webp|gif)$/i.test(d.fichier || '')).map((d) => ({ fichier: d.fichier, legende: d.titre, personnes: [p.id] })), p.documents.filter((d, j) => j < Number(b.dataset.doc) && /.(jpe?g|png|webp|gif)$/i.test(d.fichier || '')).length)));
    main.querySelectorAll('.sommaire a').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); document.getElementById(a.getAttribute('href').slice(1))?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }));
    brancherIllustrations(main.querySelector('.recit'), [p.id]);
  }

  /** Images des récits : un toucher ouvre la visionneuse, avec toutes les images du récit à la suite */
  function brancherIllustrations(racine, personnes = []) {
    if (!racine) return;
    const figs = [...racine.querySelectorAll('figure.illustration')];
    const liste = figs.map((f) => ({ fichier: f.querySelector('img').getAttribute('src'), legende: f.querySelector('figcaption')?.textContent || '', personnes }));
    figs.forEach((f, i) => f.querySelector('img').addEventListener('click', () => ouvrirVisionneuse(liste, i)));
  }

  // ================================================================ VISIONNEUSE
  const vis = document.getElementById('visionneuse');
  let visListe = [], visIndex = 0, visRetour = null;
  function ouvrirVisionneuse(liste, i) {
    visListe = liste; visIndex = i; visRetour = document.activeElement;
    vis.hidden = false; document.body.style.overflow = 'hidden';
    dessinerVisionneuse();
    vis.querySelector('.fermer').focus();
  }
  function dessinerVisionneuse() {
    const ph = visListe[visIndex];
    const qui = (ph.personnes || [ph.qui?.id]).map((id) => P.get(id)).filter(Boolean);
    vis.innerHTML = `
      <div class="haut"><button class="fermer" aria-label="Fermer">${ICONES.fermer}</button></div>
      <div class="centre">
        <button class="prec" aria-label="Photo précédente" ${visListe.length < 2 ? 'hidden' : ''}>${ICONES.gauche}</button>
        <img src="${h(ph.fichier)}" alt="${h(ph.legende || '')}">
        <button class="suiv" aria-label="Photo suivante" ${visListe.length < 2 ? 'hidden' : ''}>${ICONES.droite}</button>
      </div>
      <div class="bas">${ph.legende ? `<div>${h(ph.legende)}</div>` : ''}${qui.map((q) => `<a href="#/personne/${q.id}">${h(nomAffiche(q))}</a>`).join(', ')}${ph.date ? ' · ' + h(ph.date) : ''}<div style="opacity:.7;font-size:.85rem;margin-top:4px">${visIndex + 1} / ${visListe.length}</div></div>`;
    vis.querySelector('.fermer').onclick = fermerVisionneuse;
    const img = vis.querySelector('.centre img');
    img.title = 'Cliquer pour zoomer';
    img.onclick = () => { const z = img.classList.toggle('zoom'); vis.querySelector('.centre').classList.toggle('zoome', z); img.title = z ? 'Cliquer pour revenir' : 'Cliquer pour zoomer'; };
    vis.querySelector('.prec').onclick = () => { visIndex = (visIndex - 1 + visListe.length) % visListe.length; dessinerVisionneuse(); };
    vis.querySelector('.suiv').onclick = () => { visIndex = (visIndex + 1) % visListe.length; dessinerVisionneuse(); };
    vis.querySelectorAll('.bas a').forEach((a) => a.addEventListener('click', fermerVisionneuse));
  }
  function fermerVisionneuse() { vis.hidden = true; document.body.style.overflow = ''; visRetour?.focus?.(); }
  document.addEventListener('keydown', (e) => {
    if (!vis.hidden) {
      if (e.key === 'Escape') fermerVisionneuse();
      if (e.key === 'ArrowLeft') vis.querySelector('.prec')?.click();
      if (e.key === 'ArrowRight') vis.querySelector('.suiv')?.click();
    } else if (e.key === 'Escape') fermerFeuille();
  });
  let toucheX = null;
  vis.addEventListener('touchstart', (e) => { toucheX = e.touches[0].clientX; }, { passive: true });
  vis.addEventListener('touchend', (e) => {
    if (toucheX == null) return;
    const dx = e.changedTouches[0].clientX - toucheX; toucheX = null;
    if (Math.abs(dx) > 50) vis.querySelector(dx > 0 ? '.prec' : '.suiv')?.click();
  });

  // ================================================================ FEUILLE (choix sur un nœud de l'arbre)
  const feuille = document.getElementById('feuille');
  function ouvrirFeuille(p, vue) {
    feuille.innerHTML = `
      <button class="fermer" aria-label="Fermer">×</button>
      <div class="tete">${medaillon(p)}<div><b>${h(nomAffiche(p))}</b><span>${h([relation(p), periode(p)].filter(Boolean).join(' · '))}</span></div></div>
      <div class="actions">
        <a class="bouton" href="#/personne/${p.id}">${ICONES.fiche} Voir sa fiche</a>
        <a class="bouton secondaire" href="#/arbre/${p.id}?vue=${vue}${feuille.dataset.g && feuille.dataset.g !== '4' ? '&g=' + feuille.dataset.g : ''}">${ICONES.cible} Centrer l’arbre sur ${accord(p, 'lui', 'elle')}</a>
        ${vue === 'asc' && p.enfants.length ? `<a class="bouton secondaire" href="#/arbre/${p.id}?vue=desc">${ICONES.arbre} Voir ses descendants</a>` : ''}
        ${vue === 'desc' && parentsIds(p).length ? `<a class="bouton secondaire" href="#/arbre/${p.id}?vue=asc">${ICONES.arbre} Voir ses ancêtres</a>` : ''}
      </div>`;
    feuille.hidden = false;
    feuille.querySelector('.fermer').onclick = fermerFeuille;
    feuille.querySelector('.bouton').focus();
  }
  function fermerFeuille() { feuille.hidden = true; }

  // ================================================================ ARBRE
  function pageArbre(r) {
    const centre = P.get(r.id) || P.get(RACINE);
    const vue = r.params.get('vue') === 'desc' ? 'desc' : 'asc';
    const nbGen = Number(r.params.get('g')) || 4; // nombre de générations affichées (99 = toutes)
    // frères et sœurs de chaque ancêtre, sous sa case (vue des ancêtres ; affichés par défaut)
    const avecFratrie = vue === 'asc' && r.params.get('f') !== '0';
    // mise en évidence des ancêtres d'un pays ou d'une région (?ou=France ou ?ou=France|Provence)
    const ou = r.params.get('ou') || '';
    const [ouPays, ouRegion] = ou.split('|');
    const evidence = new Set(ou && A.meta.origines ? A.meta.origines.liste.filter((o) => o.pays === ouPays).flatMap((o) => o.regions.filter((x) => !ouRegion || x.nom === ouRegion).flatMap((x) => x.personnes || [])) : []);
    const lienArbre = (id, v = vue, g = nbGen, f = avecFratrie, o = ou) => `#/arbre/${id}?vue=${v}${g !== 4 ? '&g=' + g : ''}${v === 'asc' && !f ? '&f=0' : ''}${o ? '&ou=' + encodeURIComponent(o) : ''}`;
    document.title = `Arbre de ${nomAffiche(centre)} — ${A.meta.titre}`;
    main.innerHTML = `
      <div class="page-arbre">
        <div class="arbre-barre">
          <div class="qui">${vue === 'asc' ? 'Les ancêtres de' : 'Les descendants de'} ${h(nomAffiche(centre))}<small>Glissez pour vous déplacer, pincez ou utilisez + et − pour zoomer. Touchez une personne pour ouvrir sa fiche.</small></div>
          <div class="segment" role="group" aria-label="Type de vue">
            <button aria-pressed="${vue === 'asc'}" data-vue="asc">Ascendants</button>
            <button aria-pressed="${vue === 'desc'}" data-vue="desc">Descendants</button>
          </div>
          <div class="segment" role="group" aria-label="Nombre de générations">
            ${[[3, '3'], [4, '4'], [5, '5'], [99, 'Toutes']].map(([g, l]) => `<button aria-pressed="${nbGen === g}" data-g="${g}">${l}</button>`).join('')}
          </div>
          ${vue === 'asc' ? `<div class="segment" role="group" aria-label="Frères et sœurs">
            <button aria-pressed="${avecFratrie}" data-f="1">Avec frères et sœurs</button>
            <button aria-pressed="${!avecFratrie}" data-f="0">Sans</button>
          </div>` : ''}
          <select class="champ" id="choix-personne" aria-label="Centrer sur une personne" style="flex:0 1 280px;min-height:46px">
            <option value="">Centrer sur…</option>
            ${[...A.personnes].sort((a, b) => nomAffiche(a).localeCompare(nomAffiche(b), 'fr')).map((p) => `<option value="${p.id}">${h(nomAffiche(p))}${periode(p) ? ' (' + h(periode(p)) + ')' : ''}</option>`).join('')}
          </select>
        </div>
        ${ou ? `<div class="arbre-evidence"><span><b>${evidence.size}</b> ancêtre${evidence.size > 1 ? 's' : ''} en évidence : <b>${h(ouRegion || ouPays)}</b>${ouRegion && ouPays !== 'À retrouver' ? ' (' + h(ouPays) + ')' : ''}</span><a href="${lienArbre(centre.id, vue, nbGen, avecFratrie, '')}">Tout afficher</a><a href="#/" data-retour-origines>Retour aux origines</a></div>` : ''}
        <div class="arbre-zone" id="zone">
          <svg id="svg-arbre" role="img" aria-label="Arbre généalogique"><g id="monde"></g></svg>
          <div class="zoom">
            <button data-z="in" aria-label="Zoomer">${ICONES.plus}</button>
            <button data-z="out" aria-label="Dézoomer">${ICONES.moins}</button>
            <button data-z="fit" aria-label="Recentrer">${ICONES.cible}</button>
          </div>
        </div>
      </div>`;
    main.querySelectorAll('[data-vue]').forEach((b) => b.onclick = () => { location.hash = lienArbre(centre.id, b.dataset.vue); });
    main.querySelectorAll('[data-g]').forEach((b) => b.onclick = () => { location.hash = lienArbre(centre.id, vue, Number(b.dataset.g)); });
    main.querySelectorAll('[data-f]').forEach((b) => b.onclick = () => { location.hash = lienArbre(centre.id, vue, nbGen, b.dataset.f === '1'); });
    main.querySelector('#choix-personne').onchange = (e) => { if (e.target.value) location.hash = lienArbre(e.target.value); };

    // ---- mise en page
    const W = 250, H = 86, GX = 70, GY = 18;
    const noeuds = [], liens = [];
    let feuilleSuiv = 0;
    const vus = new Set();
    // Vue des ancêtres : placement en pixels, chaque case pouvant porter sous elle la liste des frères et sœurs.
    const H2 = 46, G2 = 6; // hauteur et écart des petites cases « frère / sœur »
    const hauteurBloc = (n) => H + (n.fratrie && n.fratrie.length ? 8 + n.fratrie.length * (H2 + G2) - G2 : 0);
    let curseur = 0;
    function placerAsc(p, prof) {
      const n = { p, prof, yy: 0, fratrie: avecFratrie && !vus.has(p.id) ? freresSoeurs(p) : [] };
      noeuds.push(n);
      const par = vus.has(p.id) ? [] : parentsIds(p).map((i) => P.get(i));
      vus.add(p.id);
      // ordre : père en haut, mère en bas
      par.sort((a, b) => (a.sexe === 'M' ? -1 : 1) - (b.sexe === 'M' ? -1 : 1));
      const hb = hauteurBloc(n);
      if (!par.length || prof >= nbGen - 1) { n.yy = curseur; curseur += hb + GY; n.coupe = par.length > 0; return n; }
      const debut = curseur;
      const enf = par.map((x) => placerAsc(x, prof + 1));
      const milieu = enf.reduce((s, x) => s + x.yy + H / 2, 0) / enf.length;
      n.yy = Math.max(debut, milieu - H / 2);
      curseur = Math.max(curseur, n.yy + hb + GY);
      enf.forEach((x) => liens.push([n, x]));
      return n;
    }
    function placerDesc(p, prof) {
      const n = { p, prof, y: 0, conj: p.conjoints.map((c) => P.get(c.id)).filter(Boolean) };
      noeuds.push(n);
      const enf = vus.has(p.id) ? [] : enfantsDe(p);
      vus.add(p.id);
      if (!enf.length || prof >= nbGen - 1) { n.y = feuilleSuiv++; n.coupe = enf.length > 0; return n; }
      const e = enf.map((x) => placerDesc(x, prof + 1));
      n.y = e.reduce((s, x) => s + x.y, 0) / e.length;
      e.forEach((x) => liens.push([n, x]));
      return n;
    }
    if (vue === 'asc') placerAsc(centre, 0); else placerDesc(centre, 0);
    for (const n of noeuds) { n.x = n.prof * (W + GX); if (vue === 'desc') n.yy = n.y * (H + GY); }

    const g = main.querySelector('#monde');
    const svgNS = 'http://www.w3.org/2000/svg';
    let svgTxt = '<defs><clipPath id="clip-med"><circle cx="40" cy="43" r="27"/></clipPath></defs>';
    for (const [a, b] of liens) {
      const x1 = a.x + W, y1 = a.yy + H / 2, x2 = b.x, y2 = b.yy + H / 2, xm = x1 + GX / 2;
      svgTxt += `<path class="lien-arbre" d="M${x1},${y1} H${xm} V${y2} H${x2}"/>`;
    }
    const coupe = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
    for (const n of noeuds) {
      const p = n.p;
      const f = portrait(p);
      const b = BR.get(p.branche);
      const coul = b ? getComputedStyle(document.documentElement).getPropertyValue(b.couleur.slice(4, -1)).trim() : '#cdbfae';
      const conj = n.conj && n.conj.length ? '∞ ' + n.conj.map((c) => prenomsDe(c).split(' ')[0] + ' ' + cap(nomDe(c).toLowerCase())).join(', ') : '';
      svgTxt += `<g class="noeud${p.id === centre.id ? ' racine' : ''}${lienDouteux(p) ? ' douteux' : ''}${ou ? (evidence.has(p.id) ? ' en-evidence' : ' estompe') : ''}" transform="translate(${n.x},${n.yy})" data-id="${p.id}" tabindex="0" role="button" aria-label="${h(nomAffiche(p))} ${h(periode(p))}">
        <rect class="boite" width="${W}" height="${H}" rx="12"/>
        <rect x="0" y="10" width="4" height="${H - 20}" rx="2" fill="${coul}"/>
        ${f ? `<image href="${h(f)}" x="13" y="16" width="54" height="54" clip-path="url(#clip-med)" preserveAspectRatio="xMidYMid slice"/>`
            : `<circle cx="40" cy="43" r="27" fill="var(--surface-2)"/><text class="initiales" x="40" y="49" text-anchor="middle">${h(initiales(p))}</text>`}
        <text class="n1" x="78" y="${conj ? 27 : 32}">${h(coupe(prenomsDe(p), 21))}</text>
        <text class="n2" x="78" y="${conj ? 45 : 51}">${h(coupe(nomDe(p), 21))}</text>
        <text class="d" x="78" y="${conj ? 63 : 70}">${h(periode(p))}</text>
        ${conj ? `<text class="c" x="78" y="78">${h(coupe(conj, 26))}</text>` : ''}
        ${n.coupe ? `<g transform="translate(${W + 6},${H / 2 - 11})"><circle cx="11" cy="11" r="11" fill="var(--accent-doux)"/><text x="11" y="16" text-anchor="middle" style="font-size:15px;font-weight:700;fill:var(--accent-fonce)">+</text></g>` : ''}
      </g>`;
      // frères et sœurs : petites cases sous la personne, reliées par un trait
      if (n.fratrie && n.fratrie.length) {
        const xl = n.x + 9, y0 = n.yy + H + 8;
        const centres = n.fratrie.map((s, i) => y0 + i * (H2 + G2) + H2 / 2);
        svgTxt += `<path class="lien-fratrie" d="M${xl},${n.yy + H} V${centres.at(-1)}${centres.map((c) => ` M${xl},${c} H${n.x + 22}`).join('')}"/>`;
        n.fratrie.forEach((s, i) => {
          const nomS = `${prenomsDe(s)} ${cap(nomDe(s).toLowerCase())}`.trim();
          svgTxt += `<g class="noeud mini${lienDouteux(s) ? ' douteux' : ''}${ou ? ' estompe' : ''}" transform="translate(${n.x + 22},${y0 + i * (H2 + G2)})" data-id="${s.id}" tabindex="0" role="button" aria-label="${h(libelleFratrie(n.p, s))} : ${h(nomAffiche(s))} ${h(periode(s))}">
            <rect class="boite" width="${W - 22}" height="${H2}" rx="9"/>
            <text class="n1" x="12" y="19">${h(coupe(nomS, 28))}</text>
            <text class="d" x="12" y="37">${h(libelleFratrie(n.p, s))}${periode(s) ? ' · ' + h(periode(s)) : ''}</text>
          </g>`;
        });
      }
    }
    g.innerHTML = svgTxt;
    main.querySelector('[data-retour-origines]')?.addEventListener('click', (e) => { e.preventDefault(); location.hash = '#/'; setTimeout(() => document.getElementById('origines')?.scrollIntoView({ block: 'start' }), 80); });

    // ---- interactions : déplacement / zoom
    const zone = main.querySelector('#zone');
    const svg = main.querySelector('#svg-arbre');
    const t = { x: 0, y: 0, k: 1 };
    const appliquer = () => g.setAttribute('transform', `translate(${t.x},${t.y}) scale(${t.k})`);
    const largeur = Math.max(...noeuds.map((n) => n.x)) + W, hauteur = Math.max(...noeuds.map((n) => n.yy + (vue === 'asc' ? hauteurBloc(n) : H)));
    function ajuster() {
      const zw = zone.clientWidth, zh = zone.clientHeight;
      t.k = Math.min(1.1, Math.max(0.35, Math.min((zw - 40) / largeur, (zh - 40) / hauteur)));
      const racineN = noeuds[0];
      if (largeur * t.k < zw) t.x = (zw - largeur * t.k) / 2; else t.x = 20;
      t.y = zh / 2 - (racineN.yy + H / 2) * t.k;
      if (hauteur * t.k < zh) t.y = (zh - hauteur * t.k) / 2;
      appliquer();
    }
    function zoomer(f, cx = zone.clientWidth / 2, cy = zone.clientHeight / 2) {
      const k = Math.min(2.5, Math.max(0.2, t.k * f));
      t.x = cx - (cx - t.x) * (k / t.k); t.y = cy - (cy - t.y) * (k / t.k); t.k = k; appliquer();
    }
    // Ouverture : zoom lisible, centré sur la personne choisie (le bouton cible donne la vue d'ensemble)
    function lisible() {
      const zw = zone.clientWidth, zh = zone.clientHeight;
      const fit = Math.min((zw - 40) / largeur, (zh - 40) / hauteur);
      t.k = Math.min(1, Math.max(fit, zw < 600 ? 0.62 : 0.78));
      const racineN = noeuds[0];
      t.x = largeur * t.k < zw ? (zw - largeur * t.k) / 2 : 24;
      t.y = zh / 2 - (racineN.yy + H / 2) * t.k;
      // téléphone : cadrer la personne et ses parents (sinon les parents sortent de l'écran)
      const cadre = noeuds.filter((n) => n.prof <= 1);
      if (zw < 600 && cadre.length > 1) {
        const x1 = Math.min(...cadre.map((n) => n.x)), x2 = Math.max(...cadre.map((n) => n.x)) + W;
        const y1 = Math.min(...cadre.map((n) => n.yy)), y2 = Math.max(...cadre.map((n) => n.yy)) + H;
        t.k = Math.min(0.9, Math.max(0.5, Math.min((zw - 32) / (x2 - x1), (zh - 32) / (y2 - y1))));
        t.x = (x2 - x1) * t.k <= zw - 32 ? zw / 2 - ((x1 + x2) / 2) * t.k : 16 - x1 * t.k;
        t.y = zh / 2 - ((y1 + y2) / 2) * t.k;
      }
      appliquer();
    }
    lisible();
    // Mise en évidence d'une région : cadrer la vue sur les cases concernées (toutes visibles si possible, sinon centrées)
    const enEvidence = noeuds.filter((n) => evidence.has(n.p.id));
    if (enEvidence.length) {
      const x1 = Math.min(...enEvidence.map((n) => n.x)), x2 = Math.max(...enEvidence.map((n) => n.x)) + W;
      const y1 = Math.min(...enEvidence.map((n) => n.yy)), y2 = Math.max(...enEvidence.map((n) => n.yy)) + H;
      const zw = zone.clientWidth, zh = zone.clientHeight;
      t.k = Math.min(1, Math.max(0.3, Math.min((zw - 60) / (x2 - x1), (zh - 60) / (y2 - y1))));
      t.x = zw / 2 - ((x1 + x2) / 2) * t.k;
      t.y = zh / 2 - ((y1 + y2) / 2) * t.k;
      appliquer();
    }
    main.querySelectorAll('[data-z]').forEach((b) => b.onclick = () => (b.dataset.z === 'in' ? zoomer(1.25) : b.dataset.z === 'out' ? zoomer(0.8) : ajuster()));
    main.querySelector('[data-z="fit"]').setAttribute('aria-label', 'Vue d’ensemble');
    zone.addEventListener('wheel', (e) => { e.preventDefault(); const r0 = zone.getBoundingClientRect(); zoomer(e.deltaY < 0 ? 1.12 : 0.89, e.clientX - r0.left, e.clientY - r0.top); }, { passive: false });

    const pointeurs = new Map();
    let depart = null, distance0 = null, bouge = false;
    zone.addEventListener('pointerdown', (e) => {
      if (e.target.closest('.zoom')) return;
      zone.setPointerCapture(e.pointerId);
      pointeurs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      depart = { x: e.clientX, y: e.clientY, tx: t.x, ty: t.y }; bouge = false;
      if (pointeurs.size === 2) { const [a, b] = [...pointeurs.values()]; distance0 = { d: Math.hypot(a.x - b.x, a.y - b.y), k: t.k }; }
      zone.classList.add('glisse');
    });
    zone.addEventListener('pointermove', (e) => {
      if (!pointeurs.has(e.pointerId)) return;
      pointeurs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointeurs.size === 2 && distance0) {
        const [a, b] = [...pointeurs.values()];
        const r0 = zone.getBoundingClientRect();
        const f = (distance0.k * Math.hypot(a.x - b.x, a.y - b.y) / distance0.d) / t.k;
        zoomer(f, (a.x + b.x) / 2 - r0.left, (a.y + b.y) / 2 - r0.top); bouge = true; return;
      }
      if (!depart) return;
      const dx = e.clientX - depart.x, dy = e.clientY - depart.y;
      if (Math.abs(dx) + Math.abs(dy) > 6) bouge = true;
      t.x = depart.tx + dx; t.y = depart.ty + dy; appliquer();
    });
    const fin = (e) => {
      pointeurs.delete(e.pointerId);
      if (pointeurs.size < 2) distance0 = null;
      if (!pointeurs.size) {
        zone.classList.remove('glisse');
        if (!bouge) {
          const noeud = document.elementFromPoint(e.clientX, e.clientY)?.closest('.noeud');
          if (noeud) { feuille.dataset.g = nbGen; ouvrirFeuille(P.get(noeud.dataset.id), vue); }
        }
        depart = null;
      }
    };
    zone.addEventListener('pointerup', fin);
    zone.addEventListener('pointercancel', fin);
    g.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target.closest('.noeud')) { e.preventDefault(); ouvrirFeuille(P.get(e.target.closest('.noeud').dataset.id), vue); } });
    const surRedim = () => lisible();
    window.addEventListener('resize', surRedim);
    nettoyage = () => window.removeEventListener('resize', surRedim);
  }

  // ================================================================ CARTE
  function pageCarte() {
    main.innerHTML = `
      <div class="page-carte">
        <div class="carte-panneau">
          <h1>Les lieux de la famille</h1>
          <p class="chapeau">Où nos ancêtres sont nés, se sont mariés, ont vécu et sont morts. Les traits suivent les déplacements d’une génération à l’autre.</p>
          <div class="couches" id="couches">
            <label><input type="checkbox" value="n" checked><span class="pastille" style="background:var(--ok)"></span> Naissances</label>
            <label><input type="checkbox" value="m" checked><span class="pastille" style="background:var(--accent)"></span> Mariages</label>
            <label><input type="checkbox" value="v" checked><span class="pastille" style="background:#b08a3e"></span> Lieux de vie</label>
            <label><input type="checkbox" value="d" checked><span class="pastille" style="background:var(--encre-2)"></span> Décès et sépultures</label>
            <label><input type="checkbox" value="t" checked><span class="trait"></span> Déplacements des ancêtres directs</label>
            <label><input type="checkbox" value="direct"> Seulement les ancêtres directs</label>
          </div>
          <div id="legende-branches"></div>
        </div>
        <div id="carte"></div>
      </div>`;
    if (!window.L) { main.querySelector('#carte').innerHTML = '<p class="carte-hors-ligne">La carte a besoin d’une connexion Internet pour s’afficher.</p>'; return; }
    const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
    const carte = L.map('carte', { zoomControl: true, scrollWheelZoom: true });
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, attribution: '© contributeurs OpenStreetMap' }).addTo(carte);
    const couche = L.layerGroup().addTo(carte);
    const COUL = { n: css('--ok'), m: css('--accent'), v: '#b08a3e', d: css('--encre-2') };
    const LIB = { n: 'Naissance', m: 'Mariage', v: 'A vécu', d: 'Décès' };

    function dessiner() {
      couche.clearLayers();
      const actifs = new Set([...main.querySelectorAll('#couches input:checked')].map((i) => i.value));
      const parLieu = new Map();
      const ajouter = (lieuId, type, p, f, texte) => {
        const l = lieu(lieuId);
        if (!l || l.lat == null || !actifs.has(type)) return;
        if (actifs.has('direct') && !p.generation) return;
        if (!parLieu.has(lieuId)) parLieu.set(lieuId, []);
        parLieu.get(lieuId).push({ type, p, an: annee(f), texte });
      };
      for (const p of A.personnes) {
        if (p.masque) continue;
        ajouter(p.naissance?.lieu || p.bapteme?.lieu, 'n', p, p.naissance || p.bapteme);
        for (const c of p.conjoints) if (c.mariage && p.sexe !== 'F') ajouter(c.mariage.lieu, 'm', p, c.mariage, `avec ${nomAffiche(P.get(c.id))}`);
        for (const c of p.conjoints) if (c.mariage && p.sexe === 'F' && !P.get(c.id)) ajouter(c.mariage.lieu, 'm', p, c.mariage);
        for (const v of p.lieux_de_vie || []) ajouter(v.lieu, 'v', p, v);
        ajouter(p.deces?.lieu || p.sepulture?.lieu, 'd', p, p.deces || p.sepulture);
      }
      const bornes = [];
      for (const [id, ev] of parLieu) {
        const l = lieu(id);
        const types = [...new Set(ev.map((e) => e.type))];
        const coul = COUL[types.length === 1 ? types[0] : (types.includes('n') ? 'n' : types[0])];
        const m = L.circleMarker([l.lat, l.lon], { radius: Math.min(7 + ev.length * 1.4, 18), color: '#fff', weight: 2, fillColor: coul, fillOpacity: .9 });
        ev.sort((a, b) => (a.an || 9999) - (b.an || 9999));
        m.bindPopup(`<h4>${h(propre(l.commune || l.nom))}</h4><small>${h(l.nom)}${l.note ? '<br>' + h(l.note) : ''}</small><ul>${ev.map((e) => `<li>${LIB[e.type]}${e.an ? ' ' + e.an : ''} : <a href="#/personne/${e.p.id}">${h(nomAffiche(e.p))}</a>${e.texte ? ' ' + h(e.texte) : ''}</li>`).join('')}</ul>`, { maxWidth: 320 });
        m.addTo(couche); bornes.push([l.lat, l.lon]);
      }
      if (actifs.has('t')) {
        for (const p of A.personnes.filter((x) => x.generation)) {
          const ln = lieu(p.naissance?.lieu || p.bapteme?.lieu);
          for (const par of parentsIds(p).map((i) => P.get(i))) {
            const lp = lieu(par.naissance?.lieu || par.bapteme?.lieu);
            if (!ln || !lp || ln.lat == null || lp.lat == null || (ln.lat === lp.lat && ln.lon === lp.lon)) continue;
            const b = BR.get(p.branche) || BR.get(par.branche);
            const coul = b ? css(b.couleur.slice(4, -1)) : css('--accent');
            L.polyline([[lp.lat, lp.lon], [ln.lat, ln.lon]], { color: coul, weight: 2.5, opacity: .75, dashArray: '6 6' })
              .bindPopup(`<a href="#/personne/${par.id}">${h(nomAffiche(par))}</a> (${h(lieuCourt(par.naissance?.lieu || par.bapteme?.lieu))}${anneeNaiss(par) ? ', ' + anneeNaiss(par) : ''})<br>↓<br><a href="#/personne/${p.id}">${h(nomAffiche(p))}</a> (${h(lieuCourt(p.naissance?.lieu || p.bapteme?.lieu))}${anneeNaiss(p) ? ', ' + anneeNaiss(p) : ''})`)
              .addTo(couche);
          }
        }
      }
      if (bornes.length && !dessiner.fait) { carte.fitBounds(bornes, { padding: [30, 30] }); dessiner.fait = true; }
    }
    main.querySelector('#couches').addEventListener('change', dessiner);
    main.querySelector('#legende-branches').innerHTML = '<p class="surtitre" style="margin-top:8px">Couleur des traits</p>' + A.branches.filter((b) => b.id !== 'proche')
      .map((b) => `<div style="display:flex;gap:10px;align-items:center;margin:6px 0"><span class="trait" style="border-color:${BR.get(b.id).couleur}"></span>${h(b.nom)}</div>`).join('');
    carte.setView([40, 3], 4);
    dessiner();
    setTimeout(() => carte.invalidateSize(), 50);
    nettoyage = () => carte.remove();
  }

  // ================================================================ FRISE
  function pageFrise(r) {
    const directs = r.params.get('tous') !== '1';
    const evs = [];
    for (const p of A.personnes) {
      if (p.masque || (directs && !p.generation)) continue;
      const pousser = (f, type, txt) => { if (f?.date?.annee) evs.push({ an: f.date.annee, iso: f.date.iso || String(f.date.annee), type, html: txt }); };
      const lien = `<a href="#/personne/${p.id}">${h(nomAffiche(p))}</a>`;
      const de = /^[aeiouyhàâéèêëîïôöûü]/i.test(nomAffiche(p)) ? 'd’' : 'de ';
      pousser(p.naissance || p.bapteme, 'n', `Naissance ${de}${lien}${(p.naissance || p.bapteme)?.lieu ? ' à ' + h(lieuCourt((p.naissance || p.bapteme).lieu)) : ''}`);
      for (const c of p.conjoints) if (c.mariage && (p.sexe === 'M' || !P.get(c.id) || (directs && !P.get(c.id).generation)))
        pousser(c.mariage, 'm', `Mariage ${de}${lien}${P.get(c.id) ? ' et <a href="#/personne/' + c.id + '">' + h(nomAffiche(P.get(c.id))) + '</a>' : ''}${c.mariage.lieu ? ' à ' + h(lieuCourt(c.mariage.lieu)) : ''}`);
      pousser(p.deces, 'd', `Décès ${de}${lien}${p.deces?.lieu ? ' à ' + h(lieuCourt(p.deces.lieu)) : ''}`);
    }
    for (const c of A.contexte) evs.push({ an: Number(c.date.slice(0, 4)), iso: c.date, type: 'h', html: `<strong>${h(c.titre)}</strong> — ${h(c.texte)} <a href="${h(c.source.url)}" target="_blank" rel="noopener">(source)</a>`, histoire: true });
    evs.sort((a, b) => a.iso.localeCompare(b.iso));
    const parAn = new Map();
    for (const e of evs) { if (!parAn.has(e.an)) parAn.set(e.an, []); parAn.get(e.an).push(e); }
    let siecle = null, html = '';
    for (const [an, liste] of parAn) {
      const s = Math.floor((an - 1) / 100) + 1;
      if (s !== siecle) { siecle = s; html += `<div class="frise-siecle">${s === 19 ? 'XIXᵉ' : s === 20 ? 'XXᵉ' : s === 21 ? 'XXIᵉ' : s === 18 ? 'XVIIIᵉ' : s + 'ᵉ'} siècle</div>`; }
      html += `<div class="frise-ligne"><div class="an">${an}</div><ul>${liste.map((e) => `<li class="${e.histoire ? 'histoire' : ''}"><span class="type type-${e.type}" aria-hidden="true">${{ n: 'N', m: 'M', d: 'D', h: 'H' }[e.type]}</span><span>${e.html}</span></li>`).join('')}</ul></div>`;
    }
    main.innerHTML = `
      <div class="page page-etroite">
        <p class="surtitre">Frise chronologique</p>
        <h1>Deux siècles d’histoire familiale</h1>
        <p class="chapeau">Les naissances, mariages et décès de la famille, replacés parmi les grands événements de leur époque.</p>
        <div class="filtres">
          <div class="segment" role="group" aria-label="Personnes affichées">
            <button aria-pressed="${directs}" data-f="0">Ancêtres directs</button>
            <button aria-pressed="${!directs}" data-f="1">Toute la famille</button>
          </div>
        </div>
        <div class="legende-confiance"><span><span class="type type-n" style="display:inline-grid;width:1.4rem;height:1.4rem;border-radius:50%;color:#fff;place-items:center;font-size:.75rem">N</span> naissance</span><span><span class="type type-m" style="display:inline-grid;width:1.4rem;height:1.4rem;border-radius:50%;color:#fff;place-items:center;font-size:.75rem">M</span> mariage</span><span><span class="type type-d" style="display:inline-grid;width:1.4rem;height:1.4rem;border-radius:50%;color:#fff;place-items:center;font-size:.75rem">D</span> décès</span><span><span class="type type-h" style="display:inline-grid;width:1.4rem;height:1.4rem;border-radius:4px;color:#fff;place-items:center;font-size:.75rem">H</span> histoire</span></div>
        <div class="frise">${html}</div>
      </div>`;
    main.querySelectorAll('[data-f]').forEach((b) => b.onclick = () => { location.hash = `#/frise${b.dataset.f === '1' ? '?tous=1' : ''}`; });
  }

  // ================================================================ GALERIE
  function pageGalerie(r) {
    const toutes = [];
    const vus = new Set();
    for (const p of A.personnes) for (const ph of p.photos || []) {
      if (ph.decoupe || vus.has(ph.fichier)) continue;
      vus.add(ph.fichier);
      const qui = (ph.personnes && ph.personnes.length ? ph.personnes : [p.id]).map((i) => P.get(i)).filter(Boolean);
      const an = ph.date ? Number(String(ph.date).slice(0, 4)) : null;
      toutes.push({ ...ph, qui: p, personnes: qui.map((x) => x.id), decennie: an ? Math.floor(an / 10) * 10 : null, branches: [...new Set(qui.map((x) => x.branche))] });
    }
    // Documents d'archives (une fois chacun, chez leur propriétaire), du plus ancien au plus récent
    const docs = []; const docsVus = new Set();
    for (const p of A.personnes) for (const d of p.documents || []) {
      if (!d.fichier || docsVus.has(d.fichier) || !/\.(png|jpe?g|webp)$/i.test(d.fichier)) continue;
      const proprio = (d.fichier.split('/').pop().match(/^([IX]\d+)_/) || [])[1];
      if (proprio && proprio !== p.id && P.get(proprio) && (P.get(proprio).documents || []).some((x) => x.fichier === d.fichier)) continue;
      docsVus.add(d.fichier); docs.push({ ...d, qui: p });
    }
    docs.sort((x, y) => String(x.date || '9999').localeCompare(String(y.date || '9999')));
    const legendePropre = (l) => (!l || /capture d.écran|^[A-Z]{2,4}[_-]?\d{3,}|\d{6,}/i.test(l) ? '' : l);
    const fPers = r.params.get('p') || '', fBr = r.params.get('b') || '', fEp = r.params.get('e') || '';
    const liste = toutes.filter((ph) => (!fPers || ph.personnes.includes(fPers)) && (!fBr || ph.branches.includes(fBr)) && (!fEp || String(ph.decennie) === fEp));
    const personnesAvec = [...new Set(toutes.flatMap((x) => x.personnes))].map((i) => P.get(i)).sort((a, b) => nomAffiche(a).localeCompare(nomAffiche(b), 'fr'));
    const decennies = [...new Set(toutes.map((x) => x.decennie).filter(Boolean))].sort();
    main.innerHTML = `
      <div class="page">
        <p class="surtitre">Galerie</p>
        <h1>Photos et documents</h1>
        <p class="chapeau">Les visages de la famille et les papiers retrouvés dans les archives.</p>
        <h2>Les photos de famille</h2>
        ${toutes.length ? `<p class="intro-section">${toutes.length} photo${toutes.length > 1 ? 's' : ''}. Touchez une photo pour l’agrandir.</p>` : ''}
        <div class="filtres">
          <select class="champ" id="f-p" aria-label="Filtrer par personne"><option value="">Toutes les personnes</option>${personnesAvec.map((p) => `<option value="${p.id}" ${p.id === fPers ? 'selected' : ''}>${h(nomAffiche(p))}</option>`).join('')}</select>
          <select class="champ" id="f-b" aria-label="Filtrer par branche"><option value="">Toutes les branches</option>${A.branches.map((b) => `<option value="${b.id}" ${b.id === fBr ? 'selected' : ''}>${h(b.nom)}</option>`).join('')}</select>
          <select class="champ" id="f-e" aria-label="Filtrer par époque"><option value="">Toutes les époques</option>${decennies.map((d) => `<option value="${d}" ${String(d) === fEp ? 'selected' : ''}>Années ${d}</option>`).join('')}</select>
        </div>
        ${liste.length ? `<div class="mosaique">${liste.map((ph, i) => `<button class="vignette" data-i="${i}"><img src="${h(ph.fichier)}" alt="${h(ph.legende || 'Photo de ' + ph.personnes.map((x) => nomAffiche(P.get(x))).join(', '))}" loading="lazy"><span class="legende"><strong>${h(ph.personnes.map((x) => nomAffiche(P.get(x))).join(', '))}</strong>${h(legendePropre(ph.legende))}${ph.date ? ' · ' + h(ph.date) : ''}</span></button>`).join('')}</div>`
          : `<p class="vide">${A.meta.mode === 'partage' ? 'Les photos récentes et celles des personnes vivantes ne sont pas affichées dans cette version. Vous avez une photo ancienne ? Dites-le dans la rubrique « Questions ».' : 'Aucune photo pour ce choix.'}</p>`}
        <h2>Les documents d’archives</h2>
        <p class="intro-section">${docs.length} documents : actes de naissance, de mariage, registres militaires, journaux… Touchez un document pour le lire sur la fiche de la personne.</p>
        <div class="nouveautes">${docs.map((d) => `<a class="nouveaute" href="#/personne/${d.qui.id}"><img src="${h(d.fichier)}" alt="" loading="lazy"><span class="nouveaute-texte"><b>${h(d.titre)}</b><span>${d.date ? h(String(d.date).slice(0, 4)) + ' · ' : ''}${h(nomAffiche(d.qui))}</span></span></a>`).join('')}</div>
      </div>`;
    const maj = () => {
      const q = new URLSearchParams();
      for (const [k, id] of [['p', 'f-p'], ['b', 'f-b'], ['e', 'f-e']]) { const v = main.querySelector('#' + id).value; if (v) q.set(k, v); }
      location.hash = '#/galerie' + (q.toString() ? '?' + q : '');
    };
    main.querySelectorAll('.filtres select').forEach((s) => s.onchange = maj);
    main.querySelectorAll('.vignette').forEach((b) => b.onclick = () => ouvrirVisionneuse(liste, Number(b.dataset.i)));
  }

  // ================================================================ RECHERCHE
  function pageRecherche(r) {
    const q0 = r.params.get('q') || '';
    main.innerHTML = `
      <div class="page page-etroite">
        <p class="surtitre">Recherche</p>
        <h1>Chercher dans la famille</h1>
        <form class="recherche-champ" role="search" onsubmit="return false">
          ${ICONES.loupe}
          <label class="sr" for="q">Nom, prénom, lieu ou métier</label>
          <input class="champ" id="q" type="search" placeholder="Un nom, un lieu, un métier…" value="${h(q0)}" autocomplete="off">
        </form>
        <div class="resultats" id="resultats"></div>
      </div>`;
    const champ = main.querySelector('#q');
    const zone = main.querySelector('#resultats');
    const surligner = (txt, q) => {
      if (!q) return h(txt);
      const n = norm(txt), i = n.indexOf(q);
      return i < 0 ? h(txt) : h(txt.slice(0, i)) + '<mark>' + h(txt.slice(i, i + q.length)) + '</mark>' + h(txt.slice(i + q.length));
    };
    function chercher() {
      const q = norm(champ.value.trim());
      history.replaceState(null, '', '#/recherche' + (champ.value.trim() ? '?q=' + encodeURIComponent(champ.value.trim()) : ''));
      if (q.length < 2) {
        zone.innerHTML = `<p class="vide">Tapez au moins deux lettres. Exemples : ${['Fehrenbach', 'Alger', 'Pauillac', 'peintre'].map((x) => `<a href="#/recherche?q=${x}">${x}</a>`).join(', ')}.</p>`;
        return;
      }
      const pers = A.personnes.filter((p) => norm(`${p.prenoms} ${p.nom} ${p.nom_naissance} ${p.nom_usage || ''} ${p.surnom || ''}`).includes(q));
      const lieuxT = Object.entries(A.lieux).filter(([, l]) => norm(l.nom).includes(q));
      const parLieu = lieuxT.map(([id, l]) => ({ l, pers: A.personnes.filter((p) => !p.masque && [p.naissance, p.bapteme, p.deces, p.sepulture, ...(p.lieux_de_vie || []), ...(p.metiers || []), ...p.conjoints.map((c) => c.mariage)].some((f) => f?.lieu === id)) }))
        .filter((x) => x.pers.length);
      const metiers = A.personnes.filter((p) => !p.masque && (p.metiers || []).some((m) => norm(m.valeur).includes(q)));
      zone.innerHTML = `
        ${pers.length ? `<h2>Personnes (${pers.length})</h2><div class="grille-personnes">${pers.map((p) => cartePersonne(p)).join('')}</div>` : ''}
        ${parLieu.length ? `<h2>Lieux (${parLieu.length})</h2>${parLieu.map((x) => `<div class="lieu-resultat"><b>${surligner(x.l.nom, q)}</b><br>${x.pers.map((p) => `<a href="#/personne/${p.id}">${h(nomAffiche(p))}</a>`).join(', ')}</div>`).join('')}` : ''}
        ${metiers.length ? `<h2>Métiers (${metiers.length})</h2><div class="grille-personnes">${metiers.map((p) => cartePersonne(p, (p.metiers || []).map((m) => cap(m.valeur)).join(', '))).join('')}</div>` : ''}
        ${!pers.length && !parLieu.length && !metiers.length ? '<p class="vide">Aucun résultat. Essayez une autre orthographe : les noms anciens s’écrivaient souvent de plusieurs façons.</p>' : ''}`;
    }
    champ.addEventListener('input', chercher);
    chercher();
    champ.focus();
  }

  // ================================================================ QUESTIONS & RÉPONSES
  // Enregistrement : via le serveur local (npm run voir) → data/reponses/ ;
  // sinon (fichier ouvert directement, serveur arrêté) → gardé sur l'appareil, puis envoyé automatiquement
  // dès que le site est rouvert avec le serveur. Chaque réponse reste affichée sous sa question.
  const QUESTIONS = A.questions || [];
  const REPONSES_CONNUES = A.reponses || [];
  let serveurOK = null;
  let reponsesServeur = []; // réponses déjà reçues par le serveur (version complète seulement)
  const etatServeur = () => (serveurOK !== null ? Promise.resolve(serveurOK)
    : fetch('api/etat', { cache: 'no-store' }).then((r) => r.ok && r.json()).then((j) => (serveurOK = !!j?.enregistrement)).catch(() => (serveurOK = false)));
  const stockage = {
    lire(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
    ecrire(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } },
  };
  const enAttente = () => stockage.lire('reponses-en-attente', []);
  const historique = () => stockage.lire('mes-reponses', []);
  const memeReponse = (a, b) => a.question_id === b.question_id && (a.choix || '') === (b.choix || '') && (a.reponse || '') === (b.reponse || '');

  async function posterAuServeur(r) {
    try {
      const rep = await fetch('api/reponses', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(r) });
      const j = await rep.json();
      return j.ok ? { ok: true } : { ok: false, erreur: j.erreur || 'erreur' };
    } catch { return { ok: false, erreur: 'serveur injoignable' }; }
  }

  // Formulaire Google (data/config.json → formulaire_reponses) : reçoit les réponses où que soit ouvert le site.
  // Envoi « sans retour » (Google ne laisse pas lire la réponse) : une erreur réseau seule signale un échec.
  const FORM = A.meta.formulaire_reponses;
  async function posterGoogle(r) {
    if (!FORM || !navigator.onLine) return { ok: false };
    const corps = new URLSearchParams();
    const valeurs = { ...r, site: A.meta.mode, page: location.href.split('#')[0].startsWith('file:') ? 'fichier' : location.host };
    for (const [cle, entree] of Object.entries(FORM.champs || {})) if (valeurs[cle] != null && valeurs[cle] !== '') corps.append(entree, String(valeurs[cle]));
    try { await fetch(FORM.action, { method: 'POST', mode: 'no-cors', body: corps }); return { ok: true }; }
    catch { return { ok: false }; }
  }

  async function envoyerReponse(r) {
    const rec = { ...r, recu_le: new Date().toISOString() };
    const hist = historique();
    if (hist.some((x) => memeReponse(x, rec))) return { ok: true, mode: 'doublon' };
    let mode = 'appareil';
    if (FORM && (await posterGoogle(rec)).ok) mode = 'serveur';
    if (mode === 'appareil' && await etatServeur()) {
      const res = await posterAuServeur(rec);
      if (res.ok) mode = 'serveur';
    }
    if (mode === 'appareil' && !stockage.ecrire('reponses-en-attente', [...enAttente(), rec])) return { ok: false, erreur: 'impossible d’enregistrer sur cet appareil' };
    stockage.ecrire('mes-reponses', [...hist, { ...rec, envoyee: mode === 'serveur' }]);
    return { ok: true, mode };
  }

  // Envoie toutes seules les réponses restées sur l'appareil, dès que le serveur répond.
  // Un seul envoi à la fois (sinon deux chargements simultanés enverraient deux fois la même réponse).
  let synchroEnCours = null;
  function synchroniser() {
    if (!synchroEnCours) synchroEnCours = synchroniserMaintenant().finally(() => { synchroEnCours = null; });
    return synchroEnCours;
  }
  async function synchroniserMaintenant() {
    const liste = enAttente();
    // anciennes réponses (avant l'historique) : on les recopie dans l'historique pour qu'elles s'affichent
    const hist0 = historique();
    const manquantes = liste.filter((r) => !hist0.some((x) => memeReponse(x, r)));
    if (manquantes.length) stockage.ecrire('mes-reponses', [...hist0, ...manquantes.filter((r, i) => !manquantes.slice(0, i).some((x) => memeReponse(x, r))).map((r) => ({ ...r, envoyee: false }))]);
    const serveur = await etatServeur();
    if (!liste.length || !(serveur || (FORM && navigator.onLine))) return 0;
    const dejaServeur = serveur ? await fetch('api/reponses', { cache: 'no-store' }).then((x) => x.json()).catch(() => []) : [];
    const restent = [];
    let n = 0;
    for (const [i, r] of liste.entries()) {
      if (liste.slice(0, i).some((x) => memeReponse(x, r)) || dejaServeur.some((x) => memeReponse(x, r) && x.qui === r.qui)) continue; // doublon
      const ok = (FORM && (await posterGoogle(r)).ok) || (serveur && (await posterAuServeur(r)).ok);
      if (ok) n++; else restent.push(r);
    }
    stockage.ecrire('reponses-en-attente', restent);
    stockage.ecrire('mes-reponses', historique().map((x) => (restent.some((y) => memeReponse(x, y)) ? x : { ...x, envoyee: true })));
    majCompteurAttente();
    return n;
  }

  const dateCourte = (iso) => { try { return new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }); } catch { return ''; } };
  function listeReponses(qid) {
    const miennes = historique().filter((x) => x.question_id === qid);
    const recues = reponsesServeur.length ? reponsesServeur : REPONSES_CONNUES;
    const autres = recues.filter((x) => x.question_id === qid && !miennes.some((m) => memeReponse(m, x) && m.qui === x.qui));
    const ligne = (x, etat) => `<li><span class="rep-texte">${x.choix ? '<b>' + h(x.choix) + '</b>' : ''}${x.choix && x.reponse ? ' — ' : ''}${h(x.reponse || '')}</span>
      <span class="rep-meta">${h(x.qui || '')}, ${h(dateCourte(x.recu_le))} · ${etat}</span></li>`;
    const items = [
      ...miennes.map((x) => ligne(x, x.envoyee ? '<span class="rep-ok">✓ envoyée</span>' : '<span class="rep-attente">gardée sur cet appareil, partira automatiquement</span>')),
      ...autres.map((x) => ligne(x, x.traite ? '<span class="rep-ok">✓ intégrée au site</span>' : '<span class="rep-ok">✓ reçue</span>')),
    ];
    return items.length ? `<div class="mes-reponses"><p class="rep-titre">Réponses déjà données</p><ul>${items.join('')}</ul></div>` : '';
  }

  function formulaire(qid, personne, choix, invite) {
    const qui = stockage.lire('qui', '');
    return `<div class="zone-reponses" data-qid="${h(qid)}">${listeReponses(qid)}</div>
      <form class="form-reponse" data-qid="${h(qid)}" data-personne="${h(personne || '')}">
      ${choix && choix.length ? `<fieldset class="choix"><legend class="sr">Votre réponse</legend>${choix.map((c) => `<label><input type="radio" name="c-${h(qid)}" value="${h(c)}"> ${h(c)}</label>`).join('')}</fieldset>` : ''}
      <label class="etiquette" for="t-${h(qid)}">${h(invite || 'Votre réponse')}</label>
      <textarea class="champ" id="t-${h(qid)}" rows="4" placeholder="Écrivez ici ce que vous savez, même incomplet ou incertain…"></textarea>
      <div class="form-bas">
        <label class="etiquette" for="q-${h(qid)}">Qui répond ?</label>
        <input class="champ" id="q-${h(qid)}" value="${h(qui)}" placeholder="Votre prénom" autocomplete="given-name">
        <button class="bouton" type="submit">Envoyer ma réponse</button>
      </div>
      <p class="form-message" role="status" aria-live="polite"></p>
    </form>`;
  }

  function rafraichirListes(racine) {
    racine.querySelectorAll('.zone-reponses').forEach((z) => { z.innerHTML = listeReponses(z.dataset.qid); });
  }

  // Au chargement : envoi automatique de ce qui attend, puis lecture des réponses déjà reçues
  async function chargerReponses() {
    const n = await synchroniser();
    if (serveurOK && A.meta.mode === 'complet') reponsesServeur = await fetch('api/reponses', { cache: 'no-store' }).then((x) => x.json()).catch(() => []);
    rafraichirListes(document);
    return n;
  }

  function brancherFormulaires(racine) {
    racine.querySelectorAll('.form-reponse').forEach((f) => f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const msg = f.querySelector('.form-message');
      const texte = f.querySelector('textarea').value.trim();
      const choix = f.querySelector('input[type=radio]:checked')?.value || '';
      const qui = f.querySelector('input[id^="q-"]').value.trim();
      msg.className = 'form-message';
      if (!texte && !choix) { msg.textContent = 'Écrivez une réponse (ou choisissez une proposition).'; msg.classList.add('erreur'); return; }
      if (!qui) { msg.textContent = 'Indiquez votre prénom, pour qu’on sache qui l’a raconté.'; msg.classList.add('erreur'); f.querySelector('input[id^="q-"]').focus(); return; }
      stockage.ecrire('qui', qui);
      const bouton = f.querySelector('button'); bouton.disabled = true; bouton.textContent = 'Envoi…';
      const r = await envoyerReponse({ question_id: f.dataset.qid, personne: f.dataset.personne || null, choix, reponse: texte, qui });
      bouton.disabled = false; bouton.textContent = 'Envoyer ma réponse';
      if (r.ok) {
        f.querySelector('textarea').value = '';
        f.querySelectorAll('input[type=radio]').forEach((x) => (x.checked = false));
        msg.textContent = r.mode === 'serveur' ? '✓ Merci ! Votre réponse est envoyée : elle s’affiche juste au-dessus.'
          : r.mode === 'doublon' ? 'Cette réponse a déjà été donnée (voir juste au-dessus).'
          : '✓ Merci ! Votre réponse est enregistrée : elle s’affiche juste au-dessus et partira automatiquement.';
        msg.classList.add('succes');
        rafraichirListes(document);
        majCompteurAttente();
      } else { msg.textContent = 'Oups : ' + r.erreur; msg.classList.add('erreur'); }
    }));
  }

  function blocQuestionsFiche(p) {
    if (p.masque) return '';
    const liees = QUESTIONS.filter((q) => q.statut !== 'close' && (q.personnes || []).includes(p.id));
    return `<h2>Vous avez un souvenir ?</h2>
      ${liees.length ? `<p>Il reste des questions sur ${h(prenomsDe(p))} : ${liees.map((q) => `<a href="#/questions?q=${q.id}">${h(q.sujet)}</a>`).join(' · ')}</p>` : ''}
      <div class="encart encart-question">
        <p>Une anecdote, un détail, une correction sur ${h(prenomsDe(p))} ? Écrivez-le ici, il sera ajouté à sa fiche.</p>
        ${formulaire('P:' + p.id, p.id, null, 'Ce que vous savez')}
      </div>`;
  }

  function majCompteurAttente() {
    const n = enAttente().length;
    document.querySelectorAll('.compteur-attente').forEach((el) => { el.textContent = n; el.hidden = !n; });
  }

  function texteExport(liste) {
    return liste.map((r) => {
      const q = QUESTIONS.find((x) => x.id === r.question_id);
      const sujet = q ? q.sujet : r.personne && P.get(r.personne) ? 'À propos de ' + nomAffiche(P.get(r.personne)) : r.question_id;
      return `[${r.question_id}] ${sujet}\nRéponse de ${r.qui} (${r.recu_le.slice(0, 10)}) :\n${r.choix ? '→ ' + r.choix + '\n' : ''}${r.reponse || ''}`;
    }).join('\n\n---\n\n');
  }

  function pageQuestions(r) {
    const cible = r.params.get('q');
    const ouvertes = QUESTIONS.filter((q) => q.statut !== 'close').sort((a, b) => (a.priorite || 9) - (b.priorite || 9));
    const recues = (qid) => REPONSES_CONNUES.filter((x) => x.question_id === qid);
    main.innerHTML = `
      <div class="page page-etroite">
        <p class="surtitre">Questions</p>
        <h1>Aidez-nous à compléter l’histoire</h1>
        <p class="chapeau">En cherchant dans les archives, certaines choses restent floues ou se contredisent. Vos souvenirs comptent :
        répondez à ce que vous savez, même partiellement — « je crois que… » est déjà précieux.</p>
        <p class="etat-enregistrement" id="etat-enr"></p>
        ${ouvertes.map((q) => {
          const pers = (q.personnes || []).map((id) => P.get(id)).filter(Boolean);
          const deja = recues(q.id);
          return `<article class="question${q.id === cible ? ' ciblee' : ''}" id="${q.id}">
            <h2>${h(q.sujet)}</h2>
            ${pers.length ? `<p class="question-qui">${pers.map((x) => `<a href="#/personne/${x.id}">${h(nomAffiche(x))}</a>`).join(', ')}</p>` : ''}
            <p class="question-texte">${h(q.question)}</p>
            <details class="pourquoi"><summary>Pourquoi cette question ?</summary><p>${h(q.pourquoi)}</p></details>
            ${deja.length ? `<p class="deja">${deja.length} réponse${deja.length > 1 ? 's' : ''} déjà reçue${deja.length > 1 ? 's' : ''}${A.meta.mode === 'complet' ? ' : ' + deja.map((x) => `<span class="puce">${h(x.qui)}</span>`).join(' ') : ''}. Vous pouvez compléter.</p>` : ''}
            ${formulaire(q.id, (q.personnes || [])[0], q.choix, 'Votre réponse')}
          </article>`;
        }).join('')}
        ${(() => {
          const closes = QUESTIONS.filter((q) => q.statut === 'close');
          if (!closes.length) return '';
          return `<section class="resolues"><h2>Questions résolues grâce à vos réponses</h2>
            ${closes.map((q) => {
              const pers = (q.personnes || []).map((id) => P.get(id)).filter(Boolean);
              return `<article class="question resolue" id="${q.id}">
                <h3>${h(q.sujet)} <span class="puce rep-ok">✓ résolue</span></h3>
                ${pers.length ? `<p class="question-qui">${pers.map((x) => `<a href="#/personne/${x.id}">${h(nomAffiche(x))}</a>`).join(', ')}</p>` : ''}
                <p class="question-texte">${h(q.question)}</p>
                ${q.reponse_note ? `<p class="deja">${h(q.reponse_note)}</p>` : ''}
                <div class="zone-reponses" data-qid="${h(q.id)}">${listeReponses(q.id)}</div>
              </article>`;
            }).join('')}</section>`;
        })()}
        <article class="question">
          <h2>Autre chose à raconter ?</h2>
          <p class="question-texte">Une histoire de famille, une personne oubliée, une erreur repérée sur le site : écrivez-le ici.</p>
          ${formulaire('LIBRE', null, null, 'Votre message')}
        </article>
        <section class="export" id="export" hidden>
          <h2>Envoyer les réponses gardées sur cet appareil <span class="puce compteur-attente" hidden></span></h2>
          <p>Si le site est ouvert sans le petit serveur de Yann (fichier ouvert directement, ou site en ligne), les réponses restent
          sur cet appareil. Pour les transmettre : téléchargez le fichier et envoyez-le à Yann, ou copiez le texte dans un e-mail ou un message.</p>
          <div class="fiche-actions">
            <button class="bouton" id="exp-fichier" type="button">Télécharger mes réponses</button>
            <button class="bouton secondaire" id="exp-texte" type="button">Copier le texte</button>
            <button class="bouton secondaire" id="exp-vider" type="button">C’est envoyé : effacer de cet appareil</button>
          </div>
          <p class="form-message" id="exp-msg" role="status" aria-live="polite"></p>
        </section>
      </div>`;
    brancherFormulaires(main);
    majCompteurAttente();
    etatServeur().then(async (ok0) => {
      const ok = ok0 || !!FORM;
      const n = await chargerReponses();
      const el = main.querySelector('#etat-enr');
      if (el) el.innerHTML = ok ? '✓ Vos réponses sont envoyées directement, et s’affichent sous chaque question.' + (n ? ` (${n} réponse${n > 1 ? 's' : ''} en attente ${n > 1 ? 'viennent' : 'vient'} d’être envoyée${n > 1 ? 's' : ''}.)` : '')
        : 'Vos réponses s’affichent sous chaque question et sont gardées sur cet appareil ; elles partiront automatiquement.';
      const ex = main.querySelector('#export');
      if (ex) ex.hidden = ok || !enAttente().length;
    });
    const msg = main.querySelector('#exp-msg');
    main.querySelector('#exp-fichier').onclick = () => {
      const liste = enAttente();
      if (!liste.length) { msg.textContent = 'Aucune réponse en attente sur cet appareil.'; return; }
      const blob = new Blob([JSON.stringify({ format: 'reponses-famille', version: 1, reponses: liste }, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `reponses-famille-${(stockage.lire('qui', '') || 'anonyme').replace(/[^\p{L}0-9-]/gu, '')}-${new Date().toISOString().slice(0, 10)}.json`;
      a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      msg.textContent = 'Fichier téléchargé : envoyez-le à Yann.';
    };
    main.querySelector('#exp-texte').onclick = async () => {
      const liste = enAttente();
      if (!liste.length) { msg.textContent = 'Aucune réponse en attente sur cet appareil.'; return; }
      try { await navigator.clipboard.writeText(texteExport(liste)); msg.textContent = 'Texte copié : collez-le dans un e-mail ou un message pour Yann.'; }
      catch { msg.textContent = 'La copie automatique a échoué : utilisez plutôt « Télécharger mes réponses ».'; }
    };
    main.querySelector('#exp-vider').onclick = () => {
      if (!enAttente().length) { msg.textContent = 'Rien à effacer.'; return; }
      stockage.ecrire('reponses-en-attente', []); majCompteurAttente(); msg.textContent = 'Réponses effacées de cet appareil.';
    };
    if (cible) setTimeout(() => document.getElementById(cible)?.scrollIntoView({ block: 'start' }), 200);
  }

  naviguer();
  window.addEventListener('hashchange', () => setTimeout(() => chargerReponses(), 50));
  setTimeout(() => chargerReponses(), 50);
})();
