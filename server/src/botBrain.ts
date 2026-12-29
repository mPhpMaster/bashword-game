import {
  BotPersonality,
  ClueEntry,
  validateSingleClue,
  WordEntry,
} from '@bashword/shared';

export interface BotProfile {
  nameAr: string;
  nameEn: string;
  emoji: string;
  color: string;
  personality: BotPersonality;
}

export const BOT_PROFILES: BotProfile[] = [
  { nameAr: 'باش-بوت', nameEn: 'BashBot', emoji: '🤖', color: '#2563EB', personality: 'obvious' },
  { nameAr: 'فطين', nameEn: 'Quirk', emoji: '🦊', color: '#EA580C', personality: 'creative' },
  { nameAr: 'فهيم', nameEn: 'Sage', emoji: '🦉', color: '#059669', personality: 'balanced' },
  { nameAr: 'شرارة', nameEn: 'Spark', emoji: '⚡', color: '#D97706', personality: 'obvious' },
  { nameAr: 'نبيه', nameEn: 'Nova', emoji: '🐙', color: '#4F46E5', personality: 'creative' },
  { nameAr: 'لبيب', nameEn: 'Byte', emoji: '🐧', color: '#0891B2', personality: 'balanced' },
];

/**
 * Curated multi-angle one-word clues ordered from most obvious -> most creative.
 * Ordering lets 'obvious' bots sometimes collide (BASH!) while 'creative' bots pick deeper angles!
 */
const CLUE_BANK: Record<string, string[]> = {
  // === ARABIC CLASSIC ===
  'بطريق': ['قطب', 'ثلج', 'طائر', 'بدلة', 'أسود', 'جليد', 'زعانف', 'تزلج'],
  'زرافة': ['رقبة', 'طويلة', 'أفريقيا', 'سافانا', 'بقع', 'أوراق', 'شجر', 'عملاقة'],
  'أخطبوط': ['أذرع', 'ثمانية', 'بحر', 'حبر', 'مرن', 'أعماق', 'مخالب', 'ذكي'],
  'كنغر': ['أستراليا', 'قفز', 'جيب', 'ملاكمة', 'ذيل', 'صحراء', 'سريع', 'صغير'],
  'قنفذ': ['أشواك', 'كرة', 'سونيك', 'صغير', 'ليلي', 'حديقة', 'مدبب', 'دفاع'],
  'حرباء': ['ألوان', 'تخفي', 'لسان', 'زاحف', 'تغيير', 'تمويه', 'عيون', 'شجر'],
  'طاووس': ['ريش', 'ملون', 'مروحة', 'جمال', 'ذيل', 'غرور', 'أزرق', 'طائر'],
  'خفاش': ['ليل', 'كهف', 'باتمان', 'صدى', 'طيران', 'مقلوب', 'ظلام', 'أجنحة'],
  'دلفين': ['ذكي', 'بحر', 'قفز', 'ودود', 'موج', 'صفير', 'عرض', 'سباحة'],
  'بومة': ['ليل', 'حكمة', 'عيون', 'شجرة', 'هدوء', 'صمت', 'دوران', 'ريش'],
  'فراشة': ['أجنحة', 'ألوان', 'شرنقة', 'رحيق', 'ربيع', 'زهرة', 'تحول', 'خفيفة'],
  'عنكبوت': ['شبكة', 'ثمانية', 'خيط', 'سبايدرمان', 'زاوية', 'حشرة', 'سم', 'نسج'],
  'تمساح': ['أنياب', 'نهر', 'مستنقع', 'دموع', 'أخضر', 'زاحف', 'نيل', 'فك'],
  'فيل': ['خرطوم', 'عاج', 'ضخم', 'ذاكرة', 'أذنان', 'رمادي', 'أفريقيا', 'سيرك'],
  'نعامة': ['رمل', 'رأس', 'سريعة', 'بيضة', 'طويلة', 'ريش', 'صحراء', 'طائر'],
  'جمل': ['صحراء', 'سنام', 'سفينة', 'عطش', 'قافلة', 'رمل', 'وبر', 'صبر'],
  'صقر': ['صيد', 'بصر', 'سرعة', 'خليج', 'قناص', 'ريش', 'عالي', 'مخلب'],
  'غزال': ['رشاقة', 'قرون', 'سرعة', 'عيون', 'بري', 'صحراء', 'قفز', 'خفيف'],
  'حوت': ['أزرق', 'محيط', 'ضخم', 'نافورة', 'أعماق', 'غناء', 'ثديي', 'عملاق'],
  'قرش': ['زعنفة', 'أنياب', 'محيط', 'مفترس', 'فيلم', 'خوف', 'بحر', 'سرعة'],
  'نحلة': ['عسل', 'خلية', 'لسعة', 'ملكة', 'أصفر', 'رحيق', 'طنين', 'عمل'],
  'نملة': ['تعاون', 'صغيرة', 'سكر', 'مستعمرة', 'جيش', 'عمل', 'تراب', 'حمل'],
  'سلحفاة': ['بطيئة', 'صدفة', 'نينجا', 'طويلة', 'عمر', 'درع', 'بحر', 'أرنب'],
  'باندا': ['خيزران', 'الصين', 'أسود', 'أبيض', 'كسول', 'لطيف', 'دب', 'مهدد'],
  'ذئب': ['عواء', 'قمر', 'قطيع', 'غابة', 'مفترس', 'رمادي', 'ليل', 'قصة'],
  'ثعلب': ['مكر', 'برتقالي', 'ذيل', 'ذكي', 'غابة', 'ماكر', 'ليل', 'دهاء'],
  'قهوة': ['كافيين', 'صباح', 'فنجان', 'مقاهي', 'إسبريسو', 'بني', 'سهر', 'مزاج'],
  'بيتزا': ['إيطاليا', 'جبن', 'مثلث', 'فرن', 'طماطم', 'توصيل', 'عجينة', 'دائرية'],
  'شوكولاتة': ['كاكاو', 'حلوى', 'بني', 'سعادة', 'سويسرا', 'ذوبان', 'هدية', 'سكر'],
  'عسل': ['نحل', 'ذهبي', 'حلو', 'شفاء', 'خلية', 'لزج', 'طبيعي', 'فطور'],
  'بطيخ': ['صيف', 'أحمر', 'أخضر', 'بذور', 'منعش', 'ماء', 'ثقيل', 'شرائح'],
  'رمان': ['حبوب', 'أحمر', 'قشرة', 'تاج', 'حامض', 'عصير', 'خريف', 'ياقوت'],
  'فشار': ['سينما', 'ذرة', 'فيلم', 'ملح', 'فرقعة', 'أبيض', 'زبدة', 'سهرة'],
  'آيسكريم': ['بارد', 'صيف', 'مخروط', 'ذوبان', 'فانيلا', 'ملعقة', 'حلوى', 'مثلج'],
  'ليمون': ['حامض', 'أصفر', 'فيتامين', 'عصير', 'منعش', 'شاي', 'قشرة', 'صيف'],
  'فلفل': ['حار', 'تتبيلة', 'أحمر', 'أسود', 'عطاس', 'بهار', 'شواء', 'لاذع'],
  'زيتون': ['سلام', 'زيت', 'أخضر', 'شجرة', 'فطور', 'متوسط', 'مبارك', 'مخلل'],
  'تمر': ['نخل', 'رمضان', 'إفطار', 'حلو', 'قهوة', 'صحراء', 'نواة', 'بني'],
  'كعكة': ['ميلاد', 'شموع', 'كريمة', 'حفلة', 'مخبز', 'طبقات', 'حلوى', 'تقطيع'],
  'جبن': ['فأر', 'حليب', 'أصفر', 'شيدر', 'فطور', 'ثقوب', 'فرنسا', 'سندويش'],
  'معكرونة': ['إيطاليا', 'صلصة', 'شوكة', 'سلق', 'جبن', 'خيوط', 'عشاء', 'قمح'],
  'سوشي': ['اليابان', 'أرز', 'سمك', 'أعواد', 'واسابي', 'طحالب', 'لفائف', 'صويا'],
  'برجر': ['لحم', 'خبز', 'بطاطس', 'سريع', 'جبن', 'خس', 'شواء', 'مطعم'],
  'شاي': ['نعناع', 'إبريق', 'أحمر', 'كوب', 'إنجليزي', 'ساخن', 'أوراق', 'جلسة'],
  'مظلة': ['مطر', 'شمس', 'فتح', 'شتاء', 'مقبض', 'قماش', 'حماية', 'قفز'],
  'بوصلة': ['شمال', 'اتجاه', 'إبرة', 'مغناطيس', 'خريطة', 'بحر', 'ضياع', 'رحلة'],
  'مرآة': ['انعكاس', 'زجاج', 'وجه', 'صورة', 'حائط', 'مكياج', 'حقيقة', 'لمعان'],
  'شمعة': ['نار', 'شمع', 'ظلام', 'ميلاد', 'رومانسية', 'فتيل', 'ذوبان', 'ضوء'],
  'ساعة': ['وقت', 'عقارب', 'معصم', 'منبه', 'ثواني', 'تأخير', 'توقيت', 'دقة'],
  'مفتاح': ['قفل', 'باب', 'سيارة', 'معدن', 'سر', 'فتح', 'ميدالية', 'ضياع'],
  'كتاب': ['قراءة', 'صفحات', 'مكتبة', 'مؤلف', 'رواية', 'غلاف', 'معرفة', 'فصل'],
  'نظارة': ['عيون', 'عدسات', 'شمس', 'رؤية', 'إطار', 'قراءة', 'طبيب', 'وجه'],
  'وسادة': ['نوم', 'سرير', 'رأس', 'قطن', 'راحة', 'ريش', 'حلم', 'نعومة'],
  'سجادة': ['أرض', 'صلاة', 'نسج', 'علاءالدين', 'صوف', 'زخرفة', 'غرفة', 'طيران'],
  'مقص': ['قص', 'ورق', 'حلاق', 'حجر', 'حدين', 'معدن', 'خياط', 'مكتب'],
  'مغناطيس': ['جذب', 'حديد', 'قطب', 'ثلاجة', 'تنافر', 'معدن', 'فيزياء', 'حذوة'],
  'سماعة': ['أذن', 'موسيقى', 'صوت', 'بلوتوث', 'طبيب', 'عزل', 'ألعاب', 'سلك'],
  'حقيبة': ['سفر', 'مدرسة', 'ظهر', 'مطار', 'أغراض', 'سحاب', 'جلد', 'حمل'],
  'خيمة': ['تخييم', 'صحراء', 'بر', 'أوتاد', 'نوم', 'رحلة', 'قماش', 'مخيم'],
  'قفل': ['مفتاح', 'أمان', 'باب', 'مغلق', 'سلسلة', 'حديد', 'سر', 'رمز'],
  'بطارية': ['شحن', 'طاقة', 'كهرباء', 'جوال', 'نفاد', 'قطب', 'ليثيوم', 'جهاز'],
  'كاميرا': ['تصوير', 'عدسة', 'فلاش', 'صورة', 'فيديو', 'ذكريات', 'ابتسامة', 'توثيق'],
  'مروحة': ['هواء', 'صيف', 'دوران', 'تبريد', 'شفرات', 'حرارة', 'سقف', 'نسيم'],
  'خاتم': ['زواج', 'إصبع', 'ذهب', 'ألماس', 'خطوبة', 'دائرة', 'هدية', 'معدن'],
  'تاج': ['ملك', 'رأس', 'ذهب', 'ملكة', 'سلطة', 'جواهر', 'عرش', 'قمة'],
  'سيف': ['معركة', 'فارس', 'نصل', 'درع', 'غمد', 'قديم', 'حديد', 'ساموراي'],
  'شطرنج': ['ملك', 'وزير', 'ذكاء', 'مربعات', 'حصان', 'كش', 'استراتيجية', 'أبيض'],
  'بركان': ['حمم', 'ثوران', 'دخان', 'جبل', 'نار', 'صهارة', 'رماد', 'انفجار'],
  'شلال': ['ماء', 'سقوط', 'نهر', 'صوت', 'نياجرا', 'طبيعة', 'ضباب', 'منحدر'],
  'صحراء': ['رمل', 'جمل', 'حر', 'واحة', 'سراب', 'صبار', 'جفاف', 'كثبان'],
  'جزيرة': ['بحر', 'كنز', 'نخيل', 'معزولة', 'شاطئ', 'مركب', 'ماء', 'استوائية'],
  'غابة': ['أشجار', 'طبيعة', 'أخضر', 'حيوانات', 'أمازون', 'ظل', 'تخييم', 'أوراق'],
  'جبل': ['قمة', 'تسلق', 'إيفرست', 'صخور', 'ارتفاع', 'ثلج', 'تضاريس', 'هواء'],
  'كهف': ['ظلام', 'خفاش', 'صخر', 'عميق', 'صدى', 'قديم', 'مغارة', 'جبل'],
  'قمر': ['ليل', 'بدر', 'هلال', 'مد', 'فضاء', 'نور', 'رمضان', 'دوران'],
  'شمس': ['نهار', 'حرارة', 'ضوء', 'صيف', 'شروق', 'غروب', 'أصفر', 'نجم'],
  'نيزك': ['فضاء', 'سقوط', 'ديناصورات', 'شهاب', 'صخرة', 'سماء', 'انفجار', 'فوهة'],
  'إعصار': ['رياح', 'دوران', 'عاصفة', 'دمار', 'مطر', 'قمع', 'طقس', 'قوة'],
  'زلزال': ['اهتزاز', 'أرض', 'ريختر', 'تشقق', 'هزة', 'كارثة', 'مباني', 'صفائح'],
  'قوس قزح': ['ألوان', 'مطر', 'شمس', 'سبعة', 'سماء', 'جمال', 'قوس', 'بعد'],
  'صبار': ['أشواك', 'صحراء', 'أخضر', 'عطش', 'نبات', 'جفاف', 'إبر', 'ماء'],
  'ألماس': ['ثمين', 'صلب', 'بريق', 'خاتم', 'شفاف', 'منجم', 'كربون', 'غالي'],
  'مطار': ['طائرة', 'سفر', 'جواز', 'بوابة', 'حقائب', 'إقلاع', 'مدرج', 'تذكرة'],
  'مكتبة': ['كتب', 'هدوء', 'قراءة', 'رفوف', 'استعارة', 'علم', 'دراسة', 'أوراق'],
  'متحف': ['آثار', 'تاريخ', 'لوحات', 'قديم', 'زيارة', 'تماثيل', 'تراث', 'لوفر'],
  'ملعب': ['كرة', 'جمهور', 'عشب', 'مباراة', 'مدرجات', 'هدف', 'أضواء', 'فريق'],
  'مستشفى': ['طبيب', 'إسعاف', 'مريض', 'علاج', 'طوارئ', 'دواء', 'ممرضة', 'سرير'],
  'سينما': ['فيلم', 'فشار', 'شاشة', 'ظلام', 'تذكرة', 'مقاعد', 'صوت', 'مخرج'],
  'منارة': ['بحر', 'ضوء', 'سفن', 'برج', 'ساحل', 'ليل', 'إرشاد', 'صخور'],
  'قلعة': ['ملك', 'أسوار', 'حراس', 'قديمة', 'برج', 'حصن', 'فارس', 'تاريخ'],
  'هرم': ['مصر', 'فرعون', 'جيزة', 'مثلث', 'حجارة', 'أثري', 'صحراء', 'مقبرة'],
  'غواصة': ['أعماق', 'بحر', 'تحت', 'منظار', 'أكسجين', 'محيط', 'غطس', 'بحرية'],
  'صاروخ': ['فضاء', 'إطلاق', 'ناسا', 'سرعة', 'نار', 'قمر', 'عد', 'سماء'],
  'قطار': ['سكة', 'محطة', 'عربات', 'سفر', 'صفارة', 'حديد', 'سريع', 'ركاب'],
  'قرصان': ['سفينة', 'كنز', 'ببغاء', 'عصابة', 'بحر', 'خريطة', 'جمجمة', 'خطاف'],
  'نينجا': ['اليابان', 'تخفي', 'أسود', 'سريع', 'نجوم', 'ظل', 'سيف', 'صامت'],
  'رائد فضاء': ['قمر', 'بدلة', 'صاروخ', 'جاذبية', 'ناسا', 'خوذة', 'كوكب', 'محطة'],
  'ساحر': ['عصا', 'قبعة', 'أرنب', 'خدعة', 'تعويذة', 'خيال', 'سحر', 'عرض'],
  'روبوت': ['آلة', 'ذكاء', 'معدن', 'برمجة', 'مستقبل', 'أسلاك', 'أوتوماتيك', 'تقنية'],
  'تنين': ['نار', 'أجنحة', 'أسطورة', 'ضخم', 'قلاع', 'طيران', 'حراشف', 'خيال'],
  'بيانو': ['مفاتيح', 'أبيض', 'أسود', 'عزف', 'موسيقى', 'كلاسيكي', 'أوتار', 'نغمة'],
  'جيتار': ['أوتار', 'عزف', 'روك', 'خشب', 'موسيقى', 'ريشة', 'لحن', 'حفلة'],
  'كبسة': ['أرز', 'دجاج', 'سعودية', 'بهارات', 'وليمة', 'غداء', 'لحم', 'خليج'],
  'كنافة': ['جبن', 'قطر', 'حلويات', 'نابلس', 'فستق', 'رمضان', 'ساخنة', 'مقرمشة'],
  'شاورما': ['سيخ', 'ثوم', 'خبز', 'دجاج', 'سندويش', 'مخلل', 'مطعم', 'لف'],
  'فلافل': ['حمص', 'قلي', 'أخضر', 'فطور', 'خبز', 'طحينة', 'مقرمش', 'شعبي'],
  'رمضان': ['صيام', 'هلال', 'فانوس', 'إفطار', 'تراويح', 'سحور', 'تمر', 'شهر'],
  'بخور': ['دخان', 'عود', 'رائحة', 'مبخرة', 'جمر', 'ضيافة', 'مجلس', 'عطر'],
  'بلوت': ['ورق', 'صن', 'حكم', 'أربعة', 'مقهى', 'تحدي', 'سهرة', 'لعب'],
  'ماينكرافت': ['مكعبات', 'بناء', 'كريبر', 'خشب', 'تعدين', 'لعبة', 'عالم', 'بكسل'],

  // === ENGLISH CLASSIC & POP ===
  'Book': ['Library', 'Pages', 'Novel', 'Read', 'Author', 'Cover', 'Chapter', 'Shelf'],
  'Umbrella': ['Rain', 'Wet', 'Handle', 'Storm', 'Shade', 'Open', 'Weather', 'Canopy'],
  'Compass': ['North', 'Direction', 'Needle', 'Magnet', 'Map', 'Lost', 'Explorer', 'Navigate'],
  'Mirror': ['Reflection', 'Glass', 'Wall', 'Vanity', 'Image', 'Bathroom', 'Silver', 'Look'],
  'Candle': ['Wax', 'Flame', 'Birthday', 'Wick', 'Dark', 'Scent', 'Melt', 'Romantic'],
  'Anchor': ['Ship', 'Heavy', 'Ocean', 'Drop', 'Sailor', 'Chain', 'Harbor', 'Tattoo'],
  'Magnet': ['Fridge', 'Attract', 'Metal', 'Poles', 'Iron', 'Repel', 'Horseshoe', 'Pull'],
  'Telescope': ['Stars', 'Space', 'Lens', 'Astronomy', 'Galaxy', 'Zoom', 'Night', 'Observatory'],
  'Hourglass': ['Sand', 'Time', 'Flip', 'Glass', 'Timer', 'Vintage', 'Grains', 'Minutes'],
  'Backpack': ['School', 'Hiking', 'Straps', 'Travel', 'Zipper', 'Shoulders', 'Camping', 'Gear'],
  'Hammock': ['Nap', 'Trees', 'Beach', 'Swing', 'Relax', 'Summer', 'Rope', 'Lazy'],
  'Lantern': ['Glow', 'Camping', 'Light', 'Night', 'Festival', 'Handle', 'Fire', 'Dark'],
  'Scissors': ['Cut', 'Paper', 'Rock', 'Blades', 'Barber', 'Craft', 'Sharp', 'Snip'],
  'Battery': ['Charge', 'Power', 'Dead', 'Phone', 'Energy', 'Lithium', 'Remote', 'Voltage'],
  'Suitcase': ['Airport', 'Luggage', 'Vacation', 'Pack', 'Wheels', 'Hotel', 'Travel', 'Clothes'],
  'Keyboard': ['Typing', 'Spacebar', 'Computer', 'Keys', 'Piano', 'Mouse', 'QWERTY', 'Click'],
  'Headphones': ['Music', 'Ears', 'Audio', 'Wireless', 'Podcast', 'Noise', 'Studio', 'Sound'],
  'Passport': ['Airport', 'Border', 'Stamp', 'Travel', 'Visa', 'Country', 'Flight', 'Photo'],
  'Trophy': ['Winner', 'Gold', 'Champion', 'Award', 'Cup', 'Shelf', 'Victory', 'First'],
  'Crown': ['King', 'Queen', 'Royal', 'Gold', 'Jewels', 'Head', 'Throne', 'Tiara'],
  'Shield': ['Knight', 'Defense', 'Armor', 'Block', 'Captain', 'Sword', 'Battle', 'Protect'],
  'Sword': ['Knight', 'Blade', 'Medieval', 'Duel', 'Sharp', 'Samurai', 'Metal', 'Hilt'],
  'Balloon': ['Helium', 'Party', 'Pop', 'Float', 'Birthday', 'String', 'Air', 'Clown'],
  'Chess': ['Checkmate', 'King', 'Knight', 'Board', 'Queen', 'Strategy', 'Pawn', 'Grandmaster'],
  'Dice': ['Roll', 'Casino', 'Six', 'Luck', 'Boardgame', 'Cube', 'Dots', 'Gamble'],
  'Parachute': ['Skydive', 'Jump', 'Plane', 'Float', 'Canopy', 'Gravity', 'Safe', 'Air'],
  'Trampoline': ['Bounce', 'Jump', 'Backyard', 'Springs', 'Flip', 'Acrobat', 'Fun', 'Air'],
  'Boomerang': ['Australia', 'Return', 'Throw', 'Curved', 'Wood', 'Spin', 'Comeback', 'Hunt'],
  'Penguin': ['Antarctica', 'Tuxedo', 'Ice', 'Waddle', 'Flightless', 'Bird', 'Cold', 'March'],
  'Octopus': ['Tentacles', 'Eight', 'Ink', 'Ocean', 'Smart', 'Suction', 'Sea', 'Camouflage'],
  'Chameleon': ['Colors', 'Camouflage', 'Lizard', 'Tongue', 'Blend', 'Reptile', 'Eyes', 'Tree'],
  'Giraffe': ['Neck', 'Tall', 'Safari', 'Spots', 'Leaves', 'Africa', 'Zoo', 'Tower'],
  'Kangaroo': ['Australia', 'Pouch', 'Hop', 'Boxing', 'Joey', 'Outback', 'Tail', 'Jump'],
  'Flamingo': ['Pink', 'Lawn', 'Leg', 'Tropical', 'Bird', 'Beak', 'Florida', 'Balance'],
  'Hedgehog': ['Sonic', 'Spikes', 'Curl', 'Small', 'Nocturnal', 'Prickly', 'Garden', 'Ball'],
  'Dolphin': ['Ocean', 'Smart', 'Flipper', 'Jump', 'Whistle', 'Pod', 'Swim', 'Friendly'],
  'Peacock': ['Feathers', 'Proud', 'Colorful', 'Fan', 'Bird', 'Blue', 'Tail', 'Display'],
  'Scorpion': ['Stinger', 'Desert', 'Venom', 'Claws', 'Zodiac', 'Sand', 'Tail', 'Arachnid'],
  'Jellyfish': ['Sting', 'Tentacles', 'Transparent', 'Ocean', 'Float', 'Glow', 'Sea', 'Electric'],
  'Butterfly': ['Cocoon', 'Wings', 'Monarch', 'Spring', 'Caterpillar', 'Flower', 'Colorful', 'Flutter'],
  'Crocodile': ['Swamp', 'Teeth', 'Nile', 'Reptile', 'Tears', 'Jaws', 'Green', 'Snap'],
  'Elephant': ['Trunk', 'Ivory', 'Memory', 'Huge', 'Ears', 'Safari', 'Gray', 'Circus'],
  'Panda': ['Bamboo', 'China', 'Black', 'White', 'Bear', 'Cute', 'Endangered', 'Lazy'],
  'Taffy': ['Laffy', 'Saltwater', 'Chewy', 'Candy', 'Pull', 'Boardwalk', 'Sweet', 'Sticky'],
  'Popcorn': ['Cinema', 'Movie', 'Butter', 'Kernel', 'Microwave', 'Salt', 'Bucket', 'Crunch'],
  'Pancake': ['Syrup', 'Breakfast', 'Stack', 'Butter', 'Fluffy', 'Griddle', 'Maple', 'Morning'],
  'Avocado': ['Guacamole', 'Toast', 'Green', 'Pit', 'Creamy', 'Brunch', 'Mexican', 'Healthy'],
  'Croissant': ['France', 'Pastry', 'Flaky', 'Butter', 'Bakery', 'Crescent', 'Paris', 'Coffee'],
  'Espresso': ['Coffee', 'Shot', 'Caffeine', 'Italy', 'Latte', 'Strong', 'Barista', 'Morning'],
  'Watermelon': ['Summer', 'Seeds', 'Red', 'Picnic', 'Juicy', 'Green', 'Slice', 'Sweet'],
  'Sushi': ['Japan', 'Rice', 'Wasabi', 'Raw', 'Chopsticks', 'Roll', 'Salmon', 'Seaweed'],
  'Marshmallow': ['Campfire', 'Smores', 'Roast', 'Fluffy', 'White', 'Cocoa', 'Stick', 'Sweet'],
  'Pizza': ['Italy', 'Cheese', 'Slice', 'Delivery', 'Pepperoni', 'Oven', 'Crust', 'Triangle'],
  'Chocolate': ['Cocoa', 'Sweet', 'Brown', 'Bar', 'Dessert', 'Melt', 'Swiss', 'Truffle'],
  'Volcano': ['Lava', 'Erupt', 'Magma', 'Ash', 'Crater', 'Mountain', 'Hawaii', 'Pompeii'],
  'Waterfall': ['Niagara', 'Cascade', 'River', 'Mist', 'Cliff', 'Splash', 'Nature', 'Flow'],
  'Eclipse': ['Moon', 'Sun', 'Shadow', 'Total', 'Dark', 'Solar', 'Rare', 'Glasses'],
  'Tornado': ['Twister', 'Wind', 'Storm', 'Funnel', 'Kansas', 'Spin', 'Siren', 'Cyclone'],
  'Glacier': ['Iceberg', 'Arctic', 'Frozen', 'Melt', 'Slow', 'Titanic', 'Cold', 'Blue'],
  'Galaxy': ['Milky', 'Stars', 'Space', 'Spiral', 'Universe', 'Cosmic', 'Nebula', 'Planets'],
  'Gravity': ['Newton', 'Apple', 'Fall', 'Weight', 'Float', 'Space', 'Orbit', 'Pull'],
  'Rainbow': ['Colors', 'Rain', 'Leprechaun', 'Arc', 'Spectrum', 'Sun', 'Prism', 'Sky'],
  'Desert': ['Sand', 'Camel', 'Sahara', 'Dry', 'Cactus', 'Oasis', 'Heat', 'Dunes'],
  'Island': ['Tropical', 'Treasure', 'Ocean', 'Beach', 'Palm', 'Castaway', 'Surrounded', 'Remote'],
  'Cactus': ['Spikes', 'Desert', 'Green', 'Prickly', 'Dry', 'Plant', 'Tequila', 'Arizona'],
  'Diamond': ['Ring', 'Sparkle', 'Hardest', 'Gem', 'Proposal', 'Carbon', 'Carat', 'Mine'],
  'Lighthouse': ['Beacon', 'Coast', 'Ships', 'Tower', 'Fog', 'Ocean', 'Beam', 'Rocks'],
  'Pyramid': ['Egypt', 'Pharaoh', 'Giza', 'Sphinx', 'Triangle', 'Tomb', 'Ancient', 'Desert'],
  'Castle': ['King', 'Moat', 'Medieval', 'Fortress', 'Tower', 'Dragon', 'Knight', 'Royal'],
  'Museum': ['Art', 'History', 'Exhibits', 'Louvre', 'Fossils', 'Gallery', 'Tour', 'Ancient'],
  'Library': ['Quiet', 'Books', 'Borrow', 'Shelves', 'Study', 'Card', 'Read', 'Archive'],
  'Circus': ['Clown', 'Tent', 'Trapeze', 'Juggle', 'Ringmaster', 'Acrobat', 'Carnival', 'Show'],
  'Submarine': ['Underwater', 'Periscope', 'Ocean', 'Navy', 'Dive', 'Yellow', 'Sonar', 'Deep'],
  'Rocket': ['Space', 'NASA', 'Launch', 'Astronaut', 'Mars', 'Countdown', 'Fuel', 'Orbit'],
  'Pirate': ['Treasure', 'Parrot', 'Ship', 'Eyepatch', 'Skull', 'Plank', 'Hook', 'Caribbean'],
  'Ninja': ['Stealth', 'Japan', 'Shuriken', 'Shadow', 'Black', 'Silent', 'Katana', 'Warrior'],
  'Astronaut': ['Space', 'Moon', 'NASA', 'Helmet', 'Gravity', 'Rocket', 'Suit', 'Orbit'],
  'Detective': ['Sherlock', 'Clues', 'Mystery', 'Magnifying', 'Crime', 'Case', 'Investigate', 'Noir'],
  'Wizard': ['Wand', 'Magic', 'Spell', 'Hat', 'Potion', 'Gandalf', 'Staff', 'Hogwarts'],
  'Vampire': ['Dracula', 'Blood', 'Garlic', 'Fangs', 'Night', 'Bat', 'Immortal', 'Stake'],
  'Mermaid': ['Ariel', 'Tail', 'Ocean', 'Siren', 'Shells', 'Swim', 'Myth', 'Underwater'],
  'Piano': ['Keys', 'Ivory', 'Grand', 'Chopin', 'Pedal', 'Music', 'Concert', 'Chords'],
  'Guitar': ['Strings', 'Rock', 'Acoustic', 'Strum', 'Pick', 'Band', 'Electric', 'Fret'],
  'Origami': ['Paper', 'Fold', 'Crane', 'Japan', 'Art', 'Crease', 'Craft', 'Square'],
  'Marathon': ['Run', 'Miles', 'Endurance', 'Race', 'Olympics', 'Finish', 'Sprint', 'Track'],
  'Bowling': ['Strike', 'Pins', 'Alley', 'Gutter', 'Spare', 'Ball', 'Shoes', 'Lane'],
  'Algorithm': ['Code', 'Sort', 'Logic', 'Feed', 'Math', 'Computer', 'Steps', 'Data'],
  'Robot': ['Android', 'Metal', 'Automation', 'AI', 'Cyborg', 'Machine', 'Circuit', 'Future'],
  'Hollywood': ['Movies', 'Oscars', 'Sign', 'California', 'Actors', 'Cinema', 'Redcarpet', 'Fame'],
  'Anime': ['Japan', 'Manga', 'Naruto', 'Studio', 'Cosplay', 'Subtitles', 'Cartoon', 'Otaku'],
  'Karaoke': ['Sing', 'Microphone', 'Lyrics', 'Bar', 'Japan', 'Duet', 'Stage', 'Music'],
  'Pokemon': ['Pikachu', 'Catch', 'Ball', 'Nintendo', 'Evolve', 'Trainer', 'Cards', 'Gym'],
  'Minecraft': ['Blocks', 'Creeper', 'Craft', 'Pickaxe', 'Build', 'Pixel', 'Survival', 'Diamond'],
  'Tetris': ['Blocks', 'Fall', 'Lines', 'Retro', 'Puzzle', 'Stack', 'Rotate', 'Classic'],
  'Batman': ['Gotham', 'Joker', 'Cape', 'Robin', 'Batmobile', 'Cave', 'Hero', 'Dark'],
  'Sherlock': ['Holmes', 'Watson', 'Detective', 'London', 'Pipe', 'Elementary', 'Mystery', 'Violin'],
  'Titanic': ['Iceberg', 'Ship', 'Sink', 'Jack', 'Ocean', 'Disaster', 'Cruise', 'Movie'],
  'Netflix': ['Stream', 'Binge', 'Series', 'Chill', 'Red', 'Shows', 'Subscription', 'Movies'],
  'Spotify': ['Music', 'Playlist', 'Green', 'Podcast', 'Stream', 'Audio', 'Songs', 'Shuffle'],
  'Meme': ['Viral', 'Funny', 'Internet', 'Template', 'Joke', 'Share', 'Caption', 'Trend'],
};

/**
 * Fallback one-word clues by category when a word isn't in CLUE_BANK (including Custom Word Packs!).
 */
const CATEGORY_CLUES_AR: Record<string, string[]> = {
  'حيوانات': ['مخلوق', 'طبيعة', 'غابة', 'بري', 'حديقة', 'حياة', 'أليف', 'سريع'],
  'طعام': ['لذيذ', 'مطبخ', 'أكل', 'مطعم', 'نكهة', 'وجبة', 'طازج', 'طبق'],
  'أكلات عربية': ['شعبي', 'سفرة', 'بهارات', 'عربي', 'وليمة', 'تقليدي', 'مطعم', 'شهي'],
  'أشياء': ['أداة', 'منزل', 'استخدام', 'يدوي', 'يومي', 'قطعة', 'مفيد', 'ملموس'],
  'طبيعة': ['أرض', 'سماء', 'بيئة', 'مناظر', 'طقس', 'عالم', 'جمال', 'خارجي'],
  'أماكن': ['زيارة', 'مدينة', 'موقع', 'سفر', 'مبنى', 'وجهة', 'خريطة', 'مشوار'],
  'مواصلات': ['سفر', 'طريق', 'محرك', 'سرعة', 'تنقل', 'رحلة', 'ركاب', 'مركبة'],
  'مهن': ['عمل', 'وظيفة', 'خبرة', 'مكتب', 'إبداع', 'مهارة', 'تخصص', 'مسؤولية'],
  'شخصيات': ['قصة', 'أسطورة', 'بطل', 'خيال', 'فيلم', 'مغامرة', 'شخصية', 'شهير'],
  'فنون': ['إبداع', 'لحن', 'مسرح', 'عرض', 'جمال', 'ثقافة', 'موهبة', 'إيقاع'],
  'رياضة': ['بطولة', 'تحدي', 'فوز', 'منافسة', 'تمرين', 'مباراة', 'لياقة', 'كأس'],
  'مفاهيم': ['فكرة', 'شعور', 'عقل', 'معنى', 'غامض', 'خيال', 'تجربة', 'ذكرى'],
  'تقنية': ['رقمي', 'جهاز', 'شاشة', 'مستقبل', 'تطبيق', 'ذكي', 'شبكة', 'سريع'],
  'تراث': ['أصيل', 'قديم', 'عادات', 'ضيف', 'تاريخ', 'ثقافة', 'شرقي', 'عريق'],
  'مناسبات': ['فرحة', 'تجمع', 'عائلة', 'احتفال', 'موسم', 'أجواء', 'ذكريات', 'سعادة'],
  'ألعاب': ['تحدي', 'فوز', 'متعة', 'فريق', 'حماس', 'جولة', 'منافسة', 'ترفيه'],
  'معالم': ['سياحة', 'تاريخ', 'شهير', 'خريطة', 'زيارة', 'سفر', 'ثقافة', 'وجهة'],
  'ترفيه': ['شاشة', 'متعة', 'سهرة', 'محتوى', 'جمهور', 'شهرة', 'ضحك', 'مشاهدة'],
  'مخصص': ['خاص', 'مميز', 'فكرة', 'غريب', 'مشهور', 'مألوف', 'تحدي', 'لطيف'],
};

const CATEGORY_CLUES_EN: Record<string, string[]> = {
  Objects: ['Tool', 'Item', 'Handy', 'Everyday', 'Object', 'Useful', 'Classic', 'Home'],
  Animals: ['Wild', 'Creature', 'Nature', 'Zoo', 'Species', 'Habitat', 'Safari', 'Fauna'],
  Food: ['Tasty', 'Kitchen', 'Snack', 'Flavor', 'Menu', 'Sweet', 'Dish', 'Fresh'],
  Nature: ['Earth', 'Outdoors', 'Planet', 'Scenic', 'Wild', 'Horizon', 'Element', 'Sky'],
  Places: ['Travel', 'Visit', 'Landmark', 'Destination', 'Map', 'City', 'Spot', 'Tour'],
  Transport: ['Ride', 'Journey', 'Speed', 'Engine', 'Travel', 'Route', 'Trip', 'Motion'],
  Characters: ['Legend', 'Hero', 'Story', 'Costume', 'Myth', 'Iconic', 'Fiction', 'Adventure'],
  Arts: ['Creative', 'Stage', 'Culture', 'Rhythm', 'Gallery', 'Classic', 'Talent', 'Style'],
  Sports: ['Match', 'Athlete', 'Score', 'Arena', 'Champion', 'Team', 'Victory', 'Medal'],
  Concepts: ['Abstract', 'Mind', 'Idea', 'Feeling', 'Mystery', 'Thought', 'Moment', 'Sense'],
  Tech: ['Digital', 'Future', 'Device', 'Smart', 'Screen', 'Network', 'Modern', 'System'],
  'Pop Culture': ['Famous', 'Trend', 'Cinema', 'Show', 'Fame', 'Media', 'Icon', 'Fans'],
  Gaming: ['Controller', 'Level', 'Console', 'Player', 'Arcade', 'Quest', 'Boss', 'Score'],
  Heroes: ['Comic', 'Cape', 'Justice', 'Villain', 'Power', 'Rescue', 'Action', 'Movie'],
  Movies: ['Cinema', 'Director', 'Blockbuster', 'Screen', 'Popcorn', 'Actor', 'Trailer', 'Plot'],
  Internet: ['Online', 'Social', 'Click', 'Scroll', 'Trend', 'Viral', 'Post', 'Feed'],
  Music: ['Beat', 'Melody', 'Album', 'Stage', 'Sound', 'Rhythm', 'Track', 'Live'],
  Custom: ['Special', 'Unique', 'Famous', 'Classic', 'Mystery', 'Fun', 'Idea', 'Wild'],
};

/**
 * Picks a valid, rule-compliant one-word clue for a bot based on its personality.
 */
export function pickBotClue(
  secretWord: WordEntry,
  personality: BotPersonality,
  ownAlreadyUsedKeys: string[] = [],
  bannedNormalizedKeys: string[] = []
): string {
  const directPool = CLUE_BANK[secretWord.word] ?? [];
  const fallbackMap = secretWord.lang === 'ar' ? CATEGORY_CLUES_AR : CATEGORY_CLUES_EN;
  const fallbackPool =
    fallbackMap[secretWord.category] ??
    (secretWord.lang === 'ar' ? CATEGORY_CLUES_AR['مخصص'] : CATEGORY_CLUES_EN.Custom);

  const combined = [...directPool, ...fallbackPool];

  // Filter strictly through Bashword's real rule validator (and never reuse already-bashed words!)
  const validCandidates = combined.filter((word) => {
    const res = validateSingleClue(word, secretWord, ownAlreadyUsedKeys, bannedNormalizedKeys);
    return res.ok;
  });

  if (validCandidates.length === 0) {
    return secretWord.lang === 'ar' ? 'شيء' : 'Thing';
  }

  // Personality determines which slice of the ranked pool the bot prefers:
  // - 'obvious': top 3 clues (realistically creates occasional BASHes!)
  // - 'balanced': top 6 clues
  // - 'creative': indices 2..end (rarer, safer against bashing!)
  let slice = validCandidates;
  if (directPool.length >= 4) {
    const directValid = validCandidates.filter((w) => directPool.includes(w));
    if (directValid.length >= 3) {
      if (personality === 'obvious') {
        slice = directValid.slice(0, Math.min(3, directValid.length));
      } else if (personality === 'balanced') {
        slice = directValid.slice(0, Math.min(6, directValid.length));
      } else {
        slice = directValid.slice(Math.min(2, directValid.length - 1));
      }
    }
  }

  return slice[Math.floor(Math.random() * slice.length)];
}

/**
 * Decides whether a bot guesser guesses the secret word, makes a plausible category miss, or passes.
 */
export function decideBotGuess(
  secretWord: WordEntry,
  survivingClues: ClueEntry[],
  wordPool: WordEntry[]
): { action: 'GUESS'; text: string } | { action: 'PASS' } {
  const validCount = survivingClues.length;

  // If zero clues survived: usually pass, occasionally take a lucky shot!
  if (validCount === 0) {
    if (Math.random() < 0.78) {
      return { action: 'PASS' };
    }
  }

  // Higher clue count -> higher probability of nailing the secret word
  const successProb =
    validCount === 0
      ? 0.1
      : validCount === 1
      ? 0.45
      : validCount === 2
      ? 0.68
      : validCount === 3
      ? 0.82
      : 0.9;

  if (Math.random() < successProb) {
    return { action: 'GUESS', text: secretWord.word };
  }

  // With only 1 clue and uncertain, sometimes tactically pass
  if (validCount === 1 && Math.random() < 0.35) {
    return { action: 'PASS' };
  }

  // Otherwise guess a plausible different word from the same category & language
  const sameCategory = wordPool.filter(
    (w) => w.id !== secretWord.id && w.lang === secretWord.lang && w.category === secretWord.category
  );
  const sameLang = wordPool.filter((w) => w.id !== secretWord.id && w.lang === secretWord.lang);
  const decoys = sameCategory.length > 0 ? sameCategory : sameLang;

  if (decoys.length > 0) {
    const picked = decoys[Math.floor(Math.random() * decoys.length)];
    return { action: 'GUESS', text: picked.word };
  }

  return { action: 'PASS' };
}
