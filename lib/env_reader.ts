/**
 * App public config from EXPO_PUBLIC_* vars. In Expo they are inlined at bundle time —
 * use different .env / EAS env per build profile to change values for each release.
 *
 * Every value must be read as `process.env.EXPO_PUBLIC_X` (never `process.env[name]`),
 * otherwise it is empty in release builds. Parsing lives in `@/lib/utils/env`.
 */
import { readEnvInt, readEnvString } from '@/lib/utils/env'

export const SUPABASE_URL = readEnvString(
  'EXPO_PUBLIC_SUPABASE_URL',
  process.env.EXPO_PUBLIC_SUPABASE_URL,
  '',
)
export const SUPABASE_ANON_KEY = readEnvString(
  'EXPO_PUBLIC_SUPABASE_ANON_KEY',
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
  '',
)

// Auth flow env_vars needed
export const RESEND_COUNTDOWN_IN_SECONDS = readEnvInt(
  'EXPO_PUBLIC_RESEND_SECONDS',
  process.env.EXPO_PUBLIC_RESEND_SECONDS,
  60 + 30, //(default 1:30)
)
export const OTP_LENGTH = readEnvInt(
  'EXPO_PUBLIC_OTP_LENGTH',
  process.env.EXPO_PUBLIC_OTP_LENGTH,
  6,
)
export const SIGN_IN_PHONE_MIN_DIGITS = readEnvInt(
  'EXPO_PUBLIC_SIGN_IN_PHONE_MIN_DIGITS',
  process.env.EXPO_PUBLIC_SIGN_IN_PHONE_MIN_DIGITS,
  4,
)

// New plan sheet
export const NEW_PLAN_TITLE_MAX = readEnvInt(
  'EXPO_PUBLIC_NEW_PLAN_TITLE_MAX',
  process.env.EXPO_PUBLIC_NEW_PLAN_TITLE_MAX,
  80,
)
export const NEW_PLAN_DESCRIPTION_MAX = readEnvInt(
  'EXPO_PUBLIC_NEW_PLAN_DESCRIPTION_MAX',
  process.env.EXPO_PUBLIC_NEW_PLAN_DESCRIPTION_MAX,
  300,
)
export const NEW_PLAN_MAX_SPOTS = readEnvInt(
  'EXPO_PUBLIC_NEW_PLAN_MAX_SPOTS',
  process.env.EXPO_PUBLIC_NEW_PLAN_MAX_SPOTS,
  6,
)

// Google Places
export const GOOGLE_PLACES_KEY = readEnvString(
  'EXPO_PUBLIC_GOOGLE_PLACES_KEY',
  process.env.EXPO_PUBLIC_GOOGLE_PLACES_KEY,
  '',
)

// Profile
export const FOUNDER_TYPEFORM_URL = readEnvString(
  'EXPO_PUBLIC_FOUNDER_TYPEFORM_URL',
  process.env.EXPO_PUBLIC_FOUNDER_TYPEFORM_URL,
  'https://form.typeform.com/to/PLACEHOLDER',
)

// Instagram on profiles (NOS-92). The handle is typed by the user and not verified.
// INSTAGRAM_HANDLE_MAX must match the profiles_instagram_handle_check constraint in the database.
export const INSTAGRAM_PROFILE_BASE_URL = readEnvString(
  'EXPO_PUBLIC_INSTAGRAM_PROFILE_BASE_URL',
  process.env.EXPO_PUBLIC_INSTAGRAM_PROFILE_BASE_URL,
  'https://instagram.com/',
)
export const INSTAGRAM_HANDLE_MAX = 30

// Legal pages linked from the signup consent checkbox and the accept-terms screen.
// Published on nospi.club (version 2026-10-30); source text lives in nospi-astro/src/legal/.
export const TERMS_URL = readEnvString(
  'EXPO_PUBLIC_TERMS_URL',
  process.env.EXPO_PUBLIC_TERMS_URL,
  'https://nospi.club/terminos',
)
export const PRIVACY_URL = readEnvString(
  'EXPO_PUBLIC_PRIVACY_URL',
  process.env.EXPO_PUBLIC_PRIVACY_URL,
  'https://nospi.club/privacidad',
)

// Support inbox, linked from settings (name/phone changes, help).
export const SUPPORT_EMAIL = readEnvString(
  'EXPO_PUBLIC_SUPPORT_EMAIL',
  process.env.EXPO_PUBLIC_SUPPORT_EMAIL,
  'soporte@nospi.club',
)

// Chat performance
export const CHAT_LIST_CACHE_TTL_MS = readEnvInt(
  'EXPO_PUBLIC_CHAT_LIST_CACHE_TTL_MS',
  process.env.EXPO_PUBLIC_CHAT_LIST_CACHE_TTL_MS,
  60_000,
)
export const MESSAGES_CACHE_TTL_MS = readEnvInt(
  'EXPO_PUBLIC_MESSAGES_CACHE_TTL_MS',
  process.env.EXPO_PUBLIC_MESSAGES_CACHE_TTL_MS,
  30_000,
)
export const MESSAGES_PAGE_SIZE = readEnvInt(
  'EXPO_PUBLIC_MESSAGES_PAGE_SIZE',
  process.env.EXPO_PUBLIC_MESSAGES_PAGE_SIZE,
  70,
)

// Profile photo (NOS-31). Resized on the phone before upload; the bucket rejects files over 1 MB,
// so keep these well below that (512px at 80% is roughly 50–150 KB).
// The bucket name must also match bucket + policies
// and AVATARS_BUCKET in supabase/functions/delete-account/index.ts.
export const AVATARS_BUCKET = readEnvString(
  'EXPO_PUBLIC_AVATARS_BUCKET',
  process.env.EXPO_PUBLIC_AVATARS_BUCKET,
  'avatars',
)
export const AVATAR_SIZE_PX = readEnvInt(
  'EXPO_PUBLIC_AVATAR_SIZE_PX',
  process.env.EXPO_PUBLIC_AVATAR_SIZE_PX,
  512,
)
export const AVATAR_JPEG_QUALITY_PERCENT = readEnvInt(
  'EXPO_PUBLIC_AVATAR_JPEG_QUALITY_PERCENT',
  process.env.EXPO_PUBLIC_AVATAR_JPEG_QUALITY_PERCENT,
  80,
)

// Plan card peeks (NOS-99). Hold time before a long press opens the detail or chat peek,
// and how many of the latest messages the held detail shows inline.
export const PLAN_PEEK_HOLD_MS = readEnvInt(
  'EXPO_PUBLIC_PLAN_PEEK_HOLD_MS',
  process.env.EXPO_PUBLIC_PLAN_PEEK_HOLD_MS,
  350,
)
export const HELD_DETAIL_CHAT_MESSAGES = readEnvInt(
  'EXPO_PUBLIC_HELD_DETAIL_CHAT_MESSAGES',
  process.env.EXPO_PUBLIC_HELD_DETAIL_CHAT_MESSAGES,
  3,
)

// Join requests (NOS-64). How long floating notices stay, how long "deshacer" is offered after
// declining a request, and how long the first-time chat heads-up stays.
export const NOTICE_DURATION_MS = readEnvInt(
  'EXPO_PUBLIC_NOTICE_DURATION_MS',
  process.env.EXPO_PUBLIC_NOTICE_DURATION_MS,
  4000,
)
export const DECLINE_UNDO_MS = readEnvInt(
  'EXPO_PUBLIC_DECLINE_UNDO_MS',
  process.env.EXPO_PUBLIC_DECLINE_UNDO_MS,
  8000,
)
export const CHAT_HEADS_UP_MS = readEnvInt(
  'EXPO_PUBLIC_CHAT_HEADS_UP_MS',
  process.env.EXPO_PUBLIC_CHAT_HEADS_UP_MS,
  6000,
)
