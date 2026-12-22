// Uses Playwright from the frontend dependencies, or a copy found through NODE_PATH. Nothing is installed here.
const path = require('node:path')
module.exports = (() => {
  try { return require(require.resolve('playwright', { paths: [path.join(__dirname, '../../../frontend')] })) }
  catch (error) { if (error.code !== 'MODULE_NOT_FOUND') throw error }
  return require('playwright')
})()
