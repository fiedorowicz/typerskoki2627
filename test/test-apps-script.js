// Symulacja Apps Script (arkusz w pamięci + strony FIS z plików) — sprawdza
// cały przepływ: setup → logowanie → zapis typu → ukrywanie → wyniki → punkty.
// Uruchom: node test/test-apps-script.js <katalog z plikami FIS>
const fs = require("fs"), vm = require("vm"), zlib = require("zlib"), path = require("path"), crypto = require("crypto");
const assert = require("assert");
const FIX = process.argv[2];
const strona = f => zlib.gunzipSync(fs.readFileSync(path.join(FIX, f))).toString("utf8");

const A = require("./atrapa.js")(FIX); const { ctx, arkusze, api, pobrania } = A;
const ustaw = d => { A.stan.teraz = d; };
let ok = 0; const test = (n, f) => { f(); ok++; console.log("✔ " + n); };

// ---------- przebieg ----------
ctx.setup();
test("setup: zakładki i terminarz", () => {
  ["Konkursy", "Typy", "Gracze", "Skoczkowie", "Wyniki", "Ustawienia"].forEach(n => assert.ok(arkusze[n], n));
  assert.strictEqual(arkusze.Konkursy.getLastRow(), 24); // nagłówek + 23 konkursy (5–27)
  assert.ok(arkusze.Skoczkowie.getLastRow() > 22, "lista skoczków powinna się powiększyć o wyniki z FIS");
});
// PIN-y
arkusze.Gracze.d[1][2] = "1111"; arkusze.Gracze.d[2][2] = "2222"; arkusze.Gracze.d[3][2] = "3333";

test("logowanie: zły PIN = niezalogowany, dobry = zalogowany", () => {
  assert.strictEqual(api({ gracz: "tomek", pin: "9" }).zalogowany, null);
  assert.strictEqual(api({ gracz: "tomek", pin: "1111" }).zalogowany, "tomek");
});
test("pusty PIN w arkuszu nie wpuszcza", () => {
  arkusze.Gracze.d[3][2] = "";
  assert.strictEqual(api({ gracz: "kuba", pin: "" }).zalogowany, null);
  arkusze.Gracze.d[3][2] = "3333";
});

const typT = { top: ["EMBACHER Stephan", "PREVC Domen", "ORTNER Maximilian", "LINDVIK Marius", "HAUSWIRTH Sandro"], polak: "TOMASIAK Kacper", polakMiejsce: 16 };
test("zapis typu na Wisłę (K5)", () => {
  const r = api({ akcja: "zapisz", gracz: "tomek", pin: "1111", cel: "K5", dane: JSON.stringify(typT) });
  assert.ok(r.ok, r.blad);
});
test("drugi zapis tego samego = odrzucony (bez poprawek)", () => {
  const r = api({ akcja: "zapisz", gracz: "tomek", pin: "1111", cel: "K5", dane: JSON.stringify(typT) });
  assert.ok(!r.ok);
});
test("walidacja: duplikat w piątce, skoczek spoza listy, nie-Polak jako Polak", () => {
  const z = d => api({ akcja: "zapisz", gracz: "magda", pin: "2222", cel: "K5", dane: JSON.stringify(d) });
  assert.ok(!z({ ...typT, top: ["EMBACHER Stephan", "EMBACHER Stephan", "PREVC Domen", "ORTNER Maximilian", "LINDVIK Marius"] }).ok);
  assert.ok(!z({ ...typT, top: ["NOWAK Jan", "PREVC Domen", "ORTNER Maximilian", "LINDVIK Marius", "HAUSWIRTH Sandro"] }).ok);
  assert.ok(!z({ ...typT, polak: "PREVC Domen" }).ok);
});
test("ukrywanie: Magda nie widzi typu Tomka, dopóki sama nie obstawi", () => {
  let d = api({ gracz: "magda", pin: "2222" });
  assert.strictEqual(d.konkursy.find(k => k.nr === 5).typy.tomek, "ukryty");
  const r = api({ akcja: "zapisz", gracz: "magda", pin: "2222", cel: "K5",
    dane: JSON.stringify({ top: ["PREVC Domen", "EMBACHER Stephan", "LINDVIK Marius", "ORTNER Maximilian", "KOBAYASHI Ryoyu"], polak: "WASEK Pawel", polakMiejsce: 16 }) });
  assert.ok(r.ok, r.blad);
  d = api({ gracz: "magda", pin: "2222" });
  assert.strictEqual(d.konkursy.find(k => k.nr === 5).typy.tomek.top[0], "EMBACHER Stephan");
  // niezalogowany widzi tylko kłódki
  assert.strictEqual(api({}).konkursy.find(k => k.nr === 5).typy.magda, "ukryty");
});
test("bonus TCS: zapis przed Oberstdorfem", () => {
  const r = api({ akcja: "zapisz", gracz: "kuba", pin: "3333", cel: "TCS", dane: JSON.stringify({ zwyciezca: "PREVC Domen" }) });
  assert.ok(r.ok, r.blad);
  assert.ok(api({ gracz: "kuba", pin: "3333" }).tcs.start.startsWith("2026-12-29T15:30"));
});

// ---- konkurs się odbywa: czas po starcie, raceid ustawiony ręcznie (w realu robi to kalendarz) ----
ustaw(new Date("2026-12-05T18:30:00Z"));
test("po starcie: zapis odrzucony, typy wszystkich jawne", () => {
  const r = api({ akcja: "zapisz", gracz: "kuba", pin: "3333", cel: "K5", dane: JSON.stringify(typT) });
  assert.ok(!r.ok);
  assert.strictEqual(api({}).konkursy.find(k => k.nr === 5).typy.tomek.top[0], "EMBACHER Stephan");
});
arkusze.Konkursy.d[1][5] = "999"; // raceid K5
ctx.synchronizuj();
test("1. pobranie wyników: tylko zapis kontrolny, jeszcze bez wyniku", () => {
  assert.strictEqual(arkusze.Konkursy.d[1][7] || "", "");
  assert.ok(arkusze.Konkursy.d[1][17]);
});
ustaw(new Date("2026-12-05T19:30:00Z"));
ctx.synchronizuj();
test("2. pobranie (bez zmian): wynik zapisany, punkty policzone", () => {
  const row = arkusze.Konkursy.d[1];
  assert.strictEqual(row[7], "AMMANN Simon");
  assert.strictEqual(row[13], "MALYSZ Adam");
  assert.strictEqual(row[14], 2);
  assert.strictEqual(row[6], "zakończony");
  const k = api({}).konkursy.find(k => k.nr === 5);
  assert.strictEqual(k.punkty.tomek.suma, 0); // fikcyjne typy vs Vancouver 2010
  assert.strictEqual(k.punkty.magda.suma, 0);
});
test("ręczny wynik w arkuszu też działa (plan B)", () => {
  const r = arkusze.Konkursy.d[2]; // K6
  ["EMBACHER Stephan", "PREVC Domen", "ORTNER Maximilian", "LINDVIK Marius", "HAUSWIRTH Sandro"].forEach((n, i) => r[7 + i] = n);
  r[13] = "TOMASIAK Kacper"; r[14] = 16;
  // dopisujemy typ Tomka na K6 "wstecznie" bezpośrednio w arkuszu
  arkusze.Typy.appendRow([new Date(), "tomek", "K6", JSON.stringify(typT)]);
  ustaw(new Date("2026-12-06T18:00:00Z"));
  const k = api({}).konkursy.find(k => k.nr === 6);
  assert.strictEqual(k.punkty.tomek.suma, 20);
});
console.log(`\n${ok} testów OK · pobrań z FIS: ${pobrania.length}`);
