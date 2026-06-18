 
import { db } from '../src/lib/db'

// Seed data mirrors the shape of the legacy supplier Excel so we always have
// a populated dashboard on first run.  Run with: `bun run seed`.

interface SeedProduct {
  sr: number
  productName: string
  productOverview: string
  shortDescription: string
  exceedEnglishDescription: string
  exceedArabicDescription: string
  ndNumber: string
  barcode: string
  length: number
  width: number
  height: number
  diameter: number | null
  volume: number | null
  madeIn: string
  pcs: number
  price: number
  itemCode: string
  shuwaikhShowroom: number
  shuwaikhBasement: number
  totalWarehouses: number
  features: string[]
  specifications: string[]
  applications: string[]
  colors: string[]
  materials: string[]
  additionalInfos: string[]
  images: string[]
}

const SEED: SeedProduct[] = [
  {
    sr: 1,
    productName: 'Stainless Steel Chef Knife 8"',
    productOverview:
      'Professional grade chef knife forged from a single piece of high-carbon stainless steel for precision cutting.',
    shortDescription: '8-inch forged chef knife with ergonomic handle.',
    exceedEnglishDescription:
      'The Exceed 8-inch chef knife is engineered for daily commercial kitchen use. Its tapered blade retains edge sharpness through thousands of cuts.',
    exceedArabicDescription:
      'سكين الشيف مقاس 8 بوصة مصنوعة من الفولاذ المقاوم للصدأ عالي الكربون مع مقبض مريح مصمم للاستخدام اليومي في المطاعم.',
    ndNumber: 'ND-1001',
    barcode: '6281000100012',
    length: 33,
    width: 5,
    height: 3,
    diameter: null,
    volume: null,
    madeIn: 'Germany',
    pcs: 1,
    price: 24.5,
    itemCode: 'ITM-KNIFE-8',
    shuwaikhShowroom: 18,
    shuwaikhBasement: 60,
    totalWarehouses: 78,
    features: ['High-carbon stainless steel', 'Ergonomic pakka handle', 'Rust resistant', 'Dishwasher safe'],
    specifications: ['Blade length: 8 inch', 'Blade thickness: 2.5mm', 'Hardness: 58 HRC', 'Weight: 220g'],
    applications: ['Commercial kitchens', 'Home cooking', 'Butchery'],
    colors: ['Black', 'Brown'],
    materials: ['Stainless Steel', 'Pakka Wood'],
    additionalInfos: ['Includes blade guard', '10 year warranty'],
    images: ['/uploads/products/chef-knife.png'],
  },
  {
    sr: 2,
    productName: 'Non-stick Frying Pan 28cm',
    productOverview:
      'Heavy gauge aluminium frying pan with a 3-layer non-stick coating suitable for induction and gas hobs.',
    shortDescription: '28cm induction-ready non-stick pan.',
    exceedEnglishDescription:
      'Distribute heat evenly across the cooking surface thanks to the thick aluminium core and magnetised steel base.',
    exceedArabicDescription:
      'مقلاة قطر 28 سم بطلاء مانع للالتصاق من ثلاث طبقات تعمل على جميع المواقد بما فيها الحث المغناطيسي.',
    ndNumber: 'ND-1002',
    barcode: '6281000100029',
    length: 45,
    width: 28,
    height: 7,
    diameter: 28,
    volume: 3.5,
    madeIn: 'China',
    pcs: 1,
    price: 18.9,
    itemCode: 'ITM-PAN-28',
    shuwaikhShowroom: 25,
    shuwaikhBasement: 140,
    totalWarehouses: 165,
    features: ['3-layer non-stick coating', 'Induction base', 'Heat resistant handle', 'Oven safe up to 200C'],
    specifications: ['Diameter: 28cm', 'Material: Aluminium', 'Coating: PTFE', 'Base: induction ready'],
    applications: ['Home kitchens', 'Cafes', 'Catering'],
    colors: ['Black', 'Red'],
    materials: ['Aluminium', 'PTFE'],
    additionalInfos: ['PFOA free', 'Hand wash recommended'],
    images: ['/uploads/products/frying-pan.png'],
  },
  {
    sr: 3,
    productName: 'Borosilicate Glass Measuring Jug 1L',
    productOverview:
      'Heat resistant glass jug with graduated measurements in millilitres and fluid ounces.',
    shortDescription: '1 litre heat resistant measuring jug.',
    exceedEnglishDescription:
      'Pour liquids accurately with the ergonomic spout and stay-cool handle. Microwave and dishwasher safe.',
    exceedArabicDescription:
      'إبريق قياس زجاجي مقاوم للحرارة بسعة لتر واحد مع تدريجات واضحة بالمليمتر والأوقية.',
    ndNumber: 'ND-1003',
    barcode: '6281000100036',
    length: 16,
    width: 12,
    height: 18,
    diameter: 12,
    volume: 1,
    madeIn: 'India',
    pcs: 6,
    price: 4.25,
    itemCode: 'ITM-JUG-1L',
    shuwaikhShowroom: 40,
    shuwaikhBasement: 240,
    totalWarehouses: 280,
    features: ['Borosilicate glass', 'Microwave safe', 'Dishwasher safe', 'Clear graduations'],
    specifications: ['Capacity: 1L', 'Material: Borosilicate glass', 'Temperature: -20C to 300C'],
    applications: ['Baking', 'Home kitchens', 'Laboratories'],
    colors: ['Transparent'],
    materials: ['Borosilicate Glass'],
    additionalInfos: ['Sold in carton of 6'],
    images: [],
  },
  {
    sr: 4,
    productName: 'Ceramic Dinner Set 16 Pieces',
    productOverview:
      'Elegant 16-piece porcelain dinner set service for four including dinner plates, side plates, bowls and mugs.',
    shortDescription: '16-piece porcelain dinner set for 4.',
    exceedEnglishDescription:
      'Chip resistant glaze with a timeless ivory finish. Each piece is microwave and dishwasher safe.',
    exceedArabicDescription:
      'طقم عشاء من البورسلين 16 قطعة يكفي لأربعة أشخاص مع طبق رئيسي وطبق جانبي ووعاء وكوب.',
    ndNumber: 'ND-1004',
    barcode: '6281000100043',
    length: 30,
    width: 30,
    height: 25,
    diameter: null,
    volume: null,
    madeIn: 'Vietnam',
    pcs: 1,
    price: 42.0,
    itemCode: 'ITM-DINNER-16',
    shuwaikhShowroom: 12,
    shuwaikhBasement: 48,
    totalWarehouses: 60,
    features: ['Chip resistant glaze', 'Ivory finish', 'Microwave safe', 'Dishwasher safe'],
    specifications: ['Pieces: 16', 'Material: Porcelain', 'Service: 4 persons'],
    applications: ['Dining', 'Gifting', 'Restaurants'],
    colors: ['Ivory', 'White'],
    materials: ['Porcelain'],
    additionalInfos: ['Gift box included'],
    images: [],
  },
  {
    sr: 5,
    productName: 'Commercial Blender 2L',
    productOverview:
      'High torque commercial blender with a 2 litre unbreakable tritan jug and stainless steel blades.',
    shortDescription: '2L commercial blender, 1500W.',
    exceedEnglishDescription:
      'Crush ice and frozen fruit in seconds with the 1500W motor and six-point blade assembly.',
    exceedArabicDescription:
      'خلاط تجاري بسعة 2 لتر وقوة 1500 واط مع وعاء غير قابل للكسر وشفرات من الفولاذ المقاوم للصدأ.',
    ndNumber: 'ND-1005',
    barcode: '6281000100050',
    length: 22,
    width: 22,
    height: 48,
    diameter: 22,
    volume: 2,
    madeIn: 'China',
    pcs: 1,
    price: 89.0,
    itemCode: 'ITM-BLND-2L',
    shuwaikhShowroom: 7,
    shuwaikhBasement: 35,
    totalWarehouses: 42,
    features: ['1500W motor', '2L tritan jug', '6-point blade', 'Variable speed + pulse'],
    specifications: ['Power: 1500W', 'Jug: 2L Tritan', 'Speed: 6 + pulse', 'Warranty: 2 years'],
    applications: ['Juice bars', 'Cafes', 'Restaurants'],
    colors: ['Black', 'Silver'],
    materials: ['Tritan', 'Stainless Steel', 'ABS'],
    additionalInfos: ['Includes cleaning brush', 'Recipe booklet'],
    images: [],
  },
  {
    sr: 6,
    productName: 'Wooden Cutting Board Set',
    productOverview:
      'Three piece acacia wood cutting board set in small, medium and large sizes with juice grooves.',
    shortDescription: '3-piece acacia wood cutting boards.',
    exceedEnglishDescription:
      'Naturally antibacterial acacia wood with deep juice grooves to keep your countertop clean.',
    exceedArabicDescription:
      'طقم من ثلاث لوحات تقطيع خشب السنطان بأحجام مختلفة مع مجاري لجمع العصائر.',
    ndNumber: 'ND-1006',
    barcode: '6281000100067',
    length: 40,
    width: 28,
    height: 5,
    diameter: null,
    volume: null,
    madeIn: 'Vietnam',
    pcs: 3,
    price: 32.5,
    itemCode: 'ITM-BOARD-3',
    shuwaikhShowroom: 15,
    shuwaikhBasement: 90,
    totalWarehouses: 105,
    features: ['Natural acacia wood', 'Juice groove', 'Antibacterial surface', 'Reversible'],
    specifications: ['Set: 3 pieces', 'Sizes: S/M/L', 'Material: Acacia wood'],
    applications: ['Home kitchens', 'Butchery', 'Cheese platters'],
    colors: ['Natural Wood'],
    materials: ['Acacia Wood'],
    additionalInfos: ['Oil monthly to maintain'],
    images: [],
  },
  {
    sr: 7,
    productName: 'Stainless Steel Water Bottle 750ml',
    productOverview:
      'Double wall vacuum insulated water bottle that keeps drinks cold for 24 hours and hot for 12 hours.',
    shortDescription: '750ml insulated stainless steel bottle.',
    exceedEnglishDescription:
      'Premium 18/8 stainless steel construction with a leak proof bamboo lid and powder coated finish.',
    exceedArabicDescription:
      'زجاجة ماء من الفولاذ المقاوم للصدأ سعة 750 مل مع عزل مزدوج تحافظ على البرودة 24 ساعة والحرارة 12 ساعة.',
    ndNumber: 'ND-1007',
    barcode: '6281000100074',
    length: 8,
    width: 8,
    height: 25,
    diameter: 8,
    volume: 0.75,
    madeIn: 'China',
    pcs: 1,
    price: 12.75,
    itemCode: 'ITM-BTL-750',
    shuwaikhShowroom: 60,
    shuwaikhBasement: 320,
    totalWarehouses: 380,
    features: ['Double wall insulation', 'Leak proof lid', 'BPA free', 'Powder coated'],
    specifications: ['Capacity: 750ml', 'Material: 18/8 Stainless steel', 'Cold: 24h', 'Hot: 12h'],
    applications: ['Sports', 'Office', 'Travel', 'School'],
    colors: ['Black', 'Navy', 'Forest Green', 'Sand'],
    materials: ['Stainless Steel', 'Bamboo'],
    additionalInfos: ['Hand wash recommended', 'Do not microwave'],
    images: ['/uploads/products/water-bottle.png'],
  },
  {
    sr: 8,
    productName: 'Silicone Baking Mat Set 3pc',
    productOverview:
      'Non-stick fiberglass reinforced silicone baking mats in three sizes, reusable alternative to parchment paper.',
    shortDescription: '3 reusable silicone baking mats.',
    exceedEnglishDescription:
      'Bake evenly without oil or paper. Each mat withstands temperatures from -40C to 250C.',
    exceedArabicDescription:
      'طقم من ثلاث بسط خبز سيليكون غير لاصقة قابلة لإعادة الاستخدام بدلا من ورق الزبدة.',
    ndNumber: 'ND-1008',
    barcode: '6281000100081',
    length: 42,
    width: 30,
    height: 1,
    diameter: null,
    volume: null,
    madeIn: 'China',
    pcs: 3,
    price: 9.5,
    itemCode: 'ITM-BAKE-3',
    shuwaikhShowroom: 30,
    shuwaikhBasement: 180,
    totalWarehouses: 210,
    features: ['Non-stick surface', 'Reusable', 'Temperature -40C to 250C', 'Fiberglass reinforced'],
    specifications: ['Pieces: 3', 'Material: Silicone + fiberglass', 'Sizes: S/M/L'],
    applications: ['Baking', 'Pastry', 'Candy making'],
    colors: ['Red', 'Grey'],
    materials: ['Silicone', 'Fiberglass'],
    additionalInfos: ['FDA approved'],
    images: [],
  },
  {
    sr: 9,
    productName: 'Cast Iron Skillet 10 inch',
    productOverview:
      'Pre-seasoned cast iron skillet that retains heat exceptionally well for searing and baking.',
    shortDescription: '10 inch pre-seasoned cast iron skillet.',
    exceedEnglishDescription:
      'Use on the stove, in the oven or over the campfire. Develops a natural non-stick patina with use.',
    exceedArabicDescription:
      'مقلاة حديد زهر مقاس 10 بوصة مغطاة مسبقا قابلة للاستخدام على الموقد والفرن والنار المباشرة.',
    ndNumber: 'ND-1009',
    barcode: '6281000100098',
    length: 26,
    width: 26,
    height: 5,
    diameter: 26,
    volume: null,
    madeIn: 'USA',
    pcs: 1,
    price: 29.0,
    itemCode: 'ITM-SKLT-10',
    shuwaikhShowroom: 10,
    shuwaikhBasement: 50,
    totalWarehouses: 60,
    features: ['Pre-seasoned', 'Heat retention', 'Oven safe', 'Induction ready'],
    specifications: ['Diameter: 10 inch', 'Material: Cast iron', 'Weight: 1.8kg'],
    applications: ['Camping', 'Home kitchens', 'Steak houses'],
    colors: ['Black'],
    materials: ['Cast Iron'],
    additionalInfos: ['Includes handle cover', 'Lifetime warranty'],
    images: [],
  },
  {
    sr: 10,
    productName: 'Digital Kitchen Scale 5kg',
    productOverview:
      'Precision digital kitchen scale with tare function and backlit LCD, accurate to 1 gram.',
    shortDescription: '5kg digital scale, 1g accuracy.',
    exceedEnglishDescription:
      'Switch between grams, ounces, millilitres and pounds with one button. Auto shut-off saves battery.',
    exceedArabicDescription:
      'ميزان مطبخ رقمي سعة 5 كجم بدقة 1 جرام مع وظيفة التصفير وشاشة LCD مضيئة.',
    ndNumber: 'ND-1010',
    barcode: '6281000100104',
    length: 22,
    width: 16,
    height: 3,
    diameter: null,
    volume: null,
    madeIn: 'China',
    pcs: 1,
    price: 14.0,
    itemCode: 'ITM-SCALE-5',
    shuwaikhShowroom: 22,
    shuwaikhBasement: 130,
    totalWarehouses: 152,
    features: ['1g accuracy', 'Tare function', 'Multi-unit', 'Auto shut-off'],
    specifications: ['Capacity: 5kg', 'Accuracy: 1g', 'Units: g/oz/ml/lb', 'Power: 2x AAA'],
    applications: ['Baking', 'Diet tracking', 'Coffee brewing'],
    colors: ['White', 'Black', 'Silver'],
    materials: ['ABS', 'Tempered Glass'],
    additionalInfos: ['Batteries included', '2 year warranty'],
    images: [],
  },
  {
    sr: 11,
    productName: 'Plastic Food Container Set 10pc',
    productOverview:
      'BPA free stackable food container set with airtight locking lids, microwave and freezer safe.',
    shortDescription: '10pc BPA-free food storage set.',
    exceedEnglishDescription:
      'Keep food fresh longer with the four-side locking system and silicone seal. Nest for storage.',
    exceedArabicDescription:
      'طقم 10 قطع من علب تخزين الطعام الخالية من BPA مع أغطية محكمة الإغلاق آمنة للميكروويف والفريزر.',
    ndNumber: 'ND-1011',
    barcode: '6281000100111',
    length: 28,
    width: 20,
    height: 15,
    diameter: null,
    volume: 2.5,
    madeIn: 'Korea',
    pcs: 10,
    price: 19.99,
    itemCode: 'ITM-CONT-10',
    shuwaikhShowroom: 28,
    shuwaikhBasement: 160,
    totalWarehouses: 188,
    features: ['BPA free', 'Airtight seal', 'Microwave safe', 'Stackable'],
    specifications: ['Pieces: 10', 'Material: PP plastic', 'Lid: 4-side lock'],
    applications: ['Meal prep', 'Pantry storage', 'Freezer'],
    colors: ['Clear', 'Blue', 'Green'],
    materials: ['PP Plastic', 'Silicone'],
    additionalInfos: ['Top rack dishwasher safe'],
    images: [],
  },
  {
    sr: 12,
    productName: 'Espresso Machine 15 Bar',
    productOverview:
      'Compact espresso machine with 15 bar pressure pump, steam wand and cup warmer.',
    shortDescription: '15 bar pump espresso machine.',
    exceedEnglishDescription:
      'Pull cafe quality shots at home with the Italian pump and integrated milk frother for cappuccinos.',
    exceedArabicDescription:
      'آلة إسبريسو بضغط 15 بار مع مضخة إيطالية وعصا بخار لتحضير الكابتشينو واللاتيه.',
    ndNumber: 'ND-1012',
    barcode: '6281000100128',
    length: 32,
    width: 24,
    height: 35,
    diameter: null,
    volume: 1.5,
    madeIn: 'Italy',
    pcs: 1,
    price: 165.0,
    itemCode: 'ITM-ESP-15',
    shuwaikhShowroom: 5,
    shuwaikhBasement: 24,
    totalWarehouses: 29,
    features: ['15 bar Italian pump', 'Steam wand', 'Cup warmer', 'Removable drip tray'],
    specifications: ['Power: 1350W', 'Pump: 15 bar', 'Water tank: 1.5L', 'Body: Stainless steel'],
    applications: ['Home', 'Small office', 'Cafes'],
    colors: ['Stainless Steel', 'Black'],
    materials: ['Stainless Steel', 'ABS'],
    additionalInfos: ['Includes tamper', '1 year warranty'],
    images: ['/uploads/products/espresso-machine.png'],
  },
]

async function main() {
  console.log('Seeding database…')
  await db.productImage.deleteMany()
  await db.productFeature.deleteMany()
  await db.productSpecification.deleteMany()
  await db.productApplication.deleteMany()
  await db.productColor.deleteMany()
  await db.productMaterial.deleteMany()
  await db.productAdditionalInfo.deleteMany()
  await db.product.deleteMany()
  await db.importLog.deleteMany()

  for (const p of SEED) {
    await db.product.create({
      data: {
        sr: p.sr,
        productName: p.productName,
        productOverview: p.productOverview,
        shortDescription: p.shortDescription,
        exceedEnglishDescription: p.exceedEnglishDescription,
        exceedArabicDescription: p.exceedArabicDescription,
        ndNumber: p.ndNumber,
        barcode: p.barcode,
        length: p.length,
        width: p.width,
        height: p.height,
        diameter: p.diameter,
        volume: p.volume,
        madeIn: p.madeIn,
        pcs: p.pcs,
        price: p.price,
        itemCode: p.itemCode,
        shuwaikhShowroom: p.shuwaikhShowroom,
        shuwaikhBasement: p.shuwaikhBasement,
        totalWarehouses: p.totalWarehouses,
        primaryImageUrl: p.images[0] ?? null,
        features: { create: p.features.map((feature, sortOrder) => ({ feature, sortOrder })) },
        specifications: { create: p.specifications.map((specification, sortOrder) => ({ specification, sortOrder })) },
        applications: { create: p.applications.map((application, sortOrder) => ({ application, sortOrder })) },
        colors: { create: p.colors.map((color) => ({ color })) },
        materials: { create: p.materials.map((material) => ({ material })) },
        additionalInfos: { create: p.additionalInfos.map((info) => ({ info })) },
        images: {
          create: p.images.map((imageUrl, sortOrder) => ({
            imageUrl,
            isPrimary: sortOrder === 0,
            sortOrder,
          })),
        },
      },
    })
  }

  await db.importLog.create({
    data: {
      fileName: 'seed.xlsx',
      totalRows: SEED.length,
      imported: SEED.length,
      skipped: 0,
      errors: 0,
      status: 'completed',
    },
  })

  console.log(`Seeded ${SEED.length} products.`)
}

main()
  .catch((err) => {
    console.error(err)
    process.exit(1)
  })
  .finally(async () => {
    await db.$disconnect()
  })
