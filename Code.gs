// ============================================================
//  TYPER SKOKÓW 2026/27 — BACKEND (Google Apps Script)
//  Tomek · Magda · Kuba
//
//  Źródło danych: strony bazy FIS (fis-ski.com/DB) — FIS nie ma
//  publicznego API, więc parsujemy HTML. Gdyby FIS coś zmienił
//  albo zablokował pobieranie, wyniki da się wpisać ręcznie
//  w arkuszu "Konkursy" (kolumny P1–P5, Polak, Miejsce Polaka).
//
//  Funkcje do ręcznego uruchomienia z edytora:
//    setup()        — raz: tworzy zakładki, terminarz, graczy, listę skoczków
//    synchronizuj() — to samo, co robi wyzwalacz co godzinę (do testów)
//    testFIS()      — sprawdza, czy FIS daje się pobrać (pokazuje w logu)
//
//  REGULAMIN (na konkurs):
//    TOP 5: 3 pkt za skoczka na dokładnym miejscu,
//           1 pkt za skoczka w piątce, ale na innym miejscu   (max 15)
//    Najlepszy Polak: 2 pkt za trafienie nazwiska,
//           3 pkt za trafienie jego miejsca                   (max 5)
//    Bonus TCS: 5 pkt za zwycięzcę całego Turnieju Czterech Skoczni
//  Typy do startu 1. serii, bez poprawek. Cudze typy widać, gdy
//  obstawisz sam albo gdy konkurs wystartuje.
// ============================================================

var PKT = {
  dokladna: 3,
  obecnosc: 1,
  polak: 2,
  polakMiejsce: 3,
  tcs: 5
};

// true  = 3 pkt za miejsce najlepszego Polaka liczy się nawet przy złym nazwisku
//         (typujesz "najlepszy Polak będzie 16." — liczy się, kto by nim nie był)
// false = punkty za miejsce tylko, gdy trafione jest też nazwisko
var POLAK_MIEJSCE_NIEZALEZNE = true;

var SEZON_FIS = 2027;           // kod sezonu w bazie FIS (sezon 2026/27)
var STREFA = "Europe/Warsaw";

var ARK_KONKURSY = "Konkursy";
var ARK_TYPY = "Typy";
var ARK_GRACZE = "Gracze";
var ARK_SKOCZKOWIE = "Skoczkowie";
var ARK_WYNIKI = "Wyniki";
var ARK_USTAWIENIA = "Ustawienia";

var FIS = "https://www.fis-ski.com/DB/general";

// Kolumny arkusza "Konkursy" (1-based)
var K = {
  nr: 1, miejsce: 2, kraj: 3, skocznia: 4, start: 5, raceid: 6, status: 7,
  p1: 8, p2: 9, p3: 10, p4: 11, p5: 12, rangi: 13, polak: 14, polakMiejsce: 15,
  zrodlo: 16, tcs: 17, kontrola: 18
};
var K_NAGLOWKI = ["Nr", "Miejsce", "Kraj", "Skocznia", "Start 1. serii (PL)", "raceid FIS", "Status",
  "P1", "P2", "P3", "P4", "P5", "Rangi (remisy)", "Najlepszy Polak", "Miejsce Polaka",
  "Źródło wyniku", "TCS", "kontrola (nie ruszać)"];

// Terminarz startowy — pozostałe konkursy indywidualne PŚ mężczyzn.
// Godziny wg zapowiedzi; synchronizacja z FIS poprawia je automatycznie.
var TERMINARZ = [
  [5,  "Wisła",                  "POL", "HS134", "2026-12-05 16:00", false],
  [6,  "Wisła",                  "POL", "HS134", "2026-12-06 15:40", false],
  [7,  "Titisee-Neustadt",       "GER", "HS142", "2026-12-12 15:30", false],
  [8,  "Titisee-Neustadt",       "GER", "HS142", "2026-12-13 15:30", false],
  [9,  "Engelberg",              "SUI", "HS140", "2026-12-19 16:00", false],
  [10, "Engelberg",              "SUI", "HS140", "2026-12-20 16:00", false],
  [11, "Oberstdorf",             "GER", "HS137", "2026-12-29 16:30", true],
  [12, "Garmisch-Partenkirchen", "GER", "HS142", "2027-01-01 16:30", true],
  [13, "Innsbruck",              "AUT", "HS128", "2027-01-03 16:30", true],
  [14, "Bischofshofen",          "AUT", "HS142", "2027-01-06 16:30", true],
  [15, "Zakopane",               "POL", "HS140", "2027-01-17 16:00", false],
  [16, "Sapporo",                "JPN", "HS137", "2027-01-23 08:15", false],
  [17, "Sapporo",                "JPN", "HS137", "2027-01-24 02:30", false],
  [18, "Willingen",              "GER", "HS147", "2027-01-30 16:10", false],
  [19, "Willingen",              "GER", "HS147", "2027-01-31 16:05", false],
  [20, "Lake Placid",            "USA", "HS128", "2027-02-06 16:00", false],
  [21, "Lahti",                  "FIN", "HS130", "2027-02-14 16:45", false],
  [22, "Vikersund",              "NOR", "HS240", "2027-02-20 15:30", false],
  [23, "Vikersund",              "NOR", "HS240", "2027-02-21 16:15", false],
  [24, "Oslo",                   "NOR", "HS134", "2027-03-13 15:20", false],
  [25, "Oslo",                   "NOR", "HS134", "2027-03-14 15:15", false],
  [26, "Planica",                "SLO", "HS240", "2027-03-19 15:00", false],
  [27, "Planica",                "SLO", "HS240", "2027-03-21 10:00", false]
];

// Lista startowa skoczków na wypadek, gdyby FIS nie dał się pobrać.
// Przy działającej synchronizacji lista uzupełnia się sama z wyników.
var SKOCZKOWIE_START = [
  ["EMBACHER Stephan", "AUT"], ["ORTNER Maximilian", "AUT"], ["ZIMMERMANN Raffael", "AUT"],
  ["TSCHOFENIG Daniel", "AUT"], ["FETTNER Manuel", "AUT"],
  ["SUNDAL Kristoffer Eriksen", "NOR"], ["GRANERUD Halvor Egner", "NOR"], ["LINDVIK Marius", "NOR"],
  ["PREVC Domen", "SLO"], ["LANISEK Anze", "SLO"],
  ["HAUSWIRTH Sandro", "SUI"],
  ["KOBAYASHI Ryoyu", "JPN"], ["NIKAIDO Ren", "JPN"], ["KOBAYASHI Sakutaro", "JPN"],
  ["RAIMUND Philipp", "GER"], ["HOFFMANN Felix", "GER"], ["WELLINGER Andreas", "GER"],
  ["ZOGRAFSKI Vladimir", "BUL"],
  ["TOMASIAK Kacper", "POL"], ["WASEK Pawel", "POL"], ["KOT Maciej", "POL"], ["JONIAK Klemens", "POL"]
];

// ------------------------------------------------------------
//  KONFIGURACJA POCZĄTKOWA
// ------------------------------------------------------------

function setup() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  ss.setSpreadsheetTimeZone(STREFA);

  var kon = arkusz_(ARK_KONKURSY, K_NAGLOWKI);
  if (kon.getLastRow() < 2) {
    var wiersze = TERMINARZ.map(function (t) {
      var r = new Array(K_NAGLOWKI.length);
      for (var i = 0; i < r.length; i++) r[i] = "";
      r[K.nr - 1] = t[0]; r[K.miejsce - 1] = t[1]; r[K.kraj - 1] = t[2]; r[K.skocznia - 1] = t[3];
      r[K.start - 1] = Utilities.parseDate(t[4], STREFA, "yyyy-MM-dd HH:mm");
      r[K.tcs - 1] = t[5];
      return r;
    });
    kon.getRange(2, 1, wiersze.length, K_NAGLOWKI.length).setValues(wiersze);
    kon.getRange(2, K.start, wiersze.length, 1).setNumberFormat("ddd dd.MM.yyyy HH:mm");
  }

  arkusz_(ARK_TYPY, ["Czas zapisu", "Gracz", "Cel", "Typ (JSON)"]);

  var gr = arkusz_(ARK_GRACZE, ["id", "Nazwa", "PIN", "Kolor"]);
  if (gr.getLastRow() < 2) {
    gr.getRange(2, 1, 3, 4).setValues([
      ["tomek", "Tomek", "", "#5CC8FF"],
      ["magda", "Magda", "", "#F2A1C4"],
      ["kuba", "Kuba", "", "#F5C451"]
    ]);
  }

  var sk = arkusz_(ARK_SKOCZKOWIE, ["Skoczek (jak w FIS)", "Kraj"]);
  if (sk.getLastRow() < 2) {
    sk.getRange(2, 1, SKOCZKOWIE_START.length, 2).setValues(SKOCZKOWIE_START);
  }

  arkusz_(ARK_WYNIKI, ["Nr", "Miejsce", "Skoczek", "Kraj", "Punkty"]);

  var us = arkusz_(ARK_USTAWIENIA, ["Klucz", "Wartość", "Opis"]);
  if (us.getLastRow() < 2) {
    us.getRange(2, 1, 3, 3).setValues([
      ["tcs_zwyciezca_recznie", "", "Wpisz zwycięzcę TCS (format jak w FIS, np. EMBACHER Stephan), jeśli automat się pomyli"],
      ["tcs_zwyciezca_auto", "", "Wylicza się sam z punktów 4 konkursów TCS"],
      ["kalendarz_odswiezony", "", "Kiedy ostatnio pobrano terminarz z FIS"]
    ]);
  }

  // Wyzwalacz co godzinę (bez duplikatów)
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === "synchronizuj") ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger("synchronizuj").timeBased().everyHours(1).create();

  // Pierwsza próba połączenia z FIS (nie przerywa setupu, jeśli się nie uda)
  try { odswiezKalendarz_(true); } catch (err) { Logger.log("FIS niedostępny przy setupie: " + err); }

  Logger.log("Gotowe. Uzupełnij PIN-y w zakładce Gracze i wdroż aplikację webową.");
}

function arkusz_(nazwa, naglowki) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(nazwa) || ss.insertSheet(nazwa);
  if (sh.getLastRow() === 0) {
    sh.appendRow(naglowki);
    sh.getRange(1, 1, 1, naglowki.length).setFontWeight("bold");
    sh.setFrozenRows(1);
  }
  return sh;
}

// ------------------------------------------------------------
//  API: doGet obsługuje i odczyt, i zapis (GET = brak problemów z CORS)
// ------------------------------------------------------------

function doGet(e) {
  var p = (e && e.parameter) || {};
  var wynik;
  try {
    if (p.akcja === "zapisz") wynik = zapiszTyp_(p);
    else wynik = dane_(p.gracz || "", p.pin || "");
  } catch (err) {
    wynik = { ok: false, blad: "Błąd serwera: " + err };
  }
  return ContentService.createTextOutput(JSON.stringify(wynik))
    .setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  var p = {};
  try { p = JSON.parse((e.parameter && e.parameter.payload) || e.postData.contents); } catch (err) {}
  p.akcja = "zapisz";
  return doGet({ parameter: p });
}

function gracze_() {
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(ARK_GRACZE);
  return sh.getRange(2, 1, Math.max(sh.getLastRow() - 1, 1), 4).getValues()
    .filter(function (r) { return r[0]; })
    .map(function (r) { return { id: String(r[0]), nazwa: String(r[1]), pin: String(r[2]), kolor: String(r[3] || "#888") }; });
}

function zaloguj_(gracze, id, pin) {
  var g = gracze.find(function (x) { return x.id === id; });
  if (!g || !g.pin || String(pin) !== g.pin) return null;
  return g.id;
}

function konkursy_() {
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(ARK_KONKURSY);
  var n = sh.getLastRow() - 1;
  if (n < 1) return [];
  return sh.getRange(2, 1, n, K_NAGLOWKI.length).getValues().map(function (r, i) {
    return wierszNaKonkurs_(r, i + 2);
  }).filter(function (k) { return k.nr !== "" && k.start instanceof Date; });
}

function wierszNaKonkurs_(r, nrWiersza) {
  var top = [];
  var rangi = String(r[K.rangi - 1] || "").split(",").map(function (x) { return parseInt(x, 10); });
  for (var i = 0; i < 5; i++) {
    var nazwa = String(r[K.p1 - 1 + i] || "").trim();
    if (nazwa) top.push({ rank: isNaN(rangi[i]) ? i + 1 : rangi[i], name: nazwa });
  }
  var polak = String(r[K.polak - 1] || "").trim();
  var polakM = parseInt(r[K.polakMiejsce - 1], 10);
  return {
    wiersz: nrWiersza,
    nr: r[K.nr - 1], miejsce: r[K.miejsce - 1], kraj: r[K.kraj - 1], skocznia: r[K.skocznia - 1],
    start: r[K.start - 1], raceid: String(r[K.raceid - 1] || ""), status: String(r[K.status - 1] || ""),
    tcs: r[K.tcs - 1] === true || String(r[K.tcs - 1]).toUpperCase() === "TRUE",
    wynik: top.length ? { top: top, polak: polak ? { name: polak, rank: isNaN(polakM) ? null : polakM } : null } : null,
    zrodlo: String(r[K.zrodlo - 1] || ""), kontrola: String(r[K.kontrola - 1] || "")
  };
}

function typy_() {
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(ARK_TYPY);
  var n = sh.getLastRow() - 1;
  if (n < 1) return [];
  return sh.getRange(2, 1, n, 4).getValues().map(function (r) {
    var t = null;
    try { t = JSON.parse(r[3]); } catch (err) {}
    return { czas: r[0], gracz: String(r[1]), cel: String(r[2]), typ: t };
  }).filter(function (x) { return x.typ; });
}

function skoczkowie_() {
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(ARK_SKOCZKOWIE);
  var n = sh.getLastRow() - 1;
  if (n < 1) return [];
  return sh.getRange(2, 1, n, 2).getValues()
    .filter(function (r) { return String(r[0]).trim(); })
    .map(function (r) { return { name: String(r[0]).trim(), kraj: String(r[1]).trim().toUpperCase() }; });
}

function ustawienie_(klucz, wartosc) {
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(ARK_USTAWIENIA);
  var dane = sh.getRange(2, 1, Math.max(sh.getLastRow() - 1, 1), 2).getValues();
  for (var i = 0; i < dane.length; i++) {
    if (dane[i][0] === klucz) {
      if (wartosc !== undefined) sh.getRange(i + 2, 2).setValue(wartosc);
      return dane[i][1];
    }
  }
  if (wartosc !== undefined) sh.appendRow([klucz, wartosc, ""]);
  return "";
}

function tcsStart_(konkursy) {
  var tcs = konkursy.filter(function (k) { return k.tcs; }).sort(function (a, b) { return a.start - b.start; });
  return tcs.length ? tcs[0].start : null;
}

function tcsZwyciezca_() {
  var r = String(ustawienie_("tcs_zwyciezca_recznie") || "").trim();
  if (r) return r;
  return String(ustawienie_("tcs_zwyciezca_auto") || "").trim();
}

// ------------------------------------------------------------
//  ODCZYT DANYCH DLA STRONY
// ------------------------------------------------------------

function dane_(graczId, pin) {
  var gracze = gracze_();
  var zalogowany = zaloguj_(gracze, graczId, pin);
  var konkursy = konkursy_();
  var typy = typy_();
  var teraz = new Date();

  var mojeCele = {};
  typy.forEach(function (t) { if (t.gracz === zalogowany) mojeCele[t.cel] = true; });

  function widoczne(cel, start) {
    var wystartowal = start && start <= teraz;
    var out = {};
    gracze.forEach(function (g) {
      var t = typy.find(function (x) { return x.gracz === g.id && x.cel === cel; });
      if (!t) { out[g.id] = null; return; }
      if (wystartowal || g.id === zalogowany || mojeCele[cel]) out[g.id] = t.typ;
      else out[g.id] = "ukryty";
    });
    return out;
  }

  var lista = konkursy.sort(function (a, b) { return a.start - b.start; }).map(function (k) {
    var cel = "K" + k.nr;
    var widok = widoczne(cel, k.start);
    var punkty = {};
    if (k.wynik && k.status !== "odwołany") {
      gracze.forEach(function (g) {
        var t = widok[g.id];
        punkty[g.id] = (t && t !== "ukryty") ? punktyKonkurs(t, k.wynik) : null;
      });
    }
    return {
      nr: k.nr, miejsce: k.miejsce, kraj: k.kraj, skocznia: k.skocznia,
      start: k.start.toISOString(), status: k.status, tcs: k.tcs,
      wynik: k.status === "odwołany" ? null : k.wynik,
      typy: widok, punkty: punkty
    };
  });

  var tStart = tcsStart_(konkursy);
  var zw = tcsZwyciezca_();
  var tcsWidok = widoczne("TCS", tStart);
  var tcsPunkty = {};
  if (zw) gracze.forEach(function (g) {
    var t = tcsWidok[g.id];
    tcsPunkty[g.id] = (t && t !== "ukryty") ? (normalizuj(t.zwyciezca) === normalizuj(zw) ? PKT.tcs : 0) : null;
  });

  return {
    ok: true,
    zalogowany: zalogowany,
    gracze: gracze.map(function (g) { return { id: g.id, nazwa: g.nazwa, kolor: g.kolor }; }),
    konkursy: lista,
    tcs: { start: tStart ? tStart.toISOString() : null, zwyciezca: zw || null, typy: tcsWidok, punkty: tcsPunkty },
    skoczkowie: skoczkowie_(),
    punktacja: PKT,
    polakMiejsceNiezalezne: POLAK_MIEJSCE_NIEZALEZNE,
    teraz: teraz.toISOString()
  };
}

// ------------------------------------------------------------
//  ZAPIS TYPU
// ------------------------------------------------------------

function zapiszTyp_(p) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var gracze = gracze_();
    var gracz = zaloguj_(gracze, p.gracz || "", p.pin || "");
    if (!gracz) return { ok: false, blad: "Zły gracz lub PIN." };

    var dane;
    try { dane = typeof p.dane === "string" ? JSON.parse(p.dane) : p.dane; } catch (err) { dane = null; }
    if (!dane) return { ok: false, blad: "Brak danych typu." };

    var cel = String(p.cel || "");
    var konkursy = konkursy_();
    var teraz = new Date();
    var sk = skoczkowie_();
    var znani = {};
    sk.forEach(function (s) { znani[normalizuj(s.name)] = s; });

    if (typy_().some(function (t) { return t.gracz === gracz && t.cel === cel; })) {
      return { ok: false, blad: "Ten typ jest już zapisany — bez poprawek." };
    }

    var typ;
    if (cel === "TCS") {
      var st = tcsStart_(konkursy);
      if (!st || st <= teraz) return { ok: false, blad: "Typowanie zwycięzcy TCS jest już zamknięte." };
      if (!znani[normalizuj(dane.zwyciezca)]) return { ok: false, blad: "Wybierz skoczka z listy." };
      typ = { zwyciezca: znani[normalizuj(dane.zwyciezca)].name };
    } else {
      var nr = parseInt(cel.replace(/^K/, ""), 10);
      var k = konkursy.find(function (x) { return Number(x.nr) === nr; });
      if (!k) return { ok: false, blad: "Nie ma takiego konkursu." };
      if (k.status === "odwołany") return { ok: false, blad: "Konkurs odwołany." };
      if (k.start <= teraz) return { ok: false, blad: "Za późno — konkurs już wystartował." };

      var top = (dane.top || []).map(function (n) { return znani[normalizuj(n)]; });
      if (top.length !== 5 || top.some(function (x) { return !x; })) return { ok: false, blad: "Wybierz 5 skoczków z listy." };
      var unik = {};
      top.forEach(function (x) { unik[normalizuj(x.name)] = 1; });
      if (Object.keys(unik).length !== 5) return { ok: false, blad: "Każdy skoczek może być w piątce tylko raz." };

      var polak = znani[normalizuj(dane.polak)];
      if (!polak || polak.kraj !== "POL") return { ok: false, blad: "Wybierz najlepszego Polaka z listy." };
      var m = parseInt(dane.polakMiejsce, 10);
      if (isNaN(m) || m < 1 || m > 70) return { ok: false, blad: "Miejsce Polaka: liczba od 1 do 70." };

      typ = { top: top.map(function (x) { return x.name; }), polak: polak.name, polakMiejsce: m };
    }

    SpreadsheetApp.getActiveSpreadsheet().getSheetByName(ARK_TYPY)
      .appendRow([teraz, gracz, cel, JSON.stringify(typ)]);
    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}

// ------------------------------------------------------------
//  PUNKTACJA (czyste funkcje — testowane poza Apps Script)
// ------------------------------------------------------------

function normalizuj(s) {
  return String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/ł/g, "l").replace(/Ł/g, "L")
    .replace(/\s+/g, " ").trim().toUpperCase();
}

// typ:   { top: [5 nazwisk], polak: "WASEK Pawel", polakMiejsce: 16 }
// wynik: { top: [{rank, name}, ...], polak: {name, rank} | null }
function punktyKonkurs(typ, wynik) {
  var rangi = {};
  wynik.top.forEach(function (w) { rangi[normalizuj(w.name)] = w.rank; });

  var szczegoly = [], suma = 0;
  (typ.top || []).forEach(function (n, i) {
    var r = rangi[normalizuj(n)];
    var p = 0, kl = "pudlo";
    if (r === i + 1) { p = PKT.dokladna; kl = "dokladna"; }
    else if (r !== undefined && r <= 5) { p = PKT.obecnosc; kl = "obecnosc"; }
    szczegoly.push({ name: n, pkt: p, kl: kl });
    suma += p;
  });

  var polakPkt = 0, miejscePkt = 0;
  if (wynik.polak && wynik.polak.name) {
    var trafNazwisko = normalizuj(typ.polak) === normalizuj(wynik.polak.name);
    if (trafNazwisko) polakPkt = PKT.polak;
    var trafMiejsce = wynik.polak.rank !== null && Number(typ.polakMiejsce) === Number(wynik.polak.rank);
    if (trafMiejsce && (POLAK_MIEJSCE_NIEZALEZNE || trafNazwisko)) miejscePkt = PKT.polakMiejsce;
  }
  suma += polakPkt + miejscePkt;

  return {
    suma: suma, top: szczegoly, polak: polakPkt, polakMiejsce: miejscePkt,
    dokladne: szczegoly.filter(function (s) { return s.kl === "dokladna"; }).length
  };
}

// Z pełnej listy wyników: TOP 5 (z remisami) + najlepszy Polak
function podsumujWyniki(wiersze) {
  var posort = wiersze.slice().sort(function (a, b) { return a.rank - b.rank; });
  var top = posort.filter(function (w) { return w.rank <= 5; }).slice(0, 7)
    .map(function (w) { return { rank: w.rank, name: w.name }; });
  var pol = posort.find(function (w) { return w.nation === "POL"; });
  return { top: top, polak: pol ? { name: pol.name, rank: pol.rank } : null };
}

// ------------------------------------------------------------
//  PARSERY HTML FIS (czyste funkcje — testowane na zapisanych stronach FIS)
// ------------------------------------------------------------

function tekst_(html) {
  return String(html).replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&#39;/g, "'").replace(/&quot;/g, "\"")
    .replace(/\s+/g, " ").trim();
}

// Strona results.html?sectorcode=JP&raceid=... → [{rank, name, nation, points}]
function parsujWynikiFIS(html) {
  var start = html.indexOf('id="events-info-results"');
  if (start < 0) return [];
  var body = html.slice(html.indexOf('table__body', start));
  var bloki = body.split('<a class="table-row"').slice(1);
  var out = [];
  bloki.forEach(function (b) {
    var koniec = b.indexOf("</a>");
    if (koniec > 0) b = b.slice(0, koniec);
    var rank = (b.match(/justify-right pr-1 bold">\s*(\d+)\s*</) || [])[1];
    var name = (b.match(/justify-left bold">\s*([^<]+?)\s*</) || [])[1];
    var nation = (b.match(/country__name-short">\s*([A-Z]{3})\s*</) || [])[1];
    var pts = b.match(/>\s*(\d+(?:\.\d+)?)\s*</g) || [];
    var points = pts.length ? parseFloat(pts[pts.length - 1].replace(/[^\d.]/g, "")) : null;
    if (rank && name) out.push({ rank: parseInt(rank, 10), name: tekst_(name), nation: nation || "", points: points });
  });
  return out;
}

// Strona calendar-results.html → lista eventid (bez duplikatów)
function parsujKalendarzFIS(html) {
  var ids = {}, out = [];
  var re = /event-details\.html\?sectorcode=JP&(?:amp;)?eventid=(\d+)/g, m;
  while ((m = re.exec(html))) {
    if (!ids[m[1]]) { ids[m[1]] = 1; out.push(m[1]); }
  }
  return out;
}

// Strona event-details.html → konkursy indywidualne mężczyzn:
// [{raceid, data, godzina, strefa, odwolany}]
function parsujZawodyFIS(html) {
  var i = html.indexOf('id="eventdetailscontent"');
  if (i < 0) return [];
  var wiersze = html.slice(i).split('<div class="table-row reset-padding').slice(1);
  var out = [];
  wiersze.forEach(function (w) {
    var raceid = (w.match(/raceid=(\d+)/) || [])[1];
    if (!raceid) return;
    var t = tekst_(w);
    var kategoria = /\b(WC|WSC) M\b/.test(t);
    var kwalifikacje = /\bQUA M\b/.test(t);
    var druzynowy = /team|mixed|super|duet/i.test(t);
    if ((!kategoria && !kwalifikacje) || druzynowy) return;
    out.push({
      typ: kategoria ? "konkurs" : "kwalifikacje",
      raceid: raceid,
      data: (w.match(/data-date="([^"]+)"/) || [])[1] || "",
      godzina: (w.match(/data-time="([^"]*)"/) || [])[1] || "",
      strefa: (w.match(/data-timezone="([^"]*)"/) || [])[1] || "",
      odwolany: /title="Cancelled"/i.test(w)
    });
  });
  return out;
}

// ------------------------------------------------------------
//  SYNCHRONIZACJA Z FIS (wyzwalacz co godzinę)
// ------------------------------------------------------------

function pobierz_(url) {
  var r = UrlFetchApp.fetch(url, {
    muteHttpExceptions: true, followRedirects: true,
    headers: { "Accept-Language": "en", "User-Agent": "Mozilla/5.0 (typer domowy)" }
  });
  if (r.getResponseCode() !== 200) throw new Error("FIS HTTP " + r.getResponseCode() + " dla " + url);
  return r.getContentText("UTF-8");
}

function synchronizuj() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) return;
  try {
    var ostatnio = ustawienie_("kalendarz_odswiezony");
    var dawno = !ostatnio || (new Date() - new Date(ostatnio)) > 3 * 3600 * 1000;
    if (dawno) { try { odswiezKalendarz_(false); } catch (err) { Logger.log("Kalendarz: " + err); } }
    pobierzWyniki_();
    policzTcs_();
  } finally {
    lock.releaseLock();
  }
}

// Pobiera z FIS listę zawodów sezonu, dopasowuje raceid do wierszy po dacie
// i poprawia godzinę startu. Przy pierwszym uruchomieniu (zSkoczkami=true)
// dociąga też wyniki już rozegranych konkursów, żeby zbudować listę skoczków.
function odswiezKalendarz_(zSkoczkami) {
  var url = FIS + "/calendar-results.html?eventselection=&place=&sectorcode=JP&seasoncode=" + SEZON_FIS +
    "&categorycode=WC&disciplinecode=&gendercode=M&racedate=&racecodex=&nationcode=&seasonmonth=";
  var eventy = parsujKalendarzFIS(pobierz_(url));
  if (!eventy.length) throw new Error("Pusty kalendarz FIS — może zmienił się format strony.");

  var zawody = [], kwal = [];
  eventy.forEach(function (id) {
    var h = pobierz_(FIS + "/event-details.html?sectorcode=JP&eventid=" + id + "&seasoncode=" + SEZON_FIS);
    parsujZawodyFIS(h).forEach(function (z) { (z.typ === "konkurs" ? zawody : kwal).push(z); });
  });

  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(ARK_KONKURSY);
  var konkursy = konkursy_();
  var teraz = new Date();
  var zmiany = [];

  konkursy.forEach(function (k) {
    var dzien = Utilities.formatDate(k.start, STREFA, "yyyy-MM-dd");
    var z = zawody.find(function (x) { return x.data === dzien; }) ||
            (k.raceid ? zawody.find(function (x) { return x.raceid === k.raceid; }) : null);
    if (!z) return;
    if (!k.raceid) sh.getRange(k.wiersz, K.raceid).setValue(z.raceid);
    if (z.odwolany && k.status !== "odwołany" && !k.wynik) sh.getRange(k.wiersz, K.status).setValue("odwołany");
    if (z.godzina && z.strefa && k.start > teraz) {
      var nowy = Utilities.parseDate(z.data + " " + z.godzina, z.strefa, "yyyy-MM-dd HH:mm");
      if (Math.abs(nowy - k.start) >= 60000) {
        sh.getRange(k.wiersz, K.start).setValue(nowy);
        zmiany.push(k.nr + ": " + Utilities.formatDate(nowy, STREFA, "dd.MM HH:mm"));
      }
    }
  });

  if (zSkoczkami) {
    var pierwszy = konkursy.length ? konkursy[0].start : teraz;
    zawody.filter(function (z) {
      return new Date(z.data) < pierwszy && !z.odwolany;
    }).forEach(function (z) {
      try { dopiszSkoczkow_(parsujWynikiFIS(pobierz_(FIS + "/results.html?sectorcode=JP&raceid=" + z.raceid))); }
      catch (err) { Logger.log("Wyniki " + z.raceid + ": " + err); }
    });
  }

  // Kwalifikacje z ostatnich 2 dni i najbliższych 3 — dopisują do listy skoczków
  // zawodników spoza dotychczasowych wyników (np. polską grupę krajową w Wiśle)
  kwal.filter(function (z) {
    var d = new Date(z.data);
    return d > new Date(teraz.getTime() - 2 * 864e5) && d < new Date(teraz.getTime() + 3 * 864e5) && !z.odwolany;
  }).forEach(function (z) {
    try { dopiszSkoczkow_(parsujWynikiFIS(pobierz_(FIS + "/results.html?sectorcode=JP&raceid=" + z.raceid))); }
    catch (err) { Logger.log("Kwalifikacje " + z.raceid + ": " + err); }
  });

  ustawienie_("kalendarz_odswiezony", new Date().toISOString());
  Logger.log("Kalendarz FIS: " + zawody.length + " konkursów ind. M. Zmiany godzin: " + (zmiany.join(", ") || "brak"));
}

function dopiszSkoczkow_(wiersze) {
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(ARK_SKOCZKOWIE);
  var znani = {};
  skoczkowie_().forEach(function (s) { znani[normalizuj(s.name)] = 1; });
  var nowi = wiersze.filter(function (w) { return !znani[normalizuj(w.name)]; })
    .map(function (w) { znani[normalizuj(w.name)] = 1; return [w.name, w.nation]; });
  if (nowi.length) sh.getRange(sh.getLastRow() + 1, 1, nowi.length, 2).setValues(nowi);
}

// Wynik uznajemy za ostateczny, gdy dwa kolejne pobrania (co godzinę)
// dają identyczną listę — chroni przed złapaniem wyników w trakcie konkursu.
function pobierzWyniki_() {
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(ARK_KONKURSY);
  var teraz = new Date();
  konkursy_().forEach(function (k) {
    if (k.wynik || k.status === "odwołany" || !k.raceid) return;
    if (teraz - k.start < 90 * 60 * 1000) return;
    var wiersze;
    try { wiersze = parsujWynikiFIS(pobierz_(FIS + "/results.html?sectorcode=JP&raceid=" + k.raceid)); }
    catch (err) { Logger.log("Wyniki K" + k.nr + ": " + err); return; }
    if (wiersze.length < 10) return;

    var odcisk = wiersze.map(function (w) { return w.rank + w.name + w.points; }).join("|");
    var hash = Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, odcisk));
    if (k.kontrola !== hash) { sh.getRange(k.wiersz, K.kontrola).setValue(hash); return; }

    var pod = podsumujWyniki(wiersze);
    var p = ["", "", "", "", ""];
    pod.top.slice(0, 5).forEach(function (w, i) { p[i] = w.name; });
    sh.getRange(k.wiersz, K.p1, 1, 5).setValues([p]);
    sh.getRange(k.wiersz, K.rangi).setValue(pod.top.slice(0, 5).map(function (w) { return w.rank; }).join(","));
    sh.getRange(k.wiersz, K.polak).setValue(pod.polak ? pod.polak.name : "—");
    sh.getRange(k.wiersz, K.polakMiejsce).setValue(pod.polak ? pod.polak.rank : "");
    sh.getRange(k.wiersz, K.zrodlo).setValue("FIS " + Utilities.formatDate(teraz, STREFA, "dd.MM HH:mm"));
    sh.getRange(k.wiersz, K.status).setValue("zakończony");

    var wyn = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(ARK_WYNIKI);
    var rows = wiersze.map(function (w) { return [k.nr, w.rank, w.name, w.nation, w.points]; });
    wyn.getRange(wyn.getLastRow() + 1, 1, rows.length, 5).setValues(rows);
    dopiszSkoczkow_(wiersze);
    Logger.log("Zapisano wynik konkursu " + k.nr + " (" + k.miejsce + ")");
  });
}

// Zwycięzca TCS = najwięcej punktów łącznie w 4 konkursach turnieju
function policzTcs_() {
  var konk = konkursy_().filter(function (k) { return k.tcs; });
  if (konk.length < 4 || konk.some(function (k) { return !k.wynik && k.status !== "odwołany"; })) return;
  if (ustawienie_("tcs_zwyciezca_auto")) return;
  var nry = {};
  konk.forEach(function (k) { nry[String(k.nr)] = 1; });
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(ARK_WYNIKI);
  var n = sh.getLastRow() - 1;
  if (n < 1) return;
  var sumy = {};
  sh.getRange(2, 1, n, 5).getValues().forEach(function (r) {
    if (!nry[String(r[0])]) return;
    sumy[r[2]] = (sumy[r[2]] || 0) + (Number(r[4]) || 0);
  });
  var best = Object.keys(sumy).sort(function (a, b) { return sumy[b] - sumy[a]; })[0];
  if (best) ustawienie_("tcs_zwyciezca_auto", best);
}

// ------------------------------------------------------------
//  TEST POŁĄCZENIA Z FIS — uruchom z edytora i zajrzyj do logu
// ------------------------------------------------------------

function testFIS() {
  var url = FIS + "/calendar-results.html?eventselection=&place=&sectorcode=JP&seasoncode=" + SEZON_FIS +
    "&categorycode=WC&disciplinecode=&gendercode=M&racedate=&racecodex=&nationcode=&seasonmonth=";
  var eventy = parsujKalendarzFIS(pobierz_(url));
  Logger.log("Eventy PŚ M w kalendarzu FIS: " + eventy.length);
  if (!eventy.length) return;
  var z = parsujZawodyFIS(pobierz_(FIS + "/event-details.html?sectorcode=JP&eventid=" + eventy[0] + "&seasoncode=" + SEZON_FIS));
  Logger.log("Pierwszy event — konkursy ind. M: " + JSON.stringify(z));
  if (!z.length) return;
  var w = parsujWynikiFIS(pobierz_(FIS + "/results.html?sectorcode=JP&raceid=" + z[0].raceid));
  Logger.log("Wyniki (pierwsze 5): " + JSON.stringify(w.slice(0, 5)));
  Logger.log("Najlepszy Polak: " + JSON.stringify(podsumujWyniki(w).polak));
}
