/** Design-path helpers for the workspace review mirror. */
import { describe, expect, it } from 'vitest'
import { sessionWorkspaceRoot, workspaceRelativePath } from '../src/client/design-path.ts'

const ROOT = '/home/me/workspace'

describe('sessionWorkspaceRoot', () => {
  it('prefers the projected working directory, then row projection, then header cwd', () => {
    expect(sessionWorkspaceRoot({
      projectionsBySession: { s1: { values: { workingDirectory: '/from/projection' } } },
      byId: { s1: { cwd: '/from/cwd', projectionValues: { workingDirectory: '/from/row-projection' } } },
    }, 's1')).toBe('/from/projection')
    expect(sessionWorkspaceRoot({
      byId: { s1: { cwd: '/from/cwd', projectionValues: { workingDirectory: '/from/row-projection' } } },
    }, 's1')).toBe('/from/row-projection')
    expect(sessionWorkspaceRoot({ byId: { s1: { cwd: '/from/cwd' } } }, 's1')).toBe('/from/cwd')
    expect(sessionWorkspaceRoot({ byId: { s1: { cwd: '' } } }, 's1')).toBeUndefined()
    expect(sessionWorkspaceRoot({ byId: {} }, 'missing')).toBeUndefined()
    expect(sessionWorkspaceRoot(undefined, 's1')).toBeUndefined()
    expect(sessionWorkspaceRoot({ projectionsBySession: { s1: { values: { workingDirectory: 42 } } } }, 's1')).toBeUndefined()
  })
})

describe('workspaceRelativePath', () => {
  it('leaves relative paths untouched', () => {
    expect(workspaceRelativePath('review-loop.design.html', ROOT)).toBe('review-loop.design.html')
    expect(workspaceRelativePath('./nested/a.design.html', ROOT)).toBe('nested/a.design.html')
    expect(workspaceRelativePath('nested\\a.design.html', ROOT)).toBe('nested/a.design.html')
    expect(workspaceRelativePath('review-loop.design.html', undefined)).toBe('review-loop.design.html')
  })

  it('strips the workspace root from absolute design paths', () => {
    expect(workspaceRelativePath(`${ROOT}/aurora-dashboard.design.html`, ROOT)).toBe('aurora-dashboard.design.html')
    expect(workspaceRelativePath(`${ROOT}/nested/sub/a.design.html`, ROOT)).toBe('nested/sub/a.design.html')
    expect(workspaceRelativePath(`${ROOT}/a.design.html`, `${ROOT}/`)).toBe('a.design.html')
    expect(workspaceRelativePath('C:\\work\\ws\\a.design.html', 'C:\\work\\ws')).toBe('a.design.html')
    expect(workspaceRelativePath('/work/ws/a.design.html', '/work/ws/')).toBe('a.design.html')
  })

  it('returns an absolute fallback when the root is unknown or does not contain the design', () => {
    expect(workspaceRelativePath(`${ROOT}/a.design.html`, undefined)).toBe(`${ROOT}/a.design.html`)
    expect(workspaceRelativePath(`${ROOT}/a.design.html`, '')).toBe(`${ROOT}/a.design.html`)
    expect(workspaceRelativePath('/other/place/a.design.html', ROOT)).toBe('/other/place/a.design.html')
    expect(workspaceRelativePath(ROOT, ROOT)).toBeUndefined()
  })

  it('returns undefined for empty paths', () => {
    expect(workspaceRelativePath(undefined, ROOT)).toBeUndefined()
    expect(workspaceRelativePath('', ROOT)).toBeUndefined()
    expect(workspaceRelativePath('./', ROOT)).toBeUndefined()
  })
})
