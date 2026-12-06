import type { CustomLayerInterface, CustomRenderMethodInput, Map as MapLibreMap } from 'maplibre-gl'

import type { Bounds } from '../../api/types'
import { mercatorY } from '../../lib/geo'
import { type PackedHeatmap } from './pack'
import { PLAY_STEP_MS } from './playback'
import { RAMP_TEXELS } from './ramps'
import { FRAGMENT, VERTEX } from './shaders'

const UNIFORMS = ['u_matrix', 'u_values', 'u_mask', 'u_ramp', 'u_size', 'u_frame', 'u_channel'] as const
const UNIT_QUAD = new Float32Array([0, 0, 1, 0, 0, 1, 1, 1])
const TWO_PI = Math.PI * 2

interface Gpu {
  gl: WebGL2RenderingContext
  program: WebGLProgram
  vao: WebGLVertexArrayObject
  buffer: WebGLBuffer
  uniforms: Record<(typeof UNIFORMS)[number], WebGLUniformLocation>
  ramp: WebGLTexture
  values: WebGLTexture | null
  mask: WebGLTexture | null
}

interface Fade {
  from: number
  start: number
}

/** Column-major 4x4 product `a * b`, in doubles so the camera and the grid placement never lose precision. */
function multiply(a: ArrayLike<number>, b: readonly number[]): Float32Array {
  const out = new Float32Array(16)
  for (let col = 0; col < 4; col++) {
    for (let row = 0; row < 4; row++) {
      let sum = 0
      for (let k = 0; k < 4; k++) {
        sum += (a[k * 4 + row] ?? 0) * (b[col * 4 + k] ?? 0)
      }
      out[col * 4 + row] = sum
    }
  }
  return out
}

function compile(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type)
  if (!shader) {
    throw new Error('Could not create a shader')
  }
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    throw new Error(`Heatmap shader failed to compile: ${gl.getShaderInfoLog(shader) ?? ''}`)
  }
  return shader
}

function linear(gl: WebGL2RenderingContext, target: number): void {
  gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.texParameteri(target, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(target, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
}

/**
 * A MapLibre custom layer that draws one quad over the padded grid. Every frame of every weather
 * layer sits in a texture array uploaded once per response; the fragment shader smooths, picks
 * the frame and colours it from a ramp texture, so scrubbing changes a uniform and nothing else.
 */
export class HeatmapLayer implements CustomLayerInterface {
  readonly type = 'custom'
  readonly renderingMode = '2d'
  private map: MapLibreMap | null = null
  private gpu: Gpu | null = null
  private packed: PackedHeatmap | null = null
  private placement: readonly number[] = []
  private rampTexels: Uint8Array<ArrayBuffer> | null = null
  private channel: readonly number[] = [1, 0, 0, 0]
  private uploaded = { data: false, ramp: false }
  private target = 0
  private shown = 0
  private fade: Fade | null = null

  constructor(readonly id: string) {}

  onAdd(map: MapLibreMap, gl: WebGLRenderingContext | WebGL2RenderingContext): void {
    if (!(gl instanceof WebGL2RenderingContext)) {
      throw new Error('The heatmap needs WebGL 2')
    }
    this.map = map
    const program = gl.createProgram()
    const vertex = compile(gl, gl.VERTEX_SHADER, VERTEX)
    const fragment = compile(gl, gl.FRAGMENT_SHADER, FRAGMENT)
    gl.attachShader(program, vertex)
    gl.attachShader(program, fragment)
    gl.linkProgram(program)
    gl.deleteShader(vertex)
    gl.deleteShader(fragment)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error(`Heatmap program failed to link: ${gl.getProgramInfoLog(program) ?? ''}`)
    }
    const location = (name: string) => {
      const found = gl.getUniformLocation(program, name)
      if (!found) {
        throw new Error(`Heatmap shader has no uniform ${name}`)
      }
      return found
    }
    const uniforms = Object.fromEntries(UNIFORMS.map((name) => [name, location(name)])) as Gpu['uniforms']
    const vao = gl.createVertexArray()
    const buffer = gl.createBuffer()
    gl.bindVertexArray(vao)
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.bufferData(gl.ARRAY_BUFFER, UNIT_QUAD, gl.STATIC_DRAW)
    const position = gl.getAttribLocation(program, 'a_uv')
    gl.enableVertexAttribArray(position)
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0)
    gl.bindVertexArray(null)
    this.gpu = { gl, program, vao, buffer, uniforms, ramp: gl.createTexture(), values: null, mask: null }
    this.uploaded = { data: false, ramp: false }
  }

  onRemove(): void {
    this.release()
    const { gpu } = this
    if (gpu) {
      const { gl } = gpu
      gl.deleteTexture(gpu.ramp)
      gl.deleteBuffer(gpu.buffer)
      gl.deleteVertexArray(gpu.vao)
      gl.deleteProgram(gpu.program)
    }
    this.gpu = null
    this.map = null
  }

  /** Frees the response's textures now; the next response uploads its own on the first draw. */
  setData(packed: PackedHeatmap | null, bounds: Bounds | null): void {
    this.release()
    this.packed = packed
    if (bounds) {
      const x0 = (bounds.west + 180) / 360
      const x1 = (bounds.east + 180) / 360
      const y0 = 0.5 - mercatorY(bounds.north) / TWO_PI
      const y1 = 0.5 - mercatorY(bounds.south) / TWO_PI
      this.placement = [x1 - x0, 0, 0, 0, 0, y1 - y0, 0, 0, 0, 0, 1, 0, x0, y0, 0, 1]
    }
    this.uploaded.data = false
  }

  setRamp(channel: number, texels: Uint8Array<ArrayBuffer>): void {
    this.channel = [0, 1, 2, 3].map((index) => (index === channel ? 1 : 0))
    this.rampTexels = texels
    this.uploaded.ramp = false
  }

  /** Moves to an hour; `animate` crossfades from the hour on screen, otherwise the hour appears exactly. */
  showFrame(hour: number, animate: boolean): void {
    if (hour === this.target) {
      return
    }
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    this.fade =
      animate && !reduced && Math.abs(hour - this.shown) <= 1.5
        ? { from: this.shown, start: performance.now() }
        : null
    this.target = hour
    this.map?.triggerRepaint()
  }

  private release(): void {
    const { gpu } = this
    if (gpu) {
      gpu.gl.deleteTexture(gpu.values)
      gpu.gl.deleteTexture(gpu.mask)
      gpu.values = null
      gpu.mask = null
    }
  }

  private upload(gpu: Gpu): void {
    const { gl } = gpu
    if (!this.uploaded.ramp && this.rampTexels) {
      gl.bindTexture(gl.TEXTURE_2D, gpu.ramp)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, RAMP_TEXELS, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, this.rampTexels)
      linear(gl, gl.TEXTURE_2D)
      this.uploaded.ramp = true
    }
    const { packed } = this
    if (!this.uploaded.data && packed) {
      gpu.values = gl.createTexture()
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, gpu.values)
      gl.texImage3D(
        gl.TEXTURE_2D_ARRAY,
        0,
        gl.RGBA8,
        packed.width,
        packed.height,
        packed.frames,
        0,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        packed.values,
      )
      linear(gl, gl.TEXTURE_2D_ARRAY)
      gpu.mask = gl.createTexture()
      gl.bindTexture(gl.TEXTURE_2D, gpu.mask)
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.R8,
        packed.width,
        packed.height,
        0,
        gl.RED,
        gl.UNSIGNED_BYTE,
        packed.mask,
      )
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4)
      linear(gl, gl.TEXTURE_2D)
      this.uploaded.data = true
    }
  }

  private currentFrame(): number {
    const { fade, target } = this
    if (!fade) {
      return target
    }
    const progress = (performance.now() - fade.start) / PLAY_STEP_MS
    if (progress >= 1) {
      this.fade = null
      return target
    }
    this.map?.triggerRepaint()
    return fade.from + (target - fade.from) * progress
  }

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput): void {
    const { gpu, packed } = this
    if (!gpu || !packed) {
      return
    }
    const { gl, uniforms } = gpu
    this.upload(gpu)
    if (!gpu.values || !gpu.mask) {
      return
    }
    this.shown = Math.min(packed.frames - 1, Math.max(0, this.currentFrame()))

    gl.useProgram(gpu.program)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    gl.disable(gl.DEPTH_TEST)
    gl.disable(gl.CULL_FACE)
    gl.disable(gl.STENCIL_TEST)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, gpu.values)
    gl.activeTexture(gl.TEXTURE1)
    gl.bindTexture(gl.TEXTURE_2D, gpu.mask)
    gl.activeTexture(gl.TEXTURE2)
    gl.bindTexture(gl.TEXTURE_2D, gpu.ramp)
    gl.uniform1i(uniforms.u_values, 0)
    gl.uniform1i(uniforms.u_mask, 1)
    gl.uniform1i(uniforms.u_ramp, 2)
    gl.uniformMatrix4fv(
      uniforms.u_matrix,
      false,
      multiply(args.defaultProjectionData.mainMatrix, this.placement),
    )
    gl.uniform2f(uniforms.u_size, packed.width, packed.height)
    gl.uniform1f(uniforms.u_frame, this.shown)
    gl.uniform4fv(uniforms.u_channel, this.channel)
    gl.bindVertexArray(gpu.vao)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    gl.bindVertexArray(null)
  }
}
