import { describe, expect, it } from 'vitest'
import {
  DESIGN_DEPTH_BASE_STYLE,
  buildFrameDocument,
  isFullDocument,
  relativeAssetSamples,
} from '../src/client/frame-doc.ts'
import { DESIGN_CSP } from '../src/client/csp.ts'

const bridge = '/* bridge */'

describe('buildFrameDocument', () => {
  it('wraps a fragment and puts the CSP before any design script', () => {
    const html = buildFrameDocument({
      html: '<div id="x">hi</div>',
      bridgeCode: bridge,
      payload: { v: 1, note: '</script><b>' },
      scheme: 'dark',
      csp: DESIGN_CSP,
    })
    expect(html.startsWith('<!doctype html><html><head>')).toBe(true)
    expect(html).toContain('<div id="x">hi</div>')
    const cspIndex = html.indexOf('Content-Security-Policy')
    const bridgeIndex = html.indexOf(bridge)
    expect(cspIndex).toBeGreaterThan(0)
    expect(cspIndex).toBeLessThan(bridgeIndex)
    expect(html).toContain('color-scheme:dark')
    expect(html).not.toContain('</script><b>')
    expect(html).toContain('\\u003c/script>')
  })

  it('detects full documents', () => {
    expect(isFullDocument('<!doctype html><html></html>')).toBe(true)
    expect(isFullDocument('<html lang="en"></html>')).toBe(true)
    expect(isFullDocument('<div></div>')).toBe(false)
  })

  it('injects into a full document and replaces an existing CSP', () => {
    const source =
      '<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="default-src \'none\'"><title>t</title></head><body><p>x</p></body></html>'
    const html = buildFrameDocument({
      html: source,
      bridgeCode: bridge,
      payload: { v: 1 },
      scheme: 'light',
      csp: 'default-src \'none\'',
    })
    const metas = html.match(/http-equiv="Content-Security-Policy"/g) ?? []
    expect(metas.length).toBe(1)
    expect(html.indexOf(bridge)).toBeGreaterThan(html.indexOf('<head'))
    expect(html).toContain('<p>x</p>')
  })

  it('keeps the bridge from closing its own script element', () => {
    const html = buildFrameDocument({
      html: '<div></div>',
      bridgeCode: 'const x = "</script>";',
      payload: null,
      scheme: 'light',
      csp: 'default-src none',
    })
    expect(html).toContain('<\\/script>')
  })

  it('delivers the screen baseline style before the design and after the CSP', () => {
    const html = buildFrameDocument({
      html: '<main data-dp-screen="home" hidden>home</main>',
      bridgeCode: bridge,
      payload: { v: 1 },
      scheme: 'light',
      csp: DESIGN_CSP,
    })
    expect(DESIGN_DEPTH_BASE_STYLE).toContain('[data-dp-screen][hidden]{display:none!important}')
    expect(html).toContain(`<style data-dsh-design-base>${DESIGN_DEPTH_BASE_STYLE}</style>`)
    const cspIndex = html.indexOf('Content-Security-Policy')
    const baseIndex = html.indexOf('data-dsh-design-base')
    const bridgeIndex = html.indexOf(bridge)
    const designIndex = html.indexOf('data-dp-screen="home"')
    expect(cspIndex).toBeGreaterThan(0)
    expect(cspIndex).toBeLessThan(baseIndex)
    expect(baseIndex).toBeLessThan(bridgeIndex)
    expect(bridgeIndex).toBeLessThan(designIndex)
  })

  it('injects the screen baseline style into full documents as well', () => {
    const source = '<!doctype html><html><head><title>t</title></head><body><section data-dp-screen="a">a</section></body></html>'
    const html = buildFrameDocument({
      html: source,
      bridgeCode: bridge,
      payload: { v: 1 },
      scheme: 'dark',
      csp: DESIGN_CSP,
    })
    expect(html.match(/data-dsh-design-base/g)?.length).toBe(1)
    expect(html).toContain('[data-dp-screen][hidden]{display:none!important}')
    expect(html.indexOf('Content-Security-Policy')).toBeLessThan(html.indexOf('data-dsh-design-base'))
    expect(html.indexOf('data-dsh-design-base')).toBeLessThan(html.indexOf(bridge))
  })
})

describe('relativeAssetSamples', () => {
  it('counts relative scripts, styles and images but not schemes or anchors', () => {
    const result = relativeAssetSamples(`
      <link rel="stylesheet" href="./a.css" />
      <script src="b.js"></script>
      <img src="https://example.com/c.png" />
      <img src="//cdn.example.com/d.png" />
      <a href="#top">top</a>
      <img src="data:image/png;base64,AA" />
      <img src="/abs/e.png" />
    `)
    expect(result.count).toBe(3)
    expect(result.samples).toEqual(['./a.css', 'b.js', '/abs/e.png'])
  })

  it('caps the sample list while keeping the full count', () => {
    const images = Array.from({ length: 20 }, (_, index) => `<img src="i${index}.png" />`).join('')
    const result = relativeAssetSamples(images)
    expect(result.count).toBe(20)
    expect(result.samples.length).toBe(8)
  })
})
