/**
 * Host-side annotation overlay: draws the draft/active comment's shapes over
 * the sandboxed preview and captures pointer drags for the Box, Arrow and
 * Freehand tools.
 *
 * Coordinates are the captured viewport's CSS pixels: the SVG `viewBox` is the
 * viewport size while the layer covers the (possibly scaled) frame, so stored
 * shapes and exported evidence share one coordinate space. Only the drawing
 * layer takes pointer events; otherwise the iframe keeps receiving clicks for
 * element picking and design interaction.
 */
import { useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent, ReactElement } from 'react'
import type { Point, ReviewShape } from '../../shared/review.ts'
import type { Rect } from '../../shared/types.ts'
import {
  SHAPE_COLOR,
  clampShape,
  isDrawableShape,
  makeArrow,
  makeBox,
  makeFreehand,
  pointFromClient,
  shapeColor,
} from '../annotation.ts'
import type { DrawTool, Viewport } from '../annotation.ts'

export interface AnnotationOverlayProps {
  /** Captured viewport size in CSS pixels. */
  readonly viewport: Viewport
  /** Shapes to draw (draft or active located comment). */
  readonly shapes: readonly ReviewShape[]
  /** Element bounding box to outline, when known. */
  readonly anchorRect?: Rect
  /** Active drawing tool; null renders a non-interactive evidence layer. */
  readonly tool: DrawTool | null
  /** Commit one finished, clamped shape. */
  readonly onAddShape: (shape: ReviewShape) => void
  /** Optional anchor label drawn next to the element outline. */
  readonly anchorLabel?: string
  /** Cap on recorded shapes; drawing stops silently at the host limit. */
  readonly maxShapes?: number
}

interface Drawing {
  readonly tool: DrawTool
  start: Point
  current: Point
  points: Point[]
}

function arrowHead(shape: Extract<ReviewShape, { kind: 'arrow' }>, color: string): string {
  const angle = Math.atan2(shape.to.y - shape.from.y, shape.to.x - shape.from.x)
  const size = Math.max(8, Math.min(16, Math.hypot(shape.to.x - shape.from.x, shape.to.y - shape.from.y) * 0.35))
  const left = { x: shape.to.x + Math.cos(angle + Math.PI * 0.82) * size, y: shape.to.y + Math.sin(angle + Math.PI * 0.82) * size }
  const right = { x: shape.to.x + Math.cos(angle - Math.PI * 0.82) * size, y: shape.to.y + Math.sin(angle - Math.PI * 0.82) * size }
  return `${shape.to.x},${shape.to.y} ${left.x},${left.y} ${right.x},${right.y}`
}

function ShapePath({ shape, preview = false }: { shape: ReviewShape; preview?: boolean }): ReactElement {
  const color = shapeColor(shape)
  const opacity = preview ? 0.72 : 1
  const strokeWidth = preview ? 2 : 2.4
  switch (shape.kind) {
    case 'box':
      return (
        <rect
          className="dp-shape dp-shape-box"
          data-shape="box"
          x={shape.rect.x}
          y={shape.rect.y}
          width={shape.rect.w}
          height={shape.rect.h}
          rx={3}
          fill={color}
          fillOpacity={0.12 * opacity}
          stroke={color}
          strokeWidth={strokeWidth}
          strokeDasharray={preview ? '5 3' : undefined}
          vectorEffect="non-scaling-stroke"
        />
      )
    case 'arrow':
      return (
        <g className="dp-shape dp-shape-arrow" data-shape="arrow" opacity={opacity}>
          <line
            x1={shape.from.x}
            y1={shape.from.y}
            x2={shape.to.x}
            y2={shape.to.y}
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
          <polygon points={arrowHead(shape, color)} fill={color} />
        </g>
      )
    case 'freehand':
      return (
        <polyline
          className="dp-shape dp-shape-freehand"
          data-shape="freehand"
          points={shape.points.map((point) => `${point.x},${point.y}`).join(' ')}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity={opacity}
          vectorEffect="non-scaling-stroke"
        />
      )
  }
}

function buildShape(drawing: Drawing): ReviewShape | null {
  switch (drawing.tool) {
    case 'box':
      return makeBox(drawing.start, drawing.current)
    case 'arrow':
      return makeArrow(drawing.start, drawing.current)
    case 'freehand':
      return makeFreehand(drawing.points)
  }
}

/**
 * Render the annotation overlay.
 * @param props - viewport, existing shapes, active tool and shape callback.
 * @returns the overlay element.
 */
export function AnnotationOverlay(props: AnnotationOverlayProps): ReactElement {
  const { viewport, tool } = props
  const layerRef = useRef<HTMLDivElement>(null)
  const drawingRef = useRef<Drawing | null>(null)
  const [preview, setPreview] = useState<ReviewShape | null>(null)
  const interactive = tool !== null

  const pointOf = (event: ReactPointerEvent<HTMLDivElement>): Point | null => {
    const layer = layerRef.current
    if (!layer) return null
    const rect = layer.getBoundingClientRect()
    return pointFromClient(event.clientX, event.clientY, rect, viewport)
  }

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>): void => {
    if (!interactive || tool === null) return
    if (event.button !== undefined && event.button !== 0) return
    const point = pointOf(event)
    if (!point) return
    event.preventDefault()
    event.stopPropagation()
    try {
      event.currentTarget.setPointerCapture?.(event.pointerId)
    } catch {
      // Pointer capture is best-effort (unsupported in some test DOMs).
    }
    drawingRef.current = { tool, start: point, current: point, points: [point] }
    setPreview(buildShape(drawingRef.current))
  }

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>): void => {
    const drawing = drawingRef.current
    if (!drawing) return
    const point = pointOf(event)
    if (!point) return
    event.preventDefault()
    drawing.current = point
    if (drawing.tool === 'freehand') {
      const last = drawing.points[drawing.points.length - 1]
      if (!last || Math.hypot(point.x - last.x, point.y - last.y) >= 2) {
        if (drawing.points.length < 500) drawing.points.push(point)
      }
    }
    const next = buildShape(drawing)
    setPreview(next === null ? null : clampShape(next, viewport))
  }

  const finish = (commit: boolean): void => {
    const drawing = drawingRef.current
    drawingRef.current = null
    setPreview(null)
    if (!drawing || !commit) return
    const shape = buildShape(drawing)
    if (!shape || !isDrawableShape(shape)) return
    if (props.maxShapes !== undefined && props.shapes.length >= props.maxShapes) return
    props.onAddShape(clampShape(shape, viewport))
  }

  const onPointerUp = (event: ReactPointerEvent<HTMLDivElement>): void => {
    if (!drawingRef.current) return
    event.preventDefault()
    event.stopPropagation()
    try {
      event.currentTarget.releasePointerCapture?.(event.pointerId)
    } catch {
      // Ignore: the pointer may not have been captured.
    }
    finish(true)
  }

  const onPointerCancel = (): void => {
    finish(false)
  }

  const hasContent = props.shapes.length > 0 || props.anchorRect !== undefined || preview !== null
  if (!hasContent && !interactive) return <></>

  return (
    <div
      ref={layerRef}
      className={`dp-shape-layer${interactive ? ' is-drawing' : ''}${tool !== null ? ` is-tool-${tool}` : ''}`}
      data-dp-shape-layer=""
      data-tool={tool ?? undefined}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
    >
      <svg
        className="dp-shape-svg"
        viewBox={`0 0 ${viewport.width} ${viewport.height}`}
        preserveAspectRatio="none"
        aria-hidden="true"
        focusable="false"
      >
        {props.anchorRect !== undefined ? (
          <g className="dp-shape-anchor" data-dp-anchor="">
            <rect
              x={props.anchorRect.x}
              y={props.anchorRect.y}
              width={props.anchorRect.w}
              height={props.anchorRect.h}
              rx={3}
              fill="rgba(91, 141, 239, 0.14)"
              stroke="#5b8def"
              strokeWidth={2}
              strokeDasharray="6 4"
              vectorEffect="non-scaling-stroke"
            />
            {props.anchorLabel !== undefined && props.anchorLabel.length > 0 ? (
              <text
                className="dp-shape-anchor-label"
                x={Math.max(4, props.anchorRect.x)}
                y={props.anchorRect.y > 18 ? props.anchorRect.y - 6 : props.anchorRect.y + props.anchorRect.h + 14}
                fontSize={11}
                fill="#5b8def"
              >
                {props.anchorLabel.length > 48 ? `${props.anchorLabel.slice(0, 47)}…` : props.anchorLabel}
              </text>
            ) : null}
          </g>
        ) : null}
        {props.shapes.map((shape, index) => (
          <ShapePath key={`${index}-${shape.kind}`} shape={shape} />
        ))}
        {preview !== null ? <ShapePath shape={preview} preview /> : null}
      </svg>
    </div>
  )
}

/** Shared default color for new inline shapes (matches the evidence exporter). */
export const OVERLAY_SHAPE_COLOR = SHAPE_COLOR
