"use client"

import * as React from "react"
import { Canvas } from "@react-three/fiber"
import { OrbitControls, Stage, useGLTF } from "@react-three/drei"
import { useTranslations } from "next-intl"

/**
 * Minimal glTF/GLB viewer for the 3D playground result. Uses the
 * already-installed react-three-fiber + drei stack (no new dependency).
 *
 * `<Stage>` auto-frames + lights the model; `<OrbitControls>` gives drag-to-
 * rotate / scroll-to-zoom. The whole thing is wrapped in an error boundary so a
 * GLB that fails to load (e.g. the CDN omits CORS headers on the presigned URL)
 * degrades to the static `poster` render instead of blanking the panel.
 */
function GLBModel({ url }: { url: string }) {
  const { scene } = useGLTF(url)
  return <primitive object={scene} />
}

class ViewerErrorBoundary extends React.Component<
  { fallback: React.ReactNode; children: React.ReactNode },
  { failed: boolean }
> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}

export default function ModelViewer3D({
  url,
  poster,
}: {
  url: string
  poster?: string
}) {
  const t = useTranslations("dashboard.models.modelViewer3d")
  const fallback = poster ? (
    <img
      src={poster}
      alt={t("posterAlt")}
      className="h-full w-full rounded-md border object-contain"
    />
  ) : (
    <div className="flex h-full w-full items-center justify-center rounded-md border text-[12px] text-muted-foreground">
      {t("loadFailed")}
    </div>
  )

  return (
    <ViewerErrorBoundary fallback={fallback}>
      <Canvas
        camera={{ position: [0, 0, 4], fov: 45 }}
        dpr={[1, 2]}
        className="rounded-md border bg-muted/30"
      >
        <React.Suspense fallback={null}>
          <Stage environment="city" intensity={0.4} adjustCamera>
            <GLBModel url={url} />
          </Stage>
        </React.Suspense>
        <OrbitControls
          makeDefault
          autoRotate
          autoRotateSpeed={1.2}
          enablePan={false}
        />
      </Canvas>
    </ViewerErrorBoundary>
  )
}
