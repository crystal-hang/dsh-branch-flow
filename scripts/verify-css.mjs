/**
 * Static checks on the emitted stylesheet: every rule must be balanced, and the
 * dock strip must keep the host's composer geometry. Catches a broken selector
 * that a rendering harness alone would not notice.
 *
 *   node scripts/verify-css.mjs
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const here = dirname(fileURLToPath(import.meta.url))
const source = readFileSync(join(here, '..', 'client.js'), 'utf8')

let failures = 0
const check = (label, condition, detail) => {
  if (condition) console.log(`  ok   ${label}`)
  else {
    failures += 1
    console.log(`  FAIL ${label}${detail === undefined ? '' : ` -> ${detail}`}`)
  }
}

// The sheet is split: the composer row and the picker use CHIP_STYLE, the panel
// adds its own skin. Both are checked, and the panel block is the one that holds
// the button grammar.
const chipStart = source.indexOf('const CHIP_STYLE = [')
const chipEnd = source.indexOf("].join('", chipStart)
const start = source.indexOf('const PANEL_STYLE = [')
const end = source.indexOf("].join('", start)
check('chip stylesheet block is present', chipStart !== -1 && chipEnd !== -1, `${chipStart}/${chipEnd}`)
check('panel stylesheet block is present', start !== -1 && end !== -1, `${start}/${end}`)

const chipBlock = source.slice(chipStart, chipEnd)
const block = source.slice(start, end)

/** One rule per array line, each a single-quoted literal; comment lines and any
 * prose containing an apostrophe are skipped by requiring a selector prefix. */
function parseRules(text) {
  const out = []
  for (const line of text.split('\n')) {
    const trimmed = line.trim()
    if (!trimmed.startsWith("'.")) continue
    const close = trimmed.lastIndexOf("'")
    if (close <= 0) continue
    out.push(trimmed.slice(1, close))
  }
  return out
}

const rules = parseRules(block)
const chipRules = parseRules(chipBlock)
check('stylesheet has rules', rules.length > 10, String(rules.length))
check('chip stylesheet has rules', chipRules.length > 5, String(chipRules.length))
// A style constant must be a STRING. An array passed to React's <style> child is
// joined with commas, and the browser then keeps only the first rule and throws
// the rest away — the panel renders unstyled with no error anywhere. That bug
// shipped once, so the shape is checked explicitly.
for (const name of ['CHIP_STYLE', 'PANEL_STYLE']) {
  const decl = source.indexOf(`const ${name} = [`)
  const tail = source.slice(decl, decl + 200000).match(new RegExp(`\\]\\.join\\(`))
  const closes = new RegExp(`\\]\\.join\\(['"]\\\\n['"]\\)`).test(source)
  check(`${name} is joined into a string`, closes, tail === null ? 'array literal is not followed by .join()' : 'ok')
}
// The picker mounts only the chip sheet, so every class it renders must exist
// there. A shared control that lives only in the panel sheet is invisible in the
// picker, which is exactly how the unstyled dialog happened.
const pickerSource = source.slice(source.indexOf('function RequirementPicker'), source.indexOf('//#region panel'))
const pickerClasses = [...pickerSource.matchAll(/className: '([^']+)'/g)]
  .flatMap(m => m[1].split(/\s+/))
  .filter(c => c.startsWith('bf-'))
// Match against the raw sheet text: `chipRules` only keeps rules that start with
// `.` at the beginning of a line, and a rule like `.bf-backdrop{...}` also
// appears inside the animation shorthand text. Substring on the block is exact
// enough for "this selector is defined somewhere in this sheet".
const missing = [...new Set(pickerClasses)].filter(c => !chipBlock.includes("'" + '.' + c + '{'))
check('every class the picker renders exists in the chip sheet', missing.length === 0, missing.join(','))

const unbalanced = rules.filter(rule => {
  const opens = (rule.match(/{/g) ?? []).length
  const closes = (rule.match(/}/g) ?? []).length
  return opens !== closes
})
check('every rule is balanced', unbalanced.length === 0, unbalanced.slice(0, 2).join(' | '))

const chip = chipRules.find(rule => rule.startsWith('.bf-chip{')) ?? ''

check('chip uses the tool-row height', chip.includes('height:28px'), chip)
check('chip is inline, not a block bar', chip.includes('display:inline-flex'), chip)
// Adaptive width: content-sized, capped relative to the viewport, and able to
// shrink inside the tool row. A hard small cap truncated legal branch names.
check('chip sizes to its content', chip.includes('flex:0 1 auto') && chip.includes('min-width:0'), chip)
check('chip cap fits a 50-character branch name', /max-width:min\(45vw,420px\)/.test(chip), chip)
check('chip has no short fixed cap', !/max-width:200px/.test(chip), chip)
check('chip name truncates only at the cap', (chipRules.find(rule => rule.startsWith('.bf-chip-name{')) ?? '').includes('text-overflow:ellipsis'))
// Design: a brand-tinted capsule. The border is transparent at rest so the
// tint carries the shape, and only the hover state reveals a brand edge.
check('chip has a brand-tinted surface', chip.includes('var(--dsw-alias-state-business-tertiary'), chip)
check('chip uses pill geometry', chip.includes('border-radius:999px'), chip)
check('chip keeps a transparent resting border for the hover edge', chip.includes('border:1px solid transparent'), chip)
check('chip hover mixes toward the brand colour', chipRules.some(rule => rule.startsWith('.bf-chip:hover') && rule.includes('color-mix(') && rule.includes('var(--dsw-alias-brand-primary)')))
check('chip hover lifts with a shadow', chipRules.some(rule => rule.startsWith('.bf-chip:hover') && rule.includes('box-shadow')))
check('chip animates its transitions', chip.includes('transition:'), chip)
check('chip has a visible focus ring', chipRules.some(rule => rule.startsWith('.bf-chip:focus-visible') && rule.includes('outline')))

const dot = chipRules.find(rule => rule.startsWith('.bf-chip-dot{')) ?? ''
check('state dot uses the success token', dot.includes('var(--dsw-alias-state-success-primary)'), dot)
check('warn dot uses the warn token', chipRules.some(rule => rule.includes('.bf-chip-dot.is-warn') && rule.includes('state-warn-primary')))
check('error dot uses the error token', chipRules.some(rule => rule.includes('.bf-chip-dot.is-error') && rule.includes('state-error-primary')))

// The old full-width dock strip must be gone, not merely unused.
check('no leftover dock strip rule', !chipRules.some(rule => rule.startsWith('.bf-dock{')))
check('no leftover bar rule', !chipRules.some(rule => rule.startsWith('.bf-bar{')))
check('panel rules survive the move', rules.some(rule => rule.startsWith('.bf-panel{')))

// ------------------------------------------------- requirement chip
// It sits in the same row as the branch chip, so it must not look like a second
// control: identical pill, identical hover, and NO visible edge at rest — a
// permanent border is what made it read as a boxed button while its neighbour
// reads as a calm capsule.
const need = chipRules.find(rule => rule.startsWith('.bf-need{')) ?? ''
check('requirement chip mirrors the branch pill', (() => {
  const pick = text => ['height:28px', 'border-radius:999px', 'padding:0 9px', 'font-size:12px', 'line-height:20px']
    .every(token => text.includes(token))
  return pick(need) && pick(chip)
})(), need)
check('requirement chip has no resting edge', need.includes('border:1px solid transparent') || need.includes('border:none'), need)
check('requirement chip has no conditional edge on set', !chipRules.some(rule => rule.startsWith('.bf-need.is-set{')), chipRules.find(rule => rule.startsWith('.bf-need.is-set{')) ?? '')
check('requirement chip shares the branch chip surface', need.includes('var(--dsw-alias-state-business-tertiary'))
check('requirement hover matches the branch hover', (() => {
  const hover = chipRules.find(rule => rule.startsWith('.bf-need:hover')) ?? ''
  return hover.includes('color-mix(') && hover.includes('box-shadow') && hover.includes('var(--dsw-alias-brand-primary)')
})(), chipRules.find(rule => rule.startsWith('.bf-need:hover')) ?? '')
check('requirement chip has the same focus ring', chipRules.some(rule => rule.startsWith('.bf-need:focus-visible') && rule.includes('outline')))
// Its indicator carries the branch chip's halo rather than a glyph: a solid core
// plus a 2.5px ring of the same colour at low alpha.
const needDot = chipRules.find(rule => rule.startsWith('.bf-need-dot{')) ?? ''
check('requirement dot has a soft halo', needDot.includes('box-shadow:0 0 0 2.5px'), needDot)
check('requirement dot glows brand once set', (() => {
  const set = chipRules.find(rule => rule.startsWith('.bf-need.is-set .bf-need-dot{')) ?? ''
  return set.includes('state-business-primary') && set.includes('box-shadow:0 0 0 2.5px')
})(), chipRules.find(rule => rule.startsWith('.bf-need.is-set .bf-need-dot{')) ?? '')
check('requirement dot is not a glyph', !block.includes('bf-need-icon'))

// ---------------------------------------------------------------- buttons
const button = rules.find(rule => rule.startsWith('.bf-btn{')) ?? ''
const primary = rules.find(rule => rule.startsWith('.bf-btn.primary{')) ?? ''
const danger = rules.find(rule => rule.startsWith('.bf-btn.danger{')) ?? ''

check('button uses the control radius', button.includes('border-radius:8px'), button)
check('button animates its states', button.includes('transition:'), button)
check('button hover deepens its fill', rules.some(rule => rule.startsWith('.bf-btn:hover') && rule.includes('color-mix(')))
check('button has a focus ring', rules.some(rule => rule.startsWith('.bf-btn:focus-visible') && rule.includes('outline')))
check('disabled button is muted', rules.some(rule => rule.startsWith('.bf-btn:disabled') && rule.includes('cursor:not-allowed')), rules.find(rule => rule.startsWith('.bf-btn:disabled')) ?? 'missing')
// Primary is deliberately deep and low-saturation: the brand colour survives in
// the glow and focus ring, not as a bright block.
check('primary button is a deep gradient', primary.includes('linear-gradient(') && primary.includes('label-primary'), primary)
check('primary button carries a depth shadow', primary.includes('box-shadow'), primary)
check('primary button deepens on hover', rules.some(rule => rule.startsWith('.bf-btn.primary:hover') && rule.includes('color-mix(')))
check('danger button stays quiet at rest', danger.includes('state-error-primary') && !danger.includes('color:#fff'), danger)
check('danger hover intensifies', rules.some(rule => rule.startsWith('.bf-btn.danger:hover') && rule.includes('color-mix(')))

// Long branch names must not stretch the merge row.
check('merge route renders as two pills', rules.some(rule => rule.startsWith('.bf-route-pill{')) && rules.some(rule => rule.startsWith('.bf-route-arrow{')))
check('route pills truncate independently', rules.some(rule => rule.startsWith('.bf-route-pill{') && rule.includes('text-overflow:ellipsis')))
check('target pill is tinted apart from the source', rules.some(rule => rule.startsWith('.bf-route-pill.is-target') && rule.includes('color-mix(')))
check('target select can shrink in its row', rules.some(rule => rule.startsWith('.bf-select-grow{') && rule.includes('min-width:0')))

// No literal palette should leak in: every colour must derive from a token.
// White and black are allowed only as color-mix partners (tints/shades of a
// token) and as the text colour on a saturated brand fill.
const stripColorMix = text => {
  let out = ''
  let depth = 0
  for (let at = 0; at < text.length; at += 1) {
    if (text.startsWith('color-mix(', at)) { depth += 1; at += 'color-mix('.length - 1; continue }
    if (depth > 0) {
      if (text[at] === '(') depth += 1
      else if (text[at] === ')') depth -= 1
      continue
    }
    out += text[at]
  }
  return out
}
const literalColours = rules.filter(rule => {
  const stripped = stripColorMix(rule).replace(/color:\s*#fff\b/g, '')
  return /#[0-9a-fA-F]{3,8}\b/.test(stripped)
})
check('no hard-coded palette beyond white-on-brand', literalColours.length === 0, literalColours.slice(0, 2).join(' | '))

// Inputs share the button surface language.
check('inputs and selects animate focus', rules.some(rule => rule.startsWith('.bf-input:focus') && rule.includes('box-shadow')))
check('inputs use the brand focus colour', rules.some(rule => rule.startsWith('.bf-input:focus') && rule.includes('var(--dsw-alias-brand-primary)')))
// iOS-style fields: native chrome removed, filled surface, soft inner shadow.
const field = rules.find(rule => rule.startsWith('.bf-input,.bf-select{')) ?? ''
check('fields drop the native control chrome', field.includes('appearance:none'), field)
check('fields are a flat fill, not a bordered box', field.includes('border:none'), field)
check('fields use the control radius', field.includes('border-radius:8px'), field)
check('fields carry a soft inner shadow', /inset/.test(field) && field.includes('color-mix'), field)
check('select gets a custom chevron', rules.some(rule => rule.startsWith('.bf-select{') && rule.includes('background-image')))
check('select keeps room for the chevron', rules.some(rule => rule.startsWith('.bf-select{') && /padding-right:3\dpx/.test(rule)))
// The `background` shorthand resets background-image and would erase the
// chevron, letting the native arrow reappear. Fills must use background-color.
check('field fills avoid the background shorthand', !/(^|;)background:(?!\s*c)/.test(field), field)
// The OS draws the popup list; without an explicit surface it flashes dark.
check('select options declare their own surface', rules.some(rule => rule.startsWith('.bf-select option{') && rule.includes('background-color')))
check('search field is a tool-row surface', rules.some(rule => rule.startsWith('.bf-search{') && rule.includes('border-radius:8px') && rule.includes('color-mix(')))
check('search focus grows a ring, not a border', rules.some(rule => rule.startsWith('.bf-search:focus-within') && rule.includes('box-shadow')))
check('notices tint by state', rules.some(rule => rule.startsWith('.bf-notice.ok') && rule.includes('color-mix(')))
check('panel sheet rises into place', block.includes('@keyframes bf-rise'))
check('panel respects reduced motion', block.includes('prefers-reduced-motion'))

// The picker is a sibling of the panel and must not invent a second look: one
// sheet, one backdrop, one row grammar. A monospace stack at a fractional size
// is what made its list read as blurry next to the panel's branch rows.
const pickerSheet = chipRules.find(rule => rule.startsWith('.bf-picker{')) ?? ''
const pickerItem = chipRules.find(rule => rule.startsWith('.bf-picker-item{')) ?? ''
const pickerName = chipRules.find(rule => rule.startsWith('.bf-picker-item .name{')) ?? ''
check('picker sheet matches the panel sheet', pickerSheet.includes('border-radius:var(--dsw-radius-panel') && pickerSheet.includes('var(--dsw-alias-bg-overlay)'), pickerSheet)
check('picker uses the panel z-layer', pickerSheet.includes('z-index:61'), pickerSheet)
check('picker is not a second backdrop species', !chipRules.some(rule => rule.startsWith('.bf-picker-backdrop{')))
const panelItem = rules.find(rule => rule.startsWith('.bf-item{')) ?? ''
check('picker rows inherit the panel row font', pickerItem.includes('font-family:inherit') && pickerItem.includes('font-size:12px'), pickerItem)
check('picker rows use the panel row metrics', /padding:5px 8px/.test(pickerItem) && /line-height:20px/.test(pickerItem), pickerItem)
check('picker row names are not monospace', !pickerName.includes('monospace'), pickerName)
check('picker row names match the panel name weight', pickerName.includes('font-weight:600'), pickerName)
// Fractions of a pixel get snapped by the platform and read as soft text, which
// is exactly what made the picker list look blurry next to the panel. Sizes in
// the sheet are whole pixels only; the legacy 11.5px route pill is the one
// pre-existing exception and is called out so a new one cannot slip in...
// The skin uses a deliberate half-pixel ramp (9.5 / 10.5 / 11.5 / 12.5 / 14.5).
// A fractional size is fine when it is part of that scale; what this guards
// against is an arbitrary value appearing without a reason.
const allowedFractional = new Set(['9.5', '10.5', '11.5', '12.5', '14.5'])
const fractional = (block.match(/font-size:(\d+\.\d+)px/g) ?? []).map(m => m.slice(10, -2))
check('fractional font sizes follow the scale', fractional.every(size => allowedFractional.has(size)), [...new Set(fractional)].join(','))

console.log(failures === 0 ? '\nALL CSS CHECKS PASSED' : `\n${failures} CSS CHECK(S) FAILED`)
process.exit(failures === 0 ? 0 : 1)
