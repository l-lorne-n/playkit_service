"use client"

import React, { useRef } from "react"
import { Canvas, useFrame } from "@react-three/fiber"
import { PerspectiveCamera, Stars } from "@react-three/drei"
import * as THREE from "three"

// --- Configuration & Constants ---
const COLORS = {
  bg: "#050510",
  grid: "#1a1a2e"
}

// --- Components ---

/**
 * The Floor Grid - Infinite forward scrolling
 */
function InfiniteGrid() {
  const gridRef = useRef<THREE.Group>(null)
  
  useFrame((state) => {
    if (gridRef.current) {
      // Infinite scrolling effect
      gridRef.current.position.z = (state.clock.getElapsedTime() * 10) % 20
    }
  })

  return (
    <group ref={gridRef} position={[0, -8, 0]}>
      {/* Infinite scrolling grid */}
      <gridHelper args={[100, 40, COLORS.grid, COLORS.grid]} position={[0, 0, -20]} />
      <gridHelper args={[100, 40, COLORS.grid, COLORS.grid]} position={[0, 0, -120]} />
    </group>
  )
}

// --- Main App ---

export default function HeroGameBackground() {
  return (
    <div className="w-full h-screen absolute top-0 left-0 bg-[#050510] overflow-hidden">
      <Canvas dpr={[1, 2]} performance={{ min: 0.5 }} gl={{ antialias: false, stencil: false, depth: true }}>
        <PerspectiveCamera makeDefault position={[0, 0, 15]} fov={70} />
        
        {/* Environment */}
        <color attach="background" args={[COLORS.bg]} />
        <fog attach="fog" args={[COLORS.bg, 10, 90]} />
        <Stars radius={100} depth={50} count={5000} factor={4} saturation={0} fade speed={1} />
        
        <group rotation={[0.2, 0, 0]}> {/* Slight tilt for perspective */}
            <InfiniteGrid />
        </group>

        {/* Lighting */}
        <ambientLight intensity={0.5} />
        

      </Canvas>
    </div>
  )
}
