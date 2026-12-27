/*
 * py-mini.js — обёртка совместимости для тестов v0.1 (re-export engine/py-mini.js).
 */
if (typeof module !== 'undefined' && module.exports) {
  require('./engine/py-mini.js');
  module.exports = globalThis.PyMini;
}
