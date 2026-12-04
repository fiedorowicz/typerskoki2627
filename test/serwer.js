// Lokalny podgląd: strona + atrapa Apps Script. node test/serwer.js <FIX> [scenariusz]
const http = require("http"), fs = require("fs"), path = require("path");
const A = require("./atrapa.js")(process.argv[2]);
const { ctx, arkusze, api } = A;
const scen = process.argv[3] || "przed";
const quiet = console.log; console.log = () => {}; ctx.setup(); console.log = quiet;
arkusze.Gracze.d[1][2] = "1111"; arkusze.Gracze.d[2][2] = "2222"; arkusze.Gracze.d[3][2] = "3333";
const z = (g, pin, cel, d) => api({ akcja: "zapisz", gracz: g, pin, cel, dane: JSON.stringify(d) });
z("magda", "2222", "K5", { top: ["PREVC Domen", "EMBACHER Stephan", "LINDVIK Marius", "ORTNER Maximilian", "KOBAYASHI Ryoyu"], polak: "WASEK Pawel", polakMiejsce: 14 });
z("kuba", "3333", "TCS", { zwyciezca: "EMBACHER Stephan" });
if (scen === "po") {
  z("tomek", "1111", "K5", { top: ["EMBACHER Stephan", "ORTNER Maximilian", "PREVC Domen", "LINDVIK Marius", "HAUSWIRTH Sandro"], polak: "TOMASIAK Kacper", polakMiejsce: 16 });
  z("kuba", "3333", "K5", { top: ["LANISEK Anze", "PREVC Domen", "EMBACHER Stephan", "SUNDAL Kristoffer Eriksen", "ZIMMERMANN Raffael"], polak: "TOMASIAK Kacper", polakMiejsce: 9 });
  const r = arkusze.Konkursy.d[1];
  ["EMBACHER Stephan", "PREVC Domen", "ORTNER Maximilian", "HAUSWIRTH Sandro", "LINDVIK Marius"].forEach((n, i) => r[7 + i] = n);
  r[12] = "1,2,3,4,5"; r[13] = "TOMASIAK Kacper"; r[14] = 16; r[6] = "zakończony";
  A.stan.teraz = new Date("2026-12-05T18:30:00Z");
}
const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8").replace("TUTAJ_WKLEJ_ADRES_EXEC", "/api");
http.createServer((req, res) => {
  const u = new URL(req.url, "http://x");
  if (u.pathname === "/api") {
    const p = Object.fromEntries(u.searchParams);
    res.writeHead(200, { "Content-Type": "application/json" });
    return res.end(JSON.stringify(api(p)));
  }
  res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" }); res.end(html);
}).listen(Number(process.env.PORT || 8080));
