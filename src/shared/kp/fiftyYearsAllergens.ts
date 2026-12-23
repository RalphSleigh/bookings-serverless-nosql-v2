export const fiftyYearsAllergens = {
  celery: 'Celery',
  gluten: 'Cereals containing gluten (wheat, barley and oats)',
  crustaceans: 'Crustaceans (such as prawns, crab and lobster)',
  eggs: 'Eggs',
  fish: 'Fish',
  lupin: 'Lupin',
  milk: 'Milk',
  molluscs: 'Molluscs (such as mussels and oysters)',
  mustard: 'Mustard',
  peanuts: 'Peanuts',
  sesame: 'Sesame',
  soybeans: 'Soybeans',
  sulphites: 'Sulphur dioxide and sulphites (at concentrations above ten parts per million)',
  treeNuts: 'Tree nuts',
  quorn: 'Quorn',
} as const

export type FiftyYearsAllergen = keyof typeof fiftyYearsAllergens
export const fiftyYearsAllergenKeys = Object.keys(fiftyYearsAllergens) as FiftyYearsAllergen[]