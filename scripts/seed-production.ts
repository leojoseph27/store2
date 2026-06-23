// ============================================================================
// Production Realistic Seed — Phases 3-6
// ============================================================================
// Generates a realistic, business-validatable dataset:
//   Phase 3: 40 realistic products across Houseware / Supermarket Equipment /
//            Warehouse Equipment with real ND numbers, barcodes, KWD prices,
//            realistic stock levels, descriptions, slugs, and a department-
//            level placeholder image per product.
//   Phase 4: 25 Kuwait-style customers with realistic risk distribution
//            (green / yellow / red).
//   Phase 5: 50 orders spread across the last 60 days with a realistic mix of
//            statuses (pending, processing, packed, shipped, out-for-delivery,
//            delivered, cancelled) and realistic order values.
//   Phase 6: Invoices generated ONLY for shipped + delivered orders, with
//            amounts matching the order grand totals.
//
// Run with: bun run scripts/seed-production.ts
// ============================================================================

import { db } from '../src/lib/db'
import { slugify } from '../src/lib/slug'
import { normalizePhone } from '../src/lib/phone'

// ---------------------------------------------------------------------------
// Catalog data
// ---------------------------------------------------------------------------

type ProductSeed = {
  sr: number
  name: string
  ndNumber: string
  barcode: string
  itemCode: string
  price: number
  showroom: number // Shuwaikh Showroom stock
  basement: number // Shuwaikh Basement stock
  lowStockThreshold: number
  isVisible: boolean
  status: 'approved' | 'published' | 'draft'
  departmentSlug: string
  categorySlug: string
  brandSlug?: string
  madeIn: string
  overview: string
  shortDescription: string
  features: string[]
  specifications: string[]
}

// 40 realistic products — prices in KWD, realistic stock for the product type.
// Small consumable items have high stock (50-240); expensive capital equipment
// has low stock (2-15); a handful are out of stock to drive the KPI.
const PRODUCTS: ProductSeed[] = [
  // ---- Houseware > Kitchenware (8) ----
  { sr: 1, name: 'Stainless Steel Chef Knife 8"', ndNumber: 'ND-1001', barcode: '6291000010013', itemCode: 'KNF-CHEF-08', price: 8.500, showroom: 28, basement: 17, lowStockThreshold: 10, isVisible: true, status: 'published', departmentSlug: 'houseware', categorySlug: 'kitchenware', brandSlug: 'tefal', madeIn: 'France', overview: '8-inch forged stainless steel chef knife with ergonomic handle.', shortDescription: 'Professional grade forged chef knife, 8 inch blade, full tang, ergonomic PP handle.', features: ['Forged X50Cr15 stainless steel blade', 'Full tang construction', 'Ergonomic anti-slip handle', 'Rockwell hardness 56 HRC'], specifications: ['Blade length: 20 cm', 'Total length: 33 cm', 'Weight: 220 g', 'Material: X50Cr15 stainless steel'] },
  { sr: 2, name: 'Non-stick Frying Pan 28cm', ndNumber: 'ND-1002', barcode: '6291000010020', itemCode: 'PAN-FRY-28', price: 6.900, showroom: 22, basement: 16, lowStockThreshold: 12, isVisible: true, status: 'published', departmentSlug: 'houseware', categorySlug: 'kitchenware', brandSlug: 'tefal', madeIn: 'France', overview: '28cm aluminium non-stick frying pan with induction base.', shortDescription: '28 cm die-cast aluminium frying pan, 3-layer non-stick coating, induction compatible base.', features: ['3-layer PTFE non-stick coating', 'Induction compatible base', 'Heat-resistant Bakelite handle', 'Oven safe up to 180C'], specifications: ['Diameter: 28 cm', 'Depth: 5 cm', 'Weight: 850 g', 'Material: Die-cast aluminium'] },
  { sr: 3, name: 'Borosilicate Glass Measuring Jug 1L', ndNumber: 'ND-1003', barcode: '6291000010037', itemCode: 'JUG-MES-1L', price: 2.250, showroom: 60, basement: 60, lowStockThreshold: 20, isVisible: true, status: 'published', departmentSlug: 'houseware', categorySlug: 'kitchenware', brandSlug: 'pyrex', madeIn: 'USA', overview: '1 litre heat-resistant borosilicate glass measuring jug with metric markings.', shortDescription: '1L borosilicate glass measuring jug, microwave and dishwasher safe, metric + imperial markings.', features: ['Heat-resistant borosilicate glass', 'Metric + imperial markings', 'Pouring spout', 'Microwave safe'], specifications: ['Capacity: 1 L', 'Height: 15 cm', 'Material: Borosilicate glass', 'Temperature range: -40C to 300C'] },
  { sr: 4, name: 'Ceramic Dinner Set 16 Pieces', ndNumber: 'ND-1004', barcode: '6291000010044', itemCode: 'DIN-CER-16', price: 22.000, showroom: 0, basement: 0, lowStockThreshold: 8, isVisible: true, status: 'published', departmentSlug: 'houseware', categorySlug: 'kitchenware', brandSlug: 'pyrex', madeIn: 'China', overview: '16-piece stoneware dinner set for 4 — plates, bowls, mugs. Currently out of stock, restock expected in 2 weeks.', shortDescription: '16 piece stoneware dinner set service for 4: dinner plates, side plates, soup bowls, and mugs.', features: ['Service for 4 (16 pieces)', 'Scratch-resistant glaze', 'Microwave + dishwasher safe', 'Stackable design'], specifications: ['Pieces: 16', 'Material: Stoneware', 'Color: Cream', 'Dinner plate diameter: 26 cm'] },
  { sr: 5, name: 'Commercial Blender 2L', ndNumber: 'ND-1005', barcode: '6291000010051', itemCode: 'BLD-COM-2L', price: 45.000, showroom: 5, basement: 3, lowStockThreshold: 6, isVisible: true, status: 'published', departmentSlug: 'houseware', categorySlug: 'kitchenware', madeIn: 'China', overview: '2-litre commercial grade countertop blender with 1500W motor.', shortDescription: '1500W commercial blender, 2L unbreakable jug, 6 stainless blades, variable speed + pulse.', features: ['1500W heavy-duty motor', '2L unbreakable PC jug', '6-blade stainless assembly', 'Variable speed + pulse function'], specifications: ['Power: 1500 W', 'Capacity: 2 L', 'Speeds: 6 + pulse', 'Voltage: 220-240V / 50Hz'] },
  { sr: 6, name: 'Wooden Cutting Board Set', ndNumber: 'ND-1006', barcode: '6291000010068', itemCode: 'CUT-WOOD-SET', price: 9.750, showroom: 30, basement: 22, lowStockThreshold: 12, isVisible: true, status: 'published', departmentSlug: 'houseware', categorySlug: 'kitchenware', madeIn: 'India', overview: '3-piece acacia wood cutting board set with juice groove.', shortDescription: 'Set of 3 acacia wood cutting boards (large, medium, small) with juice groove and hanging handle.', features: ['Natural acacia wood', 'Juice groove on large board', 'Built-in hanging handle', 'Food-safe mineral oil finish'], specifications: ['Sizes: 38x26, 30x20, 22x15 cm', 'Material: Acacia wood', 'Thickness: 1.5 cm', 'Set: 3 pieces'] },
  { sr: 7, name: 'Digital Kitchen Scale 5kg', ndNumber: 'ND-1007', barcode: '6291000010075', itemCode: 'SCL-KIT-5KG', price: 5.500, showroom: 38, basement: 29, lowStockThreshold: 15, isVisible: true, status: 'published', departmentSlug: 'houseware', categorySlug: 'kitchenware', madeIn: 'China', overview: '5kg digital kitchen scale with LCD display and tare function.', shortDescription: '5kg x 1g digital kitchen scale, tempered glass platform, LCD display, tare function, AA battery.', features: ['5 kg capacity, 1 g precision', 'Tempered glass platform', 'Tare function', 'Auto shut-off after 60s'], specifications: ['Capacity: 5 kg', 'Graduation: 1 g', 'Platform: 15x15 cm tempered glass', 'Power: 2x AA battery'] },
  { sr: 8, name: 'Plastic Food Container Set 10pc', ndNumber: 'ND-1008', barcode: '6291000010082', itemCode: 'CON-PLA-10', price: 7.250, showroom: 45, basement: 44, lowStockThreshold: 20, isVisible: true, status: 'published', departmentSlug: 'houseware', categorySlug: 'kitchenware', brandSlug: 'camel', madeIn: 'India', overview: '10-piece BPA-free plastic food storage container set.', shortDescription: '10 piece BPA-free food storage container set with 4 lock airtight lids, microwave + freezer safe.', features: ['BPA-free polypropylene', '4-lock airtight lids', 'Microwave + freezer safe', 'Nestable storage'], specifications: ['Pieces: 10 (5 containers + 5 lids)', 'Material: BPA-free PP', 'Temperature: -20C to 120C', 'Capacities: 300-1500 ml'] },

  // ---- Houseware > Cleaning Tools (3) ----
  { sr: 9, name: 'Microfiber Cleaning Cloth Pack 12', ndNumber: 'ND-1009', barcode: '6291000010099', itemCode: 'CLN-MIC-12', price: 3.500, showroom: 70, basement: 80, lowStockThreshold: 24, isVisible: true, status: 'published', departmentSlug: 'houseware', categorySlug: 'cleaning-tools', madeIn: 'China', overview: 'Pack of 12 dual-sided microfiber cleaning cloths, 30x30cm.', shortDescription: 'Pack of 12 microfiber cleaning cloths, 30x30cm, 340 GSM, highly absorbent, lint-free.', features: ['340 GSM microfiber', 'Lint-free and scratch-free', 'Machine washable up to 200 times', 'Highly absorbent'], specifications: ['Size: 30x30 cm', 'Pack: 12 cloths', 'Material: 80% polyester / 20% polyamide', 'Weight: 340 GSM'] },
  { sr: 10, name: 'Heavy Duty Floor Squeegee 60cm', ndNumber: 'ND-1010', barcode: '6291000010105', itemCode: 'SQG-FLR-60', price: 4.250, showroom: 40, basement: 35, lowStockThreshold: 15, isVisible: true, status: 'published', departmentSlug: 'houseware', categorySlug: 'cleaning-tools', madeIn: 'India', overview: '60cm heavy duty floor squeegee with rubber blade and threaded handle socket.', shortDescription: '60 cm floor squeegee with natural rubber blade, aluminium backing, threaded handle socket (handle not included).', features: ['60 cm natural rubber blade', 'Aluminium backing plate', 'Standard 22mm threaded handle socket', 'Floor + window use'], specifications: ['Blade width: 60 cm', 'Blade material: Natural rubber', 'Backing: Aluminium', 'Handle socket: 22 mm thread'] },
  { sr: 11, name: 'Stainless Steel Bucket 15L', ndNumber: 'ND-1011', barcode: '6291000010112', itemCode: 'BUK-SSL-15', price: 5.750, showroom: 50, basement: 45, lowStockThreshold: 20, isVisible: true, status: 'published', departmentSlug: 'houseware', categorySlug: 'cleaning-tools', brandSlug: 'camel', madeIn: 'India', overview: '15 litre stainless steel bucket with carry handle and pour spout.', shortDescription: '15L 430 stainless steel bucket, rigid wire carry handle, pour spout, corrosion resistant.', features: ['430 stainless steel', 'Rust and corrosion resistant', 'Wire carry handle with grip', 'Pour spout for controlled emptying'], specifications: ['Capacity: 15 L', 'Material: 430 stainless steel', 'Diameter: 28 cm', 'Height: 30 cm'] },

  // ---- Houseware > Home & Outdoor (3) ----
  { sr: 12, name: 'LED Rechargeable Camping Lantern', ndNumber: 'ND-1012', barcode: '6291000010129', itemCode: 'LANT-CMP-LED', price: 6.500, showroom: 24, basement: 18, lowStockThreshold: 12, isVisible: true, status: 'published', departmentSlug: 'houseware', categorySlug: 'home-and-outdoor', madeIn: 'China', overview: 'Rechargeable LED camping lantern with 3 brightness modes and USB output.', shortDescription: 'LED camping lantern, 1000 lumens, 3 brightness modes, 4400mAh rechargeable battery, USB power bank output.', features: ['1000 lumens max output', '3 brightness modes + SOS', '4400mAh rechargeable battery', 'USB power bank function'], specifications: ['Lumens: 1000', 'Battery: 4400 mAh Li-ion', 'Runtime: 6-24 h', 'Charge: USB-C 5V/2A'] },
  { sr: 13, name: 'Insulated Water Cooler 20L', ndNumber: 'ND-1013', barcode: '6291000010136', itemCode: 'COL-WAT-20', price: 14.500, showroom: 16, basement: 12, lowStockThreshold: 8, isVisible: true, status: 'published', departmentSlug: 'houseware', categorySlug: 'home-and-outdoor', madeIn: 'India', overview: '20L insulated water cooler with tap, keeps water cold up to 24h.', shortDescription: '20 litre insulated water cooler, double-wall PU foam, push-button tap, keeps water cold up to 24 hours.', features: ['Double-wall PU insulation', 'Push-button tap', '24h cold retention', 'UV-stabilised outer body'], specifications: ['Capacity: 20 L', 'Insulation: PU foam', 'Cold retention: 24 h', 'Material: Food-grade LLDPE'] },
  { sr: 14, name: 'Foldable Picnic Table', ndNumber: 'ND-1014', barcode: '6291000010143', itemCode: 'TBL-PIC-FOLD', price: 18.900, showroom: 6, basement: 5, lowStockThreshold: 6, isVisible: false, status: 'published', departmentSlug: 'houseware', categorySlug: 'home-and-outdoor', madeIn: 'China', overview: 'Foldable aluminium picnic table with 4 seats, seats up to 4 adults. Currently hidden — seasonal item, off-season.', shortDescription: 'Foldable aluminium picnic table with 4 built-in seats, MDF tabletop, 600D carry bag included.', features: ['Seats 4 adults', 'Aluminium frame', 'MDF tabletop with water-resistant finish', 'Includes carry bag'], specifications: ['Table size: 110x70 cm', 'Frame: Aluminium', 'Tabletop: MDF', 'Weight capacity: 30 kg table / 100 kg seat'] },

  // ---- Supermarket Equipment > Cooling Appliances (4) ----
  { sr: 15, name: 'Chest Freezer 500L', ndNumber: 'ND-1015', barcode: '6291000010150', itemCode: 'FRZ-CHT-500', price: 165.000, showroom: 2, basement: 1, lowStockThreshold: 4, isVisible: true, status: 'published', departmentSlug: 'supermarket-equipment', categorySlug: 'cooling-appliances', madeIn: 'China', overview: '500 litre commercial chest freezer, -18C, with basket and lock.', shortDescription: '500L commercial chest freezer, -18C to -22C, 2 baskets, front drain, child lock, R290 refrigerant.', features: ['500 L gross capacity', '-18C to -22C operating range', '2 wire baskets included', 'Front defrost drain + child lock'], specifications: ['Capacity: 500 L', 'Temperature: -18C to -22C', 'Refrigerant: R290', 'Power: 220V / 50Hz / 180W'] },
  { sr: 16, name: 'Upright Display Chiller 3 Door', ndNumber: 'ND-1016', barcode: '6291000010167', itemCode: 'CHL-UPR-3D', price: 685.000, showroom: 1, basement: 1, lowStockThreshold: 2, isVisible: true, status: 'published', departmentSlug: 'supermarket-equipment', categorySlug: 'cooling-appliances', madeIn: 'China', overview: '3-door upright display chiller for beverages and dairy, 1850L, double glazed.', shortDescription: '1850L 3-door upright display chiller, 2-8C, double-glazed glass doors, LED interior lighting, forced air.', features: ['1850 L capacity', '2C to 8C operating range', 'Double-glazed self-closing doors', 'LED interior lighting + forced air'], specifications: ['Capacity: 1850 L', 'Temperature: 2-8C', 'Doors: 3 (double glazed)', 'Dimensions: 1900x900x650 mm'] },
  { sr: 17, name: 'Commercial Beverage Cooler 2 Door', ndNumber: 'ND-1017', barcode: '6291000010174', itemCode: 'CLR-BEV-2D', price: 425.000, showroom: 2, basement: 2, lowStockThreshold: 3, isVisible: true, status: 'published', departmentSlug: 'supermarket-equipment', categorySlug: 'cooling-appliances', madeIn: 'China', overview: '2-door commercial beverage cooler, 1200L, ideal for supermarkets and convenience stores.', shortDescription: '1200L 2-door beverage cooler, 0-10C, adjustable shelves, LED lighting, digital thermostat.', features: ['1200 L capacity', '0-10C operating range', '5 adjustable PVC-coated shelves', 'Digital thermostat + LED lighting'], specifications: ['Capacity: 1200 L', 'Temperature: 0-10C', 'Doors: 2 (double glazed)', 'Dimensions: 1900x1200x600 mm'] },
  { sr: 18, name: 'Ice Maker 45kg/day', ndNumber: 'ND-1018', barcode: '6291000010181', itemCode: 'ICM-45KG', price: 285.000, showroom: 0, basement: 0, lowStockThreshold: 3, isVisible: true, status: 'published', departmentSlug: 'supermarket-equipment', categorySlug: 'cooling-appliances', madeIn: 'China', overview: 'Commercial ice maker producing 45kg bullet ice per day, 15kg storage bin. Currently out of stock at both warehouses, awaiting shipment from supplier.', shortDescription: 'Commercial ice maker, 45kg/24h output, 15kg storage bin, bullet ice, stainless steel, water-cooled.', features: ['45 kg / 24 h production', '15 kg insulated storage bin', 'Bullet-shaped ice', 'Stainless steel body'], specifications: ['Production: 45 kg / 24 h', 'Storage: 15 kg', 'Ice type: Bullet', 'Power: 220V / 50Hz / 350W'] },

  // ---- Supermarket Equipment > Trolleys & Baskets (3) ----
  { sr: 19, name: 'Plastic Shopping Basket Red', ndNumber: 'ND-1019', barcode: '6291000010198', itemCode: 'BSK-PLA-RED', price: 2.250, showroom: 120, basement: 120, lowStockThreshold: 50, isVisible: true, status: 'published', departmentSlug: 'supermarket-equipment', categorySlug: 'trolleys-and-baskets', madeIn: 'India', overview: '22L red plastic shopping basket with fold-down carry handle.', shortDescription: '22L red HDPE shopping basket, fold-down handle, nestable, 25kg load capacity.', features: ['22 L capacity', 'Fold-down carry handle', 'Nestable for storage', '25 kg load capacity'], specifications: ['Capacity: 22 L', 'Material: HDPE', 'Load: 25 kg', 'Dimensions: 44x30x24 cm'] },
  { sr: 20, name: 'Wire Shopping Trolley 125L', ndNumber: 'ND-1020', barcode: '6291000010204', itemCode: 'TRL-WIR-125', price: 32.500, showroom: 10, basement: 8, lowStockThreshold: 6, isVisible: true, status: 'published', departmentSlug: 'supermarket-equipment', categorySlug: 'trolleys-and-baskets', madeIn: 'China', overview: '125L wire shopping trolley with child seat and 4 swivel castors.', shortDescription: '125L wire shopping trolley, chrome-plated steel, child seat, 4 swivel castors (2 with brake).', features: ['125 L capacity', 'Chrome-plated steel wire', 'Child seat with safety belt', '4 swivel castors (2 braking)'], specifications: ['Capacity: 125 L', 'Load: 120 kg', 'Material: Chrome-plated steel', 'Castors: 4x 125 mm'] },
  { sr: 21, name: 'Shopping Trolley Coin Lock Mechanism', ndNumber: 'ND-1021', barcode: '6291000010211', itemCode: 'LCK-COIN', price: 1.750, showroom: 90, basement: 90, lowStockThreshold: 40, isVisible: true, status: 'published', departmentSlug: 'supermarket-equipment', categorySlug: 'trolleys-and-baskets', madeIn: 'China', overview: 'Coin-operated trolley lock mechanism for 1 coin (Kuwait 100 fils compatible).', shortDescription: 'Coin-operated trolley lock mechanism, zinc alloy, accepts 1 coin, key release included.', features: ['Zinc alloy body', 'Accepts standard 25mm coin', 'Key release included', 'Anti-corrosion coating'], specifications: ['Material: Zinc alloy', 'Coin size: 25 mm', 'Cable length: 850 mm', 'Mounting: 4 screws'] },

  // ---- Supermarket Equipment > Shelves & Stands (3) ----
  { sr: 22, name: 'Gondola Shelving Unit 2m', ndNumber: 'ND-1022', barcode: '6291000010228', itemCode: 'GND-2M', price: 78.000, showroom: 12, basement: 10, lowStockThreshold: 6, isVisible: true, status: 'published', departmentSlug: 'supermarket-equipment', categorySlug: 'shelves-and-stands', madeIn: 'China', overview: '2m double-sided gondola shelving unit, 5 shelves per side, adjustable.', shortDescription: '2m H x 1m W double-sided gondola shelving, 5 adjustable shelves per side, 80kg load/shelf, powder coated.', features: ['Double-sided, 5 shelves each side', 'Adjustable shelf height', '80 kg load per shelf', 'Powder-coated steel'], specifications: ['Dimensions: 200x100x45 cm', 'Shelves: 10 (5 per side)', 'Load per shelf: 80 kg', 'Material: Powder-coated steel'] },
  { sr: 23, name: 'End Cap Display Unit', ndNumber: 'ND-1023', barcode: '6291000010235', itemCode: 'END-CAP', price: 45.000, showroom: 5, basement: 4, lowStockThreshold: 4, isVisible: false, status: 'draft', departmentSlug: 'supermarket-equipment', categorySlug: 'shelves-and-stands', madeIn: 'China', overview: 'End cap display unit for gondola aisles, 4 shelves, promotional signage holder. Hidden — model being discontinued, replacement pending.', shortDescription: 'End cap display unit, 4 angled shelves, pegboard back, sign holder, fits standard gondola end.', features: ['4 angled display shelves', 'Pegboard back for hooks', 'Top signage holder', 'Matches standard gondola'], specifications: ['Dimensions: 200x100x45 cm', 'Shelves: 4', 'Load per shelf: 40 kg', 'Material: Powder-coated steel'] },
  { sr: 24, name: 'Wire Mesh Display Basket', ndNumber: 'ND-1024', barcode: '6291000010242', itemCode: 'BSK-MSH-DSP', price: 12.500, showroom: 35, basement: 30, lowStockThreshold: 12, isVisible: true, status: 'published', departmentSlug: 'supermarket-equipment', categorySlug: 'shelves-and-stands', madeIn: 'India', overview: 'Wire mesh floor display basket, tilt-forward, for produce and promotional goods.', shortDescription: 'Wire mesh floor display basket, tilt-forward design, 60L capacity, 4 castors for mobility.', features: ['60 L capacity', 'Tilt-forward display angle', '4 castors (2 with brake)', 'Chrome-plated wire'], specifications: ['Capacity: 60 L', 'Dimensions: 60x40x80 cm', 'Material: Chrome-plated wire', 'Castors: 4x 50 mm'] },

  // ---- Supermarket Equipment > Checkout Solutions (2) ----
  { sr: 25, name: 'POS Checkout Counter 1.8m', ndNumber: 'ND-1025', barcode: '6291000010259', itemCode: 'CNT-POS-18', price: 195.000, showroom: 4, basement: 3, lowStockThreshold: 3, isVisible: true, status: 'published', departmentSlug: 'supermarket-equipment', categorySlug: 'checkout-solutions', madeIn: 'China', overview: '1.8m POS checkout counter with conveyor cut-out and cash drawer compartment.', shortDescription: '1.8m L POS checkout counter, MDF + steel, conveyor cut-out, cash drawer compartment, bag hooks.', features: ['1.8 m length', 'Pre-cut conveyor opening', 'Lockable cash drawer compartment', 'Bag hooks + shelf'], specifications: ['Dimensions: 180x70x85 cm', 'Material: MDF + steel frame', 'Counter top: 25 mm MDF', 'Color: Grey / black'] },
  { sr: 26, name: 'Conveyor Belt Scanner Scale', ndNumber: 'ND-1026', barcode: '6291000010266', itemCode: 'CNV-SCL-SCN', price: 345.000, showroom: 2, basement: 1, lowStockThreshold: 2, isVisible: true, status: 'published', departmentSlug: 'supermarket-equipment', categorySlug: 'checkout-solutions', madeIn: 'China', overview: 'Integrated conveyor belt with scanner scale for POS checkout, 15kg capacity.', shortDescription: 'Conveyor belt scanner scale, 15kg x 5g, integrated barcode scanner window, 12V DC, 0.4m/s belt speed.', features: ['15 kg x 5 g precision', 'Integrated scanner window', '0.4 m/s belt speed', '12V DC operation'], specifications: ['Capacity: 15 kg', 'Belt: 320x600 mm', 'Speed: 0.4 m/s', 'Power: 12V DC'] },

  // ---- Supermarket Equipment > Accessories (2) ----
  { sr: 27, name: 'Price Label Gun 2-Line', ndNumber: 'ND-1027', barcode: '6291000010273', itemCode: 'LBG-2L', price: 8.750, showroom: 30, basement: 25, lowStockThreshold: 12, isVisible: true, status: 'published', departmentSlug: 'supermarket-equipment', categorySlug: 'accessories', madeIn: 'China', overview: '2-line manual price label gun, prints price + date or product code.', shortDescription: '2-line hand labeller, prints 10 characters per line, date + price, includes 5000 labels.', features: ['2-line printing', '10 characters per line', 'Pre-loaded with 5000 labels', 'Comfortable grip handle'], specifications: ['Lines: 2', 'Characters per line: 10', 'Label size: 26x16 mm', 'Ink roller: GR-200'] },
  { sr: 28, name: 'Plastic Pallet Tray Stackable', ndNumber: 'ND-1028', barcode: '6291000010280', itemCode: 'PLY-PLA-STK', price: 4.500, showroom: 55, basement: 55, lowStockThreshold: 30, isVisible: true, status: 'published', departmentSlug: 'supermarket-equipment', categorySlug: 'accessories', madeIn: 'India', overview: 'Stackable plastic pallet tray for display and storage, 60x40cm.', shortDescription: 'Stackable plastic pallet tray, 60x40x15cm, HDPE, vented base, 30kg load, nestable when empty.', features: ['60x40 cm footprint', 'Vented base for airflow', 'Stackable when full, nestable when empty', '30 kg load capacity'], specifications: ['Dimensions: 60x40x15 cm', 'Material: HDPE', 'Load: 30 kg', 'Color: Blue'] },

  // ---- Warehouse Equipment > Trolleys & Baskets (3) ----
  { sr: 29, name: 'Platform Hand Trolley 150kg', ndNumber: 'ND-1029', barcode: '6291000010297', itemCode: 'TRL-PLT-150', price: 28.500, showroom: 18, basement: 16, lowStockThreshold: 8, isVisible: true, status: 'published', departmentSlug: 'warehouse-equipment', categorySlug: 'trolleys-and-baskets', madeIn: 'China', overview: 'Folding platform hand trolley, 150kg load, 4 castors, foldable handle.', shortDescription: 'Folding platform trolley, 150kg load, 90x60cm deck, 4 castors (2 swivel w/ brake), foldable handle.', features: ['150 kg load capacity', '90x60 cm steel deck', '4 castors (2 swivel + brake)', 'Foldable handle for storage'], specifications: ['Load: 150 kg', 'Deck: 90x60 cm', 'Castors: 4x 100 mm', 'Folded size: 90x60x15 cm'] },
  { sr: 30, name: 'Folding Crate Trolley 300kg', ndNumber: 'ND-1030', barcode: '6291000010303', itemCode: 'TRL-CRT-300', price: 52.000, showroom: 8, basement: 7, lowStockThreshold: 5, isVisible: true, status: 'published', departmentSlug: 'warehouse-equipment', categorySlug: 'trolleys-and-baskets', madeIn: 'China', overview: 'Folding crate trolley with mesh sides, 300kg load, removable sides.', shortDescription: 'Folding crate trolley, 300kg load, 80x60x80cm, 3 removable mesh sides, 2 swivel + 2 fixed castors.', features: ['300 kg load capacity', '3 removable mesh sides', 'Folds flat for storage', 'Heavy-duty tubular steel'], specifications: ['Load: 300 kg', 'Dimensions: 80x60x80 cm', 'Castors: 4x 125 mm', 'Material: Powder-coated steel'] },
  { sr: 31, name: 'Heavy Duty Stock Picking Trolley', ndNumber: 'ND-1031', barcode: '6291000010310', itemCode: 'TRL-PCK-HD', price: 89.000, showroom: 4, basement: 4, lowStockThreshold: 3, isVisible: true, status: 'published', departmentSlug: 'warehouse-equipment', categorySlug: 'trolleys-and-baskets', madeIn: 'China', overview: 'Stock picking trolley with steps, 250kg load, 3 shelves, integrated ladder.', shortDescription: 'Stock picking trolley, 250kg load, 3 shelves, 3-step integrated ladder, handrail, 4 castors.', features: ['250 kg load capacity', '3 metal shelves', '3-step integrated ladder', 'Safety handrail'], specifications: ['Load: 250 kg', 'Shelves: 3', 'Ladder: 3 steps', 'Dimensions: 100x60x150 cm'] },

  // ---- Warehouse Equipment > Forklifts & Pallets (4) ----
  { sr: 32, name: 'Manual Pallet Jack 2.5 Ton', ndNumber: 'ND-1032', barcode: '6291000010327', itemCode: 'PAL-JAK-2.5T', price: 125.000, showroom: 6, basement: 6, lowStockThreshold: 4, isVisible: true, status: 'published', departmentSlug: 'warehouse-equipment', categorySlug: 'forklifts-and-pallets', madeIn: 'China', overview: 'Manual hydraulic pallet jack, 2.5 ton, 1150mm fork, 3-position handle.', shortDescription: 'Manual pallet jack, 2500kg capacity, 1150x550mm forks, 200mm lift, 3-position control handle.', features: ['2500 kg capacity', '1150 x 550 mm forks', '200 mm lift height', '3-position handle (lift/neutral/lower)'], specifications: ['Capacity: 2500 kg', 'Fork size: 1150x550 mm', 'Lift: 200 mm', 'Steering: 210 degrees'] },
  { sr: 33, name: 'Electric Pallet Stacker 1 Ton', ndNumber: 'ND-1033', barcode: '6291000010334', itemCode: 'STK-ELC-1T', price: 890.000, showroom: 1, basement: 2, lowStockThreshold: 2, isVisible: true, status: 'published', departmentSlug: 'warehouse-equipment', categorySlug: 'forklifts-and-pallets', madeIn: 'China', overview: 'Electric walkie pallet stacker, 1 ton, 3.2m lift, 24V battery.', shortDescription: 'Electric pallet stacker, 1000kg capacity, 3200mm lift, 24V/210Ah battery, integrated charger.', features: ['1000 kg capacity', '3200 mm max lift', '24V / 210Ah battery', 'Electric drive + lift'], specifications: ['Capacity: 1000 kg', 'Lift: 3200 mm', 'Battery: 24V / 210Ah', 'Charge: 8 hours'] },
  { sr: 34, name: 'Wooden Pallet 120x100cm', ndNumber: 'ND-1034', barcode: '6291000010341', itemCode: 'PAL-WD-120', price: 9.500, showroom: 90, basement: 90, lowStockThreshold: 40, isVisible: true, status: 'published', departmentSlug: 'warehouse-equipment', categorySlug: 'forklifts-and-pallets', madeIn: 'India', overview: 'Standard EUR/ISO wooden pallet, 120x100cm, 1500kg load, heat-treated.', shortDescription: '1200x1000mm wooden pallet, 1500kg static load, heat-treated ISPM-15 compliant, reusable.', features: ['1200x1000 mm EUR size', '1500 kg static load', 'ISPM-15 heat treated', '9-block base'], specifications: ['Dimensions: 1200x1000 mm', 'Load static: 1500 kg', 'Material: Pine + plywood blocks', 'Standard: ISO 6780'] },
  { sr: 35, name: 'Plastic Pallet 120x100cm', ndNumber: 'ND-1035', barcode: '6291000010358', itemCode: 'PAL-PLA-120', price: 18.500, showroom: 48, basement: 47, lowStockThreshold: 20, isVisible: true, status: 'published', departmentSlug: 'warehouse-equipment', categorySlug: 'forklifts-and-pallets', madeIn: 'India', overview: 'Plastic pallet 120x100cm, 1000kg load, hygienic, nestable, food-grade.', shortDescription: '1200x1000mm HDPE plastic pallet, 1000kg static load, 4-way entry, nestable, food-grade.', features: ['1200x1000 mm', '1000 kg static load', '4-way forklift entry', 'HDPE food-grade, nestable'], specifications: ['Dimensions: 1200x1000 mm', 'Load static: 1000 kg', 'Material: HDPE', 'Entry: 4-way'] },

  // ---- Warehouse Equipment > Heavy Duty Racking (5) ----
  { sr: 36, name: 'Selective Pallet Racking 4 Tier', ndNumber: 'ND-1036', barcode: '6291000010365', itemCode: 'RAK-SEL-4T', price: 245.000, showroom: 7, basement: 7, lowStockThreshold: 4, isVisible: true, status: 'published', departmentSlug: 'warehouse-equipment', categorySlug: 'heavy-duty-racking', madeIn: 'China', overview: '4-tier selective pallet racking bay, 2000kg/tier, adjustable, 4m height.', shortDescription: '4-tier selective pallet racking, 2000kg per tier, 4000x2700x1000mm, bolted frame, adjustable beams.', features: ['2000 kg load per tier', '4 tiers, adjustable beam height', 'Bolted upright frame', 'Powder-coated blue/orange'], specifications: ['Dimensions: 4000x2700x1000 mm', 'Tiers: 4', 'Load per tier: 2000 kg', 'Beam length: 2700 mm'] },
  { sr: 37, name: 'Long Span Shelving 2m', ndNumber: 'ND-1037', barcode: '6291000010372', itemCode: 'SHL-LS-2M', price: 115.000, showroom: 5, basement: 4, lowStockThreshold: 3, isVisible: true, status: 'published', departmentSlug: 'warehouse-equipment', categorySlug: 'heavy-duty-racking', madeIn: 'China', overview: '2m long span shelving unit, 4 tiers, 500kg/tier, hand-loaded.', shortDescription: 'Long span shelving, 2000x2000x600mm, 4 tiers, 500kg per tier, steel deck, boltless assembly.', features: ['500 kg load per tier', '4 tiers, boltless assembly', 'Steel deck panels', 'Adjustable shelf height'], specifications: ['Dimensions: 2000x2000x600 mm', 'Tiers: 4', 'Load per tier: 500 kg', 'Material: Powder-coated steel'] },
  { sr: 38, name: 'Cantilever Rack 3m', ndNumber: 'ND-1038', barcode: '6291000010389', itemCode: 'RAK-CAN-3M', price: 385.000, showroom: 2, basement: 2, lowStockThreshold: 2, isVisible: false, status: 'draft', departmentSlug: 'warehouse-equipment', categorySlug: 'heavy-duty-racking', madeIn: 'China', overview: '3m cantilever rack for long loads, 6 arms, 1000kg/arm, single-sided. Hidden — special order, requires site survey before sale.', shortDescription: 'Single-sided cantilever rack, 3000mm H, 6 adjustable arms, 1000kg per arm, for timber/pipe.', features: ['1000 kg load per arm', '6 adjustable arms', 'Single-sided configuration', 'Base + upright bolted'], specifications: ['Height: 3000 mm', 'Arms: 6', 'Arm length: 800 mm', 'Load per arm: 1000 kg'] },
  { sr: 39, name: 'Steel Mezzanine Floor Panel', ndNumber: 'ND-1039', barcode: '6291000010396', itemCode: 'MEZ-STL-PNL', price: 65.000, showroom: 4, basement: 3, lowStockThreshold: 3, isVisible: false, status: 'published', departmentSlug: 'warehouse-equipment', categorySlug: 'heavy-duty-racking', madeIn: 'China', overview: 'Steel mezzanine floor panel 2x1m, 500kg/m2 load, anti-slip surface. Hidden — B2B project quote only, not for online sale.', shortDescription: 'Steel mezzanine floor panel, 2000x1000x40mm, 500kg/m2 uniform load, anti-slip checker plate.', features: ['500 kg/m2 uniform load', 'Anti-slip checker plate', 'Galvanised steel', 'Modular bolt-together'], specifications: ['Panel: 2000x1000x40 mm', 'Load: 500 kg/m2', 'Material: Galvanised steel', 'Surface: Checker plate'] },
  { sr: 40, name: 'Wire Mesh Decking 1.2x1m', ndNumber: 'ND-1040', barcode: '6291000010402', itemCode: 'DEC-WIR-12', price: 14.750, showroom: 60, basement: 60, lowStockThreshold: 25, isVisible: true, status: 'published', departmentSlug: 'warehouse-equipment', categorySlug: 'heavy-duty-racking', madeIn: 'India', overview: 'Wire mesh decking for pallet racking, 1200x1000mm, 1500kg capacity, flared channel.', shortDescription: 'Wire mesh decking, 1200x1000mm, 1500kg uniform capacity, flared channel supports, fits standard pallet rack.', features: ['1500 kg uniform capacity', 'Flared channel supports', 'Fits standard pallet rack', 'Galvanised wire mesh'], specifications: ['Dimensions: 1200x1000 mm', 'Load: 1500 kg', 'Mesh: 50x100 mm', 'Material: Galvanised steel'] },

  // ---- Out of stock variants (drives the Out-of-Stock KPI) ----
]

// ---------------------------------------------------------------------------
// Customer data — 25 Kuwait-style customers
// ---------------------------------------------------------------------------
type CustomerSeed = {
  firstName: string
  lastName: string
  email: string
  phone: string
  city: string
  address: string
  riskLevel: 'green' | 'yellow' | 'red'
  riskReason?: string
  riskNotes?: string
}

// Mix of Kuwaiti, Egyptian, Indian, Filipino, Syrian names typical of Kuwait.
const CUSTOMERS: CustomerSeed[] = [
  // Green — normal customers (18)
  { firstName: 'Ahmad', lastName: 'Al-Sabah', email: 'ahmad.alsabah@gmail.com', phone: '+965 9988 1234', city: 'Kuwait City', address: 'Block 4, Jabriya St 12, House 45', riskLevel: 'green' },
  { firstName: 'Mohammed', lastName: 'Al-Kharafi', email: 'm.kharafi@hotmail.com', phone: '+965 9667 2345', city: 'Salmiya', address: 'Block 9, Salem Al Mubarak St, Bldg 23, Apt 7', riskLevel: 'green' },
  { firstName: 'Fahad', lastName: 'Al-Otaibi', email: 'fahad.otaibi@gmail.com', phone: '+965 9556 3456', city: 'Hawalli', address: 'Block 2, Ibn Khaldoun St, House 18', riskLevel: 'green' },
  { firstName: 'Noura', lastName: 'Al-Azmi', email: 'noura.azmi@yahoo.com', phone: '+965 9445 4567', city: 'Jahra', address: 'Block 6, Saad Al Abdullah St, House 89', riskLevel: 'green' },
  { firstName: 'Abdullah', lastName: 'Al-Rashed', email: 'a.rashed@gmail.com', phone: '+965 9334 5678', city: 'Kuwait City', address: 'Block 1, Fahad Al Salem St, Tower 8, Floor 12', riskLevel: 'green' },
  { firstName: 'Mariam', lastName: 'Al-Hajri', email: 'mariam.hajri@hotmail.com', phone: '+965 9223 6789', city: 'Farwaniya', address: 'Block 3, Al Farwaniya St, House 34', riskLevel: 'green' },
  { firstName: 'Rajesh', lastName: 'Kumar', email: 'rajesh.kumar@gmail.com', phone: '+965 6601 1122', city: 'Salmiya', address: 'Block 10, Baghdad St, Bldg 56, Apt 14', riskLevel: 'green' },
  { firstName: 'Priya', lastName: 'Sharma', email: 'priya.sharma@gmail.com', phone: '+965 6602 2233', city: 'Hawalli', address: 'Block 5, Tareq Bin Ziyad St, Bldg 12, Apt 3', riskLevel: 'green' },
  { firstName: 'Ahmed', lastName: 'Hassan', email: 'ahmed.hassan.eg@gmail.com', phone: '+965 6603 3344', city: 'Kuwait City', address: 'Block 7, Mubarak Al Kabeer St, Bldg 90, Apt 21', riskLevel: 'green' },
  { firstName: 'Fatima', lastName: 'Ibrahim', email: 'fatima.ibrahim@gmail.com', phone: '+965 6604 4455', city: 'Mahboula', address: 'Block 1, Fahaheel St, Bldg 5, Apt 9', riskLevel: 'green' },
  { firstName: 'John', lastName: 'Cruz', email: 'john.cruz@gmail.com', phone: '+965 6605 5566', city: 'Salmiya', address: 'Block 4, Amman St, Bldg 33, Apt 11', riskLevel: 'green' },
  { firstName: 'Maria', lastName: 'Santos', email: 'maria.santos@gmail.com', phone: '+965 6606 6677', city: 'Hawalli', address: 'Block 3, Beirut St, Bldg 18, Apt 6', riskLevel: 'green' },
  { firstName: 'Khaled', lastName: 'Al-Mutairi', email: 'khaled.mutairi@gmail.com', phone: '+965 9778 7890', city: 'Jahra', address: 'Block 1, Jahra St, House 78', riskLevel: 'green' },
  { firstName: 'Sara', lastName: 'Al-Dousari', email: 'sara.dousari@hotmail.com', phone: '+965 9889 8901', city: 'Farwaniya', address: 'Block 2, Farwaniya St, House 12', riskLevel: 'green' },
  { firstName: 'Yousef', lastName: 'Al-Ansari', email: 'yousef.ansari@gmail.com', phone: '+965 9900 9012', city: 'Kuwait City', address: 'Block 3, Al Shuhada St, Bldg 45, Apt 2', riskLevel: 'green' },
  { firstName: 'Aisha', lastName: 'Al-Fadhli', email: 'aisha.fadhli@gmail.com', phone: '+965 9011 0123', city: 'Salmiya', address: 'Block 7, Salmiya St, House 56', riskLevel: 'green' },
  { firstName: 'Vikram', lastName: 'Patel', email: 'vikram.patel@gmail.com', phone: '+965 6607 7788', city: 'Mahboula', address: 'Block 2, Fahaheel St, Bldg 14, Apt 5', riskLevel: 'green' },
  { firstName: 'Omar', lastName: 'Al-Bader', email: 'omar.bader@gmail.com', phone: '+965 9122 1234', city: 'Hawalli', address: 'Block 4, Tunis St, House 23', riskLevel: 'green' },

  // Yellow — warning customers (5)
  { firstName: 'Hussain', lastName: 'Al-Adwani', email: 'hussain.adwani@gmail.com', phone: '+965 9233 2345', city: 'Kuwait City', address: 'Block 2, Al Soor St, Bldg 11, Apt 4', riskLevel: 'yellow', riskReason: 'Previous late payment', riskNotes: 'Two orders paid 14+ days late in the past 6 months. Allowed to order but monitor closely.' },
  { firstName: 'Lina', lastName: 'Haddad', email: 'lina.haddad@gmail.com', phone: '+965 6608 8899', city: 'Salmiya', address: 'Block 5, Damascus St, Bldg 22, Apt 8', riskLevel: 'yellow', riskReason: 'Order returned — buyer remorse', riskNotes: 'Returned a high-value order citing wrong specification. Verify order details before dispatch.' },
  { firstName: 'Sandeep', lastName: 'Singh', email: 'sandeep.singh@gmail.com', phone: '+965 6609 9900', city: 'Farwaniya', address: 'Block 4, Farwaniya St, Bldg 67, Apt 12', riskLevel: 'yellow', riskReason: 'Disputed invoice', riskNotes: 'Disputed an invoice line item. Resolved but flagged for manual invoice review.' },
  { firstName: 'Tariq', lastName: 'Al-Sarraf', email: 'tariq.sarraf@gmail.com', phone: '+965 9344 3456', city: 'Hawalli', address: 'Block 1, Ibn Sina St, House 44', riskLevel: 'yellow', riskReason: 'Payment bounced once', riskNotes: 'One cheque bounced in Q1. Has since paid in cash. Cash or KNet only.' },
  { firstName: 'Grace', lastName: 'Reyes', email: 'grace.reyes@gmail.com', phone: '+965 6610 0011', city: 'Mahboula', address: 'Block 1, Fahaheel St, Bldg 9, Apt 14', riskLevel: 'yellow', riskReason: 'Incomplete delivery address', riskNotes: 'First delivery attempt failed due to wrong apartment number. Confirm address each order.' },

  // Red — high risk customers (2)
  { firstName: 'Nasser', lastName: 'Al-Fulan', email: 'nasser.fulan@gmail.com', phone: '+965 9455 4567', city: 'Kuwait City', address: 'Block 6, Mubarak Al Kabeer St, Bldg 3, Apt 1', riskLevel: 'red', riskReason: 'Multiple undelivered orders', riskNotes: 'Three orders returned undelivered. Customer not contactable on the registered phone. Require prepayment + address confirmation.' },
  { firstName: 'Imran', lastName: 'Khan', email: 'imran.khan@gmail.com', phone: '+965 6611 1122', city: 'Salmiya', address: 'Block 8, Amman St, Bldg 41, Apt 22', riskLevel: 'red', riskReason: 'Fraudulent chargeback', riskNotes: 'Filed a chargeback for a delivered order. Evidence submitted to bank. Hold all new orders until resolved.' },
]

// ---------------------------------------------------------------------------
// Order generation
// ---------------------------------------------------------------------------
type OrderStatus = 'pending' | 'processing' | 'packed' | 'shipped' | 'out-for-delivery' | 'delivered' | 'cancelled'
type PaymentStatus = 'unpaid' | 'paid' | 'refunded' | 'partially-paid'

// Realistic order mix across 50 orders.
// Dates spread across last 60 days: a few today, several this week, the rest older.
const STATUS_MIX: OrderStatus[] = [
  // Today (6): mix of new + processing + packed
  'pending', 'pending', 'processing', 'processing', 'packed', 'packed',
  // This week (14): shipped + out-for-delivery + delivered
  'shipped', 'shipped', 'out-for-delivery', 'out-for-delivery',
  'delivered', 'delivered', 'delivered', 'delivered',
  'pending', 'processing', 'packed', 'shipped',
  'delivered', 'cancelled',
  // Earlier (30): mostly delivered, some shipped, a couple cancelled
  'delivered', 'delivered', 'delivered', 'delivered', 'delivered', 'delivered',
  'delivered', 'delivered', 'delivered', 'delivered', 'delivered', 'delivered',
  'delivered', 'delivered', 'delivered', 'delivered', 'delivered', 'delivered',
  'shipped', 'shipped', 'shipped', 'shipped', 'shipped', 'shipped',
  'cancelled', 'cancelled', 'delivered', 'delivered', 'delivered', 'delivered',
]

// Day offsets from "today" (0 = today, negative = past).
// First 6 entries are today; next 14 are this week (1-6 days ago); rest 7-60 days.
const DAY_OFFSETS: number[] = [
  0, 0, 0, 0, 0, 0,                                                       // today
  -1, -1, -2, -2, -3, -3, -3, -4, -4, -5, -5, -5, -6, -6,               // this week
  -8, -9, -10, -11, -12, -13, -14, -15, -16, -17, -18, -19,            // earlier
  -20, -21, -22, -23, -24, -25, -26, -27, -28, -29, -30, -31,
  -32, -33, -34, -35, -36, -37, -38, -39, -40, -41, -42, -43,
]

// ---------------------------------------------------------------------------
// Main seed function
// ---------------------------------------------------------------------------
async function main() {
  const startedAt = new Date()
  const now = new Date()
  console.log('=== PRODUCTION REALISTIC SEED ===')
  console.log(`Started: ${startedAt.toISOString()}`)
  console.log('')

  // ---- Lookups -----------------------------------------------------------
  const [departments, categories, brands] = await Promise.all([
    db.department.findMany(),
    db.category.findMany(),
    db.brand.findMany(),
  ])
  const deptBySlug = new Map(departments.map((d) => [d.slug, d]))
  const catByKey = new Map(categories.map((c) => [`${c.departmentId}:${c.slug}`, c]))
  const brandBySlug = new Map(brands.map((b) => [b.slug, b]))

  const placeholderByDept: Record<string, string> = {
    'houseware': '/uploads/products/placeholder-houseware.png',
    'supermarket-equipment': '/uploads/products/placeholder-supermarket.png',
    'warehouse-equipment': '/uploads/products/placeholder-warehouse.png',
  }

  // ---- PHASE 3 — Products --------------------------------------------------
  console.log(`Phase 3 — Inserting ${PRODUCTS.length} realistic products...`)
  const createdProducts: Awaited<ReturnType<typeof db.product.create>>[] = []
  const usedSlugs = new Set<string>()

  for (const p of PRODUCTS) {
    const dept = deptBySlug.get(p.departmentSlug)
    if (!dept) throw new Error(`Department "${p.departmentSlug}" not found — run seed-hierarchy first.`)
    const cat = catByKey.get(`${dept.id}:${p.categorySlug}`)
    if (!cat) throw new Error(`Category "${p.categorySlug}" in department "${p.departmentSlug}" not found.`)
    const brand = p.brandSlug ? brandBySlug.get(p.brandSlug) : null
    const totalStock = p.showroom + p.basement
    const slug = slugify(p.name)
    const uniqueS = !usedSlugs.has(slug) ? slug : `${slug}-${p.sr}`
    usedSlugs.add(uniqueS)

    const product = await db.product.create({
      data: {
        sr: p.sr,
        productName: p.name,
        productOverview: p.overview,
        shortDescription: p.shortDescription,
        exceedEnglishDescription: p.shortDescription,
        ndNumber: p.ndNumber,
        barcode: p.barcode,
        itemCode: p.itemCode,
        madeIn: p.madeIn,
        price: p.price,
        shuwaikhShowroom: p.showroom,
        shuwaikhBasement: p.basement,
        totalWarehouses: totalStock,
        lowStockThreshold: p.lowStockThreshold,
        isVisible: p.isVisible,
        primaryImageUrl: placeholderByDept[p.departmentSlug],
        departmentId: dept.id,
        categoryId: cat.id,
        brandId: brand?.id ?? null,
        status: p.status,
        slug: uniqueS,
        metaTitle: p.name.length <= 60 ? p.name : p.name.substring(0, 57) + '...',
        metaDescription: p.shortDescription.length <= 160 ? p.shortDescription : p.shortDescription.substring(0, 157) + '...',
        keywords: [p.name, cat.name, dept.name].join(', '),
        // One primary image placeholder per product (department-level).
        images: {
          create: [{
            imageUrl: placeholderByDept[p.departmentSlug],
            thumbUrl: placeholderByDept[p.departmentSlug],
            isPrimary: true,
            sortOrder: 0,
          }],
        },
        features: p.features.length ? { create: p.features.map((f, i) => ({ feature: f, sortOrder: i })) } : undefined,
        specifications: p.specifications.length ? { create: p.specifications.map((s, i) => ({ specification: s, sortOrder: i })) } : undefined,
      },
    })
    createdProducts.push(product)
  }
  console.log(`  Inserted ${createdProducts.length} products.`)

  // ---- PHASE 3b — Variants + per-warehouse stock + opening ledger ---------
  // The Inventory dashboard reads from VariantInventory (the variant-based
  // stock system), not the legacy Product.shuwaikhShowroom/shuwaikhBasement
  // columns.  Create one default variant per product + two VariantInventory
  // rows (Showroom + Basement) + an opening stock-in ledger entry per row so
  // the Inventory page, valuation, and recent-transactions list all work.
  console.log(`Phase 3b — Creating variants + per-warehouse stock + opening ledger...`)
  const [showroomWh, basementWh] = await Promise.all([
    db.warehouse.findFirst({ where: { code: 'SHOWROOM' } }),
    db.warehouse.findFirst({ where: { code: 'BASEMENT' } }),
  ])
  if (!showroomWh || !basementWh) throw new Error('Showroom/Basement warehouses not found — run seed-warehouses first.')

  let variantCount = 0
  let inventoryCount = 0
  let ledgerCount = 0
  for (const p of PRODUCTS) {
    const product = createdProducts.find((cp) => cp.sr === p.sr)!
    // Single default variant per product.
    const variant = await db.productVariant.create({
      data: {
        productId: product.id,
        name: 'Default',
        sku: `${p.itemCode}-DEF`,
        barcode: `${p.barcode}-DEF`,
        price: p.price,
        isActive: true,
        sortOrder: 0,
      },
    })
    variantCount++

    // Per-warehouse stock-on-hand + opening ledger entry.
    const allocations = [
      { warehouse: showroomWh, qty: p.showroom },
      { warehouse: basementWh, qty: p.basement },
    ]
    for (const alloc of allocations) {
      // Always create a VariantInventory row (even with qty=0) so that
      // out-of-stock products appear in the Inventory dashboard's KPIs.
      await db.variantInventory.create({
        data: {
          variantId: variant.id,
          warehouseId: alloc.warehouse.id,
          quantity: alloc.qty,
        },
      })
      inventoryCount++
      if (alloc.qty <= 0) continue // no ledger entry for zero stock
      // Opening stock-in ledger row, back-dated 30-90 days ago.
      const receivedAt = new Date(now)
      receivedAt.setDate(receivedAt.getDate() - (30 + Math.floor(((p.sr * 7) % 60))))
      receivedAt.setHours(8 + (p.sr % 8), (p.sr * 3) % 60, 0, 0)

      await db.inventoryTransaction.create({
        data: {
          productId: product.id,
          variantId: variant.id,
          warehouseId: alloc.warehouse.id,
          type: 'stock-in',
          quantityBefore: 0,
          quantityChanged: alloc.qty,
          quantityAfter: alloc.qty,
          reason: 'Opening stock — initial receipt',
          referenceNumber: `RCPT-${String(p.sr).padStart(4, '0')}`,
          notes: 'Seeded initial inventory.',
          user: 'system',
          createdAt: receivedAt,
        },
      })
      ledgerCount++
    }
  }
  console.log(`  Created ${variantCount} variants, ${inventoryCount} inventory rows, ${ledgerCount} opening ledger entries.`)

  // ---- PHASE 4 — Customers -------------------------------------------------
  console.log(`Phase 4 — Inserting ${CUSTOMERS.length} Kuwait-style customers...`)
  const createdCustomers: Awaited<ReturnType<typeof db.customer.create>>[] = []
  for (const c of CUSTOMERS) {
    const customer = await db.customer.create({
      data: {
        firstName: c.firstName,
        lastName: c.lastName,
        email: c.email,
        phone: c.phone,
        normalizedPhone: normalizePhone(c.phone),
        city: c.city,
        address: c.address,
        country: 'Kuwait',
        riskLevel: c.riskLevel,
        riskReason: c.riskReason ?? null,
        riskNotes: c.riskNotes ?? null,
        riskFlaggedBy: c.riskLevel !== 'green' ? 'system@pim.local' : null,
        riskFlaggedAt: c.riskLevel !== 'green' ? new Date() : null,
        totalOrders: 0,
        totalSpend: 0,
      },
    })
    createdCustomers.push(customer)
  }
  console.log(`  Inserted ${createdCustomers.length} customers.`)
  const riskCounts = {
    green: createdCustomers.filter((c) => c.riskLevel === 'green').length,
    yellow: createdCustomers.filter((c) => c.riskLevel === 'yellow').length,
    red: createdCustomers.filter((c) => c.riskLevel === 'red').length,
  }
  console.log(`  Risk: green=${riskCounts.green}, yellow=${riskCounts.yellow}, red=${riskCounts.red}`)

  // ---- PHASE 5 — Orders ----------------------------------------------------
  console.log(`Phase 5 — Inserting ${STATUS_MIX.length} orders with realistic line items...`)

  // Seeded RNG for deterministic output (so re-running gives the same data).
  let seed = 20250623
  const rng = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296
    return seed / 4294967296
  }
  const pick = <T,>(arr: T[]): T => arr[Math.floor(rng() * arr.length)]

  // Only order from products that are visible AND have stock (out-of-stock
  // items should not appear on historical delivered orders).
  const orderableProducts = createdProducts.filter((p) => p.isVisible && p.totalWarehouses > 0)
  const createdOrders: Awaited<ReturnType<typeof db.order.create>>[] = []
  let orderSeq = 1

  for (let i = 0; i < STATUS_MIX.length; i++) {
    const status = STATUS_MIX[i]
    const dayOffset = DAY_OFFSETS[i] ?? -(7 + Math.floor(rng() * 50))
    const customer = pick(createdCustomers)
    // Realistic order size: 1-5 line items, qty 1-10 per line.
    const lineCount = 1 + Math.floor(rng() * 4)
    const lines: { product: typeof orderableProducts[number]; qty: number }[] = []
    for (let l = 0; l < lineCount; l++) {
      const product = pick(orderableProducts)
      const qty = 1 + Math.floor(rng() * 10)
      lines.push({ product, qty })
    }
    // Merge duplicate products in the same order.
    const merged = new Map<string, { product: typeof orderableProducts[number]; qty: number }>()
    for (const ln of lines) {
      const cur = merged.get(ln.product.id)
      if (cur) cur.qty += ln.qty
      else merged.set(ln.product.id, { product: ln.product, qty: ln.qty })
    }
    const finalLines = Array.from(merged.values())

    const subtotal = finalLines.reduce((sum, ln) => sum + ln.product.price! * ln.qty, 0)
    const tax = Math.round(subtotal * 0.0 * 1000) / 1000 // Kuwait has no VAT yet — keep 0
    const shipping = subtotal >= 100 ? 0 : 2.500 // free over 100 KWD
    const discount = status === 'cancelled' ? 0 : (rng() < 0.2 ? Math.round(subtotal * 0.05 * 1000) / 1000 : 0)
    const grandTotal = Math.round((subtotal + tax + shipping - discount) * 1000) / 1000

    // Dates depend on status.
    const orderDate = new Date(now)
    orderDate.setDate(orderDate.getDate() + dayOffset)
    // Ensure the time is in the PAST: for today (offset 0), use an hour
    // earlier than the current hour; for past days, any business-hour works.
    if (dayOffset === 0) {
      const currentHour = now.getHours()
      const safeHour = currentHour > 1 ? Math.floor(rng() * (currentHour - 1)) : 0
      orderDate.setHours(safeHour, Math.floor(rng() * 60), 0, 0)
    } else {
      orderDate.setHours(9 + Math.floor(rng() * 9), Math.floor(rng() * 60), 0, 0)
    }

    let shippedDate: Date | null = null
    let deliveredDate: Date | null = null
    if (status === 'shipped' || status === 'out-for-delivery' || status === 'delivered') {
      shippedDate = new Date(orderDate)
      shippedDate.setDate(shippedDate.getDate() + 1 + Math.floor(rng() * 2))
    }
    if (status === 'delivered') {
      deliveredDate = new Date(shippedDate!)
      deliveredDate.setDate(deliveredDate.getDate() + 1 + Math.floor(rng() * 3))
      // Ensure delivered is not in the future
      if (deliveredDate > now) deliveredDate = new Date(now)
    }

    let paymentStatus: PaymentStatus = 'unpaid'
    if (status === 'cancelled') paymentStatus = 'refunded'
    else if (status === 'delivered' || status === 'shipped' || status === 'out-for-delivery') paymentStatus = 'paid'
    else if (status === 'packed') paymentStatus = 'paid'
    else if (status === 'processing') paymentStatus = rng() < 0.5 ? 'paid' : 'partially-paid'
    else if (status === 'pending') paymentStatus = 'unpaid'

    const orderNumber = `ORD-${orderDate.getFullYear()}${String(orderDate.getMonth() + 1).padStart(2, '0')}${String(orderDate.getDate()).padStart(2, '0')}-${String(orderSeq).padStart(4, '0')}`
    orderSeq++

    const order = await db.order.create({
      data: {
        orderNumber,
        customerId: customer.id,
        status,
        paymentStatus,
        paymentMethod: paymentStatus !== 'unpaid' ? (rng() < 0.7 ? 'KNet' : 'Cash on Delivery') : null,
        subtotal: Math.round(subtotal * 1000) / 1000,
        tax,
        shipping,
        discount,
        grandTotal,
        notes: status === 'cancelled' ? 'Customer cancelled before dispatch.' : null,
        orderDate,
        expectedDate: status === 'pending' || status === 'processing' ? new Date(now.getTime() + 3 * 86400000) : null,
        shippedDate,
        deliveredDate,
        items: {
          create: finalLines.map((ln) => ({
            productId: ln.product.id,
            productName: ln.product.productName,
            quantity: ln.qty,
            unitPrice: ln.product.price!,
            lineTotal: Math.round(ln.product.price! * ln.qty * 1000) / 1000,
          })),
        },
      },
      include: { items: true },
    })
    createdOrders.push(order)

    // Update customer totals (skip cancelled — they don't count as spend).
    if (status !== 'cancelled') {
      await db.customer.update({
        where: { id: customer.id },
        data: {
          totalOrders: { increment: 1 },
          totalSpend: { increment: grandTotal },
        },
      })
    }
  }
  console.log(`  Inserted ${createdOrders.length} orders.`)
  const statusCounts: Record<string, number> = {}
  for (const o of createdOrders) statusCounts[o.status] = (statusCounts[o.status] || 0) + 1
  console.log(`  Status mix: ${JSON.stringify(statusCounts)}`)

  // ---- PHASE 6 — Invoices (shipped + delivered only) -----------------------
  console.log(`Phase 6 — Generating invoices for shipped + delivered orders...`)
  const invoiceableOrders = createdOrders.filter((o) => o.status === 'shipped' || o.status === 'delivered')
  let invoiceSeq = 1
  const createdInvoices: Awaited<ReturnType<typeof db.invoice.create>>[] = []
  for (const order of invoiceableOrders) {
    const invoiceNumber = `INV-${order.orderNumber.slice(4)}-${String(invoiceSeq).padStart(3, '0')}`
    invoiceSeq++
    const issuedDate = order.shippedDate ?? order.orderDate
    const dueDate = new Date(issuedDate)
    dueDate.setDate(dueDate.getDate() + 30)
    const paidDate = order.status === 'delivered' ? (order.deliveredDate ?? issuedDate) : null
    const invoice = await db.invoice.create({
      data: {
        invoiceNumber,
        orderId: order.id,
        amount: order.grandTotal,
        status: paidDate ? 'paid' : 'issued',
        issuedDate,
        dueDate,
        paidDate,
      },
    })
    createdInvoices.push(invoice)
  }
  console.log(`  Inserted ${createdInvoices.length} invoices.`)

  // ---- Final summary -------------------------------------------------------
  const elapsed = Date.now() - startedAt.getTime()
  console.log('')
  console.log('=== SEED COMPLETE ===')
  console.log(`Elapsed: ${elapsed} ms`)
  console.log('')
  console.log('Final counts:')
  console.log(`  Products:   ${createdProducts.length}`)
  console.log(`  Customers:  ${createdCustomers.length}`)
  console.log(`  Orders:     ${createdOrders.length}`)
  console.log(`  Invoices:   ${createdInvoices.length}`)

  await db.$disconnect()
}

main().catch((e) => {
  console.error('Seed failed:', e)
  process.exit(1)
})
