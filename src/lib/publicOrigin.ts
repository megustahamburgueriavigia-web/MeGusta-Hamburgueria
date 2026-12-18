// The Android package uses a reserved local origin. Customer links must stay public.
export const packaged = window.location.hostname === 'appassets.androidplatform.net'
export const publicOrigin = packaged ? 'https://megusta-vigia.patientpond4.chatgpt.site' : window.location.origin
