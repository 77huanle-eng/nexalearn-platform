/**
 * =========================================================================
 * I18N CONTENT RESOLVER & NORMALIZER (NexaLearn V9)
 * Handles both multilingual objects { vi, en, jp/ja } and plain strings.
 * =========================================================================
 */

/**
 * Resolves a field that might be a multilingual object or a plain string
 * @param {string|object} field Value to localize
 * @param {string} [lang='vi'] Target language code (vi, en, jp, ja)
 * @param {string} [fallback=''] Fallback text if resolution fails
 * @returns {string}
 */
export const getLocalizedText = (field, lang = 'vi', fallback = '') => {
  if (field === null || field === undefined) return fallback;
  if (typeof field === 'string') return field;
  if (typeof field === 'number') return String(field);

  if (typeof field === 'object') {
    const normLang = lang === 'ja' ? 'jp' : (lang || 'vi');
    return (
      field[normLang] ||
      field.vi ||
      field.en ||
      field.jp ||
      field.ja ||
      Object.values(field)[0] ||
      fallback
    );
  }

  return fallback;
};

export const localize = getLocalizedText;

/**
 * Normalizes a course object into active language strings so React JSX never throws
 * 'Objects are not valid as a React child'
 * @param {object} course
 * @param {string} [lang='vi']
 * @returns {object}
 */
export const normalizeCourse = (course, lang = 'vi') => {
  if (!course || typeof course !== 'object') return course;

  const resolvedTitle = getLocalizedText(course.title, lang, 'Khóa Học NexaLearn');
  const resolvedCategory = getLocalizedText(course.category, lang, 'Công Nghệ');
  const resolvedDescription = getLocalizedText(course.description, lang, '');
  const resolvedLevel = getLocalizedText(course.level, lang, 'Mọi cấp độ');

  // Next lesson normalization
  let nextLesson = course.nextLesson;
  if (nextLesson && typeof nextLesson === 'object') {
    nextLesson = {
      ...nextLesson,
      title: getLocalizedText(nextLesson.title, lang, 'Bài học tiếp theo'),
    };
  }

  // Modules normalization
  const modules = Array.isArray(course.modules)
    ? course.modules.map((m) => ({
        ...m,
        title: getLocalizedText(m.title, lang, 'Mô-đun học phần'),
        lessons: Array.isArray(m.lessons)
          ? m.lessons.map((l) => ({
              ...l,
              title: getLocalizedText(l.title, lang, 'Bài giảng'),
            }))
          : [],
      }))
    : [];

  // Flat lessons normalization
  const lessons = Array.isArray(course.lessons)
    ? course.lessons.map((l) => ({
        ...l,
        title: getLocalizedText(l.title, lang, 'Bài giảng'),
      }))
    : [];

  return {
    ...course,
    title: resolvedTitle,
    category: resolvedCategory,
    description: resolvedDescription,
    level: resolvedLevel,
    nextLesson,
    modules,
    lessons: lessons.length > 0 ? lessons : modules.flatMap((m) => m.lessons || []),
    _rawTitle: course.title,
    _rawCategory: course.category,
    _rawDescription: course.description,
  };
};

/**
 * Normalizes an array of courses
 * @param {Array} courses
 * @param {string} [lang='vi']
 * @returns {Array}
 */
export const normalizeCourses = (courses, lang = 'vi') => {
  if (!Array.isArray(courses)) return [];
  return courses.map((c) => normalizeCourse(c, lang));
};

/**
 * Normalizes an algorithm contest problem object to current language strings
 * @param {object} problem
 * @param {string} [lang='vi']
 * @returns {object}
 */
export const normalizeProblem = (problem, lang = 'vi') => {
  if (!problem || typeof problem !== 'object') return problem;

  return {
    ...problem,
    title: getLocalizedText(problem.title, lang, 'Bài tập thuật toán'),
    category: getLocalizedText(problem.category, lang, 'LẬP TRÌNH THUẬT TOÁN'),
    difficulty: getLocalizedText(problem.difficulty, lang, 'Trung bình'),
    description: getLocalizedText(problem.description, lang, ''),
    inputFormat: getLocalizedText(problem.inputFormat, lang, ''),
    outputFormat: getLocalizedText(problem.outputFormat, lang, ''),
    explanation: getLocalizedText(problem.explanation, lang, ''),
    _rawTitle: problem.title,
    _rawDescription: problem.description,
  };
};

/**
 * Normalizes an array of contest problems
 * @param {Array} problems
 * @param {string} [lang='vi']
 * @returns {Array}
 */
export const normalizeProblems = (problems, lang = 'vi') => {
  if (!Array.isArray(problems)) return [];
  return problems.map((p) => normalizeProblem(p, lang));
};

export default {
  getLocalizedText,
  localize,
  normalizeCourse,
  normalizeCourses,
  normalizeProblem,
  normalizeProblems,
};
