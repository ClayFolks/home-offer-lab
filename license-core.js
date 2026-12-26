/*!
 * ClayFolks Pro license core for Home Offer Lab (HOL) - offline key validation (zero dependencies).
 */
/*!
 * ClayFolks Pro license core - offline key validation (zero dependencies).
 * Works identically in browser JS, Node.js and React Native (pure ES5-safe JS, no crypto APIs).
 * Key format: CF-<CODE>-<XXXX>-<XXXX>-<CCCC>
 *   CODE  = 3-letter product code (SSL, SCR, NGM, RMD, WRA, DLB, RPA, BSA, DDR, LRL, SSM, OSB) or ALL
 *   XXXX  = random chars from ABCDEFGHJKLMNPQRSTUVWXYZ23456789 (no I, O, 0, 1)
 *   CCCC  = checksum of "CF-<CODE>-<XXXX>-<XXXX>" + "|" + product salt, via 32-bit FNV-1a + murmur3 fmix32 finalizer
 * NOTE: client-side checks deter casual sharing only; the salts ship inside the app bundle.
 */
// Made by Farbod Yekta.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) { module.exports = factory(); }
  else { root.ClayFolksLicense = factory(); }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

  var PRODUCTS = {
    SSL: { slug: 'subscription-slayer', name: 'Subscription Slayer', salt: 'cf-ssl-7Kq2' },
    SCR: { slug: 'scam-radar', name: 'Scam Radar', salt: 'cf-scr-4Xm9' },
    NGM: { slug: 'negotiation-gym', name: 'Negotiation Gym', salt: 'cf-ngm-8Rt3' },
    RMD: { slug: 'rumi-daily', name: 'Rumi Daily', salt: 'cf-rmd-2Wp6' },
    WRA: { slug: 'word-roots-atlas', name: 'Word Roots Atlas', salt: 'cf-wra-5Zn1' },
    DLB: { slug: 'daylight-budget', name: 'Daylight Budget', salt: 'cf-dlb-9Hs4' },
    RPA: { slug: 'real-pay-atlas', name: 'Real Pay Atlas', salt: 'cf-rpa-3Vd8' },
    BSA: { slug: 'bias-arena', name: 'Bias Arena', salt: 'cf-bsa-6Jf2' },
    DDR: { slug: 'door-to-door-race', name: 'Door-to-Door Race', salt: 'cf-ddr-1Lc7' },
    LRL: { slug: 'lease-red-flag-lab', name: 'Lease Red-Flag Lab', salt: 'cf-lrl-4Bq5' },
    SSM: { slug: 'soundscape-mixer', name: 'Soundscape Mixer', salt: 'cf-ssm-8Ny3' },
    OSB: { slug: 'orbit-sandbox', name: 'Orbit Sandbox', salt: 'cf-osb-2Gk6' },
    PFS: { slug: 'promptforge-studio', name: 'PromptForge Studio', salt: 'cf-pfs-5Hw8' },
    CML: { slug: 'cytomorph-lab', name: 'CytoMorph Lab', salt: 'cf-cml-7Vr4' },
    CFL: { slug: 'circuitforge-lab', name: 'CircuitForge Lab', salt: 'cf-cfl-6Mk2' },
    NLX: { slug: 'nutrition-label-xray', name: 'NutritionLabel X-Ray', salt: 'cf-nlx-3Rp7' },
    PPA: { slug: 'persian-proverb-atlas', name: 'Persian Proverb Atlas', salt: 'cf-ppa-6Mx3' },
    HOL: { slug: 'home-offer-lab', name: 'Home Offer Lab', salt: 'cf-hol-3Qn7' },
    WOL: { slug: 'wave-optics-lab', name: 'Wave & Optics Lab', salt: 'cf-wol-8Kp2' },
    CDX: { slug: 'car-deal-xray', name: 'Car Deal X-Ray', salt: 'cf-cdx-5Rv9' },
    PAL: { slug: 'palette-a11y-lab', name: 'Palette A11y Lab', salt: 'cf-pal-4Wt6' },
    HLH: { slug: 'hallucination-hunter', name: 'Hallucination Hunter', salt: 'cf-hlh-7Zb4' },
    ALL: { slug: 'all-access-pass', name: 'ClayFolks All-Access Pass', salt: 'cf-all-9Tz4' }
  };

  var APP_CODES = ['SSL', 'SCR', 'NGM', 'RMD', 'WRA', 'DLB', 'RPA', 'BSA', 'DDR', 'LRL', 'SSM', 'OSB', 'PFS', 'CML', 'CFL', 'NLX', 'PPA', 'HOL', 'WOL', 'CDX', 'PAL', 'HLH'];

  function fnv1a32(str) {
    var h = 0x811c9dc5;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i) & 0xff;
      h = Math.imul(h, 0x01000193) >>> 0;
      // second byte for any non-ASCII (keys are ASCII, this just keeps it defined)
      var hi = str.charCodeAt(i) >>> 8;
      if (hi) { h ^= hi; h = Math.imul(h, 0x01000193) >>> 0; }
    }
    return h >>> 0;
  }

  function fmix32(h) {
    h ^= h >>> 16;
    h = Math.imul(h, 0x85ebca6b) >>> 0;
    h ^= h >>> 13;
    h = Math.imul(h, 0xc2b2ae35) >>> 0;
    h ^= h >>> 16;
    return h >>> 0;
  }

  function checksum(payload, salt) {
    var h = fmix32(fnv1a32(payload + '|' + salt));
    var out = '';
    for (var i = 0; i < 4; i++) {
      out += ALPHABET.charAt(h & 31);
      h = h >>> 5;
    }
    return out;
  }

  /** Normalize user input: uppercase, strip spaces, unify dash variants, add dashes if missing. */
  function normalize(input) {
    if (input == null) return '';
    var s = String(input).toUpperCase().replace(/[\u2010-\u2015\u2212]/g, '-').replace(/\s+/g, '');
    if (s.indexOf('-') === -1 && s.length === 17) {
      s = s.slice(0, 2) + '-' + s.slice(2, 5) + '-' + s.slice(5, 9) + '-' + s.slice(9, 13) + '-' + s.slice(13);
    }
    return s;
  }

  var KEY_RE = /^CF-([A-Z]{3})-([A-Z2-9]{4})-([A-Z2-9]{4})-([A-Z2-9]{4})$/;

  /**
   * Parse + verify a key's structure and checksum (regardless of which app it belongs to).
   * Returns { ok, key, code, reason }.
   */
  function inspect(input) {
    var key = normalize(input);
    var m = KEY_RE.exec(key);
    if (!m) return { ok: false, key: key, code: null, reason: 'malformed' };
    var code = m[1];
    if (!PRODUCTS[code]) return { ok: false, key: key, code: code, reason: 'unknown-code' };
    var body = key.slice(0, -5);
    var parts = m[2] + m[3] + m[4];
    for (var i = 0; i < parts.length; i++) {
      if (ALPHABET.indexOf(parts.charAt(i)) === -1) return { ok: false, key: key, code: code, reason: 'malformed' };
    }
    if (checksum(body, PRODUCTS[code].salt) !== m[4]) return { ok: false, key: key, code: code, reason: 'bad-checksum' };
    return { ok: true, key: key, code: code, reason: 'valid' };
  }

  function codeForSlug(slug) {
    for (var c in PRODUCTS) { if (PRODUCTS[c].slug === slug) return c; }
    return null;
  }

  /**
   * Validate a key for one app. app may be a code ('SSM') or slug ('soundscape-mixer').
   * Accepts that app's own code or ALL.
   * Returns { ok, key, code, scope: 'app'|'all'|null, reason }.
   */
  function validate(input, app) {
    var appCode = String(app || '').toUpperCase();
    if (!PRODUCTS[appCode]) appCode = codeForSlug(String(app || ''));
    var r = inspect(input);
    if (!r.ok) return { ok: false, key: r.key, code: r.code, scope: null, reason: r.reason };
    if (r.code === 'ALL') return { ok: true, key: r.key, code: 'ALL', scope: 'all', reason: 'valid-all' };
    if (appCode && r.code === appCode) return { ok: true, key: r.key, code: r.code, scope: 'app', reason: 'valid-app' };
    return { ok: false, key: r.key, code: r.code, scope: null, reason: 'wrong-app' };
  }

  /** Build a key from a code and 8 body chars (used by the local generator and tests). */
  function buildKey(code, body8) {
    code = String(code).toUpperCase();
    if (!PRODUCTS[code]) throw new Error('Unknown code ' + code);
    body8 = String(body8).toUpperCase();
    if (body8.length !== 8) throw new Error('Body must be 8 chars');
    for (var i = 0; i < 8; i++) if (ALPHABET.indexOf(body8.charAt(i)) === -1) throw new Error('Bad char in body');
    var payload = 'CF-' + code + '-' + body8.slice(0, 4) + '-' + body8.slice(4);
    return payload + '-' + checksum(payload, PRODUCTS[code].salt);
  }

  return {
    ALPHABET: ALPHABET,
    PRODUCTS: PRODUCTS,
    APP_CODES: APP_CODES,
    fnv1a32: fnv1a32,
    checksum: checksum,
    normalize: normalize,
    inspect: inspect,
    validate: validate,
    buildKey: buildKey,
    codeForSlug: codeForSlug
  };
});
