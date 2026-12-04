// Testy czystych funkcji z Code.gs na prawdziwych stronach FIS (zapisanych
// w repozytorium fisdata) — uruchom: node test/test.js
const fs = require("fs"), vm = require("vm"), zlib = require("zlib"), path = require("path");
const assert = require("assert");

const kod = fs.readFileSync(path.join(__dirname, "..", "Code.gs"), "utf8");
const ctx = {};
vm.createContext(ctx);
vm.runInContext(kod, ctx);

const FIX = process.argv[2];
const html = f => zlib.gunzipSync(fs.readFileSync(path.join(FIX, f))).toString("utf8");
let ok = 0;
const test = (nazwa, fn) => { fn(); ok++; console.log("✔ " + nazwa); };

// ---------- PARSER WYNIKÓW ----------
const wyniki = ctx.parsujWynikiFIS(html("race_jp.html.gz"));
test("parser wyników: liczba i czołówka", () => {
  assert.ok(wyniki.length >= 30, "za mało wierszy: " + wyniki.length);
  assert.deepStrictEqual(
    { rank: wyniki[0].rank, name: wyniki[0].name, nation: wyniki[0].nation, points: wyniki[0].points },
    { rank: 1, name: "AMMANN Simon", nation: "SUI", points: 283.6 });
  assert.strictEqual(wyniki[1].name, "MALYSZ Adam");
  assert.strictEqual(wyniki[1].nation, "POL");
});
console.log("   TOP 6:", wyniki.slice(0, 6).map(w => `${w.rank}. ${w.name} ${w.nation} ${w.points}`).join(" | "));
console.log("   Polacy:", wyniki.filter(w => w.nation === "POL").map(w => `${w.rank}. ${w.name}`).join(", "));
test("parser wyników: rangi rosną, punkty nie rosną", () => {
  for (let i = 1; i < wyniki.length; i++) {
    assert.ok(wyniki[i].rank >= wyniki[i - 1].rank);
    assert.ok(wyniki[i].points <= wyniki[i - 1].points + 1e-9, `punkty ${i}`);
  }
});

const pod = ctx.podsumujWyniki(wyniki);
test("podsumowanie: top5 + najlepszy Polak", () => {
  assert.strictEqual(pod.top[0].name, "AMMANN Simon");
  assert.strictEqual(pod.polak.name, "MALYSZ Adam");
  assert.strictEqual(pod.polak.rank, 2);
});

// ---------- PARSER ZAWODÓW (strona eventu) ----------
const zawody = JSON.parse(JSON.stringify(ctx.parsujZawodyFIS(html("competitions_lahti_2025.html.gz"))));
test("parser eventu: konkurs ind. M + kwalifikacje M (bez kobiet i super teamu)", () => {
  assert.deepStrictEqual(zawody.filter(z => z.typ === "konkurs").map(z => z.raceid), ["7262"]);
  assert.deepStrictEqual(zawody.filter(z => z.typ === "kwalifikacje").map(z => z.raceid), ["7261"]);
  assert.deepStrictEqual(
    (z => ({ data: z.data, godzina: z.godzina, strefa: z.strefa, odwolany: z.odwolany }))(zawody.find(z => z.typ === "konkurs")),
    { data: "2025-03-22", godzina: "17:35", strefa: "Europe/Helsinki", odwolany: false });
});

// ---------- PARSER KALENDARZA ----------
test("parser kalendarza: eventid bez duplikatów", () => {
  const h = html("events_20250201.html.gz").replace(/sectorcode=AL/g, "sectorcode=JP");
  const ids = ctx.parsujKalendarzFIS(h);
  assert.ok(ids.length > 0);
  assert.strictEqual(new Set(ids).size, ids.length);
});

// ---------- PUNKTACJA ----------
const W = { top: [
  { rank: 1, name: "EMBACHER Stephan" }, { rank: 2, name: "PREVC Domen" }, { rank: 3, name: "ORTNER Maximilian" },
  { rank: 4, name: "LINDVIK Marius" }, { rank: 5, name: "HAUSWIRTH Sandro" }],
  polak: { name: "TOMASIAK Kacper", rank: 16 } };

test("ideał = 20 pkt", () => {
  const p = ctx.punktyKonkurs({ top: W.top.map(x => x.name), polak: "TOMASIAK Kacper", polakMiejsce: 16 }, W);
  assert.strictEqual(p.suma, 20); assert.strictEqual(p.dokladne, 5);
});
test("3/1/0 za pozycje", () => {
  const p = ctx.punktyKonkurs({ top: ["EMBACHER Stephan", "ORTNER Maximilian", "KOBAYASHI Ryoyu", "LINDVIK Marius", "PREVC Domen"],
    polak: "WASEK Pawel", polakMiejsce: 20 }, W);
  // Embacher 3 + Ortner(3. zamiast 2.) 1 + Kobayashi 0 + Lindvik 3 + Prevc(2. zamiast 5.) 1 = 8
  assert.strictEqual(p.suma, 8);
});
test("diakrytyki i wielkość liter nie przeszkadzają", () => {
  const p = ctx.punktyKonkurs({ top: ["embacher stephan", "Prevc Domen", "x", "y", "z"], polak: "Tomasiak Kacper", polakMiejsce: 1 }, W);
  assert.strictEqual(p.suma, 3 + 3 + 2);
});
test("miejsce Polaka liczone niezależnie od nazwiska (POLAK_MIEJSCE_NIEZALEZNE=true)", () => {
  const p = ctx.punktyKonkurs({ top: ["a", "b", "c", "d", "e"], polak: "WASEK Pawel", polakMiejsce: 16 }, W);
  assert.strictEqual(p.polak, 0); assert.strictEqual(p.polakMiejsce, 3); assert.strictEqual(p.suma, 3);
});
test("remis na 3. miejscu — obaj dostają 3 pkt za pozycję 3", () => {
  const Wr = { top: [{ rank: 1, name: "A" }, { rank: 2, name: "B" }, { rank: 3, name: "C" }, { rank: 3, name: "D" }, { rank: 5, name: "E" }], polak: null };
  const p = ctx.punktyKonkurs({ top: ["A", "B", "D", "C", "E"], polak: "X", polakMiejsce: 1 }, Wr);
  // D na 3. = dokładnie (3), C wytypowany na 4., a był 3. = obecność (1)
  assert.strictEqual(p.suma, 3 + 3 + 3 + 1 + 3);
});
test("brak Polaka w wynikach — zero za Polaka", () => {
  const p = ctx.punktyKonkurs({ top: ["a", "b", "c", "d", "e"], polak: "WASEK Pawel", polakMiejsce: 16 }, { top: W.top, polak: null });
  assert.strictEqual(p.suma, 0);
});
test("pełny przebieg na prawdziwej stronie FIS: parser → podsumowanie → punkty", () => {
  const typ = { top: ["AMMANN Simon", "MALYSZ Adam", wyniki[3].name, wyniki[2].name, "KOWALSKI Jan"], polak: "MALYSZ Adam", polakMiejsce: 2 };
  const p = ctx.punktyKonkurs(typ, pod);
  assert.strictEqual(p.suma, 3 + 3 + 1 + 1 + 0 + 2 + 3);
});

console.log(`\n${ok} testów OK`);
