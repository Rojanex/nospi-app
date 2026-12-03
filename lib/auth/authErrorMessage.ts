import { strings } from '@/constants/strings'
import type { AuthError } from '@supabase/supabase-js'

/** Supabase's error text is English; map its stable error code to our copy. */
export function authErrorMessage(error: AuthError): string {
  const copy = strings.onboarding.authErrors
  switch (error.code) {
    case 'otp_expired':
      return copy.otpExpired
    case 'over_sms_send_rate_limit':
    case 'over_request_rate_limit':
      return copy.tooManyRequests
    case 'sms_send_failed':
      return copy.smsFailed
    case 'validation_failed':
      return copy.invalidPhone
    default:
      return copy.generic
  }
}
