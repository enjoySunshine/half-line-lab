// Reproduction harness for the tspan dx/dy + fill round-trip problem.
// Run with: node scripts/repro.mjs
const paper = require('../dist/paper-full.js')
const { JSDOM } = require('jsdom')

const dom = new JSDOM('<html><body></body></html>', {
  url: 'file://' + process.cwd() + '/'
})
global.self = dom.window
global.window = dom.window
global.document = dom.window.document
global.navigator = dom.window.navigator
global.DOMParser = dom.window.DOMParser
global.XMLSerializer = dom.window.XMLSerializer
global.getComputedStyle = dom.window.getComputedStyle

const scope = new paper.PaperScope()
scope.setup()
const { PointText, project } = scope

// 原稿（灯单）: 锚点 (10, 40)，字号 20。
// 第一个字「红」填纯红；第二个字「布」在后半句 tspan 里，
// 横移 dx=12，竖移 dy=8，填纯蓝。
function sourceSvg(dx, dy) {
  return `
<svg xmlns="http://www.w3.org/2000/svg" width="400" height="200">
  <text x="10" y="40" font-size="20" fill="#ff0000">红<tspan dx="${dx}" dy="${dy}" fill="#0000ff">布</tspan></text>
</svg>`
}

function importText(svg) {
  const item = project.importSVG(svg, { insert: false })
  // importSVG on a document returns the root <svg>-imported group:
  const text = item.children ? item.children[0] : item
  return text
}

function dump(label, text) {
  console.log('---', label)
  console.log('class       :', text._class)
  console.log('point       :', text.point.toString())
  console.log('content     :', JSON.stringify(text.content))
  console.log('fontSize    :', text.fontSize)
  console.log('fillColor   :', text.fillColor && text.fillColor.toCSS(true))
  console.log('bounds      :', text.bounds.toString())
  const runs = text.runs
  for (let i = 0; i < runs.length; i++) {
    const r = runs[i]
    console.log(
      '  run',
      i,
      JSON.stringify(r.content),
      'fill=',
      r.fillColor && r.fillColor.toCSS(true),
      'kerning=',
      r.letterKerning,
      'baselineShift=',
      r.baselineShift
    )
  }
  const out = text.exportSVG({ asString: true })
  console.log('exported SVG:\n' + out)
  return out
}

// 对照：同一处另写的普通「红布」，不带后半句
const plain = new PointText({
  point: [10, 40],
  content: '红布',
  fontSize: 20,
  fillColor: 'red'
})
console.log('=== plain reference ===')
console.log('plain bounds:', plain.bounds.toString())

console.log('\n=== import source (dx=12, dy=8) ===')
const text = importText(sourceSvg(12, 8))
dump('imported', text)

console.log('\n=== re-import the exported SVG (second round trip) ===')
const once = text.exportSVG({ asString: false })
const text2 = importText(once.ownerDocument
  ? new (new JSDOM().window.DOMParser)().parseFromString(
      new dom.window.XMLSerializer().serializeToString(once),
      'image/svg+xml'
    )
  : once)
dump('re-imported', text2)

console.log('\n=== change dx from 12 to 20 on the source ===')
const text3 = importText(sourceSvg(20, 8))
dump('imported dx=20', text3)
