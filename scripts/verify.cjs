// Round-trip and edge-case verification.
const assert = require('assert')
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
let failures = 0
function check(name, fn) {
  try {
    fn()
    console.log('PASS', name)
  } catch (e) {
    failures++
    console.log('FAIL', name, '-', e.message)
  }
}

function importText(svg, opts) {
  const item = scope.project.importSVG(svg, Object.assign({ insert: false }, opts))
  return item.children ? item.children[0] : item
}
function reimport(node, opts) {
  const str = new dom.window.XMLSerializer().serializeToString(node)
  return importText(str, opts)
}

const svg = (dx, dy, fill2) =>
  `<svg xmlns="http://www.w3.org/2000/svg"><text x="10" y="40" font-size="20" fill="#ff0000">红<tspan dx="${dx}" dy="${dy}" fill="${fill2}">布</tspan></text></svg>`

// 1. Pure, opaque colors and content preserved
check('import keeps content and two opaque pure colors', () => {
  const t = importText(svg(12, 8, '#0000ff'))
  assert.strictEqual(t.content, '红布')
  assert.strictEqual(t.runs[0].fillColor.toCSS(true), '#ff0000')
  assert.strictEqual(t.runs[1].fillColor.toCSS(true), '#0000ff')
  assert.strictEqual(t.runs[0].fillColor.alpha, 1)
  assert.strictEqual(t.runs[1].fillColor.alpha, 1)
})

// 2. Anchor stays at (10,40) in advance/gap; first letter at anchor
check('advance: anchor and first letter stay put', () => {
  const t = importText(svg(12, 8, '#0000ff'), { tspanOffset: 'advance' })
  assert.deepStrictEqual([t.point.x, t.point.y], [10, 40])
  const line = t._getLayout()[0]
  assert.strictEqual(line.pieces[0].x, 0)
})

// 3. dx moves the second letter (no overlap with plain text)
check('advance: second letter moved by dx, bounds differ from plain', () => {
  const plain = new scope.PointText({ point: [10, 40], content: '红布', fontSize: 20, fillColor: 'red' })
  const t = importText(svg(12, 8, '#0000ff'), { tspanOffset: 'advance' })
  assert.ok(!t.bounds.equals(plain.bounds), 'bounds must not coincide')
  const line = t._getLayout()[0]
  assert.strictEqual(line.pieces[1].x, 31)
})

// 4. Export carries the second clause with same dx/dy numbers
check('export writes tspan with the same dx and dy', () => {
  const t = importText(svg(12, 8, '#0000ff'))
  const node = t.exportSVG({ asString: false })
  const spans = node.querySelectorAll('tspan')
  assert.strictEqual(spans.length, 2)
  assert.strictEqual(spans[1].getAttribute('dx'), '12')
  assert.strictEqual(spans[1].getAttribute('dy'), '8')
  assert.strictEqual(spans[1].getAttribute('fill'), '#0000ff')
})

// 5. Changing 12 -> 20 changes both layout and exported number
check('dx change propagates to layout and exported text', () => {
  const t12 = importText(svg(12, 8, '#0000ff'))
  const t20 = importText(svg(20, 8, '#0000ff'))
  const x12 = t12._getLayout()[0].pieces[1].x
  const x20 = t20._getLayout()[0].pieces[1].x
  assert.ok(x20 > x12)
  assert.strictEqual(x12, 31)
  assert.strictEqual(x20, 39)
  const n20 = t20.exportSVG({ asString: false }).querySelectorAll('tspan')[1]
  assert.strictEqual(n20.getAttribute('dx'), '20')
})

// 6. Two round trips stay stable
check('double round trip is stable', () => {
  const t1 = importText(svg(12, 8, '#0000ff'))
  const n1 = t1.exportSVG({ asString: false })
  const t2 = reimport(n1)
  const n2 = t2.exportSVG({ asString: false })
  assert.strictEqual(
    new dom.window.XMLSerializer().serializeToString(n1),
    new dom.window.XMLSerializer().serializeToString(n2)
  )
  assert.strictEqual(t2.content, '红布')
  assert.strictEqual(t2.runs[1].fillColor.toCSS(true), '#0000ff')
})

// 7. Plain text without tspan is untouched and stays a single run
check('plain text without tspan is unaffected', () => {
  const plainSvg = `<svg xmlns="http://www.w3.org/2000/svg"><text x="10" y="40" font-size="20" fill="#ff0000">红布</text></svg>`
  const t = importText(plainSvg)
  assert.strictEqual(t.runs.length, 1)
  const node = t.exportSVG({ asString: false })
  assert.strictEqual(node.querySelectorAll('tspan').length, 0)
  assert.strictEqual(node.textContent, '红布')
})

// 8. Three modes place the second letter at different x
check('three modes give distinct second-letter positions', () => {
  const xs = ['advance', 'gap', 'item'].map((mode) => {
    const t = importText(svg(12, 8, '#0000ff'), { tspanOffset: mode })
    if (mode === 'item') {
      // item moves the whole item; compare global glyph position
      return t.matrix.getTranslation().x + t._getLayout()[0].pieces[1].x
    }
    return t._getLayout()[0].pieces[1].x
  })
  assert.strictEqual(new Set(xs).size, 3, 'positions: ' + xs.join(','))
})

// 9. dy only (no dx) still round-trips
check('dy-only offset round trips', () => {
  const dySvg = `<svg xmlns="http://www.w3.org/2000/svg"><text x="10" y="40" font-size="20" fill="#ff0000">红<tspan dy="8" fill="#0000ff">布</tspan></text></svg>`
  const t = importText(dySvg)
  const span = t.exportSVG({ asString: false }).querySelectorAll('tspan')[1]
  assert.strictEqual(span.getAttribute('dy'), '8')
  assert.strictEqual(span.hasAttribute('dx'), false)
})

// 10. Multi-tspan (three runs)
check('three runs with two tspans round trip', () => {
  const multi = `<svg xmlns="http://www.w3.org/2000/svg"><text x="10" y="40" font-size="20" fill="#ff0000">红<tspan dx="5" fill="#0000ff">布</tspan><tspan dx="7" fill="#00ff00">绿</tspan></text></svg>`
  const t = importText(multi)
  assert.strictEqual(t.content, '红布绿')
  assert.deepStrictEqual(t.runs.map((r) => r.fillColor.toCSS(true)), ['#ff0000', '#0000ff', '#00ff00'])
  const spans = t.exportSVG({ asString: false }).querySelectorAll('tspan')
  assert.strictEqual(spans.length, 3)
  assert.strictEqual(spans[1].getAttribute('dx'), '5')
  assert.strictEqual(spans[2].getAttribute('dx'), '7')
})

console.log(failures ? `\n${failures} FAILURE(S)` : '\nALL CHECKS PASSED')
process.exit(failures ? 1 : 0)
