// Verify the three tspanOffset placement modes and round-trip.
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

function sourceSvg(dx, dy) {
  return `<svg xmlns="http://www.w3.org/2000/svg">
  <text x="10" y="40" font-size="20" fill="#ff0000">红<tspan dx="${dx}" dy="${dy}" fill="#0000ff">布</tspan></text>
</svg>`
}

function importText(svg, opts) {
  const item = scope.project.importSVG(svg, Object.assign({ insert: false }, opts))
  return item.children ? item.children[0] : item
}

const plain = new scope.PointText({
  point: [10, 40],
  content: '红布',
  fontSize: 20,
  fillColor: 'red'
})
console.log('plain (no tspan) bounds :', plain.bounds.toString())
console.log('plain point            :', plain.point.toString())

for (const mode of ['advance', 'gap', 'item']) {
  const t = importText(sourceSvg(12, 8), { tspanOffset: mode })
  const layout = t._getLayout()[0]
  const blue = layout.pieces.find((p) => p.content === '布')
  const red = layout.pieces.find((p) => p.content === '红')
  console.log('\n=== mode:', mode, '===')
  console.log('point        :', t.point.toString())
  console.log('bounds       :', t.bounds.toString())
  console.log('red  piece x :', red.x, 'y:', layout.y + red.y)
  console.log('blue piece x :', blue.x, 'y:', layout.y + blue.y)
  console.log('runs         :', t.runs.map((r) =>
    r.content + ':' + (r.fillColor && r.fillColor.toCSS(true)) +
    '/k' + r.letterKerning + '/b' + r.baselineShift))
  const exported = t.exportSVG({ asString: true })
  const m = exported.match(/<tspan[^>]*dx="([^"]+)"[^>]*dy="([^"]+)"[^>]*>/)
  console.log('exported dx/dy:', m && m[1], m && m[2])
}
