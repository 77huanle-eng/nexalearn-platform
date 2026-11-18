import React, { useMemo, useContext } from 'react';
import { I18nContext } from './context';
import { useAppStore } from '../store/useAppStore';
import { translations } from './translations';
import {
  getLocalizedText,
  localize,
  normalizeCourse,
  normalizeCourses,
  normalizeProblem,
  normalizeProblems,
} from './localize';

export {
  I18nContext,
  getLocalizedText,
  localize,
  normalizeCourse,
  normalizeCourses,
  normalizeProblem,
  normalizeProblems,
};

export const I18nProvider = ({ children }) => {
  const currentLanguage = useAppStore((state) => state.currentLanguage) || 'vi';
  const setLanguage = useAppStore((state) => state.setLanguage);

  const normalizedLang = currentLanguage === 'ja' ? 'jp' : currentLanguage;
  const currentTranslations = useMemo(
    () => translations[normalizedLang] || translations.vi,
    [normalizedLang]
  );

  const t = useMemo(() => {
    return (keyOrObj, fallback = '') => {
      if (!keyOrObj) return fallback;
      if (typeof keyOrObj === 'object') {
        return getLocalizedText(keyOrObj, currentLanguage, fallback);
      }
      return (
        currentTranslations[keyOrObj] ||
        translations.vi[keyOrObj] ||
        translations.en[keyOrObj] ||
        fallback ||
        keyOrObj
      );
    };
  }, [currentTranslations, currentLanguage]);

  const value = useMemo(
    () => ({
      language: currentLanguage,
      currentLanguage,
      setLanguage,
      t,
      translations: currentTranslations,
      localize: (field, fallback = '') => getLocalizedText(field, currentLanguage, fallback),
      getLocalizedText: (field, fallback = '') => getLocalizedText(field, currentLanguage, fallback),
      normalizeCourse: (course) => normalizeCourse(course, currentLanguage),
      normalizeCourses: (courses) => normalizeCourses(courses, currentLanguage),
      normalizeProblem: (problem) => normalizeProblem(problem, currentLanguage),
      normalizeProblems: (problems) => normalizeProblems(problems, currentLanguage),
    }),
    [currentLanguage, setLanguage, t, currentTranslations]
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
};

export const useTranslation = () => {
  const context = useContext(I18nContext);
  const currentLanguage = useAppStore((state) => state.currentLanguage) || 'vi';
  const setLanguage = useAppStore((state) => state.setLanguage);

  if (context && context.t) {
    return context;
  }

  // Safe direct fallback to store state
  const normalizedLang = currentLanguage === 'ja' ? 'jp' : currentLanguage;
  const dict = translations[normalizedLang] || translations.vi;

  const t = (keyOrObj, fallback = '') => {
    if (!keyOrObj) return fallback;
    if (typeof keyOrObj === 'object') {
      return getLocalizedText(keyOrObj, currentLanguage, fallback);
    }
    return (
      dict[keyOrObj] ||
      translations.vi[keyOrObj] ||
      translations.en[keyOrObj] ||
      fallback ||
      keyOrObj
    );
  };

  return {
    language: currentLanguage,
    currentLanguage,
    setLanguage,
    t,
    translations: dict,
    localize: (field, fallback = '') => getLocalizedText(field, currentLanguage, fallback),
    getLocalizedText: (field, fallback = '') => getLocalizedText(field, currentLanguage, fallback),
    normalizeCourse: (course) => normalizeCourse(course, currentLanguage),
    normalizeCourses: (courses) => normalizeCourses(courses, currentLanguage),
    normalizeProblem: (problem) => normalizeProblem(problem, currentLanguage),
    normalizeProblems: (problems) => normalizeProblems(problems, currentLanguage),
  };
};

export default useTranslation;
