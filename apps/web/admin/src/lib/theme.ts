/** localStorage key for the admin's Day / Night choice ("day" is the default). */
export const THEME_KEY = "hk-admin-theme"

/** Runs before first paint (inline in <head>) so Night does not flash as Day. */
export const THEME_INIT_SCRIPT = `try{if(localStorage.getItem(${JSON.stringify(THEME_KEY)})==="night")document.documentElement.classList.add("dark")}catch(e){}`
