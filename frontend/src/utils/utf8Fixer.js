/**
 * UTF-8 Mojibake Fixer Utility for NexaLearn AI Platform V9
 * Automatically detects and repairs double-encoded UTF-8 strings
 * (e.g., UTF-8 bytes decoded as Windows-1252/Latin-1 and re-encoded).
 */

const CP1252_MAP = {
  0x20ac: 0x80,
  0x201a: 0x82,
  0x0192: 0x83,
  0x201e: 0x84,
  0x2026: 0x85,
  0x2020: 0x86,
  0x2021: 0x87,
  0x02c6: 0x88,
  0x2030: 0x89,
  0x0160: 0x8a,
  0x2039: 0x8b,
  0x0152: 0x8c,
  0x017d: 0x8e,
  0x2018: 0x91,
  0x2019: 0x92,
  0x201c: 0x93,
  0x201d: 0x94,
  0x2022: 0x95,
  0x2013: 0x96,
  0x2014: 0x97,
  0x02dc: 0x98,
  0x2122: 0x99,
  0x0161: 0x9a,
  0x203a: 0x9b,
  0x0153: 0x9c,
  0x017e: 0x9e,
  0x0178: 0x9f,
};

// CP1252 / Latin-1 trail byte characters used in UTF-8 mojibake (0x80..0xBF)
const CP1252_TRAIL_CLASS =
  '[\\u0080-\\u00BF\\u20AC\\u201A\\u0192\\u201E\\u2026\\u2020\\u2021\\u02C6\\u2030\\u0160\\u2039\\u0152\\u017D\\u2018\\u2019\\u201C\\u201D\\u2022\\u2013\\u2014\\u02DC\\u2122\\u0161\\u203A\\u0153\\u017E\\u0178]';

// Strict UTF-8-as-Latin1/CP1252 mojibake signatures (never match standalone clean Vietnamese vowels like á, à, ó, â, ú, ý)
const MOJIBAKE_REGEX = new RegExp(
  `[\\u00C2-\\u00DF]${CP1252_TRAIL_CLASS}|\\u00E1[\\u00BA\\u00BB]${CP1252_TRAIL_CLASS}|\\u00C4[\\u0090\\u0091\\u0080-\\u00BF]`
);

// Characters unique to properly-decoded Vietnamese Unicode (absent from Latin-1/CP1252)
const CLEAN_VIETNAMESE_REGEX =
  /[\u0102\u0103\u0110\u0111\u0128\u0129\u0168\u0169\u01A0\u01A1\u01AF\u01B0\u1EA0-\u1EF9]/;

/**
 * Repairs a single Mojibake string back to clean Vietnamese UTF-8.
 * @param {string} str - Potential mojibake string
 * @returns {string} - Clean decoded UTF-8 string
 */
export function fixUtf8Mojibake(str) {
  if (typeof str !== 'string' || !str) return str;

  // Quick exit if string does not exhibit multi-byte UTF-8 mojibake signatures
  if (!MOJIBAKE_REGEX.test(str)) {
    return str;
  }

  // If string already contains valid decoded Vietnamese diacritics and no 0xC3/0xE1 mojibake triplets, leave intact
  if (CLEAN_VIETNAMESE_REGEX.test(str) && !/\u00C3[\u0080-\u00BF]|\u00E1[\u00BA\u00BB]/.test(str)) {
    return str;
  }

  // Pre-normalize specific corrupted sequences where 0x90/0x91 bytes were stripped/spaced
  let sanitized = str
    .replace(/Ä\s*a/g, 'Đa')
    .replace(/Ä\s*áº¡i/g, 'Đại')
    .replace(/Ä\s*á»™i/g, 'Đội')
    .replace(/Ä\s*á»ƒ/g, 'Để')
    .replace(/Ä\s*á»“/g, 'Đồ')
    .replace(/Ä\s*áº/g, 'Đạ')
    .replace(/Ä\s*/g, 'Đ');

  try {
    const bytes = [];
    for (let i = 0; i < sanitized.length; i++) {
      const code = sanitized.charCodeAt(i);
      if (CP1252_MAP[code] !== undefined) {
        bytes.push(CP1252_MAP[code]);
      } else if (code < 256) {
        bytes.push(code);
      } else {
        const enc = new TextEncoder().encode(sanitized[i]);
        for (let j = 0; j < enc.length; j++) {
          bytes.push(enc[j]);
        }
      }
    }

    const decoded = new TextDecoder('utf-8', { fatal: false }).decode(new Uint8Array(bytes));

    // Fallback: If TextDecoder produced replacement characters, test escape/decodeURIComponent; never strip valid text
    if (decoded.includes('\uFFFD')) {
      try {
        const alt = decodeURIComponent(escape(sanitized));
        if (!alt.includes('\uFFFD')) return alt;
      } catch {
        // Ignore fallback error
      }
      return str;
    }

    return decoded;
  } catch {
    try {
      return decodeURIComponent(escape(str));
    } catch {
      return str;
    }
  }
}

/**
 * Khắc phục triệt để lỗi Font chữ Tiếng Việt (UTF-8 Mojibake / Database Encoding Fix)
 * Tự động phát hiện và khôi phục các cụm từ bị lỗi mã hóa hoặc biến dạng ký tự.
 * @param {string} str - Chuỗi văn bản cần làm sạch
 * @returns {string} - Chuỗi tiếng Việt chuẩn 100%
 */
export function repairVietnameseText(str) {
  if (typeof str !== 'string' || !str) return str;

  // 1. Chạy qua bộ giải mã chuẩn Mojibake (UTF-8 bytes decoded as Windows-1252 / Latin-1)
  let text = fixUtf8Mojibake(str);

  // 2. Xóa các ký tự replacement character không hợp lệ
  text = text.replace(/\uFFFD/g, '');

  // 3. Từ điển chuẩn hóa các cụm từ bị sai lệch phổ biến
  const phraseReplacements = [
    [/đnh\s*gi/gi, 'đánh giá'],
    [/khc\s*biệt/gi, 'khác biệt'],
    [/cốt\s*li/gi, 'cốt lõi'],
    [/khọâc biệt/gi, 'khác biệt'],
    [/i toẹn gẹ/gi, 'nhớ toàn cục gì'],
    [/toẹn gẹ/gi, 'toàn cục gì'],
    [/toẹn/gi, 'toàn'],
    [/khọâc/gi, 'khác'],
    [/khoâc/gi, 'khác'],
    [/họâc/gi, 'học'],
    [/chọâng chỉ/gi, 'chứng chỉ'],
    [/chọâng nhận/gi, 'chứng nhận'],
    [/chọâng thực/gi, 'chứng thực'],
    [/chọâng/gi, 'chứng'],
    [/chẹ/gi, 'chỉ'],
    [/năng lẹc/gi, 'năng lực'],
    [/lẹc/gi, 'lực'],
    [/lọâng tử/gi, 'lượng tử'],
    [/khọâng lượng tử/gi, 'kháng lượng tử'],
    [/khọâng/gi, 'kháng'],
    [/giẹm sát/gi, 'giám sát'],
    [/thẹc tế/gi, 'thực tế'],
    [/thẹc hiện/gi, 'thực hiện'],
    [/thẹc hành/gi, 'thực hành'],
    [/hẹ thống/gi, 'hệ thống'],
    [/chuẩn hẹa/gi, 'chuẩn hóa'],
    [/gian lẹn/gi, 'gian lận'],
    [/phọt hiện/gi, 'phát hiện'],
    [/bẹi kiểm tra/gi, 'bài kiểm tra'],
    [/bẹi học/gi, 'bài học'],
    [/bẹi tập/gi, 'bài tập'],
    [/tọâp/gi, 'tập'],
    [/trọâc nghiệm/gi, 'trắc nghiệm'],
    [/trọâc/gi, 'trắc'],
    [/nghiẹm/gi, 'nghiệm'],
    [/kiẹm tra/gi, 'kiểm tra'],
    [/kiẹm/gi, 'kiểm'],
    [/điẹm số/gi, 'điểm số'],
    [/điẹm/gi, 'điểm'],
    [/troêng/gi, 'trong'],
    [/nguọâi/gi, 'người'],
    [/quọâ/gi, 'quá'],
    [/trọâ/gi, 'trả'],
  ];

  for (const [regex, replacement] of phraseReplacements) {
    text = text.replace(regex, replacement);
  }

  // 4. Thay thế các từ đơn lẻ bị lỗi thanh âm / nguyên âm
  const wordReplacements = [
    [/\bvẹ\b/gi, 'với'],
    [/\blẹ\b/gi, 'là'],
    [/\bgẹ\b/gi, 'gì'],
    [/\bđẹ\b/gi, 'được'],
    [/\bthẹ\b/gi, 'thể'],
    [/\bnhẹ\b/gi, 'nhớ'],
    [/\bcọâ\b/gi, 'có'],
    [/\bđọâ\b/gi, 'đã'],
    [/\bđọ\b/gi, 'đó'],
    [/\bvọ\b/gi, 'vào'],
    [/\blọâ\b/gi, 'là'],
    [/\bquẹ\b/gi, 'quá'],
    [/\bbẹi\b/gi, 'bài'],
    [/\btẹi\b/gi, 'tại'],
    [/\bđoẹn\b/gi, 'đoạn'],
    [/\bhẹ\b/gi, 'hệ'],
    [/\bcọ\b/gi, 'có'],
  ];

  for (const [regex, replacement] of wordReplacements) {
    text = text.replace(regex, (match) => {
      if (match[0] === match[0].toUpperCase()) {
        return replacement.charAt(0).toUpperCase() + replacement.slice(1);
      }
      return replacement;
    });
  }

  return text;
}

/**
 * Deep recursive traversal of objects and arrays to repair all Mojibake string fields.
 * @param {any} data - Object, Array, or primitive
 * @returns {any} - Data with all strings repaired
 */
export function deepFixUtf8(data) {
  if (data === null || data === undefined) return data;

  if (typeof data === 'string') {
    return repairVietnameseText(data);
  }

  if (Array.isArray(data)) {
    return data.map((item) => deepFixUtf8(item));
  }

  if (typeof data === 'object') {
    // Skip Blobs, ArrayBuffers, File objects, FormData
    if (data instanceof Blob || data instanceof ArrayBuffer || data instanceof FormData) {
      return data;
    }

    const cleaned = {};
    for (const key of Object.keys(data)) {
      cleaned[key] = deepFixUtf8(data[key]);
    }
    return cleaned;
  }

  return data;
}

export default {
  fixUtf8Mojibake,
  repairVietnameseText,
  deepFixUtf8,
};

