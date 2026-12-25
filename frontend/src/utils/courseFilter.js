/**
 * =========================================================================
 * CENTRALIZED COURSE FILTER & SEARCH UTILITY (NexaLearn V9)
 * Multi-Language (vi, en, jp) Aware, Multi-Field & Smart Fallback
 * =========================================================================
 */

/**
 * Chuẩn hóa chuỗi tìm kiếm không phân biệt chữ hoa/thường (Case-insensitive)
 * và tự động loại bỏ dấu tiếng Việt để người dùng gõ có/không dấu đều khớp.
 */
export const normalizeSearchText = (str) => {
  if (!str) return '';
  return String(str)
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd');
};

/**
 * Lấy chuỗi theo ngôn ngữ chỉ định từ trường string hoặc object { vi, en, jp }
 */
export const getFieldText = (val, lang = 'vi') => {
  if (!val) return '';
  if (typeof val === 'string') return val;
  if (typeof val === 'object') {
    const normLang = lang === 'ja' ? 'jp' : (lang || 'vi');
    return val[normLang] || val.vi || val.en || val.jp || Object.values(val)[0] || '';
  }
  return String(val);
};

/**
 * Lấy tất cả biến thể ngôn ngữ của một trường để tìm kiếm đa ngôn ngữ
 */
export const getAllFieldVariants = (val) => {
  if (!val) return '';
  if (typeof val === 'string') return val;
  if (typeof val === 'object') {
    return Object.values(val).filter((v) => typeof v === 'string').join(' ');
  }
  return String(val);
};

/**
 * Kiểm tra xem category có phải là 'Tất Cả' / 'ALL' / 'すべて' hay không.
 */
export const isAllCategory = (cat) => {
  if (!cat) return true;
  const c = cat.trim().toLowerCase();
  const cNorm = normalizeSearchText(cat);
  return (
    c === 'all' ||
    c === 'tat ca' ||
    c === 'tất cả' ||
    cNorm === 'tat ca' ||
    c === 'すべて' ||
    c === 'all categories'
  );
};

/**
 * Sắp xếp danh sách khóa học theo tiêu chí
 */
export const sortCoursesList = (list, sortBy = 'popular') => {
  if (!Array.isArray(list)) return [];
  const sorted = [...list];
  switch (sortBy) {
    case 'rating':
      return sorted.sort((a, b) => (b.rating || 0) - (a.rating || 0));
    case 'duration':
      return sorted.sort((a, b) => (b.duration_hours || 0) - (a.duration_hours || 0));
    case 'newest':
      return sorted.sort((a, b) => {
        const timeA = a.createdAt ? new Date(a.createdAt).getTime() : (Number(a.numeric_id || a.id) || 0);
        const timeB = b.createdAt ? new Date(b.createdAt).getTime() : (Number(b.numeric_id || b.id) || 0);
        return timeB - timeA;
      });
    case 'popular':
    default:
      return sorted.sort((a, b) => (b.enrollment_count || 0) - (a.enrollment_count || 0));
  }
};

/**
 * Hàm lọc danh sách khóa học chuẩn hóa trung tâm (Single Source of Truth)
 * @param {Array} courses Danh sách khóa học nguồn
 * @param {string} searchQuery Từ khóa tìm kiếm từ Header hoặc Store
 * @param {string} category Danh mục được chọn
 * @param {string} sortBy Tiêu chí sắp xếp ('popular' | 'rating' | 'duration' | 'newest')
 * @param {string} lang Ngôn ngữ hiện tại ('vi' | 'en' | 'jp' | 'ja')
 * @returns {Object} { filteredCourses, isFallback, fallbackReason, exactCount }
 */
export const getFilteredCourses = (
  courses = [],
  searchQuery = '',
  category = 'Tất Cả',
  sortBy = 'popular',
  lang = 'vi'
) => {
  const pool = Array.isArray(courses) && courses.length > 0 ? courses : [];

  const query = (searchQuery || '').trim().toLowerCase();
  const queryNorm = normalizeSearchText(searchQuery);

  const selCat = (category || '').trim().toLowerCase();
  const selCatNorm = normalizeSearchText(category);
  const matchAllCat = isAllCategory(category);

  // 1. TÌM KIẾM CHÍNH XÁC (EXACT MATCH - MULTI-FIELD & CASE-INSENSITIVE)
  const exactMatches = pool.filter((course) => {
    if (!course) return false;

    // A. Khớp Category chính xác (tránh lỗi includes('') khớp nhầm mọi khóa học)
    const catVariants = getAllFieldVariants(course.category);
    const catLocal = getFieldText(course.category, lang);
    const courseCat = catLocal.trim().toLowerCase();
    const courseCatNorm = normalizeSearchText(catLocal);
    const allCatNorm = normalizeSearchText(catVariants);

    const matchCategory =
      matchAllCat ||
      (Boolean(courseCatNorm) &&
        Boolean(selCatNorm) &&
        (courseCat === selCat ||
          courseCatNorm === selCatNorm ||
          allCatNorm === selCatNorm));

    if (!query && !queryNorm) {
      return matchCategory;
    }

    // B. Khớp Query đa trường & đa ngôn ngữ
    const titleAll = getAllFieldVariants(course.title);
    const descAll = getAllFieldVariants(course.description);
    const titleNorm = normalizeSearchText(titleAll);
    const descNorm = normalizeSearchText(descAll);
    const instName = (course.instructor?.name || course.instructor_name || '').toLowerCase();
    const instNorm = normalizeSearchText(course.instructor?.name || course.instructor_name);
    const tagsList = Array.isArray(course.tags) ? course.tags.join(' ') : '';
    const tagsNorm = normalizeSearchText(tagsList);
    const badgeAll = getAllFieldVariants(course.badge);
    const badgeNorm = normalizeSearchText(badgeAll);

    const matchQuery =
      titleNorm.includes(queryNorm) ||
      descNorm.includes(queryNorm) ||
      allCatNorm.includes(queryNorm) ||
      instNorm.includes(queryNorm) ||
      tagsNorm.includes(queryNorm) ||
      badgeNorm.includes(queryNorm);

    // Hỗ trợ multi-token search
    const tokens = queryNorm.split(/\s+/).filter((t) => t.length >= 2);
    const allTokensMatch =
      tokens.length > 1 &&
      tokens.every(
        (tok) =>
          titleNorm.includes(tok) ||
          descNorm.includes(tok) ||
          allCatNorm.includes(tok) ||
          instNorm.includes(tok) ||
          tagsNorm.includes(tok)
      );

    return matchCategory && (matchQuery || allTokensMatch);
  });

  if (exactMatches.length > 0) {
    return {
      filteredCourses: sortCoursesList(exactMatches, sortBy),
      isFallback: false,
      fallbackReason: '',
      exactCount: exactMatches.length,
    };
  }

  return {
    filteredCourses: [],
    isFallback: false,
    fallbackReason: '',
    exactCount: 0,
  };
};

export default getFilteredCourses;
