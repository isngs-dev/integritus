import { formsByShop } from './forms'
import { spOf } from './speedway'
import { surveyOf } from './usls'
import type { Filters, Rec } from './types'

/**
 * Shops that have a form but no row in the assignment sheet. They are real, submitted forms, so the analytics
 * count them: each one becomes a stand-in record built from the form itself (status "Not in sheet").
 */
export function formOnlyRecs(all: Rec[]): Rec[] {
  const known = new Set(all.filter(r => !r.demo).map(r => r.shopId))
  const out: Rec[] = []
  formsByShop.forEach((versions, shopId) => {
    if (known.has(shopId)) return
    const f = versions[versions.length - 1]
    const st = spOf(f.id)?.st ?? surveyOf(f)?.forms[f.id]?.st ?? ''
    out.push({
      key: `form-${shopId}`, shopId, dueDate: f.dueDate, shopDate: f.shopDate, formName: f.title, shopCode: '', shopName: '',
      state: st, country: 'US', shopper: f.shopper, status: 'Not in sheet', source: 'forms', demo: false,
    })
  })
  return out
}

/** the form-only shops can't be matched against shop-level filters, so they join only while those are unset */
export const shopFiltersActive = (f: Filters) => !!(f.from || f.to || f.months.length || f.shoppers.length || f.statuses.length || f.states.length || f.shopQuery)

export function withFormOnly(recs: Rec[], all: Rec[], f: Filters): Rec[] {
  if (shopFiltersActive(f)) return recs
  const fo = formOnlyRecs(all)
  return [...recs, ...(f.projects.length ? fo.filter(r => f.projects.includes(r.formName)) : fo)]
}
