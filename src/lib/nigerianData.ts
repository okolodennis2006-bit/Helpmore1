export const NIGERIAN_STATES = [
  'Abia',
  'Adamawa',
  'Akwa Ibom',
  'Anambra',
  'Bauchi',
  'Bayelsa',
  'Benue',
  'Borno',
  'Cross River',
  'Delta',
  'Ebonyi',
  'Edo',
  'Ekiti',
  'Enugu',
  'FCT Abuja',
  'Gombe',
  'Imo',
  'Jigawa',
  'Kaduna',
  'Kano',
  'Katsina',
  'Kebbi',
  'Kogi',
  'Kwara',
  'Lagos',
  'Nasarawa',
  'Niger',
  'Ogun',
  'Ondo',
  'Osun',
  'Oyo',
  'Plateau',
  'Rivers',
  'Sokoto',
  'Taraba',
  'Yobe',
  'Zamfara',
] as const;

export const ACADEMIC_LEVELS = [
  '100 Level',
  '200 Level',
  '300 Level',
  '400 Level',
  '500 Level',
  '600 Level',
  'ND 1',
  'ND 2',
  'HND 1',
  'HND 2',
  'NCE 1',
  'NCE 2',
  'NCE 3',
  'Postgraduate',
] as const;

export const SUPPORT_CHOICES = ['Laptop', '₦175,000 Grant'] as const;
export type SupportChoice = (typeof SUPPORT_CHOICES)[number];

export const NIGERIAN_INSTITUTIONS_SAMPLE = [
  'University of Lagos (UNILAG)',
  'University of Ibadan (UI)',
  'Obafemi Awolowo University (OAU)',
  'University of Nigeria, Nsukka (UNN)',
  'Ahmadu Bello University (ABU)',
  'University of Benin (UNIBEN)',
  'University of Ilorin (UNILORIN)',
  'Federal University of Technology, Akure (FUTA)',
  'Federal University of Technology, Minna (FUTMINNA)',
  'Federal University of Technology, Owerri (FUTO)',
  'Lagos State University (LASU)',
  'Covenant University',
  'Babcock University',
  'Bayero University Kano (BUK)',
  'University of Port Harcourt (UNIPORT)',
  'Nnamdi Azikiwe University (UNIZIK)',
  'University of Abuja (UNIABUJA)',
  'University of Calabar (UNICAL)',
  'University of Jos (UNIJOS)',
  'University of Maiduguri (UNIMAID)',
  'University of Uyo (UNIUYO)',
  'Rivers State University (RSU)',
  'Ladoke Akintola University of Technology (LAUTECH)',
  'Olabisi Onabanjo University (OOU)',
  'Federal University of Agriculture, Abeokuta (FUNAAB)',
  'Yaba College of Technology (YABATECH)',
  'The Polytechnic, Ibadan',
  'Auchi Polytechnic',
  'Federal Polytechnic, Nekede',
  'Kaduna Polytechnic',
  'Federal College of Education (Technical), Akoka',
  'Adeyemi Federal University of Education',
] as const;

/**
 * Normalizes Nigerian phone numbers (080..., 23480..., +23480...) to E.164 (+234...).
 * Returns null if not a valid Nigerian mobile number.
 */
export function normalizeNigerianPhone(raw: string): string | null {
  const cleaned = raw.replace(/[\s\-().]/g, '');
  let national = '';

  if (cleaned.startsWith('+234')) {
    national = cleaned.slice(4);
  } else if (cleaned.startsWith('234')) {
    national = cleaned.slice(3);
  } else if (cleaned.startsWith('0')) {
    national = cleaned.slice(1);
  } else {
    return null;
  }

  if (!/^[789][01]\d{8}$/.test(national)) {
    return null;
  }

  return `+234${national}`;
}

export function isValidUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value
  );
}

export function generateBrowserApplicationRef(): string {
  const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  let code = '';
  for (let i = 0; i < 8; i++) {
    code += alphabet[bytes[i] % alphabet.length];
  }
  return `HMG-2026-${code}`;
}
