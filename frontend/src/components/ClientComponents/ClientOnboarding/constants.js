// Constants and Label Mappings for Client Care Preferences

export const SUPPORT_CATEGORIES = [
  'core_supports',
  'capacity_building',
  'capital_supports',
  'support_coordination',
  'community_participation'
]

export const PREFERRED_WORKER_GENDER = ['any', 'male', 'female', 'non-binary']
export const PREFERRED_AGE_GROUP = ['any', '18-25', '26-40', '41-60', '60+']
export const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']
export const TIME_SLOTS = ['morning', 'afternoon', 'evening']

export const DAY_LABELS = {
  mon: 'Monday',
  tue: 'Tuesday',
  wed: 'Wednesday',
  thu: 'Thursday',
  fri: 'Friday',
  sat: 'Saturday',
  sun: 'Sunday',
}

export const DAY_SHORT_LABELS = {
  mon: 'Mon',
  tue: 'Tue',
  wed: 'Wed',
  thu: 'Thu',
  fri: 'Fri',
  sat: 'Sat',
  sun: 'Sun',
}

/** Rough windows for care scheduling UX — not hard booking constraints. */
export const TIME_SLOT_LABELS = {
  morning: 'Morning',
  afternoon: 'Afternoon',
  evening: 'Evening',
}

export const TIME_SLOT_HINTS = {
  morning: '6am–12pm',
  afternoon: '12–5pm',
  evening: '5–9pm',
}

export const WEEKDAYS = ['mon', 'tue', 'wed', 'thu', 'fri']
export const WEEKEND_DAYS = ['sat', 'sun']

/** One row per day, unique slots in canonical order, empty days dropped. */
export function normalizeAvailability(value) {
  if (!Array.isArray(value)) return []
  const byDay = new Map()
  for (const entry of value) {
    if (!entry?.day || !DAYS.includes(entry.day)) continue
    const bucket = byDay.get(entry.day) || new Set()
    for (const slot of entry.timeSlots || []) {
      if (TIME_SLOTS.includes(slot)) bucket.add(slot)
    }
    byDay.set(entry.day, bucket)
  }
  return DAYS.map((day) => {
    const slots = byDay.get(day)
    if (!slots?.size) return null
    return { day, timeSlots: TIME_SLOTS.filter((slot) => slots.has(slot)) }
  }).filter(Boolean)
}

// Display label mappings for better UI (human-readable)
export const SUPPORT_CATEGORY_LABELS = {
  'core_supports': 'Core Supports',
  'capacity_building': 'Capacity Building',
  'capital_supports': 'Capital Supports',
  'support_coordination': 'Support Coordination',
  'community_participation': 'Community Participation'
}

export const PREFERRED_WORKER_GENDER_LABELS = {
  'any': 'Any Gender',
  'male': 'Male',
  'female': 'Female',
  'non-binary': 'Non-Binary'
}

export const PREFERRED_AGE_GROUP_LABELS = {
  'any': 'Any Age',
  '18-25': '18-25 Years',
  '26-40': '26-40 Years',
  '41-60': '41-60 Years',
  '60+': '60+ Years'
}

// Dietary Restrictions Options
export const DIETARY_RESTRICTIONS = [
  'vegetarian',
  'vegan',
  'halal',
  'kosher',
  'gluten_free',
  'dairy_free',
  'diabetic',
  'low_sodium',
  'no_seafood',
  'allergies',
  'other'
]

export const DIETARY_RESTRICTION_LABELS = {
  'vegetarian': 'Vegetarian',
  'vegan': 'Vegan',
  'halal': 'Halal',
  'kosher': 'Kosher',
  'gluten_free': 'Gluten Free',
  'dairy_free': 'Dairy Free',
  'diabetic': 'Diabetic',
  'low_sodium': 'Low Sodium',
  'no_seafood': 'No Seafood',
  'allergies': 'Allergies',
  'other': 'Other'
}

// Common Experience Areas for Workers
export const COMMON_EXPERIENCE_AREAS = [
  'Disability Support',
  'Aged Care',
  'Mental Health Support',
  'Autism Spectrum Disorder',
  'Down Syndrome',
  'Intellectual Disability',
  'Physical Disability',
  'Cerebral Palsy',
  'Multiple Sclerosis',
  'Spinal Cord Injury',
  'Brain Injury',
  'Dementia Care',
  'Alzheimer\'s Care',
  'Palliative Care',
  'Respite Care',
  'Community Access',
  'Social Skills Development',
  'Personal Care',
  'Domestic Assistance',
  'Meal Preparation',
  'Medication Administration',
  'Transport Support',
  'Behavioral Support',
  'Communication Support',
  'Child Support',
  'Youth Support',
  'Family Support',
  'Crisis Intervention',
  'Trauma-Informed Care'
]

// Billing & Payment Constants
export const FUNDING_TYPES = [
  'self_funded',
  'plan_managed',
  'agency_managed',
  'private_insurance',
  'government',
  'other'
]

export const FUNDING_TYPE_LABELS = {
  'self_funded': 'Self Funded',
  'plan_managed': 'Plan Managed',
  'agency_managed': 'Agency Managed',
  'private_insurance': 'Private Insurance',
  'government': 'Government',
  'other': 'Other'
}

export const PAYMENT_METHODS = [
  'invoice',
  'credit_card',
  'direct_debit',
  'manual',
  'other'
]

export const PAYMENT_METHOD_LABELS = {
  'invoice': 'Invoice',
  'credit_card': 'Credit Card',
  'direct_debit': 'Direct Debit',
  'manual': 'Manual Payment',
  'other': 'Other'
}

// Australian States
export const AUSTRALIAN_STATES = [
  'NSW',
  'VIC',
  'QLD',
  'WA',
  'SA',
  'TAS',
  'ACT',
  'NT'
]

export const AUSTRALIAN_STATE_LABELS = {
  'NSW': 'New South Wales',
  'VIC': 'Victoria',
  'QLD': 'Queensland',
  'WA': 'Western Australia',
  'SA': 'South Australia',
  'TAS': 'Tasmania',
  'ACT': 'Australian Capital Territory',
  'NT': 'Northern Territory'
}

