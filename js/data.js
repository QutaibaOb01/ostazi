// الصفوف والمواد حسب مناهج المركز الوطني لتطوير المناهج. الإدارة بتقدر تعدّل الوحدات والدروس من لوحتها.
export const GRADES = [
  { n: 1, name: 'الصف الأول' }, { n: 2, name: 'الصف الثاني' }, { n: 3, name: 'الصف الثالث' },
  { n: 4, name: 'الصف الرابع' }, { n: 5, name: 'الصف الخامس' }, { n: 6, name: 'الصف السادس' },
  { n: 7, name: 'الصف السابع' }, { n: 8, name: 'الصف الثامن' }, { n: 9, name: 'الصف التاسع' },
  { n: 10, name: 'الصف العاشر' }, { n: 11, name: 'الصف الحادي عشر (توجيهي سنة أولى)' }, { n: 12, name: 'الصف الثاني عشر (توجيهي سنة ثانية)' }
];

// id ثابت لكل مادة، والاسم والأيقونة واللون
export const SUBJ = {
  ar: { n: 'اللغة العربية', i: 'ض', c: '#F3F0E6' },
  en: { n: 'اللغة الإنجليزية', i: 'En', c: '#A9D8EC' },
  math: { n: 'الرياضيات', i: '∑', c: '#F2D16B' },
  sci: { n: 'العلوم', i: '⚗', c: '#B8E6A8' },
  isl: { n: 'التربية الإسلامية', i: '☾', c: '#F3F0E6' },
  soc: { n: 'الدراسات الاجتماعية', i: '◍', c: '#F4A7B9' },
  hist: { n: 'التاريخ', i: '⌛', c: '#F4A7B9' },
  geo: { n: 'الجغرافيا', i: '◍', c: '#A9D8EC' },
  civ: { n: 'التربية الوطنية والمدنية', i: '★', c: '#F2D16B' },
  phy: { n: 'الفيزياء', i: 'F', c: '#A9D8EC' },
  chem: { n: 'الكيمياء', i: 'H₂O', c: '#B8E6A8' },
  bio: { n: 'الأحياء', i: '❀', c: '#B8E6A8' },
  earth: { n: 'علوم الأرض والبيئة', i: '⛰', c: '#F2D16B' },
  cs: { n: 'الحاسوب', i: '</>', c: '#A9D8EC' },
  jhist: { n: 'تاريخ الأردن', i: '⌛', c: '#F4A7B9' },
  fin: { n: 'الثقافة المالية', i: 'JD', c: '#F2D16B' },
  fr: { n: 'اللغة الفرنسية', i: 'Fr', c: '#A9D8EC' }
};

const PRIMARY = ['ar', 'math', 'sci', 'en', 'isl', 'soc'];
const MIDDLE = ['ar', 'math', 'sci', 'en', 'isl', 'hist', 'geo', 'civ', 'cs'];
const UPPER = ['ar', 'math', 'phy', 'chem', 'bio', 'earth', 'en', 'isl', 'hist', 'geo', 'civ', 'cs'];
// التوجيهي: الطالب بيختار مواده (حسب حقله) لما يسجّل
const TAWJIHI = ['ar', 'en', 'isl', 'jhist', 'math', 'phy', 'chem', 'bio', 'earth', 'cs', 'fin', 'geo', 'hist', 'fr'];

export function subjectsFor(grade) {
  if (grade <= 6) return PRIMARY;
  if (grade <= 8) return MIDDLE;
  if (grade <= 10) return UPPER;
  return TAWJIHI;
}

// حقول التوجيهي (النظام المعدّل: 4 حقول)
export const FIELDS = [
  { id: 'health', n: 'الحقل الصحي', s: ['ar', 'en', 'isl', 'jhist', 'math', 'chem', 'bio', 'phy'] },
  { id: 'eng', n: 'الحقل الهندسي والعلوم والتكنولوجيا', s: ['ar', 'en', 'isl', 'jhist', 'math', 'phy', 'chem', 'cs'] },
  { id: 'lang', n: 'حقل اللغات والعلوم الاجتماعية والإنسانية', s: ['ar', 'en', 'isl', 'jhist', 'hist', 'geo', 'fr'] },
  { id: 'biz', n: 'حقل الأعمال', s: ['ar', 'en', 'isl', 'jhist', 'math', 'fin'] }
];
