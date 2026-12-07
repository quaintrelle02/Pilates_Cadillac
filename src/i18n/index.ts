import { enTranslations } from './en';
import { idTranslations, type TranslationDict } from './id';

export type { TranslationDict };
export type LanguageCode = 'id' | 'en';

const DICTS: Record<LanguageCode, TranslationDict> = {
  id: idTranslations,
  en: enTranslations,
};

export function getTranslations(lang: LanguageCode): TranslationDict {
  return DICTS[lang] ?? idTranslations;
}
