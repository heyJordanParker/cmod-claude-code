import { messageOf, mods, type Mod, type Surface } from '../../node_modules/@cmodjs/core/mod.js'
import { Text } from '../../node_modules/@cmodjs/core/ui/elements.js'

export type StepsState = { readonly memory: { stepsDrawn: number } }

export const stepsMemory: StepsState['memory'] = { stepsDrawn: 0 }

type Place = { readonly columns: number; readonly isFocused: boolean; readonly surface: Surface }

type Drawing = { asked: string | undefined; shown: JSX.Element | undefined }

export type Asks = { opened(mod: string): void; closed(mod: string): void; settings(mod: string): void }

export type StepsView = { titleOf(name: string): string; draw(name: string, place: Place): JSX.Element; close(name: string): Promise<void>; start(): Promise<void> }

// Draws the setup step another mod asks. The step stays that mod's own: its
// buttons and fields run there, and this mod only places the drawing.
export function steps<State extends StepsState>(mod: Mod<State>, asks: Asks): StepsView {
  const { memory } = mod.state
  const drawings = new Map<string, Drawing>()

  const redraw = () => void (memory.stepsDrawn += 1)

  const opened = (name: string) => {
    drawings.set(name, { asked: undefined, shown: drawings.get(name)?.shown })
    redraw()
  }

  const read = async (name: string, drawing: Drawing, asked: string, place: Place) => {
    const shown = await mods
      .drawStep(name, { ...place, params: undefined })
      .catch((error: unknown) => Text({ wrap: 'wrap', children: `The setup of ${name} did not load: ${messageOf(error)}` }))
    if (drawing.asked !== asked) return
    drawing.shown = shown
    redraw()
  }

  return {
    titleOf: (name) => `Install ${name}`,
    draw(name, place) {
      const drawing = drawings.get(name) ?? { asked: undefined, shown: undefined }
      drawings.set(name, drawing)
      const asked = `${place.columns}:${place.isFocused}:${place.surface}`
      if (drawing.asked !== asked) {
        drawing.asked = asked
        void read(name, drawing, asked, place)
      }
      return memory.stepsDrawn >= 0 && drawing.shown !== undefined ? drawing.shown : Text({ dimColor: true, children: `Drawing ${name}…` })
    },
    close: (name) => mods.closeStep(name),
    async start() {
      mods.onAsk((asked) => {
        if (asked.asks === 'settings') return asks.settings(asked.mod)
        if (asked.asks !== 'step') return
        if (asked.is !== 'closed') opened(asked.mod)
        if (asked.is === 'opened') asks.opened(asked.mod)
        if (asked.is !== 'closed') return
        drawings.delete(asked.mod)
        asks.closed(asked.mod)
      })
      for (const name of await mods.openSteps()) {
        if (drawings.has(name)) continue
        opened(name)
        asks.opened(name)
      }
    },
  }
}
