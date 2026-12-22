import { messageOf } from '@cmodjs/core/utils/text.js'
import { answerOf, type CatalogAsk, type CatalogAnswered } from './catalog.js'

declare const self: { onmessage: (event: MessageEvent<CatalogAsk>) => void; postMessage(answered: CatalogAnswered): void }

self.onmessage = ({ data: ask }) => {
  const reports: string[] = []
  try {
    const value = answerOf(ask, (error) => void reports.push(messageOf(error)))
    self.postMessage({ value, reports })
  } catch (error) {
    self.postMessage({ error: messageOf(error), reports })
  }
}
