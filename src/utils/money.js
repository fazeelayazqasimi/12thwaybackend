const Decimal = require('decimal.js');
const mongoose = require('mongoose');

const { Decimal128 } = mongoose.Types;

Decimal.set({ precision: 34, rounding: Decimal.ROUND_HALF_UP });

function toDecimal(value) {
  if (value === null || value === undefined || value === '') return new Decimal(0);
  if (value instanceof Decimal) return value;
  if (value instanceof mongoose.Types.Decimal128) return new Decimal(value.toString());
  return new Decimal(String(value));
}

function toDecimal128(value) {
  return Decimal128.fromString(toDecimal(value).toFixed(2));
}

function fromDecimal128(value) {
  if (value === null || value === undefined) return 0;
  return Number(value.toString());
}

function decimalToString(value, places = 2) {
  return toDecimal(value).toFixed(places);
}

function sumDecimals(values) {
  return values.reduce((acc, v) => acc.plus(toDecimal(v)), new Decimal(0));
}

function round2(value) {
  return toDecimal(value).toDecimalPlaces(2);
}

function isZero(value) {
  return toDecimal(value).isZero();
}

function equals(a, b) {
  return toDecimal(a).equals(toDecimal(b));
}

module.exports = {
  Decimal,
  toDecimal,
  toDecimal128,
  fromDecimal128,
  decimalToString,
  sumDecimals,
  round2,
  isZero,
  equals,
};
