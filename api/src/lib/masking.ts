/**
 * Eren — Kişisel veri maskeleme (KVKK).
 *
 * İhbarlardaki telefon, isim ve IBAN bilgileri veritabanına yazılmadan önce bu
 * fonksiyonlarla maskelenir. Maskeleme geri alınamaz; ham değer hiçbir yerde saklanmaz.
 */

const MASK = "*";

/** Türk telefon numarası: 05XX XXX XX XX, +90 5XX..., 5XX... (boşluk, tire, parantez olabilir). */
const PHONE_PATTERN = /(?<![\d*])(?:\+?90[\s-]?|0)?\(?5\d{2}\)?[\s-]?\d{3}[\s-]?\d{2}[\s-]?\d{2}(?![\d*])/g;

/** TR IBAN: TR + 24 hane, 4'lü gruplar arasında boşluk olabilir. */
const IBAN_PATTERN = /\bTR\s?\d{2}(?:\s?[0-9A-Z]){22}\b/gi;

/** E-posta adresleri serbest metinde de maskelenir. */
const EMAIL_PATTERN = /\b([A-Za-z0-9._%+-])[A-Za-z0-9._%+-]*@([A-Za-z0-9.-]+\.[A-Za-z]{2,})\b/g;

function digitsOnly(value: string): string {
  return value.replace(/\D/g, "");
}

/**
 * Telefonu son 2 hanesi görünecek şekilde maskeler: "0532 123 45 67" → "05** *** ** 67".
 * Geçerli bir Türk cep numarası değilse tamamen maskelenir.
 */
export function maskPhone(phone: string): string {
  let digits = digitsOnly(phone);
  if (digits.startsWith("90") && digits.length === 12) digits = digits.slice(2);
  if (digits.length === 10 && digits.startsWith("5")) digits = `0${digits}`;
  if (digits.length !== 11 || !digits.startsWith("05")) {
    return MASK.repeat(Math.max(digits.length, 4));
  }
  return `05** *** ** ${digits.slice(-2)}`;
}

/**
 * IBAN'ı ülke kodu ve son 4 hane görünecek şekilde maskeler:
 * "TR33 0006 1005 1978 6457 8413 26" → "TR** **** **** **** **** **** 1326".
 */
export function maskIban(iban: string): string {
  const compact = iban.replace(/\s/g, "").toUpperCase();
  if (!/^TR\d{2}[0-9A-Z]{22}$/.test(compact)) {
    return MASK.repeat(Math.max(compact.length, 4));
  }
  return `TR** **** **** **** **** **** ${compact.slice(-4)}`;
}

/**
 * İsmi her kelimenin baş harfi görünecek şekilde maskeler: "Ayşe Yılmaz" → "A*** Y*****".
 * Unicode (Türkçe) harfleri doğru sayar.
 */
export function maskName(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .filter((part) => part.length > 0)
    .map((part) => {
      const letters = Array.from(part);
      return `${letters[0] ?? ""}${MASK.repeat(Math.max(letters.length - 1, 2))}`;
    })
    .join(" ");
}

/** E-postayı ilk harf ve alan adı görünecek şekilde maskeler: "ali@ornek.com" → "a***@ornek.com". */
export function maskEmail(email: string): string {
  return email.replace(EMAIL_PATTERN, (_match, first: string, domain: string) => `${first}***@${domain}`);
}

export interface MaskTextOptions {
  /** Metinde geçen ve maskelenmesi gereken bilinen isimler (ör. formdaki "gönderen adı"). */
  names?: readonly string[];
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Serbest metindeki IBAN, telefon ve e-posta adreslerini maskeler. İsimler metinden
 * güvenilir biçimde tespit edilemediği için yalnızca `options.names` ile verilenler maskelenir.
 */
export function maskSensitiveText(text: string, options: MaskTextOptions = {}): string {
  let result = text.replace(IBAN_PATTERN, (match) => maskIban(match));
  result = result.replace(PHONE_PATTERN, (match) => maskPhone(match));
  result = maskEmail(result);

  for (const name of options.names ?? []) {
    const trimmed = name.trim();
    if (trimmed.length < 2) continue;
    result = result.replace(new RegExp(escapeRegExp(trimmed), "giu"), (match) => maskName(match));
  }
  return result;
}

/** Metinde maskelenmemiş IBAN veya telefon kaldı mı? Depoya yazmadan önce son kontrol için. */
export function containsUnmaskedPii(text: string): boolean {
  IBAN_PATTERN.lastIndex = 0;
  PHONE_PATTERN.lastIndex = 0;
  const found = IBAN_PATTERN.test(text) || PHONE_PATTERN.test(text);
  IBAN_PATTERN.lastIndex = 0;
  PHONE_PATTERN.lastIndex = 0;
  return found;
}
