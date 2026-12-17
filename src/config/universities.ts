export interface UniversityOption {
  id: string;
  nameAr: string;
  nameEn: string;
}

export const EGYPTIAN_TECH_UNIVERSITIES: UniversityOption[] = [
  {
    id: 'nctu',
    nameAr: 'جامعة القاهرة الجديدة التكنولوجية',
    nameEn: 'New Cairo Technological University',
  },
  {
    id: 'dtu',
    nameAr: 'جامعة الدلتا التكنولوجية',
    nameEn: 'Delta Technological University',
  },
  {
    id: 'bstu',
    nameAr: 'جامعة بني سويف التكنولوجية',
    nameEn: 'Beni Suef Technological University',
  },
  {
    id: 'o6tu',
    nameAr: 'جامعة 6 أكتوبر التكنولوجية',
    nameEn: '6th of October Technological University',
  },
  {
    id: 'batu',
    nameAr: 'جامعة برج العرب التكنولوجية',
    nameEn: 'Borg El Arab Technological University',
  },
  {
    id: 'epstu',
    nameAr: 'جامعة شرق بورسعيد التكنولوجية',
    nameEn: 'East Port Said Technological University',
  },
  {
    id: 'atu',
    nameAr: 'جامعة أسيوط التكنولوجية',
    nameEn: 'Assiut Technological University',
  },
  {
    id: 'ttu',
    nameAr: 'جامعة طيبة التكنولوجية',
    nameEn: 'Tiba Technological University',
  },
  {
    id: 'stu',
    nameAr: 'جامعة سمنود التكنولوجية',
    nameEn: 'Samanoud Technological University',
  },
  {
    id: 'mitu',
    nameAr: 'جامعة مصر الدولية التكنولوجية',
    nameEn: 'Misr International Technological University',
  },
  {
    id: 'other',
    nameAr: 'جامعة أو معهد آخر',
    nameEn: 'Other University / Institute',
  },
];

export const FACULTY_OPTIONS = [
  { id: 'ict', nameAr: 'تكنولوجيا المعلومات والاتصالات (ICT)', nameEn: 'ICT & Computing' },
  { id: 'mechatronics', nameAr: 'الميكاترونكس والأوتوترونكس', nameEn: 'Mechatronics & Autotronics' },
  { id: 'energy', nameAr: 'الطاقة الجديدة والمتجددة', nameEn: 'Renewable Energy' },
  { id: 'industrial', nameAr: 'تكنولوجيا الصناعة والإنتاج', nameEn: 'Industrial Technology' },
  { id: 'cs', nameAr: 'علوم الحاسب ونظم المعلومات', nameEn: 'Computer Science & IS' },
  { id: 'other', nameAr: 'تخصص آخر', nameEn: 'Other Department' },
];

export const STUDY_YEAR_OPTIONS = [
  { id: '1', nameAr: 'الفرقة الأولى', nameEn: 'Year 1' },
  { id: '2', nameAr: 'الفرقة الثانية', nameEn: 'Year 2' },
  { id: '3', nameAr: 'الفرقة الثالثة', nameEn: 'Year 3' },
  { id: '4', nameAr: 'الفرقة الرابعة', nameEn: 'Year 4' },
  { id: 'grad', nameAr: 'خريج / دراسات عليا', nameEn: 'Graduate' },
];
