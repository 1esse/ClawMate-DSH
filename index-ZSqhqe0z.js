const iconUrl = "" + new URL("icon-Bg271UCP.png", import.meta.url).href;
function getDefaultExportFromCjs(x) {
  return x && x.__esModule && Object.prototype.hasOwnProperty.call(x, "default") ? x["default"] : x;
}
var browser = {};
var canPromise;
var hasRequiredCanPromise;
function requireCanPromise() {
  if (hasRequiredCanPromise) return canPromise;
  hasRequiredCanPromise = 1;
  canPromise = function() {
    return typeof Promise === "function" && Promise.prototype && Promise.prototype.then;
  };
  return canPromise;
}
var qrcode = {};
var utils$1 = {};
var hasRequiredUtils$1;
function requireUtils$1() {
  if (hasRequiredUtils$1) return utils$1;
  hasRequiredUtils$1 = 1;
  let toSJISFunction;
  const CODEWORDS_COUNT = [
    0,
    // Not used
    26,
    44,
    70,
    100,
    134,
    172,
    196,
    242,
    292,
    346,
    404,
    466,
    532,
    581,
    655,
    733,
    815,
    901,
    991,
    1085,
    1156,
    1258,
    1364,
    1474,
    1588,
    1706,
    1828,
    1921,
    2051,
    2185,
    2323,
    2465,
    2611,
    2761,
    2876,
    3034,
    3196,
    3362,
    3532,
    3706
  ];
  utils$1.getSymbolSize = function getSymbolSize(version2) {
    if (!version2) throw new Error('"version" cannot be null or undefined');
    if (version2 < 1 || version2 > 40) throw new Error('"version" should be in range from 1 to 40');
    return version2 * 4 + 17;
  };
  utils$1.getSymbolTotalCodewords = function getSymbolTotalCodewords(version2) {
    return CODEWORDS_COUNT[version2];
  };
  utils$1.getBCHDigit = function(data) {
    let digit = 0;
    while (data !== 0) {
      digit++;
      data >>>= 1;
    }
    return digit;
  };
  utils$1.setToSJISFunction = function setToSJISFunction(f) {
    if (typeof f !== "function") {
      throw new Error('"toSJISFunc" is not a valid function.');
    }
    toSJISFunction = f;
  };
  utils$1.isKanjiModeEnabled = function() {
    return typeof toSJISFunction !== "undefined";
  };
  utils$1.toSJIS = function toSJIS(kanji) {
    return toSJISFunction(kanji);
  };
  return utils$1;
}
var errorCorrectionLevel = {};
var hasRequiredErrorCorrectionLevel;
function requireErrorCorrectionLevel() {
  if (hasRequiredErrorCorrectionLevel) return errorCorrectionLevel;
  hasRequiredErrorCorrectionLevel = 1;
  (function(exports) {
    exports.L = { bit: 1 };
    exports.M = { bit: 0 };
    exports.Q = { bit: 3 };
    exports.H = { bit: 2 };
    function fromString(string) {
      if (typeof string !== "string") {
        throw new Error("Param is not a string");
      }
      const lcStr = string.toLowerCase();
      switch (lcStr) {
        case "l":
        case "low":
          return exports.L;
        case "m":
        case "medium":
          return exports.M;
        case "q":
        case "quartile":
          return exports.Q;
        case "h":
        case "high":
          return exports.H;
        default:
          throw new Error("Unknown EC Level: " + string);
      }
    }
    exports.isValid = function isValid(level) {
      return level && typeof level.bit !== "undefined" && level.bit >= 0 && level.bit < 4;
    };
    exports.from = function from(value, defaultValue) {
      if (exports.isValid(value)) {
        return value;
      }
      try {
        return fromString(value);
      } catch (e) {
        return defaultValue;
      }
    };
  })(errorCorrectionLevel);
  return errorCorrectionLevel;
}
var bitBuffer;
var hasRequiredBitBuffer;
function requireBitBuffer() {
  if (hasRequiredBitBuffer) return bitBuffer;
  hasRequiredBitBuffer = 1;
  function BitBuffer() {
    this.buffer = [];
    this.length = 0;
  }
  BitBuffer.prototype = {
    get: function(index) {
      const bufIndex = Math.floor(index / 8);
      return (this.buffer[bufIndex] >>> 7 - index % 8 & 1) === 1;
    },
    put: function(num, length) {
      for (let i = 0; i < length; i++) {
        this.putBit((num >>> length - i - 1 & 1) === 1);
      }
    },
    getLengthInBits: function() {
      return this.length;
    },
    putBit: function(bit) {
      const bufIndex = Math.floor(this.length / 8);
      if (this.buffer.length <= bufIndex) {
        this.buffer.push(0);
      }
      if (bit) {
        this.buffer[bufIndex] |= 128 >>> this.length % 8;
      }
      this.length++;
    }
  };
  bitBuffer = BitBuffer;
  return bitBuffer;
}
var bitMatrix;
var hasRequiredBitMatrix;
function requireBitMatrix() {
  if (hasRequiredBitMatrix) return bitMatrix;
  hasRequiredBitMatrix = 1;
  function BitMatrix(size) {
    if (!size || size < 1) {
      throw new Error("BitMatrix size must be defined and greater than 0");
    }
    this.size = size;
    this.data = new Uint8Array(size * size);
    this.reservedBit = new Uint8Array(size * size);
  }
  BitMatrix.prototype.set = function(row, col, value, reserved) {
    const index = row * this.size + col;
    this.data[index] = value;
    if (reserved) this.reservedBit[index] = true;
  };
  BitMatrix.prototype.get = function(row, col) {
    return this.data[row * this.size + col];
  };
  BitMatrix.prototype.xor = function(row, col, value) {
    this.data[row * this.size + col] ^= value;
  };
  BitMatrix.prototype.isReserved = function(row, col) {
    return this.reservedBit[row * this.size + col];
  };
  bitMatrix = BitMatrix;
  return bitMatrix;
}
var alignmentPattern = {};
var hasRequiredAlignmentPattern;
function requireAlignmentPattern() {
  if (hasRequiredAlignmentPattern) return alignmentPattern;
  hasRequiredAlignmentPattern = 1;
  (function(exports) {
    const getSymbolSize = requireUtils$1().getSymbolSize;
    exports.getRowColCoords = function getRowColCoords(version2) {
      if (version2 === 1) return [];
      const posCount = Math.floor(version2 / 7) + 2;
      const size = getSymbolSize(version2);
      const intervals = size === 145 ? 26 : Math.ceil((size - 13) / (2 * posCount - 2)) * 2;
      const positions = [size - 7];
      for (let i = 1; i < posCount - 1; i++) {
        positions[i] = positions[i - 1] - intervals;
      }
      positions.push(6);
      return positions.reverse();
    };
    exports.getPositions = function getPositions(version2) {
      const coords = [];
      const pos = exports.getRowColCoords(version2);
      const posLength = pos.length;
      for (let i = 0; i < posLength; i++) {
        for (let j = 0; j < posLength; j++) {
          if (i === 0 && j === 0 || // top-left
          i === 0 && j === posLength - 1 || // bottom-left
          i === posLength - 1 && j === 0) {
            continue;
          }
          coords.push([pos[i], pos[j]]);
        }
      }
      return coords;
    };
  })(alignmentPattern);
  return alignmentPattern;
}
var finderPattern = {};
var hasRequiredFinderPattern;
function requireFinderPattern() {
  if (hasRequiredFinderPattern) return finderPattern;
  hasRequiredFinderPattern = 1;
  const getSymbolSize = requireUtils$1().getSymbolSize;
  const FINDER_PATTERN_SIZE = 7;
  finderPattern.getPositions = function getPositions(version2) {
    const size = getSymbolSize(version2);
    return [
      // top-left
      [0, 0],
      // top-right
      [size - FINDER_PATTERN_SIZE, 0],
      // bottom-left
      [0, size - FINDER_PATTERN_SIZE]
    ];
  };
  return finderPattern;
}
var maskPattern = {};
var hasRequiredMaskPattern;
function requireMaskPattern() {
  if (hasRequiredMaskPattern) return maskPattern;
  hasRequiredMaskPattern = 1;
  (function(exports) {
    exports.Patterns = {
      PATTERN000: 0,
      PATTERN001: 1,
      PATTERN010: 2,
      PATTERN011: 3,
      PATTERN100: 4,
      PATTERN101: 5,
      PATTERN110: 6,
      PATTERN111: 7
    };
    const PenaltyScores = {
      N1: 3,
      N2: 3,
      N3: 40,
      N4: 10
    };
    exports.isValid = function isValid(mask) {
      return mask != null && mask !== "" && !isNaN(mask) && mask >= 0 && mask <= 7;
    };
    exports.from = function from(value) {
      return exports.isValid(value) ? parseInt(value, 10) : void 0;
    };
    exports.getPenaltyN1 = function getPenaltyN1(data) {
      const size = data.size;
      let points = 0;
      let sameCountCol = 0;
      let sameCountRow = 0;
      let lastCol = null;
      let lastRow = null;
      for (let row = 0; row < size; row++) {
        sameCountCol = sameCountRow = 0;
        lastCol = lastRow = null;
        for (let col = 0; col < size; col++) {
          let module = data.get(row, col);
          if (module === lastCol) {
            sameCountCol++;
          } else {
            if (sameCountCol >= 5) points += PenaltyScores.N1 + (sameCountCol - 5);
            lastCol = module;
            sameCountCol = 1;
          }
          module = data.get(col, row);
          if (module === lastRow) {
            sameCountRow++;
          } else {
            if (sameCountRow >= 5) points += PenaltyScores.N1 + (sameCountRow - 5);
            lastRow = module;
            sameCountRow = 1;
          }
        }
        if (sameCountCol >= 5) points += PenaltyScores.N1 + (sameCountCol - 5);
        if (sameCountRow >= 5) points += PenaltyScores.N1 + (sameCountRow - 5);
      }
      return points;
    };
    exports.getPenaltyN2 = function getPenaltyN2(data) {
      const size = data.size;
      let points = 0;
      for (let row = 0; row < size - 1; row++) {
        for (let col = 0; col < size - 1; col++) {
          const last = data.get(row, col) + data.get(row, col + 1) + data.get(row + 1, col) + data.get(row + 1, col + 1);
          if (last === 4 || last === 0) points++;
        }
      }
      return points * PenaltyScores.N2;
    };
    exports.getPenaltyN3 = function getPenaltyN3(data) {
      const size = data.size;
      let points = 0;
      let bitsCol = 0;
      let bitsRow = 0;
      for (let row = 0; row < size; row++) {
        bitsCol = bitsRow = 0;
        for (let col = 0; col < size; col++) {
          bitsCol = bitsCol << 1 & 2047 | data.get(row, col);
          if (col >= 10 && (bitsCol === 1488 || bitsCol === 93)) points++;
          bitsRow = bitsRow << 1 & 2047 | data.get(col, row);
          if (col >= 10 && (bitsRow === 1488 || bitsRow === 93)) points++;
        }
      }
      return points * PenaltyScores.N3;
    };
    exports.getPenaltyN4 = function getPenaltyN4(data) {
      let darkCount = 0;
      const modulesCount = data.data.length;
      for (let i = 0; i < modulesCount; i++) darkCount += data.data[i];
      const k = Math.abs(Math.ceil(darkCount * 100 / modulesCount / 5) - 10);
      return k * PenaltyScores.N4;
    };
    function getMaskAt(maskPattern2, i, j) {
      switch (maskPattern2) {
        case exports.Patterns.PATTERN000:
          return (i + j) % 2 === 0;
        case exports.Patterns.PATTERN001:
          return i % 2 === 0;
        case exports.Patterns.PATTERN010:
          return j % 3 === 0;
        case exports.Patterns.PATTERN011:
          return (i + j) % 3 === 0;
        case exports.Patterns.PATTERN100:
          return (Math.floor(i / 2) + Math.floor(j / 3)) % 2 === 0;
        case exports.Patterns.PATTERN101:
          return i * j % 2 + i * j % 3 === 0;
        case exports.Patterns.PATTERN110:
          return (i * j % 2 + i * j % 3) % 2 === 0;
        case exports.Patterns.PATTERN111:
          return (i * j % 3 + (i + j) % 2) % 2 === 0;
        default:
          throw new Error("bad maskPattern:" + maskPattern2);
      }
    }
    exports.applyMask = function applyMask(pattern, data) {
      const size = data.size;
      for (let col = 0; col < size; col++) {
        for (let row = 0; row < size; row++) {
          if (data.isReserved(row, col)) continue;
          data.xor(row, col, getMaskAt(pattern, row, col));
        }
      }
    };
    exports.getBestMask = function getBestMask(data, setupFormatFunc) {
      const numPatterns = Object.keys(exports.Patterns).length;
      let bestPattern = 0;
      let lowerPenalty = Infinity;
      for (let p = 0; p < numPatterns; p++) {
        setupFormatFunc(p);
        exports.applyMask(p, data);
        const penalty = exports.getPenaltyN1(data) + exports.getPenaltyN2(data) + exports.getPenaltyN3(data) + exports.getPenaltyN4(data);
        exports.applyMask(p, data);
        if (penalty < lowerPenalty) {
          lowerPenalty = penalty;
          bestPattern = p;
        }
      }
      return bestPattern;
    };
  })(maskPattern);
  return maskPattern;
}
var errorCorrectionCode = {};
var hasRequiredErrorCorrectionCode;
function requireErrorCorrectionCode() {
  if (hasRequiredErrorCorrectionCode) return errorCorrectionCode;
  hasRequiredErrorCorrectionCode = 1;
  const ECLevel = requireErrorCorrectionLevel();
  const EC_BLOCKS_TABLE = [
    // L  M  Q  H
    1,
    1,
    1,
    1,
    1,
    1,
    1,
    1,
    1,
    1,
    2,
    2,
    1,
    2,
    2,
    4,
    1,
    2,
    4,
    4,
    2,
    4,
    4,
    4,
    2,
    4,
    6,
    5,
    2,
    4,
    6,
    6,
    2,
    5,
    8,
    8,
    4,
    5,
    8,
    8,
    4,
    5,
    8,
    11,
    4,
    8,
    10,
    11,
    4,
    9,
    12,
    16,
    4,
    9,
    16,
    16,
    6,
    10,
    12,
    18,
    6,
    10,
    17,
    16,
    6,
    11,
    16,
    19,
    6,
    13,
    18,
    21,
    7,
    14,
    21,
    25,
    8,
    16,
    20,
    25,
    8,
    17,
    23,
    25,
    9,
    17,
    23,
    34,
    9,
    18,
    25,
    30,
    10,
    20,
    27,
    32,
    12,
    21,
    29,
    35,
    12,
    23,
    34,
    37,
    12,
    25,
    34,
    40,
    13,
    26,
    35,
    42,
    14,
    28,
    38,
    45,
    15,
    29,
    40,
    48,
    16,
    31,
    43,
    51,
    17,
    33,
    45,
    54,
    18,
    35,
    48,
    57,
    19,
    37,
    51,
    60,
    19,
    38,
    53,
    63,
    20,
    40,
    56,
    66,
    21,
    43,
    59,
    70,
    22,
    45,
    62,
    74,
    24,
    47,
    65,
    77,
    25,
    49,
    68,
    81
  ];
  const EC_CODEWORDS_TABLE = [
    // L  M  Q  H
    7,
    10,
    13,
    17,
    10,
    16,
    22,
    28,
    15,
    26,
    36,
    44,
    20,
    36,
    52,
    64,
    26,
    48,
    72,
    88,
    36,
    64,
    96,
    112,
    40,
    72,
    108,
    130,
    48,
    88,
    132,
    156,
    60,
    110,
    160,
    192,
    72,
    130,
    192,
    224,
    80,
    150,
    224,
    264,
    96,
    176,
    260,
    308,
    104,
    198,
    288,
    352,
    120,
    216,
    320,
    384,
    132,
    240,
    360,
    432,
    144,
    280,
    408,
    480,
    168,
    308,
    448,
    532,
    180,
    338,
    504,
    588,
    196,
    364,
    546,
    650,
    224,
    416,
    600,
    700,
    224,
    442,
    644,
    750,
    252,
    476,
    690,
    816,
    270,
    504,
    750,
    900,
    300,
    560,
    810,
    960,
    312,
    588,
    870,
    1050,
    336,
    644,
    952,
    1110,
    360,
    700,
    1020,
    1200,
    390,
    728,
    1050,
    1260,
    420,
    784,
    1140,
    1350,
    450,
    812,
    1200,
    1440,
    480,
    868,
    1290,
    1530,
    510,
    924,
    1350,
    1620,
    540,
    980,
    1440,
    1710,
    570,
    1036,
    1530,
    1800,
    570,
    1064,
    1590,
    1890,
    600,
    1120,
    1680,
    1980,
    630,
    1204,
    1770,
    2100,
    660,
    1260,
    1860,
    2220,
    720,
    1316,
    1950,
    2310,
    750,
    1372,
    2040,
    2430
  ];
  errorCorrectionCode.getBlocksCount = function getBlocksCount(version2, errorCorrectionLevel2) {
    switch (errorCorrectionLevel2) {
      case ECLevel.L:
        return EC_BLOCKS_TABLE[(version2 - 1) * 4 + 0];
      case ECLevel.M:
        return EC_BLOCKS_TABLE[(version2 - 1) * 4 + 1];
      case ECLevel.Q:
        return EC_BLOCKS_TABLE[(version2 - 1) * 4 + 2];
      case ECLevel.H:
        return EC_BLOCKS_TABLE[(version2 - 1) * 4 + 3];
      default:
        return void 0;
    }
  };
  errorCorrectionCode.getTotalCodewordsCount = function getTotalCodewordsCount(version2, errorCorrectionLevel2) {
    switch (errorCorrectionLevel2) {
      case ECLevel.L:
        return EC_CODEWORDS_TABLE[(version2 - 1) * 4 + 0];
      case ECLevel.M:
        return EC_CODEWORDS_TABLE[(version2 - 1) * 4 + 1];
      case ECLevel.Q:
        return EC_CODEWORDS_TABLE[(version2 - 1) * 4 + 2];
      case ECLevel.H:
        return EC_CODEWORDS_TABLE[(version2 - 1) * 4 + 3];
      default:
        return void 0;
    }
  };
  return errorCorrectionCode;
}
var polynomial = {};
var galoisField = {};
var hasRequiredGaloisField;
function requireGaloisField() {
  if (hasRequiredGaloisField) return galoisField;
  hasRequiredGaloisField = 1;
  const EXP_TABLE = new Uint8Array(512);
  const LOG_TABLE = new Uint8Array(256);
  (function initTables() {
    let x = 1;
    for (let i = 0; i < 255; i++) {
      EXP_TABLE[i] = x;
      LOG_TABLE[x] = i;
      x <<= 1;
      if (x & 256) {
        x ^= 285;
      }
    }
    for (let i = 255; i < 512; i++) {
      EXP_TABLE[i] = EXP_TABLE[i - 255];
    }
  })();
  galoisField.log = function log(n) {
    if (n < 1) throw new Error("log(" + n + ")");
    return LOG_TABLE[n];
  };
  galoisField.exp = function exp(n) {
    return EXP_TABLE[n];
  };
  galoisField.mul = function mul(x, y) {
    if (x === 0 || y === 0) return 0;
    return EXP_TABLE[LOG_TABLE[x] + LOG_TABLE[y]];
  };
  return galoisField;
}
var hasRequiredPolynomial;
function requirePolynomial() {
  if (hasRequiredPolynomial) return polynomial;
  hasRequiredPolynomial = 1;
  (function(exports) {
    const GF = requireGaloisField();
    exports.mul = function mul(p1, p2) {
      const coeff = new Uint8Array(p1.length + p2.length - 1);
      for (let i = 0; i < p1.length; i++) {
        for (let j = 0; j < p2.length; j++) {
          coeff[i + j] ^= GF.mul(p1[i], p2[j]);
        }
      }
      return coeff;
    };
    exports.mod = function mod(divident, divisor) {
      let result = new Uint8Array(divident);
      while (result.length - divisor.length >= 0) {
        const coeff = result[0];
        for (let i = 0; i < divisor.length; i++) {
          result[i] ^= GF.mul(divisor[i], coeff);
        }
        let offset = 0;
        while (offset < result.length && result[offset] === 0) offset++;
        result = result.slice(offset);
      }
      return result;
    };
    exports.generateECPolynomial = function generateECPolynomial(degree) {
      let poly = new Uint8Array([1]);
      for (let i = 0; i < degree; i++) {
        poly = exports.mul(poly, new Uint8Array([1, GF.exp(i)]));
      }
      return poly;
    };
  })(polynomial);
  return polynomial;
}
var reedSolomonEncoder;
var hasRequiredReedSolomonEncoder;
function requireReedSolomonEncoder() {
  if (hasRequiredReedSolomonEncoder) return reedSolomonEncoder;
  hasRequiredReedSolomonEncoder = 1;
  const Polynomial = requirePolynomial();
  function ReedSolomonEncoder(degree) {
    this.genPoly = void 0;
    this.degree = degree;
    if (this.degree) this.initialize(this.degree);
  }
  ReedSolomonEncoder.prototype.initialize = function initialize(degree) {
    this.degree = degree;
    this.genPoly = Polynomial.generateECPolynomial(this.degree);
  };
  ReedSolomonEncoder.prototype.encode = function encode(data) {
    if (!this.genPoly) {
      throw new Error("Encoder not initialized");
    }
    const paddedData = new Uint8Array(data.length + this.degree);
    paddedData.set(data);
    const remainder = Polynomial.mod(paddedData, this.genPoly);
    const start = this.degree - remainder.length;
    if (start > 0) {
      const buff = new Uint8Array(this.degree);
      buff.set(remainder, start);
      return buff;
    }
    return remainder;
  };
  reedSolomonEncoder = ReedSolomonEncoder;
  return reedSolomonEncoder;
}
var version = {};
var mode = {};
var versionCheck = {};
var hasRequiredVersionCheck;
function requireVersionCheck() {
  if (hasRequiredVersionCheck) return versionCheck;
  hasRequiredVersionCheck = 1;
  versionCheck.isValid = function isValid(version2) {
    return !isNaN(version2) && version2 >= 1 && version2 <= 40;
  };
  return versionCheck;
}
var regex = {};
var hasRequiredRegex;
function requireRegex() {
  if (hasRequiredRegex) return regex;
  hasRequiredRegex = 1;
  const numeric = "[0-9]+";
  const alphanumeric = "[A-Z $%*+\\-./:]+";
  let kanji = "(?:[u3000-u303F]|[u3040-u309F]|[u30A0-u30FF]|[uFF00-uFFEF]|[u4E00-u9FAF]|[u2605-u2606]|[u2190-u2195]|u203B|[u2010u2015u2018u2019u2025u2026u201Cu201Du2225u2260]|[u0391-u0451]|[u00A7u00A8u00B1u00B4u00D7u00F7])+";
  kanji = kanji.replace(/u/g, "\\u");
  const byte = "(?:(?![A-Z0-9 $%*+\\-./:]|" + kanji + ")(?:.|[\r\n]))+";
  regex.KANJI = new RegExp(kanji, "g");
  regex.BYTE_KANJI = new RegExp("[^A-Z0-9 $%*+\\-./:]+", "g");
  regex.BYTE = new RegExp(byte, "g");
  regex.NUMERIC = new RegExp(numeric, "g");
  regex.ALPHANUMERIC = new RegExp(alphanumeric, "g");
  const TEST_KANJI = new RegExp("^" + kanji + "$");
  const TEST_NUMERIC = new RegExp("^" + numeric + "$");
  const TEST_ALPHANUMERIC = new RegExp("^[A-Z0-9 $%*+\\-./:]+$");
  regex.testKanji = function testKanji(str) {
    return TEST_KANJI.test(str);
  };
  regex.testNumeric = function testNumeric(str) {
    return TEST_NUMERIC.test(str);
  };
  regex.testAlphanumeric = function testAlphanumeric(str) {
    return TEST_ALPHANUMERIC.test(str);
  };
  return regex;
}
var hasRequiredMode;
function requireMode() {
  if (hasRequiredMode) return mode;
  hasRequiredMode = 1;
  (function(exports) {
    const VersionCheck = requireVersionCheck();
    const Regex = requireRegex();
    exports.NUMERIC = {
      id: "Numeric",
      bit: 1 << 0,
      ccBits: [10, 12, 14]
    };
    exports.ALPHANUMERIC = {
      id: "Alphanumeric",
      bit: 1 << 1,
      ccBits: [9, 11, 13]
    };
    exports.BYTE = {
      id: "Byte",
      bit: 1 << 2,
      ccBits: [8, 16, 16]
    };
    exports.KANJI = {
      id: "Kanji",
      bit: 1 << 3,
      ccBits: [8, 10, 12]
    };
    exports.MIXED = {
      bit: -1
    };
    exports.getCharCountIndicator = function getCharCountIndicator(mode2, version2) {
      if (!mode2.ccBits) throw new Error("Invalid mode: " + mode2);
      if (!VersionCheck.isValid(version2)) {
        throw new Error("Invalid version: " + version2);
      }
      if (version2 >= 1 && version2 < 10) return mode2.ccBits[0];
      else if (version2 < 27) return mode2.ccBits[1];
      return mode2.ccBits[2];
    };
    exports.getBestModeForData = function getBestModeForData(dataStr) {
      if (Regex.testNumeric(dataStr)) return exports.NUMERIC;
      else if (Regex.testAlphanumeric(dataStr)) return exports.ALPHANUMERIC;
      else if (Regex.testKanji(dataStr)) return exports.KANJI;
      else return exports.BYTE;
    };
    exports.toString = function toString(mode2) {
      if (mode2 && mode2.id) return mode2.id;
      throw new Error("Invalid mode");
    };
    exports.isValid = function isValid(mode2) {
      return mode2 && mode2.bit && mode2.ccBits;
    };
    function fromString(string) {
      if (typeof string !== "string") {
        throw new Error("Param is not a string");
      }
      const lcStr = string.toLowerCase();
      switch (lcStr) {
        case "numeric":
          return exports.NUMERIC;
        case "alphanumeric":
          return exports.ALPHANUMERIC;
        case "kanji":
          return exports.KANJI;
        case "byte":
          return exports.BYTE;
        default:
          throw new Error("Unknown mode: " + string);
      }
    }
    exports.from = function from(value, defaultValue) {
      if (exports.isValid(value)) {
        return value;
      }
      try {
        return fromString(value);
      } catch (e) {
        return defaultValue;
      }
    };
  })(mode);
  return mode;
}
var hasRequiredVersion;
function requireVersion() {
  if (hasRequiredVersion) return version;
  hasRequiredVersion = 1;
  (function(exports) {
    const Utils = requireUtils$1();
    const ECCode = requireErrorCorrectionCode();
    const ECLevel = requireErrorCorrectionLevel();
    const Mode = requireMode();
    const VersionCheck = requireVersionCheck();
    const G18 = 1 << 12 | 1 << 11 | 1 << 10 | 1 << 9 | 1 << 8 | 1 << 5 | 1 << 2 | 1 << 0;
    const G18_BCH = Utils.getBCHDigit(G18);
    function getBestVersionForDataLength(mode2, length, errorCorrectionLevel2) {
      for (let currentVersion = 1; currentVersion <= 40; currentVersion++) {
        if (length <= exports.getCapacity(currentVersion, errorCorrectionLevel2, mode2)) {
          return currentVersion;
        }
      }
      return void 0;
    }
    function getReservedBitsCount(mode2, version2) {
      return Mode.getCharCountIndicator(mode2, version2) + 4;
    }
    function getTotalBitsFromDataArray(segments2, version2) {
      let totalBits = 0;
      segments2.forEach(function(data) {
        const reservedBits = getReservedBitsCount(data.mode, version2);
        totalBits += reservedBits + data.getBitsLength();
      });
      return totalBits;
    }
    function getBestVersionForMixedData(segments2, errorCorrectionLevel2) {
      for (let currentVersion = 1; currentVersion <= 40; currentVersion++) {
        const length = getTotalBitsFromDataArray(segments2, currentVersion);
        if (length <= exports.getCapacity(currentVersion, errorCorrectionLevel2, Mode.MIXED)) {
          return currentVersion;
        }
      }
      return void 0;
    }
    exports.from = function from(value, defaultValue) {
      if (VersionCheck.isValid(value)) {
        return parseInt(value, 10);
      }
      return defaultValue;
    };
    exports.getCapacity = function getCapacity(version2, errorCorrectionLevel2, mode2) {
      if (!VersionCheck.isValid(version2)) {
        throw new Error("Invalid QR Code version");
      }
      if (typeof mode2 === "undefined") mode2 = Mode.BYTE;
      const totalCodewords = Utils.getSymbolTotalCodewords(version2);
      const ecTotalCodewords = ECCode.getTotalCodewordsCount(version2, errorCorrectionLevel2);
      const dataTotalCodewordsBits = (totalCodewords - ecTotalCodewords) * 8;
      if (mode2 === Mode.MIXED) return dataTotalCodewordsBits;
      const usableBits = dataTotalCodewordsBits - getReservedBitsCount(mode2, version2);
      switch (mode2) {
        case Mode.NUMERIC:
          return Math.floor(usableBits / 10 * 3);
        case Mode.ALPHANUMERIC:
          return Math.floor(usableBits / 11 * 2);
        case Mode.KANJI:
          return Math.floor(usableBits / 13);
        case Mode.BYTE:
        default:
          return Math.floor(usableBits / 8);
      }
    };
    exports.getBestVersionForData = function getBestVersionForData(data, errorCorrectionLevel2) {
      let seg;
      const ecl = ECLevel.from(errorCorrectionLevel2, ECLevel.M);
      if (Array.isArray(data)) {
        if (data.length > 1) {
          return getBestVersionForMixedData(data, ecl);
        }
        if (data.length === 0) {
          return 1;
        }
        seg = data[0];
      } else {
        seg = data;
      }
      return getBestVersionForDataLength(seg.mode, seg.getLength(), ecl);
    };
    exports.getEncodedBits = function getEncodedBits(version2) {
      if (!VersionCheck.isValid(version2) || version2 < 7) {
        throw new Error("Invalid QR Code version");
      }
      let d = version2 << 12;
      while (Utils.getBCHDigit(d) - G18_BCH >= 0) {
        d ^= G18 << Utils.getBCHDigit(d) - G18_BCH;
      }
      return version2 << 12 | d;
    };
  })(version);
  return version;
}
var formatInfo = {};
var hasRequiredFormatInfo;
function requireFormatInfo() {
  if (hasRequiredFormatInfo) return formatInfo;
  hasRequiredFormatInfo = 1;
  const Utils = requireUtils$1();
  const G15 = 1 << 10 | 1 << 8 | 1 << 5 | 1 << 4 | 1 << 2 | 1 << 1 | 1 << 0;
  const G15_MASK = 1 << 14 | 1 << 12 | 1 << 10 | 1 << 4 | 1 << 1;
  const G15_BCH = Utils.getBCHDigit(G15);
  formatInfo.getEncodedBits = function getEncodedBits(errorCorrectionLevel2, mask) {
    const data = errorCorrectionLevel2.bit << 3 | mask;
    let d = data << 10;
    while (Utils.getBCHDigit(d) - G15_BCH >= 0) {
      d ^= G15 << Utils.getBCHDigit(d) - G15_BCH;
    }
    return (data << 10 | d) ^ G15_MASK;
  };
  return formatInfo;
}
var segments = {};
var numericData;
var hasRequiredNumericData;
function requireNumericData() {
  if (hasRequiredNumericData) return numericData;
  hasRequiredNumericData = 1;
  const Mode = requireMode();
  function NumericData(data) {
    this.mode = Mode.NUMERIC;
    this.data = data.toString();
  }
  NumericData.getBitsLength = function getBitsLength(length) {
    return 10 * Math.floor(length / 3) + (length % 3 ? length % 3 * 3 + 1 : 0);
  };
  NumericData.prototype.getLength = function getLength() {
    return this.data.length;
  };
  NumericData.prototype.getBitsLength = function getBitsLength() {
    return NumericData.getBitsLength(this.data.length);
  };
  NumericData.prototype.write = function write(bitBuffer2) {
    let i, group, value;
    for (i = 0; i + 3 <= this.data.length; i += 3) {
      group = this.data.substr(i, 3);
      value = parseInt(group, 10);
      bitBuffer2.put(value, 10);
    }
    const remainingNum = this.data.length - i;
    if (remainingNum > 0) {
      group = this.data.substr(i);
      value = parseInt(group, 10);
      bitBuffer2.put(value, remainingNum * 3 + 1);
    }
  };
  numericData = NumericData;
  return numericData;
}
var alphanumericData;
var hasRequiredAlphanumericData;
function requireAlphanumericData() {
  if (hasRequiredAlphanumericData) return alphanumericData;
  hasRequiredAlphanumericData = 1;
  const Mode = requireMode();
  const ALPHA_NUM_CHARS = [
    "0",
    "1",
    "2",
    "3",
    "4",
    "5",
    "6",
    "7",
    "8",
    "9",
    "A",
    "B",
    "C",
    "D",
    "E",
    "F",
    "G",
    "H",
    "I",
    "J",
    "K",
    "L",
    "M",
    "N",
    "O",
    "P",
    "Q",
    "R",
    "S",
    "T",
    "U",
    "V",
    "W",
    "X",
    "Y",
    "Z",
    " ",
    "$",
    "%",
    "*",
    "+",
    "-",
    ".",
    "/",
    ":"
  ];
  function AlphanumericData(data) {
    this.mode = Mode.ALPHANUMERIC;
    this.data = data;
  }
  AlphanumericData.getBitsLength = function getBitsLength(length) {
    return 11 * Math.floor(length / 2) + 6 * (length % 2);
  };
  AlphanumericData.prototype.getLength = function getLength() {
    return this.data.length;
  };
  AlphanumericData.prototype.getBitsLength = function getBitsLength() {
    return AlphanumericData.getBitsLength(this.data.length);
  };
  AlphanumericData.prototype.write = function write(bitBuffer2) {
    let i;
    for (i = 0; i + 2 <= this.data.length; i += 2) {
      let value = ALPHA_NUM_CHARS.indexOf(this.data[i]) * 45;
      value += ALPHA_NUM_CHARS.indexOf(this.data[i + 1]);
      bitBuffer2.put(value, 11);
    }
    if (this.data.length % 2) {
      bitBuffer2.put(ALPHA_NUM_CHARS.indexOf(this.data[i]), 6);
    }
  };
  alphanumericData = AlphanumericData;
  return alphanumericData;
}
var byteData;
var hasRequiredByteData;
function requireByteData() {
  if (hasRequiredByteData) return byteData;
  hasRequiredByteData = 1;
  const Mode = requireMode();
  function ByteData(data) {
    this.mode = Mode.BYTE;
    if (typeof data === "string") {
      this.data = new TextEncoder().encode(data);
    } else {
      this.data = new Uint8Array(data);
    }
  }
  ByteData.getBitsLength = function getBitsLength(length) {
    return length * 8;
  };
  ByteData.prototype.getLength = function getLength() {
    return this.data.length;
  };
  ByteData.prototype.getBitsLength = function getBitsLength() {
    return ByteData.getBitsLength(this.data.length);
  };
  ByteData.prototype.write = function(bitBuffer2) {
    for (let i = 0, l = this.data.length; i < l; i++) {
      bitBuffer2.put(this.data[i], 8);
    }
  };
  byteData = ByteData;
  return byteData;
}
var kanjiData;
var hasRequiredKanjiData;
function requireKanjiData() {
  if (hasRequiredKanjiData) return kanjiData;
  hasRequiredKanjiData = 1;
  const Mode = requireMode();
  const Utils = requireUtils$1();
  function KanjiData(data) {
    this.mode = Mode.KANJI;
    this.data = data;
  }
  KanjiData.getBitsLength = function getBitsLength(length) {
    return length * 13;
  };
  KanjiData.prototype.getLength = function getLength() {
    return this.data.length;
  };
  KanjiData.prototype.getBitsLength = function getBitsLength() {
    return KanjiData.getBitsLength(this.data.length);
  };
  KanjiData.prototype.write = function(bitBuffer2) {
    let i;
    for (i = 0; i < this.data.length; i++) {
      let value = Utils.toSJIS(this.data[i]);
      if (value >= 33088 && value <= 40956) {
        value -= 33088;
      } else if (value >= 57408 && value <= 60351) {
        value -= 49472;
      } else {
        throw new Error(
          "Invalid SJIS character: " + this.data[i] + "\nMake sure your charset is UTF-8"
        );
      }
      value = (value >>> 8 & 255) * 192 + (value & 255);
      bitBuffer2.put(value, 13);
    }
  };
  kanjiData = KanjiData;
  return kanjiData;
}
var dijkstra = { exports: {} };
var hasRequiredDijkstra;
function requireDijkstra() {
  if (hasRequiredDijkstra) return dijkstra.exports;
  hasRequiredDijkstra = 1;
  (function(module) {
    var dijkstra2 = {
      single_source_shortest_paths: function(graph, s, d) {
        var predecessors = {};
        var costs = {};
        costs[s] = 0;
        var open = dijkstra2.PriorityQueue.make();
        open.push(s, 0);
        var closest, u, v, cost_of_s_to_u, adjacent_nodes, cost_of_e, cost_of_s_to_u_plus_cost_of_e, cost_of_s_to_v, first_visit;
        while (!open.empty()) {
          closest = open.pop();
          u = closest.value;
          cost_of_s_to_u = closest.cost;
          adjacent_nodes = graph[u] || {};
          for (v in adjacent_nodes) {
            if (adjacent_nodes.hasOwnProperty(v)) {
              cost_of_e = adjacent_nodes[v];
              cost_of_s_to_u_plus_cost_of_e = cost_of_s_to_u + cost_of_e;
              cost_of_s_to_v = costs[v];
              first_visit = typeof costs[v] === "undefined";
              if (first_visit || cost_of_s_to_v > cost_of_s_to_u_plus_cost_of_e) {
                costs[v] = cost_of_s_to_u_plus_cost_of_e;
                open.push(v, cost_of_s_to_u_plus_cost_of_e);
                predecessors[v] = u;
              }
            }
          }
        }
        if (typeof d !== "undefined" && typeof costs[d] === "undefined") {
          var msg = ["Could not find a path from ", s, " to ", d, "."].join("");
          throw new Error(msg);
        }
        return predecessors;
      },
      extract_shortest_path_from_predecessor_list: function(predecessors, d) {
        var nodes = [];
        var u = d;
        while (u) {
          nodes.push(u);
          predecessors[u];
          u = predecessors[u];
        }
        nodes.reverse();
        return nodes;
      },
      find_path: function(graph, s, d) {
        var predecessors = dijkstra2.single_source_shortest_paths(graph, s, d);
        return dijkstra2.extract_shortest_path_from_predecessor_list(
          predecessors,
          d
        );
      },
      /**
       * A very naive priority queue implementation.
       */
      PriorityQueue: {
        make: function(opts) {
          var T = dijkstra2.PriorityQueue, t = {}, key;
          opts = opts || {};
          for (key in T) {
            if (T.hasOwnProperty(key)) {
              t[key] = T[key];
            }
          }
          t.queue = [];
          t.sorter = opts.sorter || T.default_sorter;
          return t;
        },
        default_sorter: function(a, b) {
          return a.cost - b.cost;
        },
        /**
         * Add a new item to the queue and ensure the highest priority element
         * is at the front of the queue.
         */
        push: function(value, cost) {
          var item = { value, cost };
          this.queue.push(item);
          this.queue.sort(this.sorter);
        },
        /**
         * Return the highest priority element in the queue.
         */
        pop: function() {
          return this.queue.shift();
        },
        empty: function() {
          return this.queue.length === 0;
        }
      }
    };
    {
      module.exports = dijkstra2;
    }
  })(dijkstra);
  return dijkstra.exports;
}
var hasRequiredSegments;
function requireSegments() {
  if (hasRequiredSegments) return segments;
  hasRequiredSegments = 1;
  (function(exports) {
    const Mode = requireMode();
    const NumericData = requireNumericData();
    const AlphanumericData = requireAlphanumericData();
    const ByteData = requireByteData();
    const KanjiData = requireKanjiData();
    const Regex = requireRegex();
    const Utils = requireUtils$1();
    const dijkstra2 = requireDijkstra();
    function getStringByteLength(str) {
      return unescape(encodeURIComponent(str)).length;
    }
    function getSegments(regex2, mode2, str) {
      const segments2 = [];
      let result;
      while ((result = regex2.exec(str)) !== null) {
        segments2.push({
          data: result[0],
          index: result.index,
          mode: mode2,
          length: result[0].length
        });
      }
      return segments2;
    }
    function getSegmentsFromString(dataStr) {
      const numSegs = getSegments(Regex.NUMERIC, Mode.NUMERIC, dataStr);
      const alphaNumSegs = getSegments(Regex.ALPHANUMERIC, Mode.ALPHANUMERIC, dataStr);
      let byteSegs;
      let kanjiSegs;
      if (Utils.isKanjiModeEnabled()) {
        byteSegs = getSegments(Regex.BYTE, Mode.BYTE, dataStr);
        kanjiSegs = getSegments(Regex.KANJI, Mode.KANJI, dataStr);
      } else {
        byteSegs = getSegments(Regex.BYTE_KANJI, Mode.BYTE, dataStr);
        kanjiSegs = [];
      }
      const segs = numSegs.concat(alphaNumSegs, byteSegs, kanjiSegs);
      return segs.sort(function(s1, s2) {
        return s1.index - s2.index;
      }).map(function(obj) {
        return {
          data: obj.data,
          mode: obj.mode,
          length: obj.length
        };
      });
    }
    function getSegmentBitsLength(length, mode2) {
      switch (mode2) {
        case Mode.NUMERIC:
          return NumericData.getBitsLength(length);
        case Mode.ALPHANUMERIC:
          return AlphanumericData.getBitsLength(length);
        case Mode.KANJI:
          return KanjiData.getBitsLength(length);
        case Mode.BYTE:
          return ByteData.getBitsLength(length);
      }
    }
    function mergeSegments(segs) {
      return segs.reduce(function(acc, curr) {
        const prevSeg = acc.length - 1 >= 0 ? acc[acc.length - 1] : null;
        if (prevSeg && prevSeg.mode === curr.mode) {
          acc[acc.length - 1].data += curr.data;
          return acc;
        }
        acc.push(curr);
        return acc;
      }, []);
    }
    function buildNodes(segs) {
      const nodes = [];
      for (let i = 0; i < segs.length; i++) {
        const seg = segs[i];
        switch (seg.mode) {
          case Mode.NUMERIC:
            nodes.push([
              seg,
              { data: seg.data, mode: Mode.ALPHANUMERIC, length: seg.length },
              { data: seg.data, mode: Mode.BYTE, length: seg.length }
            ]);
            break;
          case Mode.ALPHANUMERIC:
            nodes.push([
              seg,
              { data: seg.data, mode: Mode.BYTE, length: seg.length }
            ]);
            break;
          case Mode.KANJI:
            nodes.push([
              seg,
              { data: seg.data, mode: Mode.BYTE, length: getStringByteLength(seg.data) }
            ]);
            break;
          case Mode.BYTE:
            nodes.push([
              { data: seg.data, mode: Mode.BYTE, length: getStringByteLength(seg.data) }
            ]);
        }
      }
      return nodes;
    }
    function buildGraph(nodes, version2) {
      const table = {};
      const graph = { start: {} };
      let prevNodeIds = ["start"];
      for (let i = 0; i < nodes.length; i++) {
        const nodeGroup = nodes[i];
        const currentNodeIds = [];
        for (let j = 0; j < nodeGroup.length; j++) {
          const node = nodeGroup[j];
          const key = "" + i + j;
          currentNodeIds.push(key);
          table[key] = { node, lastCount: 0 };
          graph[key] = {};
          for (let n = 0; n < prevNodeIds.length; n++) {
            const prevNodeId = prevNodeIds[n];
            if (table[prevNodeId] && table[prevNodeId].node.mode === node.mode) {
              graph[prevNodeId][key] = getSegmentBitsLength(table[prevNodeId].lastCount + node.length, node.mode) - getSegmentBitsLength(table[prevNodeId].lastCount, node.mode);
              table[prevNodeId].lastCount += node.length;
            } else {
              if (table[prevNodeId]) table[prevNodeId].lastCount = node.length;
              graph[prevNodeId][key] = getSegmentBitsLength(node.length, node.mode) + 4 + Mode.getCharCountIndicator(node.mode, version2);
            }
          }
        }
        prevNodeIds = currentNodeIds;
      }
      for (let n = 0; n < prevNodeIds.length; n++) {
        graph[prevNodeIds[n]].end = 0;
      }
      return { map: graph, table };
    }
    function buildSingleSegment(data, modesHint) {
      let mode2;
      const bestMode = Mode.getBestModeForData(data);
      mode2 = Mode.from(modesHint, bestMode);
      if (mode2 !== Mode.BYTE && mode2.bit < bestMode.bit) {
        throw new Error('"' + data + '" cannot be encoded with mode ' + Mode.toString(mode2) + ".\n Suggested mode is: " + Mode.toString(bestMode));
      }
      if (mode2 === Mode.KANJI && !Utils.isKanjiModeEnabled()) {
        mode2 = Mode.BYTE;
      }
      switch (mode2) {
        case Mode.NUMERIC:
          return new NumericData(data);
        case Mode.ALPHANUMERIC:
          return new AlphanumericData(data);
        case Mode.KANJI:
          return new KanjiData(data);
        case Mode.BYTE:
          return new ByteData(data);
      }
    }
    exports.fromArray = function fromArray(array) {
      return array.reduce(function(acc, seg) {
        if (typeof seg === "string") {
          acc.push(buildSingleSegment(seg, null));
        } else if (seg.data) {
          acc.push(buildSingleSegment(seg.data, seg.mode));
        }
        return acc;
      }, []);
    };
    exports.fromString = function fromString(data, version2) {
      const segs = getSegmentsFromString(data, Utils.isKanjiModeEnabled());
      const nodes = buildNodes(segs);
      const graph = buildGraph(nodes, version2);
      const path = dijkstra2.find_path(graph.map, "start", "end");
      const optimizedSegs = [];
      for (let i = 1; i < path.length - 1; i++) {
        optimizedSegs.push(graph.table[path[i]].node);
      }
      return exports.fromArray(mergeSegments(optimizedSegs));
    };
    exports.rawSplit = function rawSplit(data) {
      return exports.fromArray(
        getSegmentsFromString(data, Utils.isKanjiModeEnabled())
      );
    };
  })(segments);
  return segments;
}
var hasRequiredQrcode;
function requireQrcode() {
  if (hasRequiredQrcode) return qrcode;
  hasRequiredQrcode = 1;
  const Utils = requireUtils$1();
  const ECLevel = requireErrorCorrectionLevel();
  const BitBuffer = requireBitBuffer();
  const BitMatrix = requireBitMatrix();
  const AlignmentPattern = requireAlignmentPattern();
  const FinderPattern = requireFinderPattern();
  const MaskPattern = requireMaskPattern();
  const ECCode = requireErrorCorrectionCode();
  const ReedSolomonEncoder = requireReedSolomonEncoder();
  const Version = requireVersion();
  const FormatInfo = requireFormatInfo();
  const Mode = requireMode();
  const Segments = requireSegments();
  function setupFinderPattern(matrix, version2) {
    const size = matrix.size;
    const pos = FinderPattern.getPositions(version2);
    for (let i = 0; i < pos.length; i++) {
      const row = pos[i][0];
      const col = pos[i][1];
      for (let r = -1; r <= 7; r++) {
        if (row + r <= -1 || size <= row + r) continue;
        for (let c = -1; c <= 7; c++) {
          if (col + c <= -1 || size <= col + c) continue;
          if (r >= 0 && r <= 6 && (c === 0 || c === 6) || c >= 0 && c <= 6 && (r === 0 || r === 6) || r >= 2 && r <= 4 && c >= 2 && c <= 4) {
            matrix.set(row + r, col + c, true, true);
          } else {
            matrix.set(row + r, col + c, false, true);
          }
        }
      }
    }
  }
  function setupTimingPattern(matrix) {
    const size = matrix.size;
    for (let r = 8; r < size - 8; r++) {
      const value = r % 2 === 0;
      matrix.set(r, 6, value, true);
      matrix.set(6, r, value, true);
    }
  }
  function setupAlignmentPattern(matrix, version2) {
    const pos = AlignmentPattern.getPositions(version2);
    for (let i = 0; i < pos.length; i++) {
      const row = pos[i][0];
      const col = pos[i][1];
      for (let r = -2; r <= 2; r++) {
        for (let c = -2; c <= 2; c++) {
          if (r === -2 || r === 2 || c === -2 || c === 2 || r === 0 && c === 0) {
            matrix.set(row + r, col + c, true, true);
          } else {
            matrix.set(row + r, col + c, false, true);
          }
        }
      }
    }
  }
  function setupVersionInfo(matrix, version2) {
    const size = matrix.size;
    const bits = Version.getEncodedBits(version2);
    let row, col, mod;
    for (let i = 0; i < 18; i++) {
      row = Math.floor(i / 3);
      col = i % 3 + size - 8 - 3;
      mod = (bits >> i & 1) === 1;
      matrix.set(row, col, mod, true);
      matrix.set(col, row, mod, true);
    }
  }
  function setupFormatInfo(matrix, errorCorrectionLevel2, maskPattern2) {
    const size = matrix.size;
    const bits = FormatInfo.getEncodedBits(errorCorrectionLevel2, maskPattern2);
    let i, mod;
    for (i = 0; i < 15; i++) {
      mod = (bits >> i & 1) === 1;
      if (i < 6) {
        matrix.set(i, 8, mod, true);
      } else if (i < 8) {
        matrix.set(i + 1, 8, mod, true);
      } else {
        matrix.set(size - 15 + i, 8, mod, true);
      }
      if (i < 8) {
        matrix.set(8, size - i - 1, mod, true);
      } else if (i < 9) {
        matrix.set(8, 15 - i - 1 + 1, mod, true);
      } else {
        matrix.set(8, 15 - i - 1, mod, true);
      }
    }
    matrix.set(size - 8, 8, 1, true);
  }
  function setupData(matrix, data) {
    const size = matrix.size;
    let inc = -1;
    let row = size - 1;
    let bitIndex = 7;
    let byteIndex = 0;
    for (let col = size - 1; col > 0; col -= 2) {
      if (col === 6) col--;
      while (true) {
        for (let c = 0; c < 2; c++) {
          if (!matrix.isReserved(row, col - c)) {
            let dark = false;
            if (byteIndex < data.length) {
              dark = (data[byteIndex] >>> bitIndex & 1) === 1;
            }
            matrix.set(row, col - c, dark);
            bitIndex--;
            if (bitIndex === -1) {
              byteIndex++;
              bitIndex = 7;
            }
          }
        }
        row += inc;
        if (row < 0 || size <= row) {
          row -= inc;
          inc = -inc;
          break;
        }
      }
    }
  }
  function createData(version2, errorCorrectionLevel2, segments2) {
    const buffer = new BitBuffer();
    segments2.forEach(function(data) {
      buffer.put(data.mode.bit, 4);
      buffer.put(data.getLength(), Mode.getCharCountIndicator(data.mode, version2));
      data.write(buffer);
    });
    const totalCodewords = Utils.getSymbolTotalCodewords(version2);
    const ecTotalCodewords = ECCode.getTotalCodewordsCount(version2, errorCorrectionLevel2);
    const dataTotalCodewordsBits = (totalCodewords - ecTotalCodewords) * 8;
    if (buffer.getLengthInBits() + 4 <= dataTotalCodewordsBits) {
      buffer.put(0, 4);
    }
    while (buffer.getLengthInBits() % 8 !== 0) {
      buffer.putBit(0);
    }
    const remainingByte = (dataTotalCodewordsBits - buffer.getLengthInBits()) / 8;
    for (let i = 0; i < remainingByte; i++) {
      buffer.put(i % 2 ? 17 : 236, 8);
    }
    return createCodewords(buffer, version2, errorCorrectionLevel2);
  }
  function createCodewords(bitBuffer2, version2, errorCorrectionLevel2) {
    const totalCodewords = Utils.getSymbolTotalCodewords(version2);
    const ecTotalCodewords = ECCode.getTotalCodewordsCount(version2, errorCorrectionLevel2);
    const dataTotalCodewords = totalCodewords - ecTotalCodewords;
    const ecTotalBlocks = ECCode.getBlocksCount(version2, errorCorrectionLevel2);
    const blocksInGroup2 = totalCodewords % ecTotalBlocks;
    const blocksInGroup1 = ecTotalBlocks - blocksInGroup2;
    const totalCodewordsInGroup1 = Math.floor(totalCodewords / ecTotalBlocks);
    const dataCodewordsInGroup1 = Math.floor(dataTotalCodewords / ecTotalBlocks);
    const dataCodewordsInGroup2 = dataCodewordsInGroup1 + 1;
    const ecCount = totalCodewordsInGroup1 - dataCodewordsInGroup1;
    const rs = new ReedSolomonEncoder(ecCount);
    let offset = 0;
    const dcData = new Array(ecTotalBlocks);
    const ecData = new Array(ecTotalBlocks);
    let maxDataSize = 0;
    const buffer = new Uint8Array(bitBuffer2.buffer);
    for (let b = 0; b < ecTotalBlocks; b++) {
      const dataSize = b < blocksInGroup1 ? dataCodewordsInGroup1 : dataCodewordsInGroup2;
      dcData[b] = buffer.slice(offset, offset + dataSize);
      ecData[b] = rs.encode(dcData[b]);
      offset += dataSize;
      maxDataSize = Math.max(maxDataSize, dataSize);
    }
    const data = new Uint8Array(totalCodewords);
    let index = 0;
    let i, r;
    for (i = 0; i < maxDataSize; i++) {
      for (r = 0; r < ecTotalBlocks; r++) {
        if (i < dcData[r].length) {
          data[index++] = dcData[r][i];
        }
      }
    }
    for (i = 0; i < ecCount; i++) {
      for (r = 0; r < ecTotalBlocks; r++) {
        data[index++] = ecData[r][i];
      }
    }
    return data;
  }
  function createSymbol(data, version2, errorCorrectionLevel2, maskPattern2) {
    let segments2;
    if (Array.isArray(data)) {
      segments2 = Segments.fromArray(data);
    } else if (typeof data === "string") {
      let estimatedVersion = version2;
      if (!estimatedVersion) {
        const rawSegments = Segments.rawSplit(data);
        estimatedVersion = Version.getBestVersionForData(rawSegments, errorCorrectionLevel2);
      }
      segments2 = Segments.fromString(data, estimatedVersion || 40);
    } else {
      throw new Error("Invalid data");
    }
    const bestVersion = Version.getBestVersionForData(segments2, errorCorrectionLevel2);
    if (!bestVersion) {
      throw new Error("The amount of data is too big to be stored in a QR Code");
    }
    if (!version2) {
      version2 = bestVersion;
    } else if (version2 < bestVersion) {
      throw new Error(
        "\nThe chosen QR Code version cannot contain this amount of data.\nMinimum version required to store current data is: " + bestVersion + ".\n"
      );
    }
    const dataBits = createData(version2, errorCorrectionLevel2, segments2);
    const moduleCount = Utils.getSymbolSize(version2);
    const modules = new BitMatrix(moduleCount);
    setupFinderPattern(modules, version2);
    setupTimingPattern(modules);
    setupAlignmentPattern(modules, version2);
    setupFormatInfo(modules, errorCorrectionLevel2, 0);
    if (version2 >= 7) {
      setupVersionInfo(modules, version2);
    }
    setupData(modules, dataBits);
    if (isNaN(maskPattern2)) {
      maskPattern2 = MaskPattern.getBestMask(
        modules,
        setupFormatInfo.bind(null, modules, errorCorrectionLevel2)
      );
    }
    MaskPattern.applyMask(maskPattern2, modules);
    setupFormatInfo(modules, errorCorrectionLevel2, maskPattern2);
    return {
      modules,
      version: version2,
      errorCorrectionLevel: errorCorrectionLevel2,
      maskPattern: maskPattern2,
      segments: segments2
    };
  }
  qrcode.create = function create(data, options) {
    if (typeof data === "undefined" || data === "") {
      throw new Error("No input text");
    }
    let errorCorrectionLevel2 = ECLevel.M;
    let version2;
    let mask;
    if (typeof options !== "undefined") {
      errorCorrectionLevel2 = ECLevel.from(options.errorCorrectionLevel, ECLevel.M);
      version2 = Version.from(options.version);
      mask = MaskPattern.from(options.maskPattern);
      if (options.toSJISFunc) {
        Utils.setToSJISFunction(options.toSJISFunc);
      }
    }
    return createSymbol(data, version2, errorCorrectionLevel2, mask);
  };
  return qrcode;
}
var canvas = {};
var utils = {};
var hasRequiredUtils;
function requireUtils() {
  if (hasRequiredUtils) return utils;
  hasRequiredUtils = 1;
  (function(exports) {
    function hex2rgba(hex) {
      if (typeof hex === "number") {
        hex = hex.toString();
      }
      if (typeof hex !== "string") {
        throw new Error("Color should be defined as hex string");
      }
      let hexCode = hex.slice().replace("#", "").split("");
      if (hexCode.length < 3 || hexCode.length === 5 || hexCode.length > 8) {
        throw new Error("Invalid hex color: " + hex);
      }
      if (hexCode.length === 3 || hexCode.length === 4) {
        hexCode = Array.prototype.concat.apply([], hexCode.map(function(c) {
          return [c, c];
        }));
      }
      if (hexCode.length === 6) hexCode.push("F", "F");
      const hexValue = parseInt(hexCode.join(""), 16);
      return {
        r: hexValue >> 24 & 255,
        g: hexValue >> 16 & 255,
        b: hexValue >> 8 & 255,
        a: hexValue & 255,
        hex: "#" + hexCode.slice(0, 6).join("")
      };
    }
    exports.getOptions = function getOptions(options) {
      if (!options) options = {};
      if (!options.color) options.color = {};
      const margin = typeof options.margin === "undefined" || options.margin === null || options.margin < 0 ? 4 : options.margin;
      const width = options.width && options.width >= 21 ? options.width : void 0;
      const scale = options.scale || 4;
      return {
        width,
        scale: width ? 4 : scale,
        margin,
        color: {
          dark: hex2rgba(options.color.dark || "#000000ff"),
          light: hex2rgba(options.color.light || "#ffffffff")
        },
        type: options.type,
        rendererOpts: options.rendererOpts || {}
      };
    };
    exports.getScale = function getScale(qrSize, opts) {
      return opts.width && opts.width >= qrSize + opts.margin * 2 ? opts.width / (qrSize + opts.margin * 2) : opts.scale;
    };
    exports.getImageWidth = function getImageWidth(qrSize, opts) {
      const scale = exports.getScale(qrSize, opts);
      return Math.floor((qrSize + opts.margin * 2) * scale);
    };
    exports.qrToImageData = function qrToImageData(imgData, qr, opts) {
      const size = qr.modules.size;
      const data = qr.modules.data;
      const scale = exports.getScale(size, opts);
      const symbolSize = Math.floor((size + opts.margin * 2) * scale);
      const scaledMargin = opts.margin * scale;
      const palette = [opts.color.light, opts.color.dark];
      for (let i = 0; i < symbolSize; i++) {
        for (let j = 0; j < symbolSize; j++) {
          let posDst = (i * symbolSize + j) * 4;
          let pxColor = opts.color.light;
          if (i >= scaledMargin && j >= scaledMargin && i < symbolSize - scaledMargin && j < symbolSize - scaledMargin) {
            const iSrc = Math.floor((i - scaledMargin) / scale);
            const jSrc = Math.floor((j - scaledMargin) / scale);
            pxColor = palette[data[iSrc * size + jSrc] ? 1 : 0];
          }
          imgData[posDst++] = pxColor.r;
          imgData[posDst++] = pxColor.g;
          imgData[posDst++] = pxColor.b;
          imgData[posDst] = pxColor.a;
        }
      }
    };
  })(utils);
  return utils;
}
var hasRequiredCanvas;
function requireCanvas() {
  if (hasRequiredCanvas) return canvas;
  hasRequiredCanvas = 1;
  (function(exports) {
    const Utils = requireUtils();
    function clearCanvas(ctx, canvas2, size) {
      ctx.clearRect(0, 0, canvas2.width, canvas2.height);
      if (!canvas2.style) canvas2.style = {};
      canvas2.height = size;
      canvas2.width = size;
      canvas2.style.height = size + "px";
      canvas2.style.width = size + "px";
    }
    function getCanvasElement() {
      try {
        return document.createElement("canvas");
      } catch (e) {
        throw new Error("You need to specify a canvas element");
      }
    }
    exports.render = function render(qrData, canvas2, options) {
      let opts = options;
      let canvasEl = canvas2;
      if (typeof opts === "undefined" && (!canvas2 || !canvas2.getContext)) {
        opts = canvas2;
        canvas2 = void 0;
      }
      if (!canvas2) {
        canvasEl = getCanvasElement();
      }
      opts = Utils.getOptions(opts);
      const size = Utils.getImageWidth(qrData.modules.size, opts);
      const ctx = canvasEl.getContext("2d");
      const image = ctx.createImageData(size, size);
      Utils.qrToImageData(image.data, qrData, opts);
      clearCanvas(ctx, canvasEl, size);
      ctx.putImageData(image, 0, 0);
      return canvasEl;
    };
    exports.renderToDataURL = function renderToDataURL(qrData, canvas2, options) {
      let opts = options;
      if (typeof opts === "undefined" && (!canvas2 || !canvas2.getContext)) {
        opts = canvas2;
        canvas2 = void 0;
      }
      if (!opts) opts = {};
      const canvasEl = exports.render(qrData, canvas2, opts);
      const type = opts.type || "image/png";
      const rendererOpts = opts.rendererOpts || {};
      return canvasEl.toDataURL(type, rendererOpts.quality);
    };
  })(canvas);
  return canvas;
}
var svgTag = {};
var hasRequiredSvgTag;
function requireSvgTag() {
  if (hasRequiredSvgTag) return svgTag;
  hasRequiredSvgTag = 1;
  const Utils = requireUtils();
  function getColorAttrib(color, attrib) {
    const alpha = color.a / 255;
    const str = attrib + '="' + color.hex + '"';
    return alpha < 1 ? str + " " + attrib + '-opacity="' + alpha.toFixed(2).slice(1) + '"' : str;
  }
  function svgCmd(cmd, x, y) {
    let str = cmd + x;
    if (typeof y !== "undefined") str += " " + y;
    return str;
  }
  function qrToPath(data, size, margin) {
    let path = "";
    let moveBy = 0;
    let newRow = false;
    let lineLength = 0;
    for (let i = 0; i < data.length; i++) {
      const col = Math.floor(i % size);
      const row = Math.floor(i / size);
      if (!col && !newRow) newRow = true;
      if (data[i]) {
        lineLength++;
        if (!(i > 0 && col > 0 && data[i - 1])) {
          path += newRow ? svgCmd("M", col + margin, 0.5 + row + margin) : svgCmd("m", moveBy, 0);
          moveBy = 0;
          newRow = false;
        }
        if (!(col + 1 < size && data[i + 1])) {
          path += svgCmd("h", lineLength);
          lineLength = 0;
        }
      } else {
        moveBy++;
      }
    }
    return path;
  }
  svgTag.render = function render(qrData, options, cb) {
    const opts = Utils.getOptions(options);
    const size = qrData.modules.size;
    const data = qrData.modules.data;
    const qrcodesize = size + opts.margin * 2;
    const bg = !opts.color.light.a ? "" : "<path " + getColorAttrib(opts.color.light, "fill") + ' d="M0 0h' + qrcodesize + "v" + qrcodesize + 'H0z"/>';
    const path = "<path " + getColorAttrib(opts.color.dark, "stroke") + ' d="' + qrToPath(data, size, opts.margin) + '"/>';
    const viewBox = 'viewBox="0 0 ' + qrcodesize + " " + qrcodesize + '"';
    const width = !opts.width ? "" : 'width="' + opts.width + '" height="' + opts.width + '" ';
    const svgTag2 = '<svg xmlns="http://www.w3.org/2000/svg" ' + width + viewBox + ' shape-rendering="crispEdges">' + bg + path + "</svg>\n";
    if (typeof cb === "function") {
      cb(null, svgTag2);
    }
    return svgTag2;
  };
  return svgTag;
}
var hasRequiredBrowser;
function requireBrowser() {
  if (hasRequiredBrowser) return browser;
  hasRequiredBrowser = 1;
  const canPromise2 = requireCanPromise();
  const QRCode2 = requireQrcode();
  const CanvasRenderer = requireCanvas();
  const SvgRenderer = requireSvgTag();
  function renderCanvas(renderFunc, canvas2, text, opts, cb) {
    const args = [].slice.call(arguments, 1);
    const argsNum = args.length;
    const isLastArgCb = typeof args[argsNum - 1] === "function";
    if (!isLastArgCb && !canPromise2()) {
      throw new Error("Callback required as last argument");
    }
    if (isLastArgCb) {
      if (argsNum < 2) {
        throw new Error("Too few arguments provided");
      }
      if (argsNum === 2) {
        cb = text;
        text = canvas2;
        canvas2 = opts = void 0;
      } else if (argsNum === 3) {
        if (canvas2.getContext && typeof cb === "undefined") {
          cb = opts;
          opts = void 0;
        } else {
          cb = opts;
          opts = text;
          text = canvas2;
          canvas2 = void 0;
        }
      }
    } else {
      if (argsNum < 1) {
        throw new Error("Too few arguments provided");
      }
      if (argsNum === 1) {
        text = canvas2;
        canvas2 = opts = void 0;
      } else if (argsNum === 2 && !canvas2.getContext) {
        opts = text;
        text = canvas2;
        canvas2 = void 0;
      }
      return new Promise(function(resolve, reject) {
        try {
          const data = QRCode2.create(text, opts);
          resolve(renderFunc(data, canvas2, opts));
        } catch (e) {
          reject(e);
        }
      });
    }
    try {
      const data = QRCode2.create(text, opts);
      cb(null, renderFunc(data, canvas2, opts));
    } catch (e) {
      cb(e);
    }
  }
  browser.create = QRCode2.create;
  browser.toCanvas = renderCanvas.bind(null, CanvasRenderer.render);
  browser.toDataURL = renderCanvas.bind(null, CanvasRenderer.renderToDataURL);
  browser.toString = renderCanvas.bind(null, function(data, _, opts) {
    return SvgRenderer.render(data, opts);
  });
  return browser;
}
var browserExports = requireBrowser();
const QRCode = /* @__PURE__ */ getDefaultExportFromCjs(browserExports);
const $ = (id) => document.getElementById(id);
const statusIcon = $("status-icon");
const spinner = statusIcon.querySelector(".spinner");
const iconBolt = $("icon-bolt");
const iconCheck = $("icon-check");
const iconError = $("icon-error");
const statusTitle = $("status-title");
const statusDesc = $("status-desc");
const btnPrimary = $("btn-primary");
const btnUninstall = $("btn-uninstall");
const btnVersion = $("btn-version");
const appVersion = $("app-version");
const logPanel = $("log-panel");
const logContent = $("log-content");
const btnCopyLog = $("btn-copy-log");
const btnClearLog = $("btn-clear-log");
const detectOverlay = $("detect-overlay");
const sonar = $("sonar");
const sonarCore = $("sonar-core");
const detectTitle = $("detect-title");
const detectSub = $("detect-sub");
const resultPanelMiss = $("result-panel-miss");
const ndOptions = $("nd-options");
const btnNdNotInstalled = $("btn-nd-notinstalled");
const btnNdPoint = $("btn-nd-point");
const btnNdRescan = $("btn-nd-rescan");
const installConfirmModal = $("install-confirm-modal");
const btnInstallCancel = $("btn-install-cancel");
const btnInstallConfirm = $("btn-install-confirm");
void window.dshAPI.getVersion().then((v) => {
  appVersion.textContent = `v${v}`;
});
let busy = false;
function setIcons(mode2) {
  const show = (el, on) => {
    el.style.display = on ? "block" : "none";
  };
  show(spinner, mode2 === "loading");
  show(iconBolt, mode2 === "idle");
  show(iconCheck, mode2 === "ok");
  show(iconError, mode2 === "err");
  statusIcon.className = `status-icon ${mode2 === "ok" ? "ok" : mode2 === "err" ? "err" : ""}`;
  const svg = statusIcon.querySelector("svg");
  if (svg) {
    svg.style.animation = "none";
    void svg.getBoundingClientRect();
    svg.style.animation = "";
  }
}
function setStatus(title, desc, mode2) {
  statusTitle.textContent = title;
  statusDesc.textContent = desc;
  setIcons(mode2);
}
function setPrimary(action) {
  if (!action) {
    btnPrimary.hidden = true;
    return;
  }
  btnPrimary.hidden = false;
  btnPrimary.textContent = action.label;
  btnPrimary.disabled = false;
  btnPrimary.onclick = action.onClick;
}
function setUninstallVisible(visible) {
  btnUninstall.hidden = !visible;
}
function appendLog(line) {
  document.getElementById("app")?.classList.add("has-log");
  logPanel.hidden = false;
  const t = document.createTextNode(line);
  const div = document.createElement("div");
  div.appendChild(t);
  logContent.appendChild(div);
  logContent.scrollTop = logContent.scrollHeight;
}
function clearLog() {
  logContent.replaceChildren();
  logPanel.hidden = true;
  document.getElementById("app")?.classList.remove("has-log");
}
function copyLog() {
  const text = logContent.textContent ?? "";
  if (!text.trim()) return;
  window.dshAPI.copyText(text);
  const prev = btnCopyLog.textContent;
  btnCopyLog.textContent = "已复制 ✓";
  setTimeout(() => {
    btnCopyLog.textContent = prev;
  }, 1500);
}
function renderFacts(s) {
  if (busy) {
    resetFactsForBusy();
    return;
  }
  renderDshPath(s);
}
function renderDshPath(s) {
  const path = s.detection?.path;
  if (!path) {
    dshPathBtn.hidden = true;
    return;
  }
  dshPathBtn.hidden = false;
  dshPathBtn.title = `点击复制路径
${path}`;
  dshPathValue.textContent = path;
}
function resetFactsForBusy() {
  dshPathBtn.hidden = true;
  updateBox.hidden = true;
}
const updateBox = $("update-box");
const updateInfo = $("update-info");
const btnCheckUpdate = $("btn-check-update");
const btnUpdate = $("btn-update");
const dshPathBtn = $("dsh-path");
const dshPathValue = $("dsh-path-value");
async function refreshDshVersion() {
  if (busy) {
    updateBox.hidden = true;
    return;
  }
  const v = await window.dshAPI.dshVersion();
  if (v) {
    updateInfo.textContent = `DeepSeek Harness v${v}`;
    btnCheckUpdate.hidden = false;
    btnUpdate.hidden = true;
    btnUpdate.disabled = false;
    updateBox.hidden = false;
  } else {
    updateBox.hidden = true;
  }
}
btnCheckUpdate.addEventListener("click", async () => {
  updateInfo.textContent = "正在检查更新...";
  btnCheckUpdate.hidden = true;
  btnUpdate.hidden = true;
  const r = await window.dshAPI.dshCheckUpdate();
  if ("error" in r) {
    updateInfo.textContent = r.error;
    btnCheckUpdate.hidden = false;
    return;
  }
  if (r.hasUpdate) {
    updateInfo.textContent = `发现 dsh 新版本 v${r.latest}`;
    btnUpdate.hidden = false;
  } else {
    updateInfo.textContent = r.current ? "dsh 已是最新版本" : `dsh 最新版本 v${r.latest}`;
    btnCheckUpdate.hidden = false;
  }
});
btnUpdate.addEventListener("click", async () => {
  if (busy) return;
  setBusy(true);
  btnUpdate.disabled = true;
  const prevPrimaryText = btnPrimary.textContent;
  btnPrimary.disabled = true;
  btnPrimary.textContent = "正在升级 dsh，请稍候...";
  resetFactsForBusy();
  clearLog();
  document.getElementById("app")?.classList.add("has-log");
  logPanel.hidden = false;
  updateInfo.textContent = "正在升级 dsh（约 200-450MB，请稍候）...";
  try {
    const r = await window.dshAPI.dshUpdate();
    if (r.ok) {
      updateInfo.textContent = "✅ 升级完成，可重新启动";
      btnUpdate.hidden = true;
    } else {
      updateInfo.textContent = r.error || "升级失败";
      btnUpdate.disabled = false;
    }
  } finally {
    setBusy(false);
    await refreshDshVersion();
    await refresh();
    btnPrimary.disabled = false;
    btnPrimary.textContent = prevPrimaryText;
  }
});
const btnPlugins = $("btn-plugins");
const pluginsModal = $("plugins-modal");
const pluginsClose = $("plugins-close");
const pluginsList = $("plugins-list");
async function openPluginsModal() {
  const [plugins, cfg] = await Promise.all([window.dshAPI.listClawmatePlugins(), window.dshAPI.getClawmateConfig()]);
  pluginsList.replaceChildren();
  if (plugins.length === 0) {
    const empty = document.createElement("p");
    empty.className = "muted";
    empty.style.fontSize = "0.72rem";
    empty.textContent = "暂无已安装的 ClawMate 插件（运行 dsh-plugins/install.mjs 安装）";
    pluginsList.appendChild(empty);
  }
  for (const p of plugins) {
    const row = document.createElement("div");
    row.className = "plugin-row";
    const info = document.createElement("div");
    info.className = "plugin-info";
    const name = document.createElement("div");
    name.className = "plugin-name";
    name.textContent = p.name;
    const desc = document.createElement("div");
    desc.className = "plugin-desc";
    desc.textContent = p.description || "";
    info.append(name, desc);
    const enabled = cfg.plugins[p.name] !== false;
    const toggle = document.createElement("button");
    toggle.className = "plugin-toggle" + (enabled ? " on" : "");
    toggle.textContent = enabled ? "已开启 ✓" : "已关闭";
    let toggling = false;
    toggle.addEventListener("click", async () => {
      if (toggling) return;
      const next = !toggle.classList.contains("on");
      toggling = true;
      try {
        const r = await window.dshAPI.setClawmatePlugin(p.name, next);
        if (r.ok) {
          toggle.classList.toggle("on", next);
          toggle.textContent = next ? "已开启 ✓" : "已关闭";
        }
      } finally {
        toggling = false;
      }
    });
    row.append(info, toggle);
    pluginsList.appendChild(row);
  }
  pluginsModal.hidden = false;
}
function closePluginsModal() {
  pluginsModal.hidden = true;
}
btnPlugins.addEventListener("click", () => void openPluginsModal());
pluginsClose.addEventListener("click", closePluginsModal);
pluginsModal.addEventListener("click", (e) => {
  if (e.target === pluginsModal) closePluginsModal();
});
async function refresh() {
  const s = await window.dshAPI.status();
  if (busy) {
    resetFactsForBusy();
    return;
  }
  renderFacts(s);
  void refreshDshVersion();
  if (s.alive) {
    setStatus("DeepSeek Harness 运行中", "端口 127.0.0.1:3080（运行中）", "ok");
    setPrimary({ label: "进入 DeepSeek Harness", onClick: () => window.dshAPI.openUI() });
    setUninstallVisible(true);
    return;
  }
  if (s.installSource === "app" || s.installSource === "system") {
    setStatus(
      s.installSource === "app" ? "已安装 DeepSeek Harness" : "检测到系统已装 DeepSeek Harness",
      s.installSource === "app" ? "准备就绪，可启动服务" : "可直接启动使用（首次会从镜像源拉取官方包）",
      "idle"
    );
    setPrimary({ label: "启动 DeepSeek Harness", onClick: autoStart });
    setUninstallVisible(true);
    return;
  }
  setStatus("尚未安装 DeepSeek Harness", "未检测到可用的 dsh，点击下方按钮重新检测", "idle");
  setPrimary({ label: "重新检测 DeepSeek Harness", onClick: () => void runDetection() });
  setUninstallVisible(false);
}
function setBusy(b) {
  busy = b;
}
async function autoStart() {
  setBusy(true);
  resetFactsForBusy();
  setStatus("正在启动 DeepSeek Harness", "启动本地服务中...", "loading");
  setPrimary(null);
  const r = await window.dshAPI.start();
  setBusy(false);
  if (r.ok) {
    setStatus("启动成功", "正在进入界面...", "ok");
    setPrimary(null);
    await window.dshAPI.openUI();
  } else {
    setStatus("启动失败", "服务未能启动，请查看日志后重试", "err");
    setPrimary({ label: "重试启动", onClick: autoStart });
  }
}
async function enterHarness() {
  const s = await window.dshAPI.status();
  if (!s.alive) {
    await autoStart();
    return;
  }
  await window.dshAPI.openUI();
}
async function doInstall() {
  if (busy) return;
  setBusy(true);
  resetFactsForBusy();
  clearLog();
  setStatus("正在安装 DeepSeek Harness", "首次安装需下载依赖，可能需要几分钟", "loading");
  setPrimary(null);
  const r = await window.dshAPI.install();
  setBusy(false);
  if (r.ok) {
    const s = await window.dshAPI.status();
    renderFacts(s);
    setStatus("安装成功", "DeepSeek Harness 已就绪，点击下方按钮进入界面", "ok");
    setPrimary({ label: "进入 DeepSeek Harness", onClick: enterHarness });
    setUninstallVisible(true);
  } else {
    resetFactsForBusy();
    setStatus("安装失败", "请查看下方日志，可点复制反馈", "err");
    setPrimary({ label: "一键安装 DeepSeek Harness", onClick: doInstall });
    setUninstallVisible(false);
  }
}
async function doUninstall() {
  if (busy) return;
  const { confirmed, removeSystemState } = await window.dshAPI.confirmUninstall();
  if (!confirmed) return;
  busy = true;
  setBusy(true);
  resetFactsForBusy();
  clearLog();
  setStatus("正在卸载 DeepSeek Harness", removeSystemState ? "清理应用安装与系统状态..." : "清理应用安装...", "loading");
  setPrimary(null);
  const r = await window.dshAPI.uninstall(removeSystemState);
  setBusy(false);
  const s2 = await window.dshAPI.status();
  if (r.ok) {
    renderFacts(s2);
    if (s2.installSource === "none") {
      setStatus("已卸载 DeepSeek Harness", "可重新检测并安装", "ok");
      setPrimary({ label: "重新检测 DeepSeek Harness", onClick: () => void runDetection() });
      setUninstallVisible(false);
    } else {
      setStatus("已卸载应用部分", "系统 Harness 数据（~/.dsh）仍保留，可再次卸载并勾选彻底清理", "ok");
      setPrimary({ label: "启动 DeepSeek Harness", onClick: autoStart });
      setUninstallVisible(true);
    }
  } else {
    setStatus("卸载失败", "请查看日志后重试", "err");
    setPrimary({ label: "重试启动", onClick: autoStart });
    setUninstallVisible(true);
  }
}
const delay = (ms) => new Promise((r) => setTimeout(r, ms));
function renderSonarNodes(steps) {
  for (const old of sonar.querySelectorAll(".sonar-node")) old.remove();
  const nodes = [];
  const n = steps.length;
  if (n === 0) return nodes;
  const R = 118 / 260;
  const cx2 = 130 / 260;
  const cy2 = 130 / 260;
  const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  steps.forEach((st, i) => {
    const angle = (i / n * 360 - 90) * (Math.PI / 180);
    const x = (cx2 + R * Math.cos(angle)) * 100;
    const y = (cy2 + R * Math.sin(angle)) * 100;
    const node = document.createElement("div");
    node.className = "sonar-node";
    node.style.left = `${x}%`;
    node.style.top = `${y}%`;
    node.title = st.path;
    node.innerHTML = `
      <span class="node-dot"></span>
      <span class="node-label">${esc(st.label)}</span>`;
    sonar.appendChild(node);
    nodes.push(node);
  });
  return nodes;
}
async function playSonarScan(steps) {
  const nodes = renderSonarNodes(steps);
  let anyHit = false;
  for (let i = 0; i < nodes.length; i++) {
    nodes[i].classList.add("scanning");
    await delay(300);
    nodes[i].classList.remove("scanning");
    nodes[i].classList.add(steps[i].exists ? "hit" : "miss");
    if (steps[i].exists) anyHit = true;
    await delay(140);
  }
  return anyHit;
}
function showResultMiss() {
  sonarCore.classList.remove("ok", "miss");
  sonarCore.classList.add("miss");
  detectOverlay.classList.add("has-result");
  resultPanelMiss.hidden = false;
  ndOptions.hidden = false;
}
async function runDetection(force = false) {
  detectOverlay.hidden = false;
  detectOverlay.classList.remove("fade-out");
  detectOverlay.classList.remove("has-result");
  sonarCore.classList.remove("ok", "miss");
  resultPanelMiss.hidden = true;
  detectTitle.textContent = "正在探测 DeepSeek Harness";
  detectSub.textContent = "正在扫描常见安装位置";
  const s = force ? await window.dshAPI.rescan() : await window.dshAPI.status();
  const steps = s.detection?.candidates ?? [];
  detectSub.textContent = `扫描 ${steps.length} 个常见安装位置`;
  const hit = await playSonarScan(steps);
  await delay(400);
  if (hit) {
    closeDetectOverlay();
    void refresh();
  } else {
    detectTitle.textContent = "没有找到 dsh";
    detectSub.textContent = steps.length > 0 ? `已扫描 ${steps.length} 处，均未命中。请选择你的实际情况：` : "自动扫描未命中。请选择你的实际情况：";
    showResultMiss();
  }
}
function closeDetectOverlay(immediate = false) {
  if (immediate) {
    detectOverlay.hidden = true;
    detectOverlay.classList.remove("fade-out");
    return;
  }
  detectOverlay.classList.add("fade-out");
  setTimeout(() => {
    detectOverlay.hidden = true;
    detectOverlay.classList.remove("fade-out");
  }, 450);
}
btnNdRescan.addEventListener("click", () => {
  void runDetection(true);
});
btnNdNotInstalled.addEventListener("click", () => {
  installConfirmModal.hidden = false;
});
btnInstallCancel.addEventListener("click", () => {
  installConfirmModal.hidden = true;
});
btnInstallConfirm.addEventListener("click", () => {
  installConfirmModal.hidden = true;
  closeDetectOverlay(true);
  void doInstall();
});
async function chooseAndReuse() {
  const r = await window.dshAPI.chooseDshFile();
  if (!r.ok || !r.path) return;
  const s = await window.dshAPI.setCustomDshPath(r.path);
  if (!s.ok) {
    detectSub.textContent = s.error || "无法使用该路径，请重试";
    return;
  }
  const st = await window.dshAPI.status();
  if (st.installed) {
    closeDetectOverlay(true);
    void refresh();
  } else {
    detectSub.textContent = "该文件不是有效的 dsh，请重新选择主程序（CLI 入口）";
  }
}
btnNdPoint.addEventListener("click", () => void chooseAndReuse());
btnUninstall.addEventListener("click", doUninstall);
btnVersion.addEventListener("click", () => window.dshAPI.showAbout());
dshPathBtn.addEventListener("click", async () => {
  const path = dshPathValue.textContent;
  if (!path) return;
  try {
    await navigator.clipboard.writeText(path);
    dshPathBtn.classList.add("copied");
    dshPathBtn.title = "已复制路径";
    setTimeout(() => {
      dshPathBtn.classList.remove("copied");
      dshPathBtn.title = `点击复制路径
${path}`;
    }, 1500);
  } catch {
    dshPathBtn.title = "复制失败，请手动复制";
  }
});
const keysBack = document.getElementById("keys-back");
if (keysBack) {
  const ua = navigator.userAgent;
  const isMac = ua.includes("Macintosh") || ua.includes("iPhone") || ua.includes("iPad");
  const keys = isMac ? ["⇧", "⌘", "H"] : ["Ctrl", "Shift", "H"];
  keysBack.innerHTML = keys.map((k) => `<kbd>${k}</kbd>`).join("");
}
btnCopyLog.addEventListener("click", copyLog);
btnClearLog.addEventListener("click", clearLog);
window.dshAPI.onLog((line) => appendLog(line));
window.dshAPI.onDshExited(async (code) => {
  const s = await window.dshAPI.status();
  renderFacts(s);
  if (s.alive) return;
  setStatus("DeepSeek Harness 进程已退出", code != null ? `退出码 ${code}` : "进程意外退出", "err");
  setPrimary({ label: "重试启动", onClick: autoStart });
  setUninstallVisible(true);
});
let mouseX = -9999;
let mouseY = -9999;
window.addEventListener("mousemove", (e) => {
  mouseX = e.clientX;
  mouseY = e.clientY;
});
const particleCanvas = document.getElementById("particles");
const pctx = particleCanvas.getContext("2d");
let pW = 0;
let pH = 0;
let particles = [];
let shapePoints = [];
let shapeReady = false;
let shapeBounds = { minX: 0, minY: 0, maxX: 1, maxY: 1 };
let cx = 0;
let cy = 0;
let csize = 0;
const SHAPE_N = 400;
const AMBIENT_N = 48;
const GW = 170;
let GH = 0;
let hA;
let hB;
let cellW = 0;
let cellH = 0;
const WAVE_DAMP = 0.975;
function initWater() {
  GH = Math.max(60, Math.min(130, Math.round(GW * pH / pW)));
  hA = new Float32Array(GW * GH);
  hB = new Float32Array(GW * GH);
  cellW = pW / GW;
  cellH = pH / GH;
  initWaveCanvas();
}
let waveLow;
let waveCtxLow;
let waveImg;
let waveHigh;
let waveCtxHigh;
function initWaveCanvas() {
  waveLow = document.createElement("canvas");
  waveLow.width = GW;
  waveLow.height = GH;
  waveCtxLow = waveLow.getContext("2d");
  waveImg = waveCtxLow.createImageData(GW, GH);
  waveHigh = document.createElement("canvas");
  waveHigh.width = GW * 2;
  waveHigh.height = GH * 2;
  waveCtxHigh = waveHigh.getContext("2d");
}
function renderWaves() {
  const data = waveImg.data;
  const n = GW * GH;
  for (let i = 0; i < n; i++) {
    const v = hA[i];
    if (v > 0.04) {
      const a = Math.min(84, v * 12);
      data[i * 4] = wPeak[0];
      data[i * 4 + 1] = wPeak[1];
      data[i * 4 + 2] = wPeak[2];
      data[i * 4 + 3] = a;
    } else if (v < -0.04) {
      const a = Math.min(64, -v * 9);
      data[i * 4] = wTrough[0];
      data[i * 4 + 1] = wTrough[1];
      data[i * 4 + 2] = wTrough[2];
      data[i * 4 + 3] = a;
    } else {
      data[i * 4 + 3] = 0;
    }
  }
  waveCtxLow.putImageData(waveImg, 0, 0);
  waveCtxHigh.clearRect(0, 0, GW * 2, GH * 2);
  waveCtxHigh.drawImage(waveLow, 0, 0, GW * 2, GH * 2);
  pctx.drawImage(waveHigh, 0, 0, pW, pH);
}
function disturb(x, y, amount) {
  const gx = Math.floor(x / cellW);
  const gy = Math.floor(y / cellH);
  if (gx < 1 || gy < 1 || gx >= GW - 1 || gy >= GH - 1) return;
  hA[gy * GW + gx] += amount;
}
function propagateWater() {
  for (let y = 1; y < GH - 1; y++) {
    const row = y * GW;
    for (let x = 1; x < GW - 1; x++) {
      const i = row + x;
      const avg = (hA[i - 1] + hA[i + 1] + hA[i - GW] + hA[i + GW]) * 0.25;
      hB[i] = avg * 2 - hB[i];
      hB[i] *= WAVE_DAMP;
    }
  }
  const last = GW * GH;
  for (let x = 0; x < GW; x++) {
    hB[x] = 0;
    hB[last - GW + x] = 0;
  }
  for (let y = 0; y < GH; y++) {
    hB[y * GW] = 0;
    hB[y * GW + GW - 1] = 0;
  }
  const tmp = hA;
  hA = hB;
  hB = tmp;
}
const cssVar = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
let pOrange = "255, 158, 70";
let pBlue = "140, 170, 255";
let pViolet = "168, 150, 255";
let wPeak = [210, 230, 255];
let wTrough = [45, 78, 165];
const refreshThemeColors = () => {
  pOrange = cssVar("--particle-orange") || pOrange;
  pBlue = cssVar("--particle-blue") || pBlue;
  pViolet = cssVar("--particle-violet") || pViolet;
  const light = window.matchMedia("(prefers-color-scheme: light)").matches;
  if (light) {
    wPeak = [66, 118, 235];
    wTrough = [28, 56, 138];
  } else {
    wPeak = [210, 230, 255];
    wTrough = [45, 78, 165];
  }
};
refreshThemeColors();
window.matchMedia("(prefers-color-scheme: light)").addEventListener("change", refreshThemeColors);
const rootFs = () => parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
function sampleShape() {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const S = 110;
        const off = document.createElement("canvas");
        off.width = S;
        off.height = S;
        const octx = off.getContext("2d", { willReadFrequently: true });
        octx.drawImage(img, 0, 0, S, S);
        const data = octx.getImageData(0, 0, S, S).data;
        const pts = [];
        let minX = 1;
        let minY = 1;
        let maxX = 0;
        let maxY = 0;
        for (let y = 0; y < S; y++) {
          for (let x = 0; x < S; x++) {
            const i = (y * S + x) * 4;
            const r = data[i];
            const g = data[i + 1];
            const b = data[i + 2];
            if (r > 120 && r > g + 25 && r > b + 40) {
              const nx = x / S;
              const ny = y / S;
              pts.push({ x: nx, y: ny });
              if (nx < minX) minX = nx;
              if (ny < minY) minY = ny;
              if (nx > maxX) maxX = nx;
              if (ny > maxY) maxY = ny;
            }
          }
        }
        if (pts.length > 0) {
          shapePoints = pts;
          shapeBounds = { minX, minY, maxX, maxY };
          shapeReady = true;
        }
      } catch {
      }
      resolve();
    };
    img.onerror = () => resolve();
    img.src = iconUrl;
  });
}
function shapeTarget(sx, sy) {
  const b = shapeBounds;
  const bw = Math.max(1e-3, b.maxX - b.minX);
  const bh = Math.max(1e-3, b.maxY - b.minY);
  const scale = csize / Math.max(bw, bh);
  return {
    tx: cx + (sx - (b.minX + b.maxX) / 2) * scale,
    ty: cy + (sy - (b.minY + b.maxY) / 2) * scale
  };
}
function resizeParticles() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  pW = window.innerWidth;
  pH = window.innerHeight;
  particleCanvas.width = pW * dpr;
  particleCanvas.height = pH * dpr;
  particleCanvas.style.width = `${pW}px`;
  particleCanvas.style.height = `${pH}px`;
  pctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  cx = pW / 2;
  cy = pH * 0.22;
  csize = Math.min(pW * 0.32, pH * 0.26);
  initWater();
  if (particles.length === 0) {
    buildParticles();
    return;
  }
  for (const p of particles) {
    if (p.isShape) {
      const t = shapeTarget(p.sx, p.sy);
      p.tx = t.tx;
      p.ty = t.ty;
    } else {
      p.tx = p.sx * pW;
      p.ty = p.sy * pH;
    }
  }
}
function buildParticles() {
  const fs = rootFs() / 16;
  const list = [];
  if (shapeReady && shapePoints.length > 0) {
    const step = shapePoints.length / SHAPE_N;
    for (let i = 0; i < SHAPE_N; i++) {
      const sp = shapePoints[Math.floor(i * step)];
      const t = shapeTarget(sp.x, sp.y);
      list.push({
        x: Math.random() * pW,
        y: Math.random() * pH,
        vx: 0,
        vy: 0,
        r: (1 + Math.random() * 1.4) * fs,
        alpha: 0.45 + Math.random() * 0.4,
        twinkle: Math.random() * Math.PI * 2,
        orange: true,
        violet: false,
        isShape: true,
        sx: sp.x,
        sy: sp.y,
        tx: t.tx,
        ty: t.ty
      });
    }
  }
  for (let i = 0; i < AMBIENT_N; i++) {
    const tx = Math.random() * pW;
    const ty = Math.random() * pH;
    list.push({
      x: tx + (Math.random() - 0.5) * 60,
      y: ty + (Math.random() - 0.5) * 60,
      vx: 0,
      vy: 0,
      r: (0.8 + Math.random() * 1.2) * fs,
      alpha: 0.32 + Math.random() * 0.3,
      twinkle: Math.random() * Math.PI * 2,
      orange: false,
      violet: Math.random() < 0.35,
      isShape: false,
      sx: tx / pW,
      sy: ty / pH,
      tx,
      ty
    });
  }
  particles = list;
}
let lastMX = -1;
let lastMY = -1;
let waveFrame = 0;
function tickParticles(t) {
  waveFrame++;
  if (waveFrame % 3 === 0) {
    propagateWater();
  } else {
    const n = GW * GH;
    for (let i = 0; i < n; i++) {
      hA[i] *= 0.985;
      hB[i] *= 0.985;
    }
  }
  if (mouseX !== lastMX || mouseY !== lastMY) {
    const moved = Math.hypot(mouseX - lastMX, mouseY - lastMY);
    if (moved > 2) {
      disturb(mouseX, mouseY, Math.min(2.6, 0.7 + moved * 0.08));
    }
    lastMX = mouseX;
    lastMY = mouseY;
  }
  pctx.clearRect(0, 0, pW, pH);
  renderWaves();
  for (const p of particles) {
    const gx = Math.max(1, Math.min(GW - 2, Math.floor(p.x / cellW)));
    const gy = Math.max(1, Math.min(GH - 2, Math.floor(p.y / cellH)));
    const gi = gy * GW + gx;
    const gdx = hA[gi + 1] - hA[gi - 1];
    const gdy = hA[gi + GW] - hA[gi - GW];
    p.vx += gdx * 0.55;
    p.vy += gdy * 0.55;
    p.x += gdx * 0.35;
    p.y += gdy * 0.35;
    p.vx += (p.tx - p.x) * 35e-4;
    p.vy += (p.ty - p.y) * 35e-4;
    p.vx *= 0.94;
    p.vy *= 0.94;
    const sp = Math.hypot(p.vx, p.vy);
    const MAX_SPEED = 7;
    if (sp > MAX_SPEED) {
      p.vx = p.vx / sp * MAX_SPEED;
      p.vy = p.vy / sp * MAX_SPEED;
    }
    p.x += p.vx;
    p.y += p.vy;
    const a = p.alpha * (0.7 + 0.3 * Math.sin(t * 16e-4 + p.twinkle));
    const color = p.orange ? pOrange : p.violet ? pViolet : pBlue;
    pctx.beginPath();
    pctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    pctx.fillStyle = `rgba(${color}, ${a.toFixed(3)})`;
    pctx.fill();
  }
  requestAnimationFrame(tickParticles);
}
window.addEventListener("resize", resizeParticles);
window.addEventListener("mousedown", (e) => {
  disturb(e.clientX, e.clientY, 4);
});
void sampleShape().then(() => {
  resizeParticles();
  requestAnimationFrame(tickParticles);
});
const donateModal = $("donate-modal");
const donateClose = $("donate-close");
const donateError = $("donate-error");
const donateAmounts = $("donate-amounts");
const donateStepAmount = $("donate-step-amount");
const donateStepWechat = $("donate-step-wechat");
const donateStepAlipay = $("donate-step-alipay");
const donateStepSuccess = $("donate-step-success");
const donateQr = $("donate-qr");
const btnDonate = $("btn-donate");
const btnDonateBack1 = $("donate-back-1");
const btnDonateBack2 = $("donate-back-2");
const donateAlipayAmount = $("donate-alipay-amount");
const donateSuccessAmount = $("donate-success-amount");
let donateAmount = 0;
let donateOrderNo = "";
let donateTimer = null;
function showDonateStep(el) {
  for (const s of [donateStepAmount, donateStepWechat, donateStepAlipay, donateStepSuccess]) {
    s.hidden = s !== el;
  }
  donateError.hidden = true;
}
function stopDonatePoll() {
  if (donateTimer !== null) {
    clearInterval(donateTimer);
    donateTimer = null;
  }
}
function openDonate() {
  donateAmount = 0;
  donateOrderNo = "";
  stopDonatePoll();
  showDonateStep(donateStepAmount);
  donateModal.hidden = false;
  for (const b of donateAmounts.querySelectorAll(".amount-btn")) {
    b.classList.toggle("active", b.dataset.amount === "5");
  }
  donateAmount = 5;
}
function closeDonate() {
  stopDonatePoll();
  donateModal.hidden = true;
}
function setDonateError(msg) {
  donateError.textContent = msg;
  donateError.hidden = false;
}
function setMethodLoading(on, activeMethod) {
  donateModal.querySelectorAll(".method-btn").forEach((b) => {
    if (on) {
      if (b.dataset.method === activeMethod) {
        b.dataset.orig = b.textContent ?? "";
        b.textContent = "正在下单…";
        b.classList.add("loading");
      }
      b.disabled = true;
    } else {
      if (b.dataset.orig !== void 0) {
        b.textContent = b.dataset.orig;
        delete b.dataset.orig;
      }
      b.classList.remove("loading");
      b.disabled = b.dataset.method === "alipay";
    }
  });
}
async function payDonate(method) {
  if (!donateAmount) {
    setDonateError("请先选择金额");
    return;
  }
  stopDonatePoll();
  donateError.hidden = true;
  setMethodLoading(true, method);
  try {
    const r = await window.dshAPI.donateCreateOrder(donateAmount, method);
    console.log("[donate] create-order result:", JSON.stringify(r));
    if (!r.ok) {
      setDonateError(r.error || "下单失败，请检查网络后重试");
      return;
    }
    const d = r.data;
    if (!d.orderNo) {
      setDonateError("下单失败：响应缺少订单号");
      return;
    }
    donateOrderNo = d.orderNo;
    if (method === "wechat") {
      if (!d.qrCode) {
        setDonateError("未获取到二维码，请稍后重试");
        return;
      }
      await QRCode.toCanvas(donateQr, d.qrCode, { width: 220, margin: 1, errorCorrectionLevel: "M" });
      showDonateStep(donateStepWechat);
    } else {
      if (!d.paymentUrl) {
        setDonateError("未获取到支付链接，请稍后重试");
        return;
      }
      donateAlipayAmount.textContent = `支付金额：¥${d.amount ?? donateAmount}`;
      showDonateStep(donateStepAlipay);
      await window.dshAPI.openExternal(d.paymentUrl);
    }
    startDonatePoll();
  } finally {
    setMethodLoading(false);
  }
}
function startDonatePoll() {
  donateTimer = window.setInterval(async () => {
    if (!donateOrderNo) return;
    const r = await window.dshAPI.donateCheckOrder(donateOrderNo);
    if (r.paid) {
      stopDonatePoll();
      donateSuccessAmount.textContent = `¥${donateAmount}，感谢你的支持！`;
      showDonateStep(donateStepSuccess);
    }
  }, 2500);
}
btnDonate.addEventListener("click", openDonate);
donateClose.addEventListener("click", closeDonate);
donateModal.addEventListener("click", (e) => {
  if (e.target === donateModal) closeDonate();
});
donateAmounts.addEventListener("click", (e) => {
  const btn = e.target.closest(".amount-btn");
  if (!btn) return;
  for (const b of donateAmounts.querySelectorAll(".amount-btn")) {
    b.classList.toggle("active", b === btn);
  }
  donateAmount = Number(btn.dataset.amount) || 0;
});
donateModal.querySelectorAll(".method-btn").forEach((btn) => {
  btn.addEventListener("click", () => void payDonate(btn.dataset.method));
});
btnDonateBack1.addEventListener("click", () => {
  stopDonatePoll();
  showDonateStep(donateStepAmount);
});
btnDonateBack2.addEventListener("click", () => {
  stopDonatePoll();
  showDonateStep(donateStepAmount);
});
const demoPhase = new URLSearchParams(location.search).get("demo");
const demoStatus = (phase) => {
  const base = { nodeReady: true, nodeSource: "system" };
  if (phase === "not-installed")
    return { installed: false, alive: false, ...base, installSource: "none" };
  if (phase === "installed-app")
    return { installed: true, alive: false, ...base, installSource: "app" };
  if (phase === "installed-system")
    return { installed: true, alive: false, ...base, installSource: "system" };
  if (phase === "running")
    return { installed: true, alive: true, ...base, installSource: "system" };
  return null;
};
const ds = demoPhase ? demoStatus(demoPhase) : null;
if (ds) {
  renderFacts(ds);
  if (demoPhase === "not-installed") {
    setStatus("尚未安装 DeepSeek Harness", "未检测到可用的 dsh，点击下方按钮重新检测", "idle");
    setPrimary({ label: "重新检测 DeepSeek Harness", onClick: () => void runDetection() });
    setUninstallVisible(false);
  } else if (demoPhase === "installed-app" || demoPhase === "installed-system") {
    setStatus(
      demoPhase === "installed-app" ? "已安装 DeepSeek Harness" : "检测到系统已装 DeepSeek Harness",
      demoPhase === "installed-app" ? "准备就绪，可启动服务" : "可直接启动使用（首次会从镜像源拉取官方包）",
      "idle"
    );
    setPrimary({ label: "启动 DeepSeek Harness", onClick: autoStart });
    setUninstallVisible(true);
  } else if (demoPhase === "running") {
    setStatus("DeepSeek Harness 运行中", "端口 127.0.0.1:3080（运行中）", "ok");
    setPrimary({ label: "进入 DeepSeek Harness", onClick: () => window.dshAPI.openUI() });
    setUninstallVisible(true);
  }
} else if (demoPhase === "detect") {
  detectOverlay.hidden = false;
  detectOverlay.classList.remove("fade-out");
  detectOverlay.classList.remove("has-result");
  sonarCore.classList.remove("ok", "miss");
  resultPanelMiss.hidden = true;
  detectTitle.textContent = "正在探测 DeepSeek Harness";
  detectSub.textContent = "正在扫描常见安装位置";
  void (async () => {
    await playSonarScan([
      { label: "应用托管", path: "/Library/Application Support/ClawMate dsh/dsh-runtime/node_modules/@deepseek-ai/dsh/lib/bin.js", exists: false },
      { label: "PATH 全局", path: "/usr/local/bin/dsh", exists: false },
      { label: "npm 全局", path: "/usr/local/lib/node_modules/@deepseek-ai/dsh/lib/bin.js", exists: false },
      { label: "~/.dsh 自管", path: "/Users/me/.dsh/profiles/node_modules/@deepseek-ai/dsh/lib/bin.js", exists: false }
    ]);
    await delay(400);
    detectTitle.textContent = "没有找到 dsh";
    detectSub.textContent = "已扫描 4 处，均未命中。请选择你的实际情况：";
    showResultMiss();
  })();
} else if (demoPhase === "detect-ok") {
  detectOverlay.hidden = false;
  detectOverlay.classList.remove("fade-out");
  detectOverlay.classList.remove("has-result");
  sonarCore.classList.remove("ok", "miss");
  resultPanelMiss.hidden = true;
  detectTitle.textContent = "正在探测 DeepSeek Harness";
  detectSub.textContent = "正在扫描常见安装位置";
  void (async () => {
    await playSonarScan([
      { label: "应用托管", path: "/Library/Application Support/ClawMate dsh/dsh-runtime/node_modules/@deepseek-ai/dsh/lib/bin.js", exists: false },
      { label: "PATH 全局", path: "/usr/local/bin/dsh", exists: false },
      { label: "~/.dsh 自管", path: "/Users/me/.dsh/profiles/node_modules/@deepseek-ai/dsh/lib/bin.js", exists: true }
    ]);
    await delay(400);
    sonarCore.classList.add("ok");
    detectTitle.textContent = "已找到 DeepSeek Harness · 即将进入";
    detectSub.textContent = "来源：~/.dsh 自管 · bin.js";
    await delay(900);
    closeDetectOverlay();
    setStatus("已检测到 DeepSeek Harness", "已进入控制台，可启动服务", "idle");
    setPrimary({ label: "启动 DeepSeek Harness", onClick: autoStart });
    setUninstallVisible(true);
  })();
} else {
  setStatus("正在检测环境", "正在检查 DeepSeek Harness 安装状态", "loading");
  setPrimary(null);
  void runDetection();
}
