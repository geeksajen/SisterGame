import { expect, it } from 'vitest'
import { loadResort, RESORTS } from './resorts/local'
import { ticketTo, tripOf } from './tickets'

it('每座雪場都有一張票，從車站出發，照常記成績', () => {
  for (const { id } of RESORTS) {
    const ticket = ticketTo(id), resort = loadResort(id), { way, midway, into } = tripOf(resort, ticket)
    expect(midway, id).toBe(false)
    expect((into ?? way.run).ja, id).toBe(ticket.run)
  }
})
