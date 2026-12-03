export const onboarding = {
  //welcome screen
  welcomeTitle: '¿Y si nos pillamos\nhoy?',
  welcomeSignUp: 'Crear cuenta',
  welcomeSignIn: 'Ya tengo cuenta',

  //ingresa tu numero screen
  signInTitle: '¿Cuál es tu número?',
  signInSubtitle: 'Te mandaremos un código de 6 digitos para confirmar que realmente eres tu.',
  signInPlaceholder: '+57 300 000 0000',
  signInButton: 'Enviar codigo',
  signInButtonLoading: 'Enviando...',
  signInPhoneTooShort: 'Ingresa un número válido.',
  otpIncomplete: 'Ingresa el código completo',
  authErrors: {
    otpExpired: 'El código venció o no es correcto. Pide uno nuevo.',
    tooManyRequests: 'Muchos intentos seguidos. Espera un momento y vuelve a intentar.',
    smsFailed: 'No pudimos enviar el SMS. Revisa el número e intenta de nuevo.',
    invalidPhone: 'Ese número no parece válido. Revísalo e intenta de nuevo.',
    generic: 'Algo salió mal. Intenta de nuevo.',
  },

  // OTP screen
  verifyTitle: 'Revisa tus mensajes',
  verifySubtitle: 'Codigo enviado a ',
  verifyExplanation: 'Introduce el código para confirmar tu cuenta y armar parche.',
  verifyButton: 'Verificar',
  verifyButtonLoading: 'Verificando',
  verifyResendCode: 'Reenviar código',
  verifyResendIn: 'Reenviar en',

  // name screen
  nameTitle: '¿Cómo\nte llaman?',
  nameSubtitle: 'Usa el nombre con el que te conocen. Así te verán en los planes.',
  namePlaceholder: 'Tu nombre o apodo',
  nameButton: 'Continuar',
  nameButtonLoading: 'Guardando...',
  nameError: 'Algo salió mal.',

  // consent checkbox (sign-in + accept-terms screens)
  consentPrefix: 'Acepto los ',
  consentTermsLink: 'Términos y Condiciones',
  consentMiddle: ' y la ',
  consentPrivacyLink: 'Política de Privacidad',
  consentSuffix: ', y autorizo el tratamiento de mis datos personales.',

  // accept-terms screen (existing users / new terms version)
  acceptTermsTitle: 'Un último\npaso',
  acceptTermsSubtitle:
    'Para seguir creando planes necesitamos que aceptes nuestros términos y cómo cuidamos tus datos.',
  acceptTermsButton: 'Continuar',
  acceptTermsLogout: 'Cerrar sesión',
  acceptTermsError: 'No pudimos guardar tu aceptación. Intenta de nuevo.',
}
