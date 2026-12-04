'use strict';

function canonicalNumber(value) {
  if (!Number.isFinite(value)) throw new Error('canonical JSON cannot serialize a non-finite number');
  if (Object.is(value, -0)) return '0';
  if (Number.isSafeInteger(value)) return String(value);
  return String(Number(value.toPrecision(15)));
}

function stringifyCanonical(value, spaces) {
  const indentWidth = spaces === undefined ? 2 : spaces;
  const indent = typeof indentWidth === 'number' && indentWidth > 0 ? ' '.repeat(indentWidth) : '';
  function write(item, depth) {
    if (item === null) return 'null';
    if (typeof item === 'number') return canonicalNumber(item);
    if (typeof item === 'string') return JSON.stringify(item);
    if (typeof item === 'boolean') return item ? 'true' : 'false';
    if (Array.isArray(item)) {
      if (!item.length) return '[]';
      const rows = item.map(entry => write(entry, depth + 1));
      if (!indent) return '[' + rows.join(',') + ']';
      const pad = indent.repeat(depth + 1);
      return '[\n' + rows.map(row => pad + row).join(',\n') + '\n' + indent.repeat(depth) + ']';
    }
    if (typeof item === 'object') {
      const keys = Object.keys(item).sort();
      if (!keys.length) return '{}';
      const rows = keys.map(key => JSON.stringify(key) + (indent ? ': ' : ':') + write(item[key], depth + 1));
      if (!indent) return '{' + rows.join(',') + '}';
      const pad = indent.repeat(depth + 1);
      return '{\n' + rows.map(row => pad + row).join(',\n') + '\n' + indent.repeat(depth) + '}';
    }
    throw new Error('canonical JSON cannot serialize type ' + typeof item);
  }
  return write(value, 0);
}

module.exports = { canonicalNumber, stringifyCanonical };
