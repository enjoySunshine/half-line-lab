// Minimal local build, mirroring build.mjs but without the missing gulp utils.
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
const Prepro = require('prepro')
const fs = require('node:fs')
const path = require('node:path')

const root = path.resolve(import.meta.dirname, '..')
const options = require('../src/options.js')
options.load = false
options.hosted = false

const prepro = new Prepro()
prepro.evaluate(path.join(root, 'src', 'constants.js'))
prepro.setup(() => ({ __options: options }))
const code = prepro.process(path.join(root, 'src', 'paper.js'))
const dist = path.join(root, 'dist')
fs.mkdirSync(dist, { recursive: true })
fs.writeFileSync(path.join(dist, 'paper-full.js'), code)
fs.cpSync(
  path.join(root, 'src', 'node'),
  path.join(dist, 'node'),
  { recursive: true }
)
console.log('built', path.join(dist, 'paper-full.js'), code.length, 'bytes')
