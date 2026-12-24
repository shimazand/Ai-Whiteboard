'use strict';

Object.defineProperty(exports, '__esModule', { value: true });

var webcrypto = require('isomorphic-webcrypto/src/react-native');

function _interopDefaultLegacy (e) { return e && typeof e === 'object' && 'default' in e ? e : { 'default': e }; }

var webcrypto__default = /*#__PURE__*/_interopDefaultLegacy(webcrypto);

// @ts-ignore

webcrypto__default["default"].ensureSecure();

const subtle = webcrypto__default["default"].subtle;

/**
 * The polyfill writes one random byte into each element of the array, so an element of a
 * Uint16Array or Uint32Array never exceeds 255. It fills bytes correctly, so it is handed the
 * bytes of the view.
 *
 * @template {ArrayBufferView} T
 * @param {T} array
 * @return {T}
 */
const getRandomValues = array => {
  webcrypto__default["default"].getRandomValues(new Uint8Array(array.buffer, array.byteOffset, array.byteLength));
  return array
};

exports.getRandomValues = getRandomValues;
exports.subtle = subtle;
//# sourceMappingURL=webcrypto.react-native.cjs.map
