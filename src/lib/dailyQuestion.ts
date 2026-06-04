/**
 * Compat : réexporte la banque TOD / helpers date.
 * Préfère `@/src/lib/jam/todQuestions` dans le nouveau code.
 */
export {
  TOD_QUESTIONS as MUSIC_DAILY_QUESTIONS,
  getLocalDateKey,
  getDailyQuestionForDateKey,
  getDailyQuestionIndexForDateKey,
} from "@/src/lib/jam/todQuestions";
