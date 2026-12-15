/**
 * Static invariants for the multi-screen Aurora demo. These guard the contract
 * the 0.5/0.6 e2e suite relies on (root id, Tweak control order, legacy
 * selectors) while the demo also declares screens, prototype links, tokens and
 * component states.
 */
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

/**
 * Resolve the demo from the checkout root, not the process cwd: `check-dsh`
 * copies only src/tests/skill into `.compat/<version>/` and runs vitest there,
 * so cwd-relative reads fail while the real designs/ directory still sits at
 * the repository root a few levels up.
 */
function locateAurora(): string {
  let current = dirname(fileURLToPath(import.meta.url))
  for (let depth = 0; depth < 8; depth += 1) {
    const candidate = join(current, 'designs', 'aurora-dashboard.design.html')
    if (existsSync(candidate)) return candidate
    const parent = dirname(current)
    if (parent === current) break
    current = parent
  }
  throw new Error('designs/aurora-dashboard.design.html not found from the test checkout')
}

const html = readFileSync(locateAurora(), 'utf8')
const script = /<script>([\s\S]*?)<\/script>/.exec(html)?.[1] ?? ''
const styles = Array.from(html.matchAll(/<style>([\s\S]*?)<\/style>/g)).map((match) => match[1] ?? '').join('\n')

describe('Aurora demo: multi-screen structure', () => {
  it('keeps the legacy root and declares screens with labels, order and initial visibility', () => {
    expect(html).toContain('<div\n  id="aurora-app"')
    expect(html).toMatch(/data-dp-screens="switch"/)
    const screens = Array.from(html.matchAll(/<main\b[^>]*data-dp-screen="([^"]+)"[^>]*>/g)).map((match) => match[0])
    expect(screens.map((tag) => /data-dp-screen="([^"]+)"/.exec(tag)?.[1])).toEqual(['dashboard', 'orders', 'analytics'])
    expect(html).toContain('data-dp-screen="dashboard" data-dp-screen-label="总览" data-dp-screen-active="true"')
    expect(html).toContain('data-dp-screen="orders" data-dp-screen-label="订单" hidden')
    expect(html).toContain('data-dp-screen="analytics" data-dp-screen-label="分析" hidden')
  })

  it('only points data-dp-goto and hash links at declared screens', () => {
    const declared = new Set(Array.from(html.matchAll(/data-dp-screen="([^"]+)"/g)).map((match) => match[1]!))
    const gotos = Array.from(html.matchAll(/data-dp-goto="([^"]+)"/g)).map((match) => match[1]!)
    expect(gotos.length).toBeGreaterThan(6)
    for (const id of gotos) {
      if (id === '__back') continue
      expect(declared.has(id)).toBe(true)
    }
    expect(gotos).toContain('orders')
    expect(gotos).toContain('analytics')
    expect(gotos).toContain('dashboard')
    // One hash-style prototype anchor exercises the `a[href="#screen"]` path too.
    expect(html).toContain('href="#analytics" data-dp-goto="analytics"')
    for (const match of html.matchAll(/href="#([^"]+)"/g)) {
      if (match[1] === '') continue
      expect(declared.has(match[1]!)).toBe(true)
    }
  })

  it('keeps the script valid and wires screen/state events', () => {
    expect(script.length).toBeGreaterThan(5000)
    expect(() => new Function(script)).not.toThrow()
    expect(script).toContain("addEventListener('dsh-design-screen'")
    expect(script).toContain("addEventListener('dsh-design-state'")
    expect(script).toContain("new CustomEvent('dsh-design-state-request'")
    expect(script).toContain('data-dp-screen-active')
  })

  it('defers chart renders out of the ResizeObserver callback so narrow cards cannot loop', () => {
    // Regression: a synchronous render inside the chart ResizeObserver tripped
    // Chrome's "ResizeObserver loop completed with undelivered notifications"
    // in the 319px inline card and surfaced as a bridge script error.
    expect(script).not.toContain('new ResizeObserver(() => renderChart())')
    expect(script).toContain('new ResizeObserver(scheduleChart).observe(chartHost)')
    expect(script).toContain("window.addEventListener('resize', scheduleChart)")
    expect(script).toMatch(/requestAnimationFrame\(\(\) => \{\s*if \(chartHost\.clientWidth === lastChartWidth\) return;\s*renderChart\(\);/)
    // Idempotent chart output avoids redundant DOM writes (and RO re-notifies).
    expect(script).toContain('if (svg !== lastChartMarkup)')
    expect(script).toContain('if (legendMarkup !== lastLegendMarkup)')
  })

  it('keeps the shared rail, topbar and legacy screen content selectors', () => {
    for (const selector of [
      'id="au-crumb-current"',
      'id="au-chart-card"',
      'id="au-chart-svg"',
      'id="au-chart-title"',
      'id="au-order-scope"',
      'id="au-orders-body"',
      'id="au-all-orders-body"',
      'id="au-orders-card"',
      'id="au-activity"',
      'id="au-report"',
      'id="au-export"',
    ]) {
      expect(html).toContain(selector)
    }
    expect(html).toContain('查看今日报告')
    expect(html).toContain('导出数据')
    expect(html).toContain('data-metric="orders"')
    expect(html).toContain('data-au-dialog="au-report"')
    expect(html).toContain('data-au-dialog="au-export"')
    // Shared chrome lives outside the screen sections.
    const rail = html.indexOf('class="au-rail"')
    const firstScreen = html.indexOf('data-dp-screen="dashboard"')
    expect(rail).toBeGreaterThan(0)
    expect(rail).toBeLessThan(firstScreen)
    // Orders/analytics screens reuse the state/table hooks.
    expect(html).toContain('data-au-order-filter="refunded"')
    expect(html).toContain('id="au-page-scope"')
  })
})

describe('Aurora demo: Tweak controls stay in 0.5 order', () => {
  it('keeps the three Tweak groups and their control order', () => {
    const startChrome = script.indexOf('const chrome = new Tweak')
    const startChart = script.indexOf('const chart = new Tweak')
    const startTable = script.indexOf('const table = new Tweak')
    expect(startChrome).toBeGreaterThan(0)
    expect(startChart).toBeGreaterThan(startChrome)
    expect(startTable).toBeGreaterThan(startChart)
    const chrome = script.slice(startChrome, startChart)
    const chart = script.slice(startChart, startTable)
    const table = script.slice(startTable)
    const labels = (block: string): string[] =>
      Array.from(block.matchAll(/\.add(?:Slider|ColorPicker|Toggle|Select)\(state, '[^']+',\s*\{\s*label:\s*'([^']+)'/g)).map(
        (match) => match[1]!,
      )
    expect(labels(chrome)).toEqual([
      '主题色',
      '圆角',
      '界面密度',
      '字号缩放',
      '卡片风格',
      '侧栏',
      '团队动态',
      '主视觉渐变',
      '指标迷你图',
    ])
    expect(labels(chart)).toEqual(['图表类型', '时间范围', '图表高度', '目标线', '网格', '图表色', '图例'])
    expect(labels(table)).toEqual(['显示行数', '行密度', '客户头像', '来源列', '订单状态'])
  })

  it('keeps first-slider/first-color/first-checkbox and select indices stable for the e2e checks', () => {
    const controls = Array.from(script.matchAll(/\.add(Slider|ColorPicker|Toggle|Select)\(state, '([^']+)'/g)).map((match) => ({
      kind: match[1]!,
      key: match[2]!,
    }))
    expect(controls.filter((control) => control.kind === 'Slider')[0]).toEqual({ kind: 'Slider', key: 'radius' })
    expect(controls.filter((control) => control.kind === 'ColorPicker')[0]).toEqual({ kind: 'ColorPicker', key: 'accent' })
    expect(controls.filter((control) => control.kind === 'Toggle')[0]).toEqual({ kind: 'Toggle', key: 'showActivity' })
    const selects = controls.filter((control) => control.kind === 'Select').map((control) => control.key)
    expect(selects).toEqual(['density', 'cardStyle', 'sidebar', 'chartType', 'range', 'tableDensity', 'status'])
    expect(selects[3]).toBe('chartType')
    expect(selects.at(-1)).toBe('status')
  })
})

describe('Aurora demo: design tokens', () => {
  it('declares :root --dp-token-* values with literal fallbacks and contrast-safe semantic ink', () => {
    for (const token of [
      '--dp-token-color-surface',
      '--dp-token-color-surface-2',
      '--dp-token-color-surface-3',
      '--dp-token-color-text',
      '--dp-token-color-muted',
      '--dp-token-color-faint',
      '--dp-token-color-line',
      '--dp-token-color-line-2',
      '--dp-token-color-ok',
      '--dp-token-color-warn',
      '--dp-token-color-danger',
      '--dp-token-color-info',
      '--dp-token-color-accent-ink',
      '--dp-token-font-sans',
      '--dp-token-radius-control',
      '--dp-token-layout-max',
      '--dp-token-space-gutter',
    ]) {
      expect(styles).toMatch(new RegExp(`${token.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&')}\\s*:`))
    }
    expect(styles).toContain('--dp-token-color-faint: light-dark(#6b7280, #8b92a2)')
    expect(styles).toContain('--dp-token-color-ok: light-dark(#096b4b, #4bd6a4)')
    expect(styles).toContain('--dp-token-color-info: light-dark(#1d56c9, #7aa7ff)')
    expect(styles).toContain('--dp-token-color-warn: light-dark(#7a4e0b, #efc36a)')
    expect(styles).toContain('--dp-token-color-danger: light-dark(#a62b2b, #f08f8f)')
    expect(styles).toContain('--dp-token-color-accent-ink: light-dark(#4f3fc4, #cfc8ff)')
    // Every usage keeps a literal fallback so the demo renders without the bridge.
    const fallbacks = Array.from(styles.matchAll(/var\((--dp-token-[a-z0-9-]+),\s*([^)]+)\)/g))
    expect(fallbacks.length).toBeGreaterThan(12)
    expect(fallbacks.some((match) => match[1] === '--dp-token-color-ok')).toBe(true)
    expect(fallbacks.some((match) => match[1] === '--dp-token-color-chart')).toBe(true)
    expect(fallbacks.some((match) => match[1] === '--dp-token-shadow-card')).toBe(true)
  })

  it('declares data-dp-tokens on the root and mirrors those tokens in CSS', () => {
    const match = /data-dp-tokens='([^']+)'/.exec(html)
    expect(match).not.toBeNull()
    expect(JSON.parse(match![1]!)).toEqual({
      'color-chart': '#16b8a6',
      'shadow-card': '0 24px 50px -34px rgba(15, 20, 35, 0.5)',
      'motion-fast': '0.15s',
    })
    expect(styles).toContain('var(--dp-token-color-chart')
    expect(styles).toContain('var(--dp-token-shadow-card')
    expect(styles).toContain('var(--dp-token-motion-fast')
  })

  it('keeps the accessibility contrast fixes (primary button, accent ink, no anchor color override)', () => {
    // Primary buttons must keep white ink on the accent fill.
    expect(styles).not.toMatch(/#aurora-app button,\s*#aurora-app input\s*\{[^}]*color:\s*inherit/)
    expect(styles).toContain('#aurora-app button, #aurora-app input { font: inherit; }')
    expect(styles).toContain('.au-btn-primary { background: var(--accent); color: #fff;')
    // Anchors must not inherit a color that overrides .au-nav a.active.
    expect(styles).not.toMatch(/#aurora-app a\s*\{[^}]*color:\s*inherit/)
    expect(styles).toContain('.au-nav a.active { background: var(--accent-soft); color: var(--accent-ink); }')
    expect(styles).toContain('.au-avatar {')
    expect(styles).toContain('color: var(--accent-ink);')
    // Search input meets the 24px target height.
    expect(styles).toContain('.au-search input { flex: 1; min-width: 0; min-height: 24px;')
  })
})

describe('Aurora demo: component states', () => {
  it('declares the state list and deterministic banners/rows for each state', () => {
    expect(html).toContain('data-dp-states="default,loading,empty,error"')
    expect(html).toContain('id="au-state-banner"')
    expect(html).toContain('id="au-state-banner-text"')
    expect(html).toContain('id="au-state-retry"')
    expect(html).toContain('id="au-chart-placeholder"')
    for (const text of [
      '正在加载最新数据…',
      '暂无数据，试试调整筛选条件或稍后再看。',
      '数据加载失败，请重试。',
      '正在加载订单…',
      '暂无订单数据',
      '订单加载失败，请重试',
      '正在加载图表…',
      '暂无图表数据',
      '图表加载失败，请重试',
    ]) {
      expect(script).toContain(text)
    }
    expect(script).toContain("window.addEventListener('dsh-design-state', () => applyDesignState())")
    expect(script).toContain("app.setAttribute('data-dp-state', 'default')")
  })
})
