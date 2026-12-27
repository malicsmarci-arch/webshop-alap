/**
 * Tacskós gazdikérdőív – Google Űrlap létrehozása és kiértékelése.
 * 1. Töltsd ki az alábbi két sort.   2. Futtasd: urlapokLetrehozasa
 * 3. A linkek a végrehajtási naplóban lesznek.   4. Később futtasd: kiertekeles
 */
const ADATKEZELO = 'IDE ÍRD A NEVET';
const KAPCSOLAT_EMAIL = 'IDE ÍRD AZ E-MAIL-CÍMET';

const K = {
  VAN: 'Van jelenleg tacskód vagy tacskó keveréked?',
  RUHA: 'Vettél már valaha kutyaruhát (kabátot, pulóvert, esőkabátot) a tacsidnak?',
  AR: 'Mennyibe került a legdrágább kutyaruha, amit eddig vettél neki? (egy darab, szállítás nélkül)',
  GOND: 'Előfordult, hogy a megvett ruha mérete vagy szabása nem volt jó rá?',
};
const AR_SAVOK = ['5 000 Ft alatt', '5 000–7 999 Ft', '8 000–11 999 Ft', '12 000–15 999 Ft',
  '16 000–19 999 Ft', '20 000 Ft vagy több', 'Nem emlékszem'];
const AR_LEGALABB_12E = AR_SAVOK.slice(3, 6);
const GOND_VALASZ = ['Igen, többször', 'Igen, egyszer', 'Nem', 'Nem emlékszem'];

function urlapokLetrehozasa() {
  if (ADATKEZELO.indexOf('IDE') === 0 || KAPCSOLAT_EMAIL.indexOf('IDE') === 0) {
    throw new Error('Előbb töltsd ki az ADATKEZELO és a KAPCSOLAT_EMAIL sort a script elején.');
  }
  const jelentkezo = jelentkezoUrlap_();
  const f = FormApp.create('Tacskós gazdik kérdőíve');
  f.setDescription('Tacskós gazdikat kérdezünk arról, mit vesznek a kutyájuknak, és mi válik be. ' +
    'Kb. 4 perc. Névtelen: nevet és e-mail-címet nem kérünk, kérjük, a szöveges válaszokba se írj ilyet. ' +
    'Ha több tacsid van, arra gondolj, akinek legutóbb vettél valamit. Kérdés: ' + KAPCSOLAT_EMAIL);
  f.setCollectEmail(false);
  f.setProgressBar(true);
  f.setConfirmationMessage('Köszönjük! Ha szívesen beszélgetnél velünk 20 percet, vagy felpróbálnál a tacsidra ' +
    'egy mintadarabot, itt jelentkezhetsz (külön űrlap, a válaszaidhoz nem kötjük): ' + jelentkezo.getPublishedUrl());

  const van = f.addMultipleChoiceItem().setTitle(K.VAN).setRequired(true);

  const pTacsi = f.addPageBreakItem().setTitle('A tacsid');
  egy_(f, 'Milyen méretű a tacsid?', ['Standard', 'Törpe', 'Kaninchen', 'Keverék', 'Nem tudom']);
  egy_(f, 'Körülbelül hány kiló?', ['4 kg alatt', '4–5,9 kg', '6–8,9 kg', '9–11,9 kg', '12 kg vagy több', 'Nem tudom']);
  tobb_(f, 'Mit vettél az elmúlt 12 hónapban? (többet is jelölhetsz)', ['Kutyaruha', 'Hám', 'Fekhely', 'Rámpa vagy lépcső',
    'Tacskós ajándék embernek (bögre, póló stb.)', 'Ezek közül egyiket sem']);
  tobb_(f, 'Hol szoktál ilyesmit venni? (többet is jelölhetsz)', ['Állateledel-bolt vagy üzletlánc', 'Nagy webáruház (pl. Alza, eMAG, Zooplus)',
    'Kutyaruhára vagy tacskóra szakosodott bolt', 'Kézműves készítő', 'Temu, AliExpress vagy hasonló', 'Használtan', 'Nem veszek ilyet'], true);
  const ruha = f.addMultipleChoiceItem().setTitle(K.RUHA).setRequired(true);

  const pRuha = f.addPageBreakItem().setTitle('A megvett ruhák');
  egy_(f, K.AR, AR_SAVOK);
  egy_(f, K.GOND, GOND_VALASZ);
  tobb_(f, 'Ha volt ilyen, mi nem stimmelt? (többet is jelölhetsz)', ['Rövid volt a háta', 'Hosszú volt a háta', 'Szűk volt a mellkasa',
    'Bő volt vagy elfordult', 'A nyaka nem volt jó', 'Az első lábaknál zavarta', 'Nem volt ilyen gond'], true);
  egy_(f, 'Mi lett a legutóbbi, rosszul álló ruhával?', ['Kicseréltem', 'Visszaküldtem', 'Átalakítottam vagy átalakíttattam',
    'Így is hordja', 'Nem használjuk', 'Nem volt ilyen'], true);
  f.addTextItem().setTitle('Melyik bolttól vagy márkától vettél ruhát, és melyik vált be a legjobban?');

  const pNincs = f.addPageBreakItem().setTitle('Kutyaruha nélkül');
  egy_(f, 'Mi a fő oka, hogy eddig nem vettél neki ruhát?', ['Nincs rá szüksége', 'Nem szereti viselni', 'Nem találtam jó méretet',
    'Drágának tartom', 'Ajándékba kaptam vagy magam készítem', 'Még nem gondoltam rá'], true);

  const pVege = f.addPageBreakItem().setTitle('Utolsó kérdések');
  pNincs.setGoToPage(pVege); // a „megvett ruhák” oldal után átugorja a „nincs ruha” oldalt
  f.addParagraphTextItem().setTitle('Gondolj a legutóbbi vásárlásra, amit a tacsidnak intéztél. Mi volt benne a legbosszantóbb, ha volt ilyen?');
  f.addCheckboxItem().setTitle('Mi a legfontosabb, amikor viselhető dolgot (hámot, ruhát) veszel neki? (legfeljebb 3)')
    .setChoiceValues(['Jól álljon a hosszú hátán', 'Kedvező ár', 'Tartós anyag', 'Könnyű rá- és levenni', 'Szép legyen',
      'Egyszerű csere, ha nem jó', 'Segítség a méretválasztásban', 'Gyors szállítás', 'Magyar készítő'])
    .setValidation(FormApp.createCheckboxValidation().requireSelectAtMost(3).build()).setRequired(true);
  egy_(f, 'Mi a legtöbb, amit egy valóban jól álló esőkabátért kifizetnél?', ['Nem vennék ilyet', '8 000 Ft alatt', '8 000–11 999 Ft',
    '12 000–15 999 Ft', '16 000–19 999 Ft', '20 000 Ft vagy több']);
  tobb_(f, 'Hol találkozol más tacskósokkal vagy tacskós tartalommal? (többet is jelölhetsz)', ['Facebook-csoport', 'Instagram', 'TikTok',
    'Tacskós találkozó vagy séta', 'Sehol'], true);
  egy_(f, 'Honnan jutottál el ehhez a kérdőívhez?', ['Facebook-csoport', 'Instagram vagy TikTok', 'Ismerős küldte', 'Személyesen, találkozón'], true);

  van.setChoices([van.createChoice('Igen', pTacsi), van.createChoice('Nem', FormApp.PageNavigationType.SUBMIT)]);
  ruha.setChoices([ruha.createChoice('Igen', pRuha), ruha.createChoice('Nem', pNincs)]);
  kozzetesz_(f);
  PropertiesService.getScriptProperties().setProperty('URLAP_ID', f.getId());
  Logger.log('KÉRDŐÍV (ezt oszd meg): ' + f.getPublishedUrl());
  Logger.log('Kérdőív szerkesztése: ' + f.getEditUrl());
  Logger.log('Jelentkezés próbára, beszélgetésre: ' + jelentkezo.getPublishedUrl());
}

function jelentkezoUrlap_() {
  const f = FormApp.create('Tacsis próba és beszélgetés – jelentkezés');
  f.setDescription('Adatkezelő: ' + ADATKEZELO + ' (' + KAPCSOLAT_EMAIL + '). Az adataidat csak azért kérjük, hogy a próba vagy ' +
    'a beszélgetés miatt felkeressünk. Jogalap: a hozzájárulásod, amelyet bármikor visszavonhatsz a fenti címen. Legkésőbb 6 hónap ' +
    'után töröljük, reklámra nem használjuk. Az adatokat a Google Űrlapok tárolja. Kérheted az adataid másolatát, javítását vagy törlését, ' +
    'és panaszt tehetsz a NAIH-nál (naih.hu).');
  f.setCollectEmail(false);
  f.addTextItem().setTitle('Keresztnév vagy becenév').setRequired(true);
  f.addTextItem().setTitle('E-mail-cím').setRequired(true)
    .setValidation(FormApp.createTextValidation().requireTextIsEmail().build());
  f.addTextItem().setTitle('Település (a személyes próbához)');
  tobb_(f, 'Miben vennél részt?', ['20 perces beszélgetés', 'Mintadarab felpróbálása a tacsimra']);
  tobb_(f, 'Hozzájárulás', ['Hozzájárulok, hogy a megadott adataimat a fenti célra kezeljétek.']);
  kozzetesz_(f);
  return f;
}

/** A két továbblépési küszöb kiszámítása a beérkezett válaszokból. */
function kiertekeles() {
  const id = PropertiesService.getScriptProperties().getProperty('URLAP_ID');
  if (!id) throw new Error('Előbb futtasd: urlapokLetrehozasa');
  const sorok = FormApp.openById(id).getResponses().map(function (r) {
    const o = {};
    r.getItemResponses().forEach(function (v) { o[v.getItem().getTitle()] = v.getResponse(); });
    return o;
  });
  const e = szamol_(sorok);
  Logger.log('Tacskós kitöltő: ' + e.gazdi + ' (cél: legalább 150)');
  Logger.log('Ruhát már vett: ' + e.vevo + ' (a méretgondhoz legalább 80 kell)');
  Logger.log('1. Volt méretgondja, a ruhavásárlók közül: ' + e.gond + '% (tovább: 40%-tól, megállás: 20% alatt)');
  Logger.log('2. Adott már legalább 12 000 Ft-ot egy ruháért, az összes gazdi közül: ' + e.ar + '% (tovább: 30%-tól, megállás: 20% alatt)');
  return e;
}

function szamol_(sorok) {
  const gazdik = sorok.filter(function (s) { return s[K.VAN] === 'Igen'; });
  const vevok = gazdik.filter(function (s) { return s[K.RUHA] === 'Igen'; });
  const gond = vevok.filter(function (s) { return GOND_VALASZ.indexOf(s[K.GOND]) === 0 || GOND_VALASZ.indexOf(s[K.GOND]) === 1; });
  const dragabb = vevok.filter(function (s) { return AR_LEGALABB_12E.indexOf(s[K.AR]) >= 0; });
  const szazalek = function (a, b) { return b ? Math.round(1000 * a / b) / 10 : 0; };
  return { gazdi: gazdik.length, vevo: vevok.length, gond: szazalek(gond.length, vevok.length), ar: szazalek(dragabb.length, gazdik.length) };
}

function egy_(f, cim, valaszok, egyeb) {
  f.addMultipleChoiceItem().setTitle(cim).setChoiceValues(valaszok).showOtherOption(!!egyeb).setRequired(true);
}
function tobb_(f, cim, valaszok, egyeb) {
  f.addCheckboxItem().setTitle(cim).setChoiceValues(valaszok).showOtherOption(!!egyeb).setRequired(true);
}
function kozzetesz_(f) { if (typeof f.setPublished === 'function') f.setPublished(true); }
