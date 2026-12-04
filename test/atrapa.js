const fs = require("fs"), vm = require("vm"), zlib = require("zlib"), path = require("path"), crypto = require("crypto");
module.exports = function(FIX){
const strona = f => zlib.gunzipSync(fs.readFileSync(path.join(FIX, f))).toString("utf8");
// ---------- atrapy usług Google ----------
const stan = { teraz: new Date("2026-12-04T12:00:00Z") };
const RealDate = Date;
class FakeDate extends RealDate {
  constructor(...a) { if (a.length === 0) super(stan.teraz.getTime()); else super(...a); }
  static now() { return stan.teraz.getTime(); }
}
const OFFSET = { "Europe/Warsaw": 1, "Europe/Helsinki": 2, "Europe/Zurich": 1 };

function Arkusz(nazwa) {
  this.nazwa = nazwa; this.d = [];
}
Arkusz.prototype = {
  getLastRow() { let n = 0; this.d.forEach((r, i) => { if (r && r.some(v => v !== "" && v !== undefined && v !== null)) n = i + 1; }); return n; },
  appendRow(r) { this.d[this.getLastRow()] = r.slice(); },
  setFrozenRows() {},
  getRange(row, col, nr = 1, nc = 1) {
    const sh = this;
    return {
      getValues() {
        const out = [];
        for (let i = 0; i < nr; i++) { const r = sh.d[row - 1 + i] || []; const o = []; for (let j = 0; j < nc; j++) o.push(r[col - 1 + j] === undefined ? "" : r[col - 1 + j]); out.push(o); }
        return out;
      },
      setValues(v) { for (let i = 0; i < nr; i++) { sh.d[row - 1 + i] = sh.d[row - 1 + i] || []; for (let j = 0; j < nc; j++) sh.d[row - 1 + i][col - 1 + j] = v[i][j]; } return this; },
      setValue(x) { sh.d[row - 1] = sh.d[row - 1] || []; sh.d[row - 1][col - 1] = x; return this; },
      setNumberFormat() { return this; }, setFontWeight() { return this; }
    };
  }
};
const arkusze = {};
const ss = {
  setSpreadsheetTimeZone() {},
  getSheetByName: n => arkusze[n] || null,
  insertSheet: n => (arkusze[n] = new Arkusz(n))
};
const pobrania = [];
const ctx = {
  Date: FakeDate, JSON, Math, String, Number, Object, Array, parseInt, parseFloat, isNaN, Error,
  SpreadsheetApp: { getActiveSpreadsheet: () => ss },
  LockService: { getScriptLock: () => ({ waitLock() {}, tryLock: () => true, releaseLock() {} }) },
  ScriptApp: { getProjectTriggers: () => [], deleteTrigger() {}, newTrigger: () => ({ timeBased: () => ({ everyHours: () => ({ create() {} }) }) }) },
  Logger: { log: m => console.log("   [log] " + m) },
  ContentService: { MimeType: { JSON: "json" }, createTextOutput: t => ({ setMimeType: () => ({ tekst: t }) }) },
  Utilities: {
    parseDate(s, tz, fmt) {
      const [d, t] = s.split(" "); const [Y, M, D] = d.split("-").map(Number); const [h, m] = t.split(":").map(Number);
      return new FakeDate(RealDate.UTC(Y, M - 1, D, h - OFFSET[tz], m));
    },
    formatDate(date, tz, fmt) {
      const x = new RealDate(date.getTime() + OFFSET[tz] * 3600e3); const p = n => String(n).padStart(2, "0");
      return fmt.replace("yyyy", x.getUTCFullYear()).replace("MM", p(x.getUTCMonth() + 1)).replace("dd", p(x.getUTCDate()))
        .replace("HH", p(x.getUTCHours())).replace("mm", p(x.getUTCMinutes()));
    },
    DigestAlgorithm: { MD5: "md5" },
    computeDigest: (a, s) => crypto.createHash("md5").update(s).digest(),
    base64Encode: b => Buffer.from(b).toString("base64")
  },
  UrlFetchApp: {
    fetch(url) {
      pobrania.push(url);
      let h;
      if (url.includes("calendar-results")) h = strona("events_20250201.html.gz").replace(/sectorcode=AL/g, "sectorcode=JP");
      else if (url.includes("event-details")) h = strona("competitions_lahti_2025.html.gz");
      else if (url.includes("results.html")) h = strona("race_jp.html.gz");
      return { getResponseCode: () => 200, getContentText: () => h };
    }
  }
};
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "Code.gs"), "utf8"), ctx);

const api = p => JSON.parse(ctx.doGet({ parameter: p }).tekst);
return { ctx, arkusze, api, stan, pobrania };
};
