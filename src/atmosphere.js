import * as T from 'three/webgpu'
import { fxaa } from 'three/addons/tsl/display/FXAANode.js'
import {
  float, max, min, mix, pass, perspectiveDepthToViewZ, renderOutput, rtt,
  screenCoordinate, smoothstep, uniform, uv, vec2, vec3, vec4,
} from 'three/tsl'

function surfaceDepth(view, camera, renderer) {
  // WebGL resolves the depth attachment. WebGPU exposes the samples
  // separately, so include even thin rails that only cover part of a pixel.
  if (!renderer.backend.isWebGPUBackend) return view.getViewZNode().negate()
  const depth = view.getTextureNode('depth')
  const at = (i) => depth.load(screenCoordinate).level(i)
  const nearest = min(min(at(0), at(1)), min(at(2), at(3)))
  return perspectiveDepthToViewZ(nearest, float(camera.near), float(camera.far)).negate()
}

// Thirteen Gaussian weights in seven bilinear reads, at half resolution.
// Each pair covers adjacent texels, so even fine book trim contributes.
function soften(source, step, lod) {
  const pair = (offset) => {
    const delta = step.mul(offset)
    return source.sample(uv().sub(delta)).level(lod).add(source.sample(uv().add(delta)).level(lod))
  }
  return source.level(lod).mul(0.164072)
    .add(pair(1.437849).mul(0.268538))
    .add(pair(3.358222).mul(0.1208))
    .add(pair(5.285715).mul(0.028626))
}

export function createAtmosphere(renderer, scene, camera) {
  const pipeline = new T.RenderPipeline(renderer)
  const view = pass(scene, camera, { samples: 4 })
  const image = view.getTextureNode()
  const depth = surfaceDepth(view, camera, renderer)
  const focus = uniform(4)
  const wide = uniform(0)
  const macro = uniform(0)
  const radius = uniform(5)
  const pixel = uniform(new T.Vector2())
  const basis = uniform(new T.Matrix3())
  const centered = uv().sub(0.5).mul(vec2(2, -2))
  const ray = basis.mul(vec3(centered, 1)).normalize()

  // Open the aperture for the hanging ornament. On the ride, include the
  // next few metres of track in the sharp band to keep the jump cues legible.
  const far = focus.mul(1.23).add(macro.oneMinus().mul(5.5))
  const behind = smoothstep(0, mix(0.88, 0.41, wide), far.div(depth).oneMinus())
  const inFront = smoothstep(0.25, 0.7, depth.div(focus).oneMinus())
  // Exclude sharp surfaces before building the mip chain. Store the
  // coverage alongside the color so taps across a silhouette can be
  // renormalized without leaving a bright fringe or a dark seam.
  const defocus = max(behind, inFront)
  const weight = smoothstep(0, 0.5, defocus)
  const filtered = {
    depthBuffer: false,
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
  }
  // Limit only out-of-focus specular peaks before filtering, leaving the
  // polished glass and the highlights on the riding surface intact.
  const layer = rtt(vec4(image.rgb.min(8).mul(weight), weight), null, null, filtered)
  const horizontal = rtt(soften(layer, vec2(pixel.x, 0), 1), null, null, {
    depthBuffer: false, resolutionScale: 0.5,
  })
  const soft = rtt(soften(horizontal, vec2(0, pixel.y), 0), null, null, {
    ...filtered, resolutionScale: 0.5,
  })
  // Preserve a gradual focus transition between the next bend and the room.
  const blur = defocus.mul(radius)
  const middle = layer.level(max(1, blur.mul(1.25)).log2())
  const resolve = (color) => color.rgb.div(max(0.001, color.a))
  const background = soft.level(max(1, blur.mul(0.37)).log2())
  const blurred = mix(resolve(middle), resolve(background), smoothstep(0.12, 0.85, defocus))
  const focused = mix(image.rgb, blurred, smoothstep(0.15, 0.95, blur))

  // Cool light scatters from the window, warm light from the lamps and
  // hearth. Keep the background luminous without lifting the near blacks.
  const blue = smoothstep(0.38, 0.99, ray.x.negate()).mul(0.86)
  const tint = mix(vec3(0.31, 0.158, 0.076), vec3(0.105, 0.205, 0.345), blue)
  const path = max(0, depth.sub(focus.mul(0.72)))
  const haze = float(1).sub(path.mul(-0.015).exp()).mul(mix(0.245, 0.165, wide))
  const wash = soft.level(4.25)
  const scattered = wash.rgb.div(max(0.28, wash.a)).min(2)
  const air = tint.add(scattered.mul(0.56))
  const lit = mix(focused, air, haze).add(scattered.mul(0.055))
  const vignette = smoothstep(0.12, 2, centered.dot(centered)).mul(0.39)
  // Smooth the last subpixel highlights after the lens and tone mapping.
  const display = rtt(renderOutput(vec4(lit.mul(vignette.oneMinus()), 1)), null, null, {
    type: T.UnsignedByteType,
    depthBuffer: false,
  })
  pipeline.outputColorTransform = false
  pipeline.outputNode = fxaa(display)

  const forward = new T.Vector3(), right = new T.Vector3(), up = new T.Vector3()
  const distance = new T.Vector3(), size = new T.Vector2()
  return {
    render(subject) {
      camera.getWorldDirection(forward)
      const halfHeight = Math.tan(T.MathUtils.degToRad(camera.fov) * 0.5)
      right.setFromMatrixColumn(camera.matrixWorld, 0).multiplyScalar(halfHeight * camera.aspect)
      up.setFromMatrixColumn(camera.matrixWorld, 1).multiplyScalar(halfHeight)
      basis.value.set(right.x, up.x, forward.x, right.y, up.y, forward.y, right.z, up.z, forward.z)
      const z = Math.max(0.1, distance.subVectors(subject, camera.position).dot(forward))
      focus.value = z
      wide.value = T.MathUtils.smoothstep(z, 32, 128)
      macro.value = 1 - T.MathUtils.smoothstep(z, 2.1, 4)
      renderer.getDrawingBufferSize(size)
      pixel.value.set(1 / Math.floor(size.x / 2), 1 / Math.floor(size.y / 2))
      radius.value = Math.max(1.7, Math.min(size.x, size.y) *
        (0.0048 + 0.0045 * macro.value - 0.0024 * wide.value))
      pipeline.render()
    },
    dispose() {
      display.dispose()
      soft.dispose()
      horizontal.dispose()
      layer.dispose()
      view.dispose()
      pipeline.dispose()
    },
  }
}
