import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

/**
 * The icon weights the app is allowed to render. Must stay in sync with
 * `KeptWeight` in src/components/icons.tsx, which is what stops application
 * code from asking for a weight that is not in the bundle.
 */
const KEPT_WEIGHTS = ['duotone', 'regular', 'fill'] as const

/**
 * Phosphor ships every icon as a module holding a Map of all six weights, so
 * importing one icon pulls in six sets of path data. The app renders at most
 * three, which costs roughly 190 kB of dead path data in the main chunk.
 *
 * This plugin drops the unused entries from each icon's weight Map at build
 * time. It only ever touches `@phosphor-icons/react/dist/defs/*.es.js`, and it
 * is written to fail safe: if a file does not have the exact shape it expects,
 * or if pruning would leave no weights behind, it returns the file untouched
 * and warns rather than emitting something broken.
 */
function phosphorPruneWeights(keep: readonly string[]): Plugin {
  const kept = new Set(keep)
  let pruned = 0
  let skipped = 0

  return {
    name: 'phosphor-prune-weights',
    apply: 'build',

    transform(code, id) {
      if (!id.includes('@phosphor-icons/react/dist/defs/')) return null
      if (!id.endsWith('.es.js')) return null

      const open = code.indexOf('new Map([')
      if (open === -1) { skipped++; return null }
      const arrayStart = code.indexOf('[', open + 'new Map('.length - 1)
      if (arrayStart === -1) { skipped++; return null }

      // Walk the Map's argument array, collecting its top-level `[...]`
      // elements. Depth tracking is enough here: these generated files contain
      // no strings with unbalanced brackets, and any surprise shape trips the
      // guards below and leaves the file alone.
      type Span = { from: number; to: number; weight: string }
      const spans: Span[] = []
      let depth = 0
      let elemStart = -1

      for (let i = arrayStart; i < code.length; i++) {
        const ch = code[i]
        if (ch === '[') {
          depth++
          if (depth === 2) elemStart = i
        } else if (ch === ']') {
          depth--
          if (depth === 1 && elemStart !== -1) {
            const body = code.slice(elemStart, i + 1)
            const m = /^\[\s*"([a-z]+)"/.exec(body)
            if (!m) { skipped++; return null }
            spans.push({ from: elemStart, to: i + 1, weight: m[1] })
            elemStart = -1
          } else if (depth === 0) {
            break
          }
        }
      }

      if (spans.length === 0) { skipped++; return null }
      const keeping = spans.filter((s) => kept.has(s.weight))
      if (keeping.length === 0) { skipped++; return null }
      if (keeping.length === spans.length) return null

      // Rebuild the array from the kept spans only, preserving each element's
      // original source text verbatim.
      const head = code.slice(0, arrayStart + 1)
      const tail = code.slice(spans[spans.length - 1].to)
      const body = keeping.map((s) => code.slice(s.from, s.to)).join(',\n  ')
      pruned++
      return { code: `${head}\n  ${body}${tail}`, map: null }
    },

    buildEnd() {
      const note = `[phosphor-prune-weights] kept ${[...kept].join(', ')} in ${pruned} icon module(s)`
      this.info?.(skipped ? `${note}; left ${skipped} untouched (unrecognised shape)` : note)
    },
  }
}

// `vite build --mode artifact` produces one self-contained HTML file (JS, CSS and
// fonts inlined) for hosting as a shareable page.
export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [
    react(),
    tailwindcss(),
    phosphorPruneWeights(KEPT_WEIGHTS),
    ...(mode === 'artifact' ? [viteSingleFile()] : []),
  ],
  server: { port: 5190 },
}))
