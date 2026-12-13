// The /weather command: how its arguments are read and what it says back.
// Pure, so it is unit tested; register.tsx keeps the side effects.

/** What the user asked of /weather. */
export type WeatherCommand = { kind: 'status' } | { kind: 'sound'; choice: 'on' | 'off' } | { kind: 'usage' }

/** The reply to anything /weather does not understand. */
export const USAGE = 'Usage: /weather, /weather sound on, /weather sound off.'

/** The reply to a status request when the weather cannot be read. */
export const READ_FAILED = 'The weather could not be read just now. Try /weather again in a moment.'

/** Reads /weather's arguments: none is a status request, exactly `sound on|off` sets the sound, anything else is usage. */
export function parseWeather(args: string): WeatherCommand {
  const words = args.trim().toLowerCase().split(/\s+/).filter(Boolean)

  if (words.length === 0) {
    return { kind: 'status' }
  }

  const choice = words[1]

  if (words[0] === 'sound' && words.length === 2 && (choice === 'on' || choice === 'off')) {
    return { kind: 'sound', choice }
  }

  return { kind: 'usage' }
}

/** The reply when the sound choice could not be stored. */
export function notSavedReply(choice: 'on' | 'off'): string {
  return `Weather sound could not be saved, so it stays as it was. Try /weather sound ${choice} again.`
}

/** The reply when the choice was saved but the weather could not be read, so no theme was sent yet. */
export function savedForNextReply(choice: 'on' | 'off'): string {
  return `Weather sound is ${choice}. It takes effect with the next reading.`
}

/** The reply after a saved sound choice; `isApplied` is whether the theme took it (undefined: the send failed); `hasApp` is whether a surface other than the terminal is attached. */
export function soundReply(choice: 'on' | 'off', isApplied: boolean | undefined, hasApp = true): string {
  if (choice === 'off') {
    return isApplied === undefined
      ? 'Weather sound is off from now on, but this build did not take the change yet, so the sound already playing may continue.'
      : 'Weather sound is off. Cues and ambience are silent.'
  }

  if (isApplied && !hasApp) {
    return 'Weather sound is on. It plays in the Claude desktop app; the terminal has no sound.'
  }

  return isApplied
    ? 'Weather sound is on. Press the speaker to hear it.'
    : 'Weather sound is on, but this build did not take it, so the theme stays silent.'
}
