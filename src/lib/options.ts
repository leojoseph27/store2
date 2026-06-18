// Master option lists for the dropdown fields in the PIM editor.
//
// These are seed catalogs — operators can still add a custom value at any
// time through the combobox "Add custom" affordance, so the lists here are
// just the common starting point.  When a product stores a value that isn't
// in the list (e.g. an imported Excel cell), it is merged in dynamically so
// it still appears as a selectable chip.

export const COUNTRIES: string[] = [
  'China',
  'Germany',
  'Hungary',
  'India',
  'Italy',
  'Kuwait',
  'Saudi Arabia',
  'Slovakia',
  'Spain',
  'Turkey',
  'UAE',
  'Ukraine',
  // Additional common origins for kitchenware / F&B suppliers.
  'Vietnam',
  'South Korea',
  'Japan',
  'France',
  'Portugal',
  'United Kingdom',
  'USA',
  'Egypt',
  'Jordan',
  'Bahrain',
  'Qatar',
  'Oman',
  'Lebanon',
  'Poland',
  'Czech Republic',
  'Netherlands',
  'Belgium',
  'Switzerland',
  'Sweden',
  'Taiwan',
  'Thailand',
  'Malaysia',
  'Indonesia',
  'Bangladesh',
  'Pakistan',
  'Brazil',
  'Mexico',
]

export const COLORS: string[] = [
  'Black',
  'White',
  'Red',
  'Blue',
  'Navy',
  'Green',
  'Forest Green',
  'Yellow',
  'Orange',
  'Pink',
  'Purple',
  'Brown',
  'Beige',
  'Ivory',
  'Grey',
  'Silver',
  'Gold',
  'Copper',
  'Bronze',
  'Charcoal',
  'Sand',
  'Turquoise',
  'Burgundy',
  'Natural Wood',
  'Transparent',
  'Multicolor',
]

export const MATERIALS: string[] = [
  'Stainless Steel',
  'Aluminium',
  'Cast Iron',
  'Carbon Steel',
  'Copper',
  'Tin',
  'Glass',
  'Borosilicate Glass',
  'Tempered Glass',
  'Ceramic',
  'Porcelain',
  'Stoneware',
  'Plastic',
  'PP Plastic',
  'ABS',
  'Tritan',
  'Silicone',
  'PTFE',
  'Wood',
  'Pakka Wood',
  'Acacia Wood',
  'Bamboo',
  'Marble',
  'Granite',
  'Melamine',
  'Fiberglass',
  'Rubber',
  'Leather',
  'Fabric',
]

/**
 * Merge a saved value that isn't part of the canonical list so it still
 * appears in the dropdown (e.g. values imported from Excel).
 */
export function withExtra(base: string[], extra: (string | null | undefined)[]): string[] {
  const set = new Set(base)
  for (const v of extra) {
    if (v && v.trim()) set.add(v.trim())
  }
  return Array.from(set)
}
