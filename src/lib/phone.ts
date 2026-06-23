export function normalizePhone(phone: string): string {
  if (!phone) return ''
  let digits = phone.replace(/\D/g, '')
  if (!digits) return ''
  if (digits.startsWith('00')) digits = digits.slice(2)
  if (digits.startsWith('965') && digits.length >= 7) {
    digits = digits.slice(3)
  }
  return digits
}
