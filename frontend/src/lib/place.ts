const STATES: Record<string, string> = {
  Alabama: 'AL',
  Alaska: 'AK',
  Arizona: 'AZ',
  Arkansas: 'AR',
  California: 'CA',
  Colorado: 'CO',
  Connecticut: 'CT',
  Delaware: 'DE',
  Florida: 'FL',
  Georgia: 'GA',
  Hawaii: 'HI',
  Idaho: 'ID',
  Illinois: 'IL',
  Indiana: 'IN',
  Iowa: 'IA',
  Kansas: 'KS',
  Kentucky: 'KY',
  Louisiana: 'LA',
  Maine: 'ME',
  Maryland: 'MD',
  Massachusetts: 'MA',
  Michigan: 'MI',
  Minnesota: 'MN',
  Mississippi: 'MS',
  Missouri: 'MO',
  Montana: 'MT',
  Nebraska: 'NE',
  Nevada: 'NV',
  'New Hampshire': 'NH',
  'New Jersey': 'NJ',
  'New Mexico': 'NM',
  'New York': 'NY',
  'North Carolina': 'NC',
  'North Dakota': 'ND',
  Ohio: 'OH',
  Oklahoma: 'OK',
  Oregon: 'OR',
  Pennsylvania: 'PA',
  'Rhode Island': 'RI',
  'South Carolina': 'SC',
  'South Dakota': 'SD',
  Tennessee: 'TN',
  Texas: 'TX',
  Utah: 'UT',
  Vermont: 'VT',
  Virginia: 'VA',
  Washington: 'WA',
  'West Virginia': 'WV',
  Wisconsin: 'WI',
  Wyoming: 'WY',
  'District of Columbia': 'DC',
}

const POSTCODE = /^\d{5}(-\d{4})?$/
const TRAILING_POSTCODE = /\s+\d{5}(-\d{4})?$/

/**
 * `Dallas, Texas, United States` becomes `Dallas, TX`, with or without a postcode after the state. A street address
 * keeps its street and city: `2100 South 4501 West, Salt Lake City, Utah 84120, United States` becomes
 * `2100 South 4501 West, Salt Lake City, UT`.
 */
export function shortPlace(label: string): string {
  const parts = label
    .split(',')
    .map((part) => part.trim())
    .filter((part) => part && part !== 'United States')
  if (parts.length > 1 && POSTCODE.test(parts.at(-1) ?? '')) {
    parts.pop()
  }
  const last = parts.at(-1)
  if (last) {
    parts[parts.length - 1] = last.replace(TRAILING_POSTCODE, '')
  }
  const abbreviation = STATES[parts.at(-1) ?? '']
  if (parts.length < 2 || !abbreviation) {
    return parts.join(', ')
  }
  return [...parts.slice(-3, -1), abbreviation].join(', ')
}
