// src/Confetti.tsx
import { useEffect, useRef, useState } from 'react'

interface ConfettiPiece {
  id: number
  x: number
  y: number
  rotation: number
  color: string
  size: number
  velocityX: number
  velocityY: number
  rotationSpeed: number
  borderRadius: string
}

interface ConfettiProps {
  isActive: boolean
  onComplete: () => void
  durationMs?: number
  count?: number // total confetti pieces
}

// Fixed palette, so the effect below does not depend on it.
const colors = [
  '#ff6b6b',
  '#4ecdc4',
  '#45b7d1',
  '#96ceb4',
  '#feca57',
  '#ff9ff3',
  '#54a0ff',
  '#5f27cd',
  '#00d2d3',
  '#ff9f43',
  '#a55eea',
  '#26de81',
  '#fd79a8',
  '#fdcb6e',
  '#6c5ce7'
]

export function Confetti({
  isActive,
  onComplete,
  durationMs = 5000,
  count = 300
}: ConfettiProps) {
  const [confettiPieces, setConfettiPieces] = useState<ConfettiPiece[]>([])
  // The parent passes a new callback on every render; keep the latest one so
  // re-rendering (such as typing the next idea) does not restart the effect.
  const onCompleteRef = useRef(onComplete)
  useEffect(() => {
    onCompleteRef.current = onComplete
  })

  useEffect(() => {
    if (!isActive) return

    const gravity = 0.05
    let pieces: ConfettiPiece[] = []
    let spawnedCount = 0
    let pieceId = 0
    let finished = false
    let finishDelay: ReturnType<typeof setTimeout> | undefined

    // Ends the effect exactly once, whichever comes first: every piece has
    // fallen off screen, or the duration is up.
    const finish = () => {
      if (finished) return
      finished = true
      clearInterval(spawnInterval)
      clearInterval(animationInterval)
      clearTimeout(durationTimer)
      clearTimeout(finishDelay)
      setConfettiPieces([])
      onCompleteRef.current()
    }

    // Create confetti in intervals for a random drop effect
    const spawnInterval = setInterval(() => {
      const spawnBatchSize = Math.floor(Math.random() * 5) + 3 // 3–7 pieces per wave
      const batch: ConfettiPiece[] = []
      for (let i = 0; i < spawnBatchSize && spawnedCount < count; i++) {
        batch.push({
          id: pieceId++,
          x: Math.random() * window.innerWidth,
          y: -10,
          rotation: Math.random() * 360,
          color: colors[Math.floor(Math.random() * colors.length)],
          size: Math.random() * 8 + 4,
          velocityX: (Math.random() - 0.5) * 4,
          velocityY: Math.random() * 2 + 1,
          rotationSpeed: (Math.random() - 0.5) * 10,
          borderRadius: Math.random() > 0.5 ? '50%' : '0%'
        })
        spawnedCount++
      }
      pieces = [...pieces, ...batch]
      if (spawnedCount >= count) clearInterval(spawnInterval)
    }, 100) // spawn new confetti every 100ms

    // Animation interval (gravity + motion)
    const animationInterval = setInterval(() => {
      pieces = pieces
        .map((piece) => ({
          ...piece,
          x: piece.x + piece.velocityX,
          y: piece.y + piece.velocityY,
          rotation: piece.rotation + piece.rotationSpeed,
          velocityY: piece.velocityY + gravity
        }))
        .filter((piece) => piece.y < window.innerHeight + 20)
      setConfettiPieces(pieces)

      if (pieces.length === 0 && spawnedCount >= count && !finishDelay) {
        clearInterval(animationInterval)
        finishDelay = setTimeout(finish, 500)
      }
    }, 16) // 60 FPS

    const durationTimer = setTimeout(finish, durationMs)

    return () => {
      // Unmounting or stopping early never reports completion.
      finished = true
      clearInterval(spawnInterval)
      clearInterval(animationInterval)
      clearTimeout(durationTimer)
      clearTimeout(finishDelay)
    }
  }, [isActive, durationMs, count])

  if (!isActive || confettiPieces.length === 0) return null

  return (
    <div className='pointer-events-none fixed inset-0 z-50 overflow-hidden'>
      {confettiPieces.map((piece) => (
        <div
          key={piece.id}
          className='absolute transition-transform'
          style={{
            left: `${piece.x}px`,
            top: `${piece.y}px`,
            width: `${piece.size}px`,
            height: `${piece.size}px`,
            backgroundColor: piece.color,
            transform: `rotate(${piece.rotation}deg)`,
            borderRadius: piece.borderRadius
          }}
        />
      ))}
    </div>
  )
}
